import type { Express, Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import type {
  AutoChannel,
  CharacterProfile,
  MediaAsset,
  NovelDraft,
  RenderJob,
  StoryProject,
  StudioStore,
  StudioUser,
  SystemDefaults,
  VoicePersona,
} from './types.ts';
import {
  aiGenerateChannelMetadata,
  aiGenerateImageFile,
  aiGenerateSalesAdPack,
  aiGenerateStoryScenes,
  aiGenerateTtsFile,
  aiTranslateAndSyncDialogue,
  geminiPool,
} from './aiPoolService.ts';
import {
  buildSrtFromScenes,
  queueCoordinator,
  renderMultiSceneStoryMp4,
  renderWaveformOrAvatarMp4,
} from './renderQueueWorker.ts';

const execFileAsync = promisify(execFile);

interface AuthedReq extends Request {
  user?: StudioUser;
}

export const DEFAULT_SYSTEM_SETTINGS: SystemDefaults = {
  brandName: 'AI Video Studio Pro',
  primaryColor: '#6366F1',
  defaultModel: 'gemini-4-hydrogen',
  defaultVoice: 'Kore',
  defaultAspectRatio: '9:16',
  defaultSubtitleStyle: 'two_tier_cyan',
  defaultMusicPreset: 'ambient_lofi',
  channelLogoText: 'AI Studio Pro',
  processingMode: 'sequential',
  maxConcurrency: 2,
  rotationEnabled: true,
};

function dirDiskUsage(dirPath: string): number {
  if (!fs.existsSync(dirPath)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) total += dirDiskUsage(full);
    else if (entry.isFile()) {
      try {
        total += fs.statSync(full).size;
      } catch {}
    }
  }
  return total;
}

function logUsage(store: StudioStore, userId: string, action: string, creditsUsed: number, detail: string) {
  store.usageLogs.unshift({
    id: crypto.randomUUID(),
    userId,
    action,
    creditsUsed,
    detail,
    createdAt: new Date().toISOString(),
  });
  if (store.usageLogs.length > 200) {
    store.usageLogs = store.usageLogs.slice(0, 200);
  }
}

export function registerProRoutes(params: {
  app: Express;
  uploadRoot: string;
  loadStore: () => StudioStore;
  saveStore: (s: StudioStore) => void;
  authMiddleware: (req: AuthedReq, res: Response, next: NextFunction) => void;
  adminMiddleware: (req: AuthedReq, res: Response, next: NextFunction) => void;
  srtToCleanAss: (srt: string, width: number, height: number, fontSizePx: number, posPercent: number) => string;
  createSynthWavBuffer: (preset: string) => Buffer;
}) {
  const { app, uploadRoot, loadStore, saveStore, authMiddleware, adminMiddleware, srtToCleanAss, createSynthWavBuffer } = params;

  const executeRenderJob = async (job: RenderJob, store: StudioStore) => {
    const updateProgress = (pct: number, step: string) => {
      const s = loadStore();
      const target = s.jobs.find((j) => j.id === job.id);
      if (target) {
        target.progress = pct;
        target.currentStep = step;
        target.updatedAt = new Date().toISOString();
        saveStore(s);
      }
    };

    if (job.kind === 'batch_image') {
      const prompt = String(job.payload?.prompt || job.title);
      const ratio = (job.payload?.aspectRatio as '16:9' | '9:16' | '1:1') || '9:16';
      updateProgress(40, 'Đang gọi AI tạo ảnh...');
      const img = await aiGenerateImageFile({
        prompt,
        aspectRatio: ratio,
        uploadRoot,
        rotateEnabled: store.systemDefaults.rotationEnabled,
      });

      const sDone = loadStore();
      const asset: MediaAsset = {
        id: crypto.randomUUID(),
        userId: job.userId,
        assetType: 'image',
        originalName: `${job.title.slice(0, 32)}.png`,
        filePath: img.filePath,
        tags: ['batch-ai'],
        byteSize: img.byteSize,
        createdAt: new Date().toISOString(),
      };
      sDone.assets.unshift(asset);
      const jDone = sDone.jobs.find((j) => j.id === job.id);
      if (jDone) {
        jDone.status = 'completed';
        jDone.progress = 100;
        jDone.outputPath = img.filePath;
        jDone.currentStep = 'Hoàn tất tạo ảnh';
        jDone.updatedAt = new Date().toISOString();
      }
      saveStore(sDone);
      return;
    }

    if (job.kind === 'podcast' || job.kind === 'lipsync') {
      updateProgress(45, 'Đang dựng sóng âm / khung hình đồng bộ FFmpeg...');
      const resAv = await renderWaveformOrAvatarMp4({
        audioPath: String(job.payload?.audioPath || ''),
        imagePath: job.payload?.imagePath ? String(job.payload.imagePath) : undefined,
        title: job.title,
        aspectRatio: (job.payload?.aspectRatio as '16:9' | '9:16' | '1:1') || '9:16',
        durationSeconds: Number(job.payload?.durationSeconds || 12),
        mode: job.kind,
        subtitlesSrt: String(job.payload?.subtitlesSrt || ''),
        uploadRoot,
        srtToAssFn: srtToCleanAss,
      });

      const sDone = loadStore();
      sDone.assets.unshift({
        id: crypto.randomUUID(),
        userId: job.userId,
        assetType: 'video',
        originalName: `${job.title.slice(0, 36)}.mp4`,
        filePath: resAv.outputMp4Path,
        tags: [job.kind],
        byteSize: resAv.byteSize,
        createdAt: new Date().toISOString(),
      });
      const jDone = sDone.jobs.find((j) => j.id === job.id);
      if (jDone) {
        jDone.status = 'completed';
        jDone.progress = 100;
        jDone.outputPath = resAv.outputMp4Path;
        jDone.currentStep = 'Hoàn tất xuất MP4';
        jDone.updatedAt = new Date().toISOString();
      }
      saveStore(sDone);
      return;
    }

    // Story / batch_video / sales_ad / workflow / novel -> multi-scene story FFmpeg render
    const s1 = loadStore();
    let story = s1.stories.find((st) => st.id === job.projectId && st.userId === job.userId);
    if (!story && job.payload?.storySnapshot) {
      story = job.payload.storySnapshot as StoryProject;
    }
    if (!story) {
      throw new Error('Không tìm thấy dữ liệu phân cảnh của dự án.');
    }

    // Ensure background music exists if default preset requested and no file selected
    if (!story.musicPath && s1.systemDefaults.defaultMusicPreset !== 'none') {
      const wavBuf = createSynthWavBuffer(s1.systemDefaults.defaultMusicPreset);
      const audioDir = path.join(uploadRoot, 'audio');
      fs.mkdirSync(audioDir, { recursive: true });
      const fileName = `bgm_${crypto.randomBytes(6).toString('hex')}.wav`;
      fs.writeFileSync(path.join(audioDir, fileName), wavBuf);
      story.musicPath = `/studio-uploads/audio/${fileName}`;
    }

    const rendered = await renderMultiSceneStoryMp4({
      story,
      uploadRoot,
      srtToAssFn: srtToCleanAss,
      onProgress: updateProgress,
    });

    const sDone = loadStore();
    const targetStory = sDone.stories.find((st) => st.id === story!.id);
    if (targetStory) {
      targetStory.finalVideoPath = rendered.outputMp4Path;
      targetStory.status = 'completed';
      targetStory.updatedAt = new Date().toISOString();
    }
    sDone.assets.unshift({
      id: crypto.randomUUID(),
      userId: job.userId,
      assetType: 'video',
      originalName: `${story.title.slice(0, 36)}.mp4`,
      filePath: rendered.outputMp4Path,
      tags: [job.kind, story.aspectRatio],
      byteSize: rendered.byteSize,
      createdAt: new Date().toISOString(),
    });
    const jDone = sDone.jobs.find((j) => j.id === job.id);
    if (jDone) {
      jDone.status = 'completed';
      jDone.progress = 100;
      jDone.outputPath = rendered.outputMp4Path;
      jDone.currentStep = `Hoàn tất (${rendered.totalDuration}s)`;
      jDone.updatedAt = new Date().toISOString();
    }
    saveStore(sDone);
  };

  app.get('/api/pro/overview', authMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    const uid = req.user!.id;
    const userProjects = store.projects.filter((p) => p.userId === uid);
    const userStories = store.stories.filter((s) => s.userId === uid);
    const userAssets = store.assets.filter((a) => a.userId === uid);
    const userJobs = store.jobs.filter((j) => j.userId === uid);
    const completedVideos =
      userProjects.filter((p) => p.status === 'rendered').length +
      userStories.filter((s) => s.status === 'completed').length +
      userJobs.filter((j) => j.status === 'completed' && j.kind !== 'batch_image').length;

    const storageBytes = dirDiskUsage(uploadRoot);

    res.json({
      stats: {
        totalProjects: userProjects.length + userStories.length,
        completedVideos,
        renderingJobs: userJobs.filter((j) => j.status === 'processing' || j.status === 'pending').length,
        failedJobs: userJobs.filter((j) => j.status === 'failed').length,
        totalAssets: userAssets.length,
        storageBytes,
      },
      pool: geminiPool.getPublicStatus(),
      systemDefaults: store.systemDefaults,
      queuePaused: queueCoordinator.isPaused(),
      usageLogs: store.usageLogs.filter((l) => l.userId === uid).slice(0, 25),
    });
  });

  app.post('/api/pro/storage/cleanup', authMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    const uid = req.user!.id;
    const referenced = new Set<string>();
    for (const a of store.assets) referenced.add(a.filePath);
    for (const p of store.projects) {
      if (p.outputMp4Path) referenced.add(p.outputMp4Path);
      if (p.audioPath) referenced.add(p.audioPath);
      if (p.voicePath) referenced.add(p.voicePath);
    }
    for (const s of store.stories) {
      if (s.finalVideoPath) referenced.add(s.finalVideoPath);
      if (s.musicPath) referenced.add(s.musicPath);
      for (const sc of s.scenes) {
        if (sc.imagePath) referenced.add(sc.imagePath);
        if (sc.audioPath) referenced.add(sc.audioPath);
      }
    }

    let reclaimedBytes = 0;
    let removedFiles = 0;
    for (const sub of ['images', 'videos', 'audio', 'renders']) {
      const dir = path.join(uploadRoot, sub);
      if (!fs.existsSync(dir)) continue;
      for (const fname of fs.readdirSync(dir)) {
        const rel = `/studio-uploads/${sub}/${fname}`;
        if (!referenced.has(rel)) {
          const full = path.join(dir, fname);
          try {
            reclaimedBytes += fs.statSync(full).size;
            fs.unlinkSync(full);
            removedFiles += 1;
          } catch {}
        }
      }
    }
    // Also prune completed/cancelled jobs older than newest 30
    const keptJobs = store.jobs.filter((j) => j.userId !== uid || j.status === 'pending' || j.status === 'processing');
    const finishedOwn = store.jobs.filter((j) => j.userId === uid && j.status !== 'pending' && j.status !== 'processing').slice(0, 20);
    store.jobs = [...keptJobs, ...finishedOwn];
    logUsage(store, uid, 'Dọn rác bộ nhớ', 0, `Xóa ${removedFiles} tệp rác (${Math.round(reclaimedBytes / 1024)} KB)`);
    saveStore(store);

    res.json({
      ok: true,
      removedFiles,
      reclaimedBytes,
      storageBytes: dirDiskUsage(uploadRoot),
    });
  });

  app.get('/api/pro/system-defaults', authMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    res.json({ systemDefaults: store.systemDefaults, pool: geminiPool.getPublicStatus() });
  });

  app.put('/api/pro/system-defaults', authMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    const b = req.body || {};
    store.systemDefaults = {
      brandName: String(b.brandName || store.systemDefaults.brandName).slice(0, 60),
      primaryColor: String(b.primaryColor || store.systemDefaults.primaryColor).slice(0, 20),
      defaultModel: b.defaultModel === 'gemini-3.1-flash-lite' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen',
      defaultVoice: ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'].includes(b.defaultVoice) ? b.defaultVoice : store.systemDefaults.defaultVoice,
      defaultAspectRatio: ['16:9', '9:16', '1:1'].includes(b.defaultAspectRatio) ? b.defaultAspectRatio : store.systemDefaults.defaultAspectRatio,
      defaultSubtitleStyle: ['two_tier_cyan', 'classic_clean', 'karaoke_gold'].includes(b.defaultSubtitleStyle)
        ? b.defaultSubtitleStyle
        : store.systemDefaults.defaultSubtitleStyle,
      defaultMusicPreset: ['ambient_lofi', 'upbeat_tech', 'none'].includes(b.defaultMusicPreset)
        ? b.defaultMusicPreset
        : store.systemDefaults.defaultMusicPreset,
      channelLogoText: String(b.channelLogoText ?? store.systemDefaults.channelLogoText).slice(0, 40),
      processingMode: b.processingMode === 'parallel' ? 'parallel' : 'sequential',
      maxConcurrency: Math.max(1, Math.min(4, Number(b.maxConcurrency || store.systemDefaults.maxConcurrency || 2))),
      rotationEnabled: typeof b.rotationEnabled === 'boolean' ? b.rotationEnabled : store.systemDefaults.rotationEnabled,
    };
    saveStore(store);
    res.json({ systemDefaults: store.systemDefaults });
  });

  app.post('/api/pro/pool/reset-cooldown', authMiddleware, (_req: AuthedReq, res: Response) => {
    geminiPool.resetCooldowns();
    res.json({ pool: geminiPool.getPublicStatus() });
  });

  // Character Lock CRUD
  app.get('/api/pro/characters', authMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    res.json({ characters: store.characters.filter((c) => c.userId === req.user!.id) });
  });

  app.post('/api/pro/characters', authMiddleware, (req: AuthedReq, res: Response) => {
    const name = String(req.body?.name || '').trim();
    const visualDescription = String(req.body?.visualDescription || '').trim();
    if (name.length < 2 || visualDescription.length < 4) {
      res.status(400).json({ error: 'Vui lòng nhập tên nhân vật và mô tả ngoại hình chi tiết.' });
      return;
    }
    const store = loadStore();
    const char: CharacterProfile = {
      id: crypto.randomUUID(),
      userId: req.user!.id,
      name,
      visualDescription,
      styleTag: String(req.body?.styleTag || 'Điện ảnh'),
      referenceImagePath: req.body?.referenceImagePath ? String(req.body.referenceImagePath) : undefined,
      createdAt: new Date().toISOString(),
    };
    store.characters.unshift(char);
    saveStore(store);
    res.json({ character: char });
  });

  app.delete('/api/pro/characters/:id', authMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    store.characters = store.characters.filter((c) => !(c.id === req.params.id && c.userId === req.user!.id));
    saveStore(store);
    res.json({ ok: true });
  });

  // Story & Scene Director
  app.get('/api/pro/stories', authMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    res.json({ stories: store.stories.filter((s) => s.userId === req.user!.id) });
  });

  app.post('/api/pro/stories/generate', authMiddleware, async (req: AuthedReq, res: Response) => {
    const premise = String(req.body?.premise || '').trim();
    if (premise.length < 4) {
      res.status(400).json({ error: 'Vui lòng nhập ý tưởng hoặc kịch bản ngắn.' });
      return;
    }
    const store = loadStore();
    const sceneCount = Math.max(1, Math.min(40, Number(req.body?.sceneCount || 6)));
    const sceneDurationSeconds = Math.max(3, Math.min(15, Number(req.body?.sceneDurationSeconds || 8)));
    const stylePreset = String(req.body?.stylePreset || 'Điện ảnh (Cinematic)');
    const aspectRatio = ['16:9', '9:16', '1:1'].includes(req.body?.aspectRatio) ? req.body.aspectRatio : '9:16';
    const resolution = req.body?.resolution === '1080p' ? '1080p' : '720p';
    const language = ['vi', 'en', 'ja', 'ko'].includes(req.body?.language) ? req.body.language : 'vi';
    const voiceName = String(req.body?.voiceName || store.systemDefaults.defaultVoice || 'Kore');
    const characterLockId = req.body?.characterLockId ? String(req.body.characterLockId) : undefined;
    const frameContinuity = req.body?.frameContinuity !== false;
    const lockedChar = characterLockId ? store.characters.find((c) => c.id === characterLockId) : undefined;

    try {
      const generated = await aiGenerateStoryScenes({
        premise,
        stylePreset,
        sceneCount,
        sceneDurationSeconds,
        aspectRatio,
        language,
        characterLockDesc: lockedChar ? `${lockedChar.name}: ${lockedChar.visualDescription}` : undefined,
        frameContinuity,
        modelName: store.systemDefaults.defaultModel,
        rotateEnabled: store.systemDefaults.rotationEnabled,
      });

      const story: StoryProject = {
        id: crypto.randomUUID(),
        userId: req.user!.id,
        title: generated.title,
        premise,
        stylePreset,
        aspectRatio,
        resolution,
        language,
        voiceName,
        sceneCount: generated.scenes.length,
        sceneDurationSeconds,
        characterLockId,
        frameContinuity,
        scenes: generated.scenes,
        status: 'draft',
        updatedAt: new Date().toISOString(),
      };
      const s2 = loadStore();
      s2.stories.unshift(story);
      logUsage(s2, req.user!.id, 'Tạo kịch bản Story AI', 1, `${story.title} (${story.sceneCount} cảnh)`);
      saveStore(s2);
      res.json({ story, characterSummary: generated.characterSummary });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.put('/api/pro/stories/:id', authMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    const story = store.stories.find((s) => s.id === req.params.id && s.userId === req.user!.id);
    if (!story) {
      res.status(404).json({ error: 'Không tìm thấy dự án truyện/phim.' });
      return;
    }
    if (typeof req.body?.title === 'string') story.title = req.body.title;
    if (typeof req.body?.frameContinuity === 'boolean') story.frameContinuity = req.body.frameContinuity;
    if (typeof req.body?.musicPath === 'string') story.musicPath = req.body.musicPath;
    if (Array.isArray(req.body?.scenes)) story.scenes = req.body.scenes;
    story.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json({ story });
  });

  app.post('/api/pro/stories/:id/scenes/:sceneId/generate-image', authMiddleware, async (req: AuthedReq, res: Response) => {
    const store = loadStore();
    const story = store.stories.find((s) => s.id === req.params.id && s.userId === req.user!.id);
    if (!story) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    const scene = story.scenes.find((sc) => sc.id === req.params.sceneId);
    if (!scene) {
      res.status(404).json({ error: 'Không tìm thấy phân cảnh.' });
      return;
    }

    const lockedChar = story.characterLockId ? store.characters.find((c) => c.id === story.characterLockId) : undefined;
    const fullPrompt = [
      scene.imagePrompt || scene.visualDescription,
      `Visual Style: ${story.stylePreset}`,
      lockedChar ? `Consistent character (${lockedChar.name}): ${lockedChar.visualDescription}` : '',
    ]
      .filter(Boolean)
      .join('. ');

    try {
      const img = await aiGenerateImageFile({
        prompt: fullPrompt,
        aspectRatio: story.aspectRatio,
        uploadRoot,
        rotateEnabled: store.systemDefaults.rotationEnabled,
      });
      const s2 = loadStore();
      const targetStory = s2.stories.find((s) => s.id === story.id);
      const targetScene = targetStory?.scenes.find((sc) => sc.id === scene.id);
      if (targetScene) {
        targetScene.imagePath = img.filePath;
        targetScene.status = 'ready';
        targetScene.error = undefined;
      }
      s2.assets.unshift({
        id: crypto.randomUUID(),
        userId: req.user!.id,
        assetType: 'image',
        originalName: `Cảnh ${scene.sceneNumber} - ${story.title.slice(0, 24)}.png`,
        filePath: img.filePath,
        tags: ['scene-ai', story.stylePreset],
        byteSize: img.byteSize,
        createdAt: new Date().toISOString(),
      });
      logUsage(s2, req.user!.id, 'Tạo ảnh phân cảnh', 1, `${story.title} · Cảnh #${scene.sceneNumber}`);
      saveStore(s2);
      res.json({ story: targetStory, imagePath: img.filePath });
    } catch (err) {
      const sErr = loadStore();
      const tScene = sErr.stories.find((s) => s.id === story.id)?.scenes.find((sc) => sc.id === scene.id);
      if (tScene) {
        tScene.status = 'failed';
        tScene.error = (err as Error).message;
        saveStore(sErr);
      }
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/pro/stories/:id/scenes/:sceneId/generate-tts', authMiddleware, async (req: AuthedReq, res: Response) => {
    const store = loadStore();
    const story = store.stories.find((s) => s.id === req.params.id && s.userId === req.user!.id);
    const scene = story?.scenes.find((sc) => sc.id === req.params.sceneId);
    if (!story || !scene) {
      res.status(404).json({ error: 'Không tìm thấy phân cảnh.' });
      return;
    }

    try {
      const tts = await aiGenerateTtsFile({
        text: scene.dialogue || scene.visualDescription,
        voiceName: story.voiceName || store.systemDefaults.defaultVoice,
        style: `Đọc truyền cảm bằng ngôn ngữ ${story.language}`,
        uploadRoot,
        rotateEnabled: store.systemDefaults.rotationEnabled,
      });
      const s2 = loadStore();
      const targetStory = s2.stories.find((s) => s.id === story.id);
      const targetScene = targetStory?.scenes.find((sc) => sc.id === scene.id);
      if (targetScene) {
        targetScene.audioPath = tts.filePath;
      }
      s2.assets.unshift({
        id: crypto.randomUUID(),
        userId: req.user!.id,
        assetType: 'voice',
        originalName: `Voice C${scene.sceneNumber} - ${story.title.slice(0, 20)}.wav`,
        filePath: tts.filePath,
        tags: ['tts-scene'],
        byteSize: tts.byteSize,
        createdAt: new Date().toISOString(),
      });
      saveStore(s2);
      res.json({ story: targetStory, audioPath: tts.filePath });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/pro/stories/:id/enqueue', authMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    const story = store.stories.find((s) => s.id === req.params.id && s.userId === req.user!.id);
    if (!story) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    const existingActive = store.jobs.find(
      (j) => j.projectId === story.id && j.userId === req.user!.id && (j.status === 'pending' || j.status === 'processing')
    );
    if (existingActive) {
      res.status(409).json({ error: 'Dự án này đang nằm trong hàng đợi xử lý.' });
      return;
    }

    const totalSec = story.scenes.reduce((sum, sc) => sum + (sc.durationSeconds || story.sceneDurationSeconds), 0);
    const job: RenderJob = {
      id: crypto.randomUUID(),
      userId: req.user!.id,
      projectId: story.id,
      kind: 'story',
      title: `${story.title} (${story.scenes.length} cảnh · ${totalSec}s)`,
      status: 'pending',
      progress: 0,
      currentStep: 'Đang chờ trong hàng đợi...',
      retries: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    story.status = 'queued';
    store.jobs.unshift(job);
    logUsage(store, req.user!.id, 'Đưa Story vào hàng đợi render', 1, job.title);
    saveStore(store);
    queueCoordinator.processNextAvailable(loadStore, saveStore, executeRenderJob).catch(() => {});
    res.json({ job });
  });

  // Standalone AI Image Generator
  app.post('/api/pro/ai/generate-image', authMiddleware, async (req: AuthedReq, res: Response) => {
    const prompt = String(req.body?.prompt || '').trim();
    const aspectRatio = ['16:9', '9:16', '1:1'].includes(req.body?.aspectRatio) ? req.body.aspectRatio : '9:16';
    if (prompt.length < 3) {
      res.status(400).json({ error: 'Vui lòng nhập mô tả ảnh.' });
      return;
    }
    const store = loadStore();
    try {
      const img = await aiGenerateImageFile({
        prompt,
        aspectRatio,
        uploadRoot,
        rotateEnabled: store.systemDefaults.rotationEnabled,
      });
      const s2 = loadStore();
      const asset: MediaAsset = {
        id: crypto.randomUUID(),
        userId: req.user!.id,
        assetType: 'image',
        originalName: `[AI] ${prompt.slice(0, 32)}.png`,
        filePath: img.filePath,
        tags: ['ai-image', aspectRatio],
        byteSize: img.byteSize,
        createdAt: new Date().toISOString(),
      };
      s2.assets.unshift(asset);
      logUsage(s2, req.user!.id, 'Tạo ảnh AI', 1, prompt.slice(0, 60));
      saveStore(s2);
      res.json({ asset });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Batch Image & Video Enqueue
  app.post('/api/pro/batch/enqueue', authMiddleware, (req: AuthedReq, res: Response) => {
    const lines: string[] = Array.isArray(req.body?.prompts)
      ? req.body.prompts.map((s: unknown) => String(s).trim()).filter(Boolean)
      : [];
    if (lines.length === 0) {
      res.status(400).json({ error: 'Vui lòng nhập ít nhất 1 dòng mô tả.' });
      return;
    }
    const kind = req.body?.mode === 'batch_image' ? 'batch_image' : 'batch_video';
    const aspectRatio = ['16:9', '9:16', '1:1'].includes(req.body?.aspectRatio) ? req.body.aspectRatio : '9:16';
    const resolution = req.body?.resolution === '1080p' ? '1080p' : '720p';
    const clipDuration = Math.max(3, Math.min(15, Number(req.body?.clipDuration || 6)));
    const store = loadStore();
    const createdJobs: RenderJob[] = [];

    for (let i = 0; i < lines.length; i++) {
      const prompt = lines[i];
      if (kind === 'batch_image') {
        const job: RenderJob = {
          id: crypto.randomUUID(),
          userId: req.user!.id,
          projectId: crypto.randomUUID(),
          kind: 'batch_image',
          title: prompt.slice(0, 48),
          status: 'pending',
          progress: 0,
          currentStep: 'Chờ tạo ảnh AI...',
          retries: 0,
          payload: { prompt, aspectRatio },
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        store.jobs.unshift(job);
        createdJobs.push(job);
      } else {
        const storyId = crypto.randomUUID();
        const story: StoryProject = {
          id: storyId,
          userId: req.user!.id,
          title: `[Batch #${i + 1}] ${prompt.slice(0, 40)}`,
          premise: prompt,
          stylePreset: String(req.body?.stylePreset || 'Điện ảnh'),
          aspectRatio,
          resolution,
          language: 'vi',
          voiceName: store.systemDefaults.defaultVoice,
          sceneCount: 1,
          sceneDurationSeconds: clipDuration,
          frameContinuity: true,
          scenes: [
            {
              id: crypto.randomUUID(),
              sceneNumber: 1,
              durationSeconds: clipDuration,
              visualDescription: prompt,
              dialogue: prompt,
              imagePrompt: prompt,
              motionPrompt: 'Smooth zoom in',
              status: 'ready',
            },
          ],
          status: 'queued',
          updatedAt: new Date().toISOString(),
        };
        store.stories.unshift(story);
        const job: RenderJob = {
          id: crypto.randomUUID(),
          userId: req.user!.id,
          projectId: storyId,
          kind: 'batch_video',
          title: story.title,
          status: 'pending',
          progress: 0,
          currentStep: 'Đang chờ trong hàng đợi Batch...',
          retries: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        store.jobs.unshift(job);
        createdJobs.push(job);
      }
    }

    logUsage(store, req.user!.id, 'Đẩy Batch vào hàng đợi', createdJobs.length, `${createdJobs.length} tác vụ (${kind})`);
    saveStore(store);
    queueCoordinator.processNextAvailable(loadStore, saveStore, executeRenderJob).catch(() => {});
    res.json({ jobs: createdJobs });
  });

  // Sales Ad Generator
  app.post('/api/pro/sales-ad/generate', authMiddleware, async (req: AuthedReq, res: Response) => {
    const productName = String(req.body?.productName || '').trim();
    const pricePromo = String(req.body?.pricePromo || '').trim();
    const highlights = String(req.body?.highlights || '').trim();
    const durationSeconds = Math.max(5, Math.min(30, Number(req.body?.durationSeconds || 12)));
    const language = req.body?.language === 'en' ? 'en' : 'vi';
    const imagePath = req.body?.imagePath ? String(req.body.imagePath) : undefined;
    const aspectRatio = ['16:9', '9:16', '1:1'].includes(req.body?.aspectRatio) ? req.body.aspectRatio : '9:16';

    if (productName.length < 2) {
      res.status(400).json({ error: 'Vui lòng nhập tên sản phẩm.' });
      return;
    }

    const store = loadStore();
    try {
      const pack = await aiGenerateSalesAdPack({
        productName,
        pricePromo,
        highlights,
        language,
        durationSeconds,
        rotateEnabled: store.systemDefaults.rotationEnabled,
      });

      let enqueueResult: RenderJob | null = null;
      if (req.body?.enqueueRender) {
        const storyId = crypto.randomUUID();
        const story: StoryProject = {
          id: storyId,
          userId: req.user!.id,
          title: `[Bán hàng] ${pack.title || productName}`,
          premise: pack.voiceScript,
          stylePreset: 'Quảng cáo sản phẩm',
          aspectRatio,
          resolution: '720p',
          language,
          voiceName: store.systemDefaults.defaultVoice,
          sceneCount: 2,
          sceneDurationSeconds: Math.round(durationSeconds / 2),
          frameContinuity: true,
          scenes: [
            {
              id: crypto.randomUUID(),
              sceneNumber: 1,
              durationSeconds: Math.round(durationSeconds / 2),
              visualDescription: pack.hook,
              dialogue: pack.hook,
              imagePrompt: pack.visualPrompt,
              motionPrompt: 'Dynamic product zoom',
              imagePath,
              status: 'ready',
            },
            {
              id: crypto.randomUUID(),
              sceneNumber: 2,
              durationSeconds: Math.max(3, durationSeconds - Math.round(durationSeconds / 2)),
              visualDescription: `${pricePromo} - ${pack.cta}`,
              dialogue: pack.cta,
              imagePrompt: pack.visualPrompt,
              motionPrompt: 'Hold CTA spotlight',
              imagePath,
              status: 'ready',
            },
          ],
          status: 'queued',
          updatedAt: new Date().toISOString(),
        };
        const s2 = loadStore();
        s2.stories.unshift(story);
        enqueueResult = {
          id: crypto.randomUUID(),
          userId: req.user!.id,
          projectId: storyId,
          kind: 'sales_ad',
          title: story.title,
          status: 'pending',
          progress: 0,
          currentStep: 'Chờ xuất video bán hàng...',
          retries: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        s2.jobs.unshift(enqueueResult);
        saveStore(s2);
        queueCoordinator.processNextAvailable(loadStore, saveStore, executeRenderJob).catch(() => {});
      }

      res.json({ pack, job: enqueueResult });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Voice Personas & Audio Lab
  app.get('/api/pro/voices', authMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    res.json({ voices: store.voicePersonas.filter((v) => v.userId === req.user!.id) });
  });

  app.post('/api/pro/voices', authMiddleware, (req: AuthedReq, res: Response) => {
    const name = String(req.body?.name || '').trim();
    if (name.length < 2) {
      res.status(400).json({ error: 'Vui lòng nhập tên giọng mẫu.' });
      return;
    }
    const store = loadStore();
    const persona: VoicePersona = {
      id: crypto.randomUUID(),
      userId: req.user!.id,
      name,
      language: ['vi', 'en', 'ko', 'ja'].includes(req.body?.language) ? req.body.language : 'vi',
      baseVoice: ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'].includes(req.body?.baseVoice) ? req.body.baseVoice : 'Kore',
      styleInstruction: String(req.body?.styleInstruction || 'Đọc rõ ràng, tự nhiên'),
      sampleAudioPath: req.body?.sampleAudioPath ? String(req.body.sampleAudioPath) : undefined,
      createdAt: new Date().toISOString(),
    };
    store.voicePersonas.unshift(persona);
    saveStore(store);
    res.json({ persona });
  });

  app.delete('/api/pro/voices/:id', authMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    store.voicePersonas = store.voicePersonas.filter((v) => !(v.id === req.params.id && v.userId === req.user!.id));
    saveStore(store);
    res.json({ ok: true });
  });

  app.post('/api/pro/audio/denoise', authMiddleware, async (req: AuthedReq, res: Response) => {
    const audioPath = String(req.body?.audioPath || '').trim();
    if (!audioPath.startsWith('/studio-uploads/audio/')) {
      res.status(400).json({ error: 'Vui lòng chọn tệp âm thanh hợp lệ.' });
      return;
    }
    const resolved = path.resolve(uploadRoot, audioPath.replace(/^\/studio-uploads\//, ''));
    if (!resolved.startsWith(uploadRoot + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Không tìm thấy tệp âm thanh.' });
      return;
    }
    const outName = `clean_${crypto.randomBytes(8).toString('hex')}.wav`;
    const outPath = path.join(uploadRoot, 'audio', outName);
    try {
      await execFileAsync('ffmpeg', ['-y', '-i', resolved, '-af', 'highpass=f=85,lowpass=f=11000,afftdn', outPath]);
      const store = loadStore();
      const asset: MediaAsset = {
        id: crypto.randomUUID(),
        userId: req.user!.id,
        assetType: 'voice',
        originalName: `[Lọc ồn] ${path.basename(audioPath)}`,
        filePath: `/studio-uploads/audio/${outName}`,
        tags: ['denoised'],
        byteSize: fs.statSync(outPath).size,
        createdAt: new Date().toISOString(),
      };
      store.assets.unshift(asset);
      saveStore(store);
      res.json({ asset });
    } catch (err) {
      res.status(500).json({ error: `Lọc ồn thất bại: ${(err as Error).message}` });
    }
  });

  app.post('/api/pro/audio/render-av', authMiddleware, (req: AuthedReq, res: Response) => {
    const audioPath = String(req.body?.audioPath || '').trim();
    if (!audioPath.startsWith('/studio-uploads/audio/')) {
      res.status(400).json({ error: 'Vui lòng chọn file âm thanh / giọng đọc.' });
      return;
    }
    const mode = req.body?.mode === 'lipsync' ? 'lipsync' : 'podcast';
    const title = String(req.body?.title || (mode === 'lipsync' ? 'Ảnh biết nói AI' : 'Podcast Video'));
    const store = loadStore();
    const job: RenderJob = {
      id: crypto.randomUUID(),
      userId: req.user!.id,
      projectId: crypto.randomUUID(),
      kind: mode,
      title,
      status: 'pending',
      progress: 0,
      currentStep: 'Đang chờ tạo video sóng âm / Talking Avatar...',
      retries: 0,
      payload: {
        audioPath,
        imagePath: req.body?.imagePath ? String(req.body.imagePath) : undefined,
        aspectRatio: req.body?.aspectRatio || '9:16',
        durationSeconds: Number(req.body?.durationSeconds || 12),
        subtitlesSrt: String(req.body?.subtitlesSrt || ''),
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    store.jobs.unshift(job);
    saveStore(store);
    queueCoordinator.processNextAvailable(loadStore, saveStore, executeRenderJob).catch(() => {});
    res.json({ job });
  });

  app.post('/api/pro/audio/translate-dub', authMiddleware, async (req: AuthedReq, res: Response) => {
    const sourceText = String(req.body?.sourceText || '').trim();
    const targetLang = ['vi', 'en', 'ko', 'ja'].includes(req.body?.targetLang) ? req.body.targetLang : 'vi';
    const targetDurationSec = Math.max(3, Math.min(90, Number(req.body?.targetDurationSec || 12)));
    if (sourceText.length < 3) {
      res.status(400).json({ error: 'Vui lòng nhập lời thoại hoặc phụ đề cần dịch/lồng tiếng.' });
      return;
    }
    const store = loadStore();
    try {
      const translated = await aiTranslateAndSyncDialogue({
        sourceText,
        targetLang,
        targetDurationSec,
        rotateEnabled: store.systemDefaults.rotationEnabled,
      });
      let voiceAsset: MediaAsset | null = null;
      if (req.body?.generateVoice) {
        const tts = await aiGenerateTtsFile({
          text: translated.translatedText,
          voiceName: String(req.body?.voiceName || store.systemDefaults.defaultVoice),
          style: `Đọc lồng tiếng tự nhiên vừa khít ${targetDurationSec} giây`,
          uploadRoot,
          rotateEnabled: store.systemDefaults.rotationEnabled,
        });
        const s2 = loadStore();
        voiceAsset = {
          id: crypto.randomUUID(),
          userId: req.user!.id,
          assetType: 'voice',
          originalName: `[Dub ${targetLang.toUpperCase()}] ${translated.translatedText.slice(0, 22)}.wav`,
          filePath: tts.filePath,
          tags: ['dub', targetLang],
          byteSize: tts.byteSize,
          createdAt: new Date().toISOString(),
        };
        s2.assets.unshift(voiceAsset);
        saveStore(s2);
      }
      res.json({ ...translated, voiceAsset });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Novel-to-Video & Auto Channels
  app.get('/api/pro/novels', authMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    res.json({ novels: store.novels.filter((n) => n.userId === req.user!.id) });
  });

  app.post('/api/pro/novels/parse', authMiddleware, (req: AuthedReq, res: Response) => {
    const title = String(req.body?.title || 'Bộ truyện mới').trim();
    const rawText = String(req.body?.rawText || '').trim();
    if (rawText.length < 20) {
      res.status(400).json({ error: 'Vui lòng dán nội dung truyện tối thiểu 20 ký tự để tách chương.' });
      return;
    }

    const parts = rawText
      .split(/\n(?=(?:Chương|Chapter|Tập)\s+\d+)/i)
      .map((p) => p.trim())
      .filter(Boolean);
    const chunks = parts.length > 1 ? parts : rawText.split(/\n{2,}/).filter((p) => p.trim().length > 10);
    const chapters = (chunks.length ? chunks : [rawText]).slice(0, 20).map((chunk, idx) => {
      const firstLine = chunk.split('\n')[0].trim();
      return {
        index: idx + 1,
        heading: firstLine.slice(0, 60) || `Tập ${idx + 1}`,
        summary: chunk.replace(/\s+/g, ' ').slice(0, 140),
        excerpt: chunk.slice(0, 800),
      };
    });

    // Extract proper-noun candidates using Unicode-safe whitespace/punctuation boundaries
    const rawNames = Array.from(
      rawText.matchAll(/(?:^|[\s,.;:!?("'“])([A-ZÀ-Ỹ][\p{L}]{1,}(?:[ ]+[A-ZÀ-Ỹ][\p{L}]{1,}){1,2})(?=$|[\s,.;:!?)"'”])/gu)
    ).map((m) => m[1].trim());
    const ignoredHeadings = new Set(['Chương', 'Chapter', 'Tập', 'Phần']);
    const charMatches = Array.from(
      new Set(rawNames.filter((n) => !ignoredHeadings.has(n.split(/\s+/)[0])))
    ).slice(0, 8);
    const store = loadStore();
    const novel: NovelDraft = {
      id: crypto.randomUUID(),
      userId: req.user!.id,
      title,
      rawText,
      chapters,
      extractedCharacters: charMatches,
      createdAt: new Date().toISOString(),
    };
    store.novels.unshift(novel);
    saveStore(store);
    res.json({ novel });
  });

  app.post('/api/pro/novels/:id/enqueue-chapter', authMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    const novel = store.novels.find((n) => n.id === req.params.id && n.userId === req.user!.id);
    const chapterIndex = Number(req.body?.chapterIndex || 1);
    const chapter = novel?.chapters.find((c) => c.index === chapterIndex);
    if (!novel || !chapter) {
      res.status(404).json({ error: 'Không tìm thấy chương truyện.' });
      return;
    }

    const sentences = chapter.excerpt.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean).slice(0, 6);
    const storyId = crypto.randomUUID();
    const story: StoryProject = {
      id: storyId,
      userId: req.user!.id,
      title: `${novel.title} · ${chapter.heading}`,
      premise: chapter.summary,
      stylePreset: String(req.body?.stylePreset || 'Hoạt hình 3D'),
      aspectRatio: store.systemDefaults.defaultAspectRatio,
      resolution: '720p',
      language: 'vi',
      voiceName: store.systemDefaults.defaultVoice,
      sceneCount: Math.max(1, sentences.length),
      sceneDurationSeconds: 6,
      frameContinuity: true,
      scenes: (sentences.length ? sentences : [chapter.summary]).map((line, idx) => ({
        id: crypto.randomUUID(),
        sceneNumber: idx + 1,
        durationSeconds: 6,
        visualDescription: line,
        dialogue: line,
        imagePrompt: line,
        motionPrompt: 'Cinematic pan',
        status: 'ready',
      })),
      status: 'queued',
      updatedAt: new Date().toISOString(),
    };
    chapter.enqueued = true;
    store.stories.unshift(story);
    const job: RenderJob = {
      id: crypto.randomUUID(),
      userId: req.user!.id,
      projectId: storyId,
      kind: 'novel',
      title: story.title,
      status: 'pending',
      progress: 0,
      currentStep: 'Đang chờ dựng tập truyện...',
      retries: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    store.jobs.unshift(job);
    saveStore(store);
    queueCoordinator.processNextAvailable(loadStore, saveStore, executeRenderJob).catch(() => {});
    res.json({ novel, story, job });
  });

  app.get('/api/pro/channels', authMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    res.json({ channels: store.channels.filter((c) => c.userId === req.user!.id) });
  });

  app.post('/api/pro/channels', authMiddleware, (req: AuthedReq, res: Response) => {
    const name = String(req.body?.name || '').trim();
    const topic = String(req.body?.topic || '').trim();
    if (name.length < 2 || topic.length < 3) {
      res.status(400).json({ error: 'Vui lòng nhập tên kênh và chủ đề.' });
      return;
    }
    const store = loadStore();
    const ch: AutoChannel = {
      id: crypto.randomUUID(),
      userId: req.user!.id,
      name,
      topic,
      platform: ['youtube', 'tiktok', 'facebook'].includes(req.body?.platform) ? req.body.platform : 'tiktok',
      scheduleTime: String(req.body?.scheduleTime || '19:30'),
      language: req.body?.language === 'en' ? 'en' : 'vi',
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    store.channels.unshift(ch);
    saveStore(store);
    res.json({ channel: ch });
  });

  app.patch('/api/pro/channels/:id', authMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    const ch = store.channels.find((c) => c.id === req.params.id && c.userId === req.user!.id);
    if (!ch) {
      res.status(404).json({ error: 'Không tìm thấy kênh.' });
      return;
    }
    if (req.body?.status === 'active' || req.body?.status === 'paused') ch.status = req.body.status;
    if (typeof req.body?.scheduleTime === 'string') ch.scheduleTime = req.body.scheduleTime;
    saveStore(store);
    res.json({ channel: ch });
  });

  app.delete('/api/pro/channels/:id', authMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    store.channels = store.channels.filter((c) => !(c.id === req.params.id && c.userId === req.user!.id));
    saveStore(store);
    res.json({ ok: true });
  });

  app.post('/api/pro/channels/:id/metadata', authMiddleware, async (req: AuthedReq, res: Response) => {
    const store = loadStore();
    const ch = store.channels.find((c) => c.id === req.params.id && c.userId === req.user!.id);
    if (!ch) {
      res.status(404).json({ error: 'Không tìm thấy kênh.' });
      return;
    }
    try {
      const meta = await aiGenerateChannelMetadata({
        channelName: ch.name,
        topic: ch.topic,
        platform: ch.platform,
        language: ch.language,
        rotateEnabled: store.systemDefaults.rotationEnabled,
      });
      const s2 = loadStore();
      const target = s2.channels.find((c) => c.id === ch.id);
      if (target) {
        target.lastMetadata = { ...meta, generatedAt: new Date().toISOString() };
        saveStore(s2);
      }
      res.json({ channel: target });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Node Workflow Execute
  app.post('/api/pro/workflow/execute', authMiddleware, (req: AuthedReq, res: Response) => {
    const title = String(req.body?.title || 'Workflow Video').trim();
    const prompt = String(req.body?.prompt || title).trim();
    const nodes = Array.isArray(req.body?.nodes) ? req.body.nodes : [];
    const store = loadStore();
    const storyId = crypto.randomUUID();
    const story: StoryProject = {
      id: storyId,
      userId: req.user!.id,
      title,
      premise: prompt,
      stylePreset: String(req.body?.stylePreset || 'Điện ảnh'),
      aspectRatio: ['16:9', '9:16', '1:1'].includes(req.body?.aspectRatio) ? req.body.aspectRatio : store.systemDefaults.defaultAspectRatio,
      resolution: req.body?.resolution === '1080p' ? '1080p' : '720p',
      language: 'vi',
      voiceName: store.systemDefaults.defaultVoice,
      sceneCount: 2,
      sceneDurationSeconds: 5,
      frameContinuity: true,
      scenes: [
        {
          id: crypto.randomUUID(),
          sceneNumber: 1,
          durationSeconds: 5,
          visualDescription: prompt,
          dialogue: prompt,
          imagePrompt: prompt,
          motionPrompt: 'Node pipeline intro',
          status: 'ready',
        },
        {
          id: crypto.randomUUID(),
          sceneNumber: 2,
          durationSeconds: 5,
          visualDescription: `${title} · Bước xuất bản`,
          dialogue: `Hoàn tất quy trình ${nodes.filter((n: { enabled?: boolean }) => n.enabled).length} khối xử lý.`,
          imagePrompt: prompt,
          motionPrompt: 'Fade out',
          status: 'ready',
        },
      ],
      status: 'queued',
      updatedAt: new Date().toISOString(),
    };
    store.stories.unshift(story);
    const job: RenderJob = {
      id: crypto.randomUUID(),
      userId: req.user!.id,
      projectId: storyId,
      kind: 'workflow',
      title: `[Workflow] ${title}`,
      status: 'pending',
      progress: 0,
      currentStep: 'Đang chạy pipeline các khối đã bật...',
      retries: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    store.jobs.unshift(job);
    saveStore(store);
    queueCoordinator.processNextAvailable(loadStore, saveStore, executeRenderJob).catch(() => {});
    res.json({ job, story });
  });

  // Queue Jobs & Control
  app.get('/api/pro/jobs', authMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    res.json({
      jobs: store.jobs.filter((j) => j.userId === req.user!.id),
      queuePaused: queueCoordinator.isPaused(),
    });
  });

  app.post('/api/pro/jobs/:id/action', authMiddleware, (req: AuthedReq, res: Response) => {
    const action = String(req.body?.action || '');
    const store = loadStore();
    if (action === 'pause_queue') {
      queueCoordinator.setPaused(true);
      res.json({ ok: true, queuePaused: true });
      return;
    }
    if (action === 'resume_queue') {
      queueCoordinator.setPaused(false);
      queueCoordinator.processNextAvailable(loadStore, saveStore, executeRenderJob).catch(() => {});
      res.json({ ok: true, queuePaused: false });
      return;
    }

    const job = store.jobs.find((j) => j.id === req.params.id && j.userId === req.user!.id);
    if (!job) {
      res.status(404).json({ error: 'Không tìm thấy tác vụ.' });
      return;
    }
    if (action === 'cancel') {
      job.status = 'cancelled';
      job.currentStep = 'Đã hủy bởi người dùng';
    } else if (action === 'retry') {
      job.status = 'pending';
      job.progress = 0;
      job.retries = 0;
      job.error = undefined;
      job.currentStep = 'Đang thử lại...';
      queueCoordinator.setPaused(false);
      setTimeout(() => queueCoordinator.processNextAvailable(loadStore, saveStore, executeRenderJob).catch(() => {}), 50);
    }
    job.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json({ job, queuePaused: queueCoordinator.isPaused() });
  });

  // Media Library Tag & Delete
  app.patch('/api/pro/assets/:id', authMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    const asset = store.assets.find((a) => a.id === req.params.id && a.userId === req.user!.id);
    if (!asset) {
      res.status(404).json({ error: 'Không tìm thấy tài nguyên.' });
      return;
    }
    if (Array.isArray(req.body?.tags)) {
      asset.tags = req.body.tags.map((t: unknown) => String(t).trim()).filter(Boolean).slice(0, 8);
    }
    saveStore(store);
    res.json({ asset });
  });

  app.delete('/api/pro/assets/:id', authMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    const idx = store.assets.findIndex((a) => a.id === req.params.id && a.userId === req.user!.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy tài nguyên.' });
      return;
    }
    const [removed] = store.assets.splice(idx, 1);
    if (removed.filePath.startsWith('/studio-uploads/')) {
      const target = path.resolve(uploadRoot, removed.filePath.replace(/^\/studio-uploads\//, ''));
      if (target.startsWith(uploadRoot + path.sep) && fs.existsSync(target)) {
        try { fs.unlinkSync(target); } catch {}
      }
    }
    saveStore(store);
    res.json({ ok: true });
  });

  // Admin: Manage Member Plan / Lock / Credits
  app.patch('/api/studio/admin/users/:id', authMiddleware, adminMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    const target = store.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Không tìm thấy thành viên.' });
      return;
    }
    if (['free', 'pro', 'agency'].includes(req.body?.plan)) target.plan = req.body.plan;
    if (typeof req.body?.renderCredits === 'number') target.renderCredits = Math.max(0, req.body.renderCredits);
    if (typeof req.body?.locked === 'boolean' && target.role !== 'admin') target.locked = req.body.locked;
    if (typeof req.body?.vipExpiresAt === 'string') target.vipExpiresAt = req.body.vipExpiresAt;
    saveStore(store);
    res.json({
      user: {
        id: target.id,
        fullName: target.fullName,
        email: target.email,
        role: target.role,
        plan: target.plan,
        renderCredits: target.renderCredits,
        vipExpiresAt: target.vipExpiresAt,
        locked: target.locked,
      },
    });
  });

  app.get('/api/pro/srt-preview', authMiddleware, (req: AuthedReq, res: Response) => {
    const store = loadStore();
    const st = store.stories.find((s) => s.id === req.query.storyId && s.userId === req.user!.id);
    if (!st) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    res.json({ srt: buildSrtFromScenes(st.scenes) });
  });
}
