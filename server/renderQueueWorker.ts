import { execFile } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import type { RenderJob, StoryProject, StudioStore } from './types.ts';

const execFileAsync = promisify(execFile);

export function getResolutionDimensions(ratio: string, resolution: string = '720p'): [number, number] {
  const is1080 = resolution === '1080p';
  if (ratio === '9:16') return is1080 ? [1080, 1920] : [720, 1280];
  if (ratio === '1:1') return is1080 ? [1080, 1080] : [720, 720];
  return is1080 ? [1920, 1080] : [1280, 720];
}

export function buildSrtFromScenes(scenes: StoryProject['scenes']): string {
  const fmt = (sec: number) => {
    const s = Math.max(0, sec);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = Math.floor(s % 60);
    const ms = Math.round((s - Math.floor(s)) * 1000);
    const pad = (n: number, l = 2) => String(n).padStart(l, '0');
    return `${pad(h)}:${pad(m)}:${pad(r)},${pad(ms, 3)}`;
  };
  let cursor = 0;
  return scenes
    .map((sc, i) => {
      const start = cursor;
      const end = cursor + Math.max(2, sc.durationSeconds || 5);
      cursor = end;
      const cleanLine = (sc.dialogue || sc.visualDescription || `Cảnh ${i + 1}`).replace(/\n/g, ' ').trim();
      return `${i + 1}\n${fmt(start)} --> ${fmt(end)}\n${cleanLine}`;
    })
    .join('\n\n');
}

export async function renderMultiSceneStoryMp4(params: {
  story: StoryProject;
  uploadRoot: string;
  srtToAssFn: (srt: string, w: number, h: number, fontSize: number, posPct: number) => string;
  onProgress?: (pct: number, step: string) => void;
}): Promise<{ outputMp4Path: string; totalDuration: number; byteSize: number }> {
  const { story, uploadRoot, srtToAssFn, onProgress } = params;
  const [width, height] = getResolutionDimensions(story.aspectRatio, story.resolution);
  const renderDir = path.join(uploadRoot, 'renders');
  fs.mkdirSync(renderDir, { recursive: true });

  const jobId = crypto.randomBytes(8).toString('hex');
  const outputFile = path.join(renderDir, `story_${jobId}.mp4`);
  const tempFiles: string[] = [];

  try {
    onProgress?.(20, 'Chuẩn bị tài nguyên từng phân cảnh...');
    const scenes = story.scenes.length > 0 ? story.scenes : [
      {
        id: 'fallback',
        sceneNumber: 1,
        durationSeconds: story.sceneDurationSeconds || 6,
        visualDescription: story.title,
        dialogue: story.premise || story.title,
        imagePrompt: '',
        motionPrompt: '',
        status: 'ready' as const,
      },
    ];

    const args: string[] = ['-y'];
    const filterParts: string[] = [];
    const concatLabels: string[] = [];
    let nextInputIdx = 0;
    let totalDuration = 0;

    for (let i = 0; i < scenes.length; i++) {
      const sc = scenes[i];
      const dur = Math.max(2, Math.min(20, sc.durationSeconds || story.sceneDurationSeconds || 5));
      totalDuration += dur;

      let resolvedMedia: string | null = null;
      let isVideoClip = false;

      if (sc.videoClipPath && sc.videoClipPath.startsWith('/studio-uploads/')) {
        const p = path.resolve(uploadRoot, sc.videoClipPath.replace(/^\/studio-uploads\//, ''));
        if (p.startsWith(uploadRoot + path.sep) && fs.existsSync(p)) {
          resolvedMedia = p;
          isVideoClip = true;
        }
      } else if (sc.imagePath && sc.imagePath.startsWith('/studio-uploads/')) {
        const p = path.resolve(uploadRoot, sc.imagePath.replace(/^\/studio-uploads\//, ''));
        if (p.startsWith(uploadRoot + path.sep) && fs.existsSync(p)) {
          resolvedMedia = p;
        }
      }

      const inIdx = nextInputIdx++;
      const lbl = `[sc${i}]`;
      if (resolvedMedia && isVideoClip) {
        args.push('-stream_loop', '-1', '-t', String(dur), '-i', resolvedMedia);
        filterParts.push(
          `[${inIdx}:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=#0B0F17,setsar=1,fps=30,format=yuv420p${lbl}`
        );
      } else if (resolvedMedia) {
        args.push('-loop', '1', '-t', String(dur), '-i', resolvedMedia);
        filterParts.push(
          `[${inIdx}:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=#0B0F17,setsar=1,fps=30,format=yuv420p${lbl}`
        );
      } else {
        // Clean storyboard slate card with scene number & title when scene image not generated yet
        const bgColors = ['0x0F172A', '0x1E1B4B', '0x0F292E', '0x2A1810'];
        const bg = bgColors[i % bgColors.length];
        args.push('-f', 'lavfi', '-i', `color=c=${bg}:s=${width}x${height}:d=${dur}:r=30`);
        const capFile = path.join(renderDir, `sc_${jobId}_${i}.txt`);
        const capText = `Cảnh ${sc.sceneNumber}: ${(sc.dialogue || sc.visualDescription || story.title).slice(0, 70)}`;
        fs.writeFileSync(capFile, capText, 'utf-8');
        tempFiles.push(capFile);
        const safeCap = capFile.replace(/\\/g, '/').replace(/:/g, '\\:');
        filterParts.push(
          `[${inIdx}:v]drawtext=textfile='${safeCap}':fontcolor=white:fontsize=${Math.round(width * 0.036)}:x=(w-text_w)/2:y=(h-text_h)/2,format=yuv420p${lbl}`
        );
      }
      concatLabels.push(lbl);
    }

    onProgress?.(55, `Đang ghép ${scenes.length} phân cảnh (${totalDuration}s)...`);
    if (concatLabels.length === 1) {
      filterParts.push(`${concatLabels[0]}copy[basev]`);
    } else {
      filterParts.push(`${concatLabels.join('')}concat=n=${concatLabels.length}:v=1:a=0[basev]`);
    }

    let videoLabel = '[basev]';
    const srt = buildSrtFromScenes(scenes);
    if (srt.trim()) {
      const assPath = path.join(renderDir, `story_${jobId}.ass`);
      fs.writeFileSync(assPath, srtToAssFn(srt, width, height, 42, 82), 'utf-8');
      tempFiles.push(assPath);
      const safeAss = assPath.replace(/\\/g, '/').replace(/:/g, '\\:');
      filterParts.push(`${videoLabel}ass='${safeAss}'[subv]`);
      videoLabel = '[subv]';
    }

    let audioMap = '';
    if (story.musicPath && story.musicPath.startsWith('/studio-uploads/')) {
      const resolvedMusic = path.resolve(uploadRoot, story.musicPath.replace(/^\/studio-uploads\//, ''));
      if (resolvedMusic.startsWith(uploadRoot + path.sep) && fs.existsSync(resolvedMusic)) {
        const aIdx = nextInputIdx++;
        args.push('-stream_loop', '-1', '-i', resolvedMusic);
        filterParts.push(`[${aIdx}:a]volume=0.45[aout]`);
        audioMap = '[aout]';
      }
    }

    args.push('-filter_complex', filterParts.join(';'));
    args.push('-map', videoLabel);
    if (audioMap) {
      args.push('-map', audioMap, '-c:a', 'aac', '-b:a', '128k');
    }
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-t', String(totalDuration), '-movflags', '+faststart', outputFile);

    onProgress?.(78, 'Đang mã hóa video MP4 bằng FFmpeg...');
    await execFileAsync('ffmpeg', args);

    return {
      outputMp4Path: `/studio-uploads/renders/${path.basename(outputFile)}`,
      totalDuration,
      byteSize: fs.statSync(outputFile).size,
    };
  } finally {
    for (const tmp of tempFiles) {
      if (fs.existsSync(tmp)) {
        try { fs.unlinkSync(tmp); } catch {}
      }
    }
  }
}

export async function renderWaveformOrAvatarMp4(params: {
  audioPath: string;
  imagePath?: string;
  title: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  durationSeconds: number;
  mode: 'podcast' | 'lipsync';
  subtitlesSrt?: string;
  uploadRoot: string;
  srtToAssFn: (srt: string, w: number, h: number, fontSize: number, posPct: number) => string;
}): Promise<{ outputMp4Path: string; byteSize: number }> {
  const [width, height] = getResolutionDimensions(params.aspectRatio, '720p');
  const renderDir = path.join(params.uploadRoot, 'renders');
  fs.mkdirSync(renderDir, { recursive: true });
  const jobId = crypto.randomBytes(8).toString('hex');
  const outputFile = path.join(renderDir, `${params.mode}_${jobId}.mp4`);
  const tempFiles: string[] = [];

  try {
    const resolvedAudio = path.resolve(params.uploadRoot, params.audioPath.replace(/^\/studio-uploads\//, ''));
    if (!resolvedAudio.startsWith(params.uploadRoot + path.sep) || !fs.existsSync(resolvedAudio)) {
      throw new Error('Không tìm thấy tệp âm thanh nguồn.');
    }

    const dur = Math.max(3, Math.min(180, params.durationSeconds || 10));
    const args: string[] = ['-y'];
    const filterParts: string[] = [];

    let hasBgImage = false;
    if (params.imagePath && params.imagePath.startsWith('/studio-uploads/')) {
      const resolvedImg = path.resolve(params.uploadRoot, params.imagePath.replace(/^\/studio-uploads\//, ''));
      if (resolvedImg.startsWith(params.uploadRoot + path.sep) && fs.existsSync(resolvedImg)) {
        args.push('-loop', '1', '-t', String(dur), '-i', resolvedImg);
        args.push('-i', resolvedAudio);
        hasBgImage = true;
      }
    }

    if (!hasBgImage) {
      args.push('-f', 'lavfi', '-i', `color=c=0x0B0F17:s=${width}x${height}:d=${dur}:r=30`);
      args.push('-i', resolvedAudio);
    }

    const waveH = Math.round(height * 0.22);
    filterParts.push(
      `[0:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=#0B0F17,setsar=1,fps=30,format=yuv420p[bgv]`
    );
    filterParts.push(
      `[1:a]showwaves=s=${width}x${waveH}:mode=cline:colors=#38BDF8|#818CF8:rate=30[waves]`
    );
    filterParts.push(`[bgv][waves]overlay=0:${height - waveH - 28}[withwave]`);

    let finalVideoLabel = '[withwave]';
    if (params.subtitlesSrt && params.subtitlesSrt.trim()) {
      const assPath = path.join(renderDir, `av_${jobId}.ass`);
      fs.writeFileSync(assPath, params.srtToAssFn(params.subtitlesSrt, width, height, 40, 76), 'utf-8');
      tempFiles.push(assPath);
      const safeAss = assPath.replace(/\\/g, '/').replace(/:/g, '\\:');
      filterParts.push(`${finalVideoLabel}ass='${safeAss}'[subv]`);
      finalVideoLabel = '[subv]';
    }

    args.push('-filter_complex', filterParts.join(';'));
    args.push('-map', finalVideoLabel, '-map', '1:a');
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-t', String(dur), '-movflags', '+faststart', outputFile);

    await execFileAsync('ffmpeg', args);
    return {
      outputMp4Path: `/studio-uploads/renders/${path.basename(outputFile)}`,
      byteSize: fs.statSync(outputFile).size,
    };
  } finally {
    for (const tmp of tempFiles) {
      if (fs.existsSync(tmp)) {
        try { fs.unlinkSync(tmp); } catch {}
      }
    }
  }
}

export class RenderQueueCoordinator {
  private runningIds = new Set<string>();
  private paused = false;

  isPaused(): boolean {
    return this.paused;
  }

  setPaused(val: boolean): void {
    this.paused = val;
  }

  async processNextAvailable(
    loadStore: () => StudioStore,
    saveStore: (s: StudioStore) => void,
    executeJob: (job: RenderJob, store: StudioStore) => Promise<void>
  ): Promise<void> {
    if (this.paused) return;
    const store = loadStore();
    const limit = store.systemDefaults.processingMode === 'parallel'
      ? Math.max(1, Math.min(4, store.systemDefaults.maxConcurrency || 2))
      : 1;

    if (this.runningIds.size >= limit) return;

    const pending = store.jobs.filter((j) => j.status === 'pending' && !this.runningIds.has(j.id));
    for (const job of pending) {
      if (this.runningIds.size >= limit) break;
      this.runningIds.add(job.id);
      this.runOne(job.id, loadStore, saveStore, executeJob);
    }
  }

  private async runOne(
    jobId: string,
    loadStore: () => StudioStore,
    saveStore: (s: StudioStore) => void,
    executeJob: (job: RenderJob, store: StudioStore) => Promise<void>
  ): Promise<void> {
    try {
      const store = loadStore();
      const job = store.jobs.find((j) => j.id === jobId);
      if (!job || job.status !== 'pending') return;

      job.status = 'processing';
      job.progress = 10;
      job.currentStep = 'Đang khởi chạy tác vụ...';
      job.updatedAt = new Date().toISOString();
      saveStore(store);

      await executeJob(job, store);
    } catch (err) {
      const s2 = loadStore();
      const j2 = s2.jobs.find((j) => j.id === jobId);
      if (j2 && j2.status !== 'cancelled') {
        if (j2.retries < 2) {
          j2.retries += 1;
          j2.status = 'pending';
          j2.currentStep = `Thử lại lần ${j2.retries}/2...`;
          j2.error = (err as Error).message;
        } else {
          j2.status = 'failed';
          j2.error = (err as Error).message;
          j2.currentStep = 'Thất bại';
        }
        j2.updatedAt = new Date().toISOString();
        saveStore(s2);
      }
    } finally {
      this.runningIds.delete(jobId);
      setTimeout(() => {
        this.processNextAvailable(loadStore, saveStore, executeJob).catch(() => {});
      }, 250);
    }
  }
}

export const queueCoordinator = new RenderQueueCoordinator();
