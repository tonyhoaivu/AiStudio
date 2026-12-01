import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Upload,
  Wand2,
  Download,
  Volume2,
  VolumeX,
  Film,
  Image as ImageIcon,
  Music,
  Mic,
  Type as TypeIcon,
  Captions,
  Bot,
  Sliders,
  Plus,
  X,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Save,
  Share2,
} from 'lucide-react';
import type {
  InspectorTab,
  LeftBinTab,
  MediaAsset,
  MediaCategory,
  TimelineClip,
  VideoProject,
} from '../types/studio';
import {
  buildPremiereXml,
  drawTwoTierSubtitle,
  formatSecShort,
  parseSrt,
  triggerFileDownload,
} from '../utils/srt';
import { QuickEditModal } from './QuickEditModal';
import { SubtitleTableModal } from './SubtitleTableModal';

interface StudioWorkspaceProps {
  draft: VideoProject;
  setDraft: React.Dispatch<React.SetStateAction<VideoProject>>;
  assets: MediaAsset[];
  setAssets: React.Dispatch<React.SetStateAction<MediaAsset[]>>;
  apiFetch: (url: string, options?: RequestInit) => Promise<any>;
  onSaveProject: () => Promise<VideoProject | null>;
  onRenderMp4: () => Promise<void>;
  saving: boolean;
  rendering: boolean;
  notice: { text: string; isError: boolean } | null;
  setNotice: React.Dispatch<React.SetStateAction<{ text: string; isError: boolean } | null>>;
}

function getCanvasDims(ratio: string): { w: number; h: number; label: string } {
  if (ratio === '9:16') return { w: 720, h: 1280, label: '1080 × 1920' };
  if (ratio === '1:1') return { w: 720, h: 720, label: '1080 × 1080' };
  return { w: 1280, h: 720, label: '1920 × 1080' };
}

function getThemeGradient(theme: string): [string, string] {
  if (theme === 'emerald_studio') return ['#052e23', '#0f4c3a'];
  if (theme === 'amber_cinema') return ['#2c1808', '#522c0c'];
  if (theme === 'crimson_stage') return ['#2b0a14', '#4f1426'];
  return ['#0b1324', '#162544'];
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không thể đọc tệp đã chọn.'));
    reader.readAsDataURL(file);
  });
}

export function StudioWorkspace({
  draft,
  setDraft,
  assets,
  setAssets,
  apiFetch,
  onSaveProject,
  onRenderMp4,
  saving,
  rendering,
  notice,
  setNotice,
}: StudioWorkspaceProps) {
  const [leftBin, setLeftBin] = useState<LeftBinTab>('media');
  const [mediaCat, setMediaCat] = useState<MediaCategory>('all');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('subtitles');

  const [showQuickEdit, setShowQuickEdit] = useState(false);
  const [showSubTable, setShowSubTable] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [muteA1, setMuteA1] = useState(false);
  const [muteA2, setMuteA2] = useState(false);

  // TTS & AI state
  const [ttsText, setTtsText] = useState('');
  const [ttsVoice, setTtsVoice] = useState('Kore');
  const [ttsStyle, setTtsStyle] = useState('Đọc tiếng Việt rõ ràng, truyền cảm, tự nhiên');
  const [aiBusy, setAiBusy] = useState(false);

  // Agent AI state
  const [agentPrompt, setAgentPrompt] = useState('');
  const [agentHistory, setAgentHistory] = useState<{ role: 'user' | 'agent'; text: string }[]>([]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const imgCacheRef = useRef<Record<string, HTMLImageElement>>({});
  const vidCacheRef = useRef<Record<string, HTMLVideoElement>>({});
  const rulerRef = useRef<HTMLDivElement | null>(null);

  const normalizedClips: TimelineClip[] = useMemo(() => {
    if (draft.clips && draft.clips.length > 0) return draft.clips;
    return (draft.images || []).map((imgPath) => ({
      path: imgPath,
      type: 'image',
      label: imgPath.split('/').pop(),
    }));
  }, [draft.clips, draft.images]);

  const parsedCues = useMemo(() => parseSrt(draft.subtitlesSrt), [draft.subtitlesSrt]);
  const audioAssets = useMemo(() => assets.filter((a) => a.assetType === 'audio'), [assets]);
  const voiceAssets = useMemo(() => assets.filter((a) => a.assetType === 'voice'), [assets]);

  const filteredBinAssets = useMemo(() => {
    return assets.filter((a) => {
      if (mediaCat === 'video') return a.assetType === 'video';
      if (mediaCat === 'image') return a.assetType === 'image';
      if (mediaCat === 'audio') return a.assetType === 'audio' || a.assetType === 'voice';
      return true;
    });
  }, [assets, mediaCat]);

  // Preload visual clips into image/video caches
  useEffect(() => {
    for (const clip of normalizedClips) {
      if (clip.type === 'video') {
        if (!vidCacheRef.current[clip.path]) {
          const v = document.createElement('video');
          v.src = clip.path;
          v.muted = true;
          v.playsInline = true;
          v.preload = 'auto';
          vidCacheRef.current[clip.path] = v;
        }
      } else if (!imgCacheRef.current[clip.path]) {
        const img = new Image();
        img.src = clip.path;
        imgCacheRef.current[clip.path] = img;
      }
    }
  }, [normalizedClips]);

  // Render current frame on Program Monitor Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dims = getCanvasDims(draft.aspectRatio);
    if (canvas.width !== dims.w || canvas.height !== dims.h) {
      canvas.width = dims.w;
      canvas.height = dims.h;
    }

    const duration = Math.max(3, draft.durationSeconds);
    const [c1, c2] = getThemeGradient(draft.templateTheme);
    const grad = ctx.createLinearGradient(0, 0, dims.w, dims.h);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, dims.w, dims.h);

    ctx.save();
    if (draft.colorFilter === 'warm_cinema') {
      ctx.filter = 'contrast(1.08) saturate(1.2) sepia(0.14)';
    } else if (draft.colorFilter === 'high_contrast') {
      ctx.filter = 'contrast(1.25) saturate(1.1)';
    } else if (draft.colorFilter === 'cool_tone') {
      ctx.filter = 'contrast(1.05) saturate(0.9) hue-rotate(-8deg)';
    }

    if (draft.mode === 'image_slideshow' && normalizedClips.length > 0) {
      const perClip = duration / normalizedClips.length;
      const idx = Math.min(normalizedClips.length - 1, Math.floor(currentTime / perClip));
      const clip = normalizedClips[idx];
      const clipLocalTime = Math.max(0, currentTime - idx * perClip);

      if (clip.type === 'video') {
        const vidObj = vidCacheRef.current[clip.path];
        if (vidObj && vidObj.readyState >= 2 && vidObj.videoWidth > 0) {
          const targetT = vidObj.duration ? clipLocalTime % vidObj.duration : clipLocalTime;
          if (Math.abs(vidObj.currentTime - targetT) > 0.25) {
            vidObj.currentTime = targetT;
          }
          const scale = Math.max(dims.w / vidObj.videoWidth, dims.h / vidObj.videoHeight);
          const dw = vidObj.videoWidth * scale;
          const dh = vidObj.videoHeight * scale;
          ctx.drawImage(vidObj, (dims.w - dw) / 2, (dims.h - dh) / 2, dw, dh);
        }
      } else {
        const imgObj = imgCacheRef.current[clip.path];
        if (imgObj && imgObj.complete && imgObj.naturalWidth > 0) {
          const scale = Math.max(dims.w / imgObj.naturalWidth, dims.h / imgObj.naturalHeight);
          const dw = imgObj.naturalWidth * scale;
          const dh = imgObj.naturalHeight * scale;
          ctx.drawImage(imgObj, (dims.w - dw) / 2, (dims.h - dh) / 2, dw, dh);
        }
      }
      ctx.filter = 'none';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.fillRect(0, 0, dims.w, dims.h);
    }
    ctx.restore();

    // Motion headline & body text
    if (draft.headlineText.trim() || draft.bodyText.trim()) {
      let alpha = 1;
      let offsetY = 0;
      if (draft.motionStyle === 'fade') {
        alpha = Math.min(1, currentTime / 1.1);
      } else if (draft.motionStyle === 'slide_up') {
        offsetY = Math.max(0, 1 - currentTime / 1.1) * 55;
        alpha = Math.min(1, currentTime / 0.8 + 0.15);
      } else if (draft.motionStyle === 'pulse') {
        offsetY = Math.sin(currentTime * 3.2) * 10;
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#F8FAFC';
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 10;
      ctx.font = `700 ${Math.round(dims.w * 0.048)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(draft.headlineText || '', dims.w / 2, dims.h * 0.36 + offsetY, dims.w * 0.86);

      ctx.fillStyle = '#E2E8F0';
      ctx.font = `500 ${Math.round(dims.w * 0.026)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(draft.bodyText || '', dims.w / 2, dims.h * 0.44 + offsetY, dims.w * 0.84);
      ctx.restore();
    }

    // 2-tier highlighted subtitles
    const activeCue = parsedCues.find((c) => currentTime >= c.start && currentTime <= c.end);
    if (activeCue) {
      drawTwoTierSubtitle(
        ctx,
        activeCue.text,
        dims.w,
        dims.h,
        draft.subtitleFontSize ?? 44,
        draft.subtitlePosPercent ?? 80
      );
    }
  }, [draft, currentTime, normalizedClips, parsedCues, assets]);

  // Playback loop + dual-track audio sync (A1 Music + A2 Voiceover)
  useEffect(() => {
    const mEl = musicAudioRef.current;
    const vEl = voiceAudioRef.current;

    if (!isPlaying) {
      if (mEl) mEl.pause();
      if (vEl) vEl.pause();
      return;
    }

    if (draft.audioPath && mEl) {
      if (mEl.getAttribute('data-src') !== draft.audioPath) {
        mEl.src = draft.audioPath;
        mEl.setAttribute('data-src', draft.audioPath);
      }
      mEl.volume = muteA1 ? 0 : Math.max(0, Math.min(1, draft.musicVolume));
      mEl.currentTime = currentTime;
      mEl.play().catch(() => {});
    }

    if (draft.voicePath && vEl) {
      if (vEl.getAttribute('data-src') !== draft.voicePath) {
        vEl.src = draft.voicePath;
        vEl.setAttribute('data-src', draft.voicePath);
      }
      vEl.volume = muteA2 ? 0 : Math.max(0, Math.min(1, draft.voiceVolume ?? 0.95));
      vEl.currentTime = currentTime;
      vEl.play().catch(() => {});
    }

    let rafId = 0;
    let lastTs = 0;
    const step = (ts: number) => {
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= draft.durationSeconds) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, draft.durationSeconds, draft.audioPath, draft.musicVolume, draft.voicePath, draft.voiceVolume, muteA1, muteA2]);

  async function handleVisualUpload(e: ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setNotice({ text: 'Đang tải video / hình ảnh lên...', isError: false });

    try {
      const addedClips: TimelineClip[] = [];
      for (const file of Array.from(files)) {
        const isVideo = file.type.startsWith('video/');
        const base64 = await fileToBase64(file);
        const data = await apiFetch('/api/studio/upload', {
          method: 'POST',
          body: JSON.stringify({
            assetType: isVideo ? 'video' : 'image',
            originalName: file.name,
            mimeType: file.type,
            base64,
          }),
        });
        setAssets((prev) => [data.asset, ...prev]);
        addedClips.push({
          path: data.asset.filePath,
          type: isVideo ? 'video' : 'image',
          label: data.asset.originalName,
        });
      }

      setDraft((prev) => {
        const nextClips = [...(prev.clips && prev.clips.length ? prev.clips : normalizedClips), ...addedClips];
        return {
          ...prev,
          mode: 'image_slideshow',
          clips: nextClips,
          images: nextClips.filter((c) => c.type === 'image').map((c) => c.path),
        };
      });
      setNotice({ text: `Đã thêm ${addedClips.length} tệp vào Kho Media & Track V1.`, isError: false });
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      e.target.value = '';
    }
  }

  async function handleAudioUpload(e: ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setNotice({ text: 'Đang tải âm thanh lên...', isError: false });
    try {
      let lastPath = '';
      for (const file of Array.from(files)) {
        const base64 = await fileToBase64(file);
        const data = await apiFetch('/api/studio/upload', {
          method: 'POST',
          body: JSON.stringify({
            assetType: 'audio',
            originalName: file.name,
            mimeType: file.type,
            base64,
          }),
        });
        setAssets((prev) => [data.asset, ...prev]);
        lastPath = data.asset.filePath;
      }
      if (lastPath) {
        setDraft((prev) => ({ ...prev, audioPath: lastPath }));
      }
      setNotice({ text: 'Đã tải âm thanh và đưa vào track A1.', isError: false });
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      e.target.value = '';
    }
  }

  async function handleAddSfxPreset(preset: string) {
    setAiBusy(true);
    try {
      const data = await apiFetch('/api/studio/sfx-preset', {
        method: 'POST',
        body: JSON.stringify({ preset }),
      });
      setAssets((prev) => [data.asset, ...prev]);
      setDraft((prev) => ({ ...prev, audioPath: data.asset.filePath }));
      setNotice({ text: `Đã tạo và gắn "${data.asset.originalName}" vào track A1.`, isError: false });
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setAiBusy(false);
    }
  }

  async function handleGenerateTts() {
    if (!ttsText.trim()) {
      setNotice({ text: 'Vui lòng nhập lời đọc trước khi bấm Tạo giọng thêm.', isError: true });
      return;
    }
    setAiBusy(true);
    setNotice({ text: 'Đang tạo giọng đọc AI...', isError: false });
    try {
      const data = await apiFetch('/api/studio/ai/tts', {
        method: 'POST',
        body: JSON.stringify({
          text: ttsText,
          voiceName: ttsVoice,
          style: ttsStyle,
        }),
      });
      setAssets((prev) => [data.asset, ...prev]);
      setDraft((prev) => ({ ...prev, voicePath: data.asset.filePath }));
      setNotice({ text: `Đã tạo giọng đọc "${data.asset.originalName}" và gắn vào track A2.`, isError: false });
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setAiBusy(false);
    }
  }

  async function handleAiSplitSubtitles() {
    setAiBusy(true);
    setNotice({ text: 'AI đang tối ưu phụ đề 2 tầng...', isError: false });
    try {
      const data = await apiFetch('/api/studio/ai/split-subtitles', {
        method: 'POST',
        body: JSON.stringify({
          subtitlesSrt: draft.subtitlesSrt || `${draft.headlineText}\n${draft.bodyText}`,
          wordsPerCue: draft.subtitleWordsPerCue ?? 7,
          durationSeconds: draft.durationSeconds,
        }),
      });
      setDraft((prev) => ({ ...prev, subtitlesSrt: data.subtitlesSrt }));
      setNotice({ text: 'Đã chia lại thẻ phụ đề 2 tầng (*chữ to* & ngắt dòng /).', isError: false });
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setAiBusy(false);
    }
  }

  async function handleTranscribeFromVoice() {
    const targetAudio = draft.voicePath || draft.audioPath;
    if (!targetAudio) {
      setNotice({ text: 'Vui lòng chọn hoặc tạo giọng đọc (track A2 / A1) trước.', isError: true });
      return;
    }
    setAiBusy(true);
    setNotice({ text: 'AI đang nghe tệp âm thanh để tạo phụ đề SRT...', isError: false });
    try {
      const data = await apiFetch('/api/studio/ai/transcribe', {
        method: 'POST',
        body: JSON.stringify({ mediaPath: targetAudio }),
      });
      setDraft((prev) => ({ ...prev, subtitlesSrt: data.subtitlesSrt }));
      setNotice({ text: 'Đã tạo phụ đề SRT từ giọng đọc.', isError: false });
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setAiBusy(false);
    }
  }

  async function handleAgentSubmit() {
    const prompt = agentPrompt.trim();
    if (!prompt) return;
    setAgentHistory((prev) => [...prev, { role: 'user', text: prompt }]);
    setAgentPrompt('');
    setAiBusy(true);
    try {
      const res = await apiFetch('/api/studio/ai/agent', {
        method: 'POST',
        body: JSON.stringify({ prompt, project: draft }),
      });
      setDraft((prev) => ({
        ...prev,
        ...(res.title ? { title: String(res.title) } : {}),
        ...(res.aspectRatio && ['16:9', '9:16', '1:1'].includes(res.aspectRatio)
          ? { aspectRatio: res.aspectRatio }
          : {}),
        ...(res.durationSeconds ? { durationSeconds: Math.max(3, Math.min(60, Number(res.durationSeconds))) } : {}),
        ...(res.headlineText !== undefined ? { headlineText: String(res.headlineText) } : {}),
        ...(res.bodyText !== undefined ? { bodyText: String(res.bodyText) } : {}),
        ...(res.motionStyle && ['none', 'fade', 'slide_up', 'pulse'].includes(res.motionStyle)
          ? { motionStyle: res.motionStyle }
          : {}),
        ...(res.templateTheme &&
        ['cobalt_night', 'emerald_studio', 'amber_cinema', 'crimson_stage'].includes(res.templateTheme)
          ? { templateTheme: res.templateTheme }
          : {}),
        ...(res.colorFilter && ['none', 'warm_cinema', 'high_contrast', 'cool_tone'].includes(res.colorFilter)
          ? { colorFilter: res.colorFilter }
          : {}),
        ...(res.subtitlesSrt ? { subtitlesSrt: String(res.subtitlesSrt) } : {}),
      }));
      setAgentHistory((prev) => [
        ...prev,
        { role: 'agent', text: res.reply || 'Đã cập nhật thông số dự án và phụ đề theo yêu cầu.' },
      ]);
    } catch (err) {
      setAgentHistory((prev) => [...prev, { role: 'agent', text: `Lỗi: ${(err as Error).message}` }]);
    } finally {
      setAiBusy(false);
    }
  }

  function addAssetToTimeline(asset: MediaAsset) {
    if (asset.assetType === 'audio') {
      setDraft((prev) => ({ ...prev, audioPath: asset.filePath }));
      setNotice({ text: `Đã đưa "${asset.originalName}" vào track A1 (Nhạc nền).`, isError: false });
      return;
    }
    if (asset.assetType === 'voice') {
      setDraft((prev) => ({ ...prev, voicePath: asset.filePath }));
      setNotice({ text: `Đã đưa "${asset.originalName}" vào track A2 (Giọng đọc).`, isError: false });
      return;
    }
    const newClip: TimelineClip = {
      path: asset.filePath,
      type: asset.assetType === 'video' ? 'video' : 'image',
      label: asset.originalName,
    };
    setDraft((prev) => {
      const nextClips = [...normalizedClips, newClip];
      return {
        ...prev,
        mode: 'image_slideshow',
        clips: nextClips,
        images: nextClips.filter((c) => c.type === 'image').map((c) => c.path),
      };
    });
    setNotice({ text: `Đã đưa "${asset.originalName}" xuống track V1.`, isError: false });
  }

  function removeClipAt(index: number) {
    setDraft((prev) => {
      const nextClips = normalizedClips.filter((_, i) => i !== index);
      return {
        ...prev,
        clips: nextClips,
        images: nextClips.filter((c) => c.type === 'image').map((c) => c.path),
      };
    });
  }

  function handleImportSrt(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setDraft((prev) => ({ ...prev, subtitlesSrt: String(reader.result || '') }));
      setNotice({ text: `Đã nhập phụ đề từ "${file.name}".`, isError: false });
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  }

  function handleAutoSubtitles() {
    const dur = Math.max(4, draft.durationSeconds);
    const half = Math.floor(dur / 2);
    const h = draft.headlineText.trim() || 'Giới thiệu / *ĐIỂM NỔI BẬT*';
    const b = draft.bodyText.trim() || 'Dựng video nhanh / *TIẾT KIỆM THỜI GIAN*';
    const srt = `1\n00:00:00,500 --> 00:00:${String(half).padStart(2, '0')},000\n${h}\n\n2\n00:00:${String(half).padStart(2, '0')},200 --> 00:00:${String(dur).padStart(2, '0')},000\n${b}`;
    setDraft((prev) => ({ ...prev, subtitlesSrt: srt }));
    setNotice({ text: 'Đã tạo phụ đề nhanh từ nội dung.', isError: false });
  }

  const dims = getCanvasDims(draft.aspectRatio);
  const playheadPct = Math.min(100, Math.max(0, (currentTime / Math.max(1, draft.durationSeconds)) * 100));

  function seekFromRuler(clientX: number) {
    if (!rulerRef.current) return;
    const rect = rulerRef.current.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    setCurrentTime(Number((ratio * draft.durationSeconds).toFixed(2)));
  }

  return (
    <div className="space-y-3">
      <audio ref={musicAudioRef} loop className="hidden" />
      <audio ref={voiceAudioRef} className="hidden" />

      {/* Studio Module Toolbar */}
      <div className="bg-[#121826] border border-[#243047] rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowQuickEdit(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold min-h-[38px] whitespace-nowrap"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>Dựng nhanh AI</span>
          </button>

          {(
            [
              ['Media', Film, () => setLeftBin('media'), leftBin === 'media'],
              ['Âm thanh', Music, () => setLeftBin('audio'), leftBin === 'audio'],
              ['TTS', Mic, () => setInspectorTab('tts'), inspectorTab === 'tts'],
              ['Văn bản & Màu', TypeIcon, () => setInspectorTab('properties'), inspectorTab === 'properties'],
              ['Phụ đề', Captions, () => setInspectorTab('subtitles'), inspectorTab === 'subtitles'],
              ['Agent AI', Bot, () => setLeftBin('agent'), leftBin === 'agent'],
            ] as const
          ).map(([label, Icon, handler, isActive]) => (
            <button
              key={label}
              type="button"
              onClick={handler}
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold min-h-[38px] whitespace-nowrap transition-colors ${
                isActive
                  ? 'bg-[#1e293b] text-blue-300 border border-blue-500/40'
                  : 'text-slate-300 hover:bg-[#172033] border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 relative">
          <button
            type="button"
            disabled={saving}
            onClick={onSaveProject}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#172033] hover:bg-slate-800 border border-[#243047] text-slate-100 text-xs font-semibold rounded-lg min-h-[38px] whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Đang lưu...' : 'Lưu'}</span>
          </button>

          <button
            type="button"
            disabled={rendering}
            onClick={onRenderMp4}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold rounded-lg min-h-[38px] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{rendering ? 'Đang xuất MP4...' : 'Xuất video'}</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowExportMenu((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#172033] hover:bg-slate-800 border border-[#243047] text-slate-200 text-xs font-semibold rounded-lg min-h-[38px] whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Xuất sang...</span>
            </button>
            {showExportMenu && (
              <div className="absolute right-0 mt-1.5 w-56 bg-[#121826] border border-[#243047] rounded-xl p-1.5 z-30 shadow-xl space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    triggerFileDownload(`${draft.title || 'subtitles'}.srt`, draft.subtitlesSrt || '');
                    setShowExportMenu(false);
                  }}
                  className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-[#172033] rounded-lg"
                >
                  Xuất phụ đề (.srt)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerFileDownload(
                      `${draft.title || 'project'}_premiere.xml`,
                      buildPremiereXml(draft),
                      'application/xml;charset=utf-8'
                    );
                    setShowExportMenu(false);
                  }}
                  className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-[#172033] rounded-lg"
                >
                  Xuất sang Premiere Pro (.xml)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerFileDownload(
                      `${draft.title || 'project'}_timeline.json`,
                      JSON.stringify(draft, null, 2),
                      'application/json;charset=utf-8'
                    );
                    setShowExportMenu(false);
                  }}
                  className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-[#172033] rounded-lg"
                >
                  Xuất gói Timeline JSON
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {notice && (
        <div
          className={`px-3.5 py-2.5 rounded-lg text-xs flex items-center gap-2 border ${
            notice.isError
              ? 'bg-red-950/40 border-red-700/60 text-red-200'
              : 'bg-[#121826] border-blue-600/50 text-slate-200'
          }`}
        >
          {notice.isError ? (
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* 3-Pane NLE Top Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-[300px_minmax(0,1fr)_370px] gap-3 items-stretch">
        {/* LEFT PANE: Media / Audio / Agent AI */}
        <section className="bg-[#121826] border border-[#243047] rounded-xl flex flex-col overflow-hidden min-h-[420px] max-h-[560px]">
          <div className="grid grid-cols-3 border-b border-[#243047] bg-[#0B0F17] text-xs font-semibold">
            {(
              [
                ['media', 'Media'],
                ['audio', 'Âm thanh'],
                ['agent', 'Agent AI'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setLeftBin(id)}
                className={`py-2.5 text-center border-b-2 transition-colors ${
                  leftBin === id ? 'border-blue-500 text-white bg-[#121826]' : 'border-transparent text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {leftBin === 'media' && (
            <div className="p-3 flex-1 flex flex-col gap-3 overflow-hidden">
              <div className="flex flex-wrap gap-1.5">
                <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg cursor-pointer min-h-[38px]">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Nhập Video / Ảnh</span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,image/jpeg,image/png,image/webp"
                    multiple
                    hidden
                    onChange={handleVisualUpload}
                  />
                </label>
              </div>

              <div className="grid grid-cols-4 gap-1 p-1 bg-[#0B0F17] border border-[#243047] rounded-lg text-[11px] font-semibold">
                {(
                  [
                    ['all', 'Tất cả'],
                    ['video', 'Video'],
                    ['image', 'Ảnh'],
                    ['audio', 'Nhạc'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMediaCat(id)}
                    className={`py-1.5 rounded transition-colors ${
                      mediaCat === id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
                {filteredBinAssets.length === 0 ? (
                  <div className="p-4 rounded-lg bg-[#0B0F17] border border-dashed border-[#243047] text-center space-y-1">
                    <p className="text-xs text-slate-300">Chưa có tệp nào trong mục này.</p>
                    <p className="text-[11px] text-slate-400">Hỗ trợ MP4, WEBM, MOV, JPG, PNG, WEBP, MP3, WAV.</p>
                  </div>
                ) : (
                  filteredBinAssets.map((a) => (
                    <div
                      key={a.id}
                      onDoubleClick={() => addAssetToTimeline(a)}
                      className="flex items-center gap-2.5 p-2 rounded-lg bg-[#0B0F17] border border-[#243047] hover:border-blue-500/60 transition-colors"
                    >
                      <div className="w-11 h-9 rounded bg-black overflow-hidden shrink-0 flex items-center justify-center">
                        {a.assetType === 'image' ? (
                          <img src={a.filePath} alt={a.originalName} className="w-full h-full object-cover" />
                        ) : a.assetType === 'video' ? (
                          <Film className="w-4 h-4 text-sky-400" />
                        ) : a.assetType === 'voice' ? (
                          <Mic className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Music className="w-4 h-4 text-amber-400" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-slate-100 truncate">{a.originalName}</p>
                        <p className="text-[11px] text-slate-400">
                          {a.assetType === 'video'
                            ? 'Video'
                            : a.assetType === 'image'
                              ? 'Hình ảnh'
                              : a.assetType === 'voice'
                                ? 'Giọng đọc AI'
                                : 'Âm thanh'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => addAssetToTimeline(a)}
                        title="Đưa vào Timeline"
                        className="p-1.5 rounded bg-[#172033] hover:bg-blue-600 text-slate-200 hover:text-white min-h-[32px] min-w-[32px] flex items-center justify-center"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {leftBin === 'audio' && (
            <div className="p-3 flex-1 flex flex-col gap-3 overflow-y-auto">
              <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg cursor-pointer min-h-[38px]">
                <Upload className="w-3.5 h-3.5" />
                <span>Tải nhạc nền (MP3, WAV, M4A)</span>
                <input
                  type="file"
                  accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4"
                  hidden
                  onChange={handleAudioUpload}
                />
              </label>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-300">Kho nhạc &amp; SFX tạo sẵn</p>
                {(
                  [
                    ['ambient_lofi', 'Nhạc nền Lo-fi êm dịu'],
                    ['upbeat_tech', 'Nhạc nền Nhịp nhanh Tech'],
                    ['chime_sfx', 'SFX Chuông nổi bật'],
                    ['whoosh_sfx', 'SFX Chuyển cảnh Whoosh'],
                  ] as const
                ).map(([id, title]) => (
                  <button
                    key={id}
                    type="button"
                    disabled={aiBusy}
                    onClick={() => handleAddSfxPreset(id)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0B0F17] hover:bg-[#172033] border border-[#243047] text-xs text-slate-200 min-h-[38px]"
                  >
                    <span className="truncate">{title}</span>
                    <span className="text-blue-400 font-semibold shrink-0">+ Dùng</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {leftBin === 'agent' && (
            <div className="p-3 flex-1 flex flex-col gap-2.5 overflow-hidden">
              <p className="text-xs text-slate-400">
                Ra lệnh bằng tiếng Việt để Agent AI cập nhật tỷ lệ, chữ động, màu sắc và phụ đề 2 tầng.
              </p>
              <div className="flex-1 overflow-y-auto space-y-2 bg-[#0B0F17] border border-[#243047] rounded-lg p-2.5">
                {agentHistory.length === 0 ? (
                  <div className="text-xs text-slate-400 space-y-2">
                    <p>Ví dụ lệnh nhanh:</p>
                    <button
                      type="button"
                      onClick={() =>
                        setAgentPrompt(
                          'Đổi sang tỷ lệ 9:16, thời lượng 12s, tiêu đề nổi bật "Mẹo Dựng Video Nhanh", tạo phụ đề 2 tầng tiếng Việt có từ khóa *SIÊU TỐC*.'
                        )
                      }
                      className="w-full text-left p-2 rounded bg-[#121826] border border-[#243047] hover:border-blue-500 text-slate-300"
                    >
                      "Đổi tỷ lệ 9:16, tạo phụ đề 2 tầng kiểu *SIÊU TỐC*..."
                    </button>
                  </div>
                ) : (
                  agentHistory.map((m, i) => (
                    <div
                      key={i}
                      className={`p-2 rounded-lg text-xs ${
                        m.role === 'user' ? 'bg-blue-600/20 text-blue-100 ml-4' : 'bg-[#121826] text-slate-200 mr-4'
                      }`}
                    >
                      {m.text}
                    </div>
                  ))
                )}
              </div>
              <div className="space-y-2">
                <textarea
                  rows={3}
                  value={agentPrompt}
                  onChange={(e) => setAgentPrompt(e.target.value)}
                  placeholder="Nhập yêu cầu cho Agent AI..."
                  className="w-full p-2.5 bg-[#0B0F17] border border-[#243047] rounded-lg text-xs text-white"
                />
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={handleAgentSubmit}
                  className="w-full py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold rounded-lg min-h-[38px]"
                >
                  {aiBusy ? 'Agent đang xử lý...' : 'Thực thi lệnh AI'}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* CENTER PANE: Program Monitor */}
        <section className="bg-[#121826] border border-[#243047] rounded-xl flex flex-col overflow-hidden min-h-[420px]">
          <div className="px-4 py-2.5 border-b border-[#243047] flex flex-wrap items-center justify-between gap-2 bg-[#0B0F17]">
            <span className="text-xs font-semibold text-white">Chương trình</span>
            <div className="flex items-center gap-2">
              <select
                value={draft.aspectRatio}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, aspectRatio: e.target.value as VideoProject['aspectRatio'] }))
                }
                className="px-2 py-1 bg-[#121826] border border-[#243047] rounded text-xs text-slate-200 min-h-[30px]"
              >
                <option value="9:16">9:16 Dọc</option>
                <option value="16:9">16:9 Ngang</option>
                <option value="1:1">1:1 Vuông</option>
              </select>
              <span className="text-[11px] font-mono tabular-nums text-slate-400">{dims.label}</span>
            </div>
          </div>

          <div className="flex-1 bg-[#04070D] p-3 flex items-center justify-center min-h-[290px]">
            <canvas ref={canvasRef} className="max-w-full max-h-[390px] h-auto rounded" />
          </div>

          <div className="px-4 py-2.5 border-t border-[#243047] flex flex-wrap items-center justify-between gap-3 bg-[#0B0F17]">
            <span className="font-mono text-xs tabular-nums text-sky-400">
              {formatSecShort(currentTime)} <span className="text-slate-500">/ {formatSecShort(draft.durationSeconds)}</span>
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentTime(0);
                }}
                className="p-2 text-slate-300 hover:text-white rounded-lg hover:bg-[#172033] min-h-[36px] min-w-[36px] flex items-center justify-center"
                title="Về đầu"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsPlaying((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-full min-h-[36px]"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{isPlaying ? 'Tạm dừng' : 'Phát'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentTime(draft.durationSeconds);
                }}
                className="p-2 text-slate-300 hover:text-white rounded-lg hover:bg-[#172033] min-h-[36px] min-w-[36px] flex items-center justify-center"
                title="Tới cuối"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              {draft.outputMp4Path && (
                <a
                  href={draft.outputMp4Path}
                  download={`${draft.title || 'ai-video-studio'}.mp4`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg min-h-[34px]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Tải MP4</span>
                </a>
              )}
            </div>
          </div>
        </section>

        {/* RIGHT PANE: Subtitles & Voice / Properties / TTS */}
        <section className="bg-[#121826] border border-[#243047] rounded-xl flex flex-col overflow-hidden min-h-[420px] max-h-[560px]">
          <div className="grid grid-cols-3 border-b border-[#243047] bg-[#0B0F17] text-xs font-semibold">
            {(
              [
                ['subtitles', 'Phụ đề & giọng'],
                ['properties', 'Thuộc tính'],
                ['tts', 'TTS AI'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setInspectorTab(id)}
                className={`py-2.5 text-center border-b-2 transition-colors truncate px-1 ${
                  inspectorTab === id
                    ? 'border-blue-500 text-white bg-[#121826]'
                    : 'border-transparent text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="p-3.5 flex-1 overflow-y-auto space-y-3">
            {inspectorTab === 'subtitles' && (
              <>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={handleTranscribeFromVoice}
                    className="px-2 py-2 bg-[#172033] hover:bg-slate-800 border border-[#243047] rounded-lg text-[11px] font-semibold text-slate-200 min-h-[34px]"
                  >
                    Tạo từ giọng nói
                  </button>
                  <button
                    type="button"
                    onClick={handleAutoSubtitles}
                    className="px-2 py-2 bg-[#172033] hover:bg-slate-800 border border-[#243047] rounded-lg text-[11px] font-semibold text-slate-200 min-h-[34px]"
                  >
                    Tạo từ tiêu đề
                  </button>
                  <label className="px-2 py-2 bg-[#172033] hover:bg-slate-800 border border-[#243047] rounded-lg text-[11px] font-semibold text-slate-200 min-h-[34px] text-center cursor-pointer flex items-center justify-center">
                    <span>Nhập SRT...</span>
                    <input type="file" accept=".srt,text/plain" hidden onChange={handleImportSrt} />
                  </label>
                  <button
                    type="button"
                    onClick={() => triggerFileDownload(`${draft.title || 'subtitles'}.srt`, draft.subtitlesSrt)}
                    className="px-2 py-2 bg-[#172033] hover:bg-slate-800 border border-[#243047] rounded-lg text-[11px] font-semibold text-slate-200 min-h-[34px]"
                  >
                    Xuất SRT...
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSubTable(true)}
                    className="px-2 py-2 bg-[#172033] hover:bg-slate-800 border border-[#243047] rounded-lg text-[11px] font-semibold text-slate-200 min-h-[34px] inline-flex items-center justify-center gap-1"
                  >
                    <FileSpreadsheet className="w-3 h-3" />
                    <span>Sửa bảng</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, subtitlesSrt: '' }))}
                    className="px-2 py-2 bg-[#172033] hover:bg-red-950/60 border border-[#243047] rounded-lg text-[11px] font-semibold text-red-300 min-h-[34px]"
                  >
                    Xóa phụ đề
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-300">NỘI DUNG (SRT)</span>
                    <span className="text-[11px] text-slate-400">Dùng / ngắt dòng · *chữ to*</span>
                  </div>
                  <textarea
                    rows={6}
                    value={draft.subtitlesSrt}
                    onChange={(e) => setDraft((p) => ({ ...p, subtitlesSrt: e.target.value }))}
                    className="w-full p-2.5 bg-[#0B0F17] border border-[#243047] rounded-lg text-xs font-mono text-slate-100"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={aiBusy}
                      onClick={handleAiSplitSubtitles}
                      className="py-2 px-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold rounded-lg min-h-[36px]"
                    >
                      {aiBusy ? 'Đang xử lý...' : 'AI chia thẻ lại'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSubTable(true)}
                      className="py-2 px-2.5 bg-[#172033] hover:bg-slate-800 border border-[#243047] text-slate-200 text-xs font-semibold rounded-lg min-h-[36px]"
                    >
                      Sửa 2 dòng (bảng)...
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[#243047]">
                  <label className="block space-y-1 text-[11px] text-slate-300">
                    <span>Cỡ chữ</span>
                    <input
                      type="number"
                      min={22}
                      max={76}
                      value={draft.subtitleFontSize ?? 44}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          subtitleFontSize: Math.max(22, Math.min(76, Number(e.target.value || 44))),
                        }))
                      }
                      className="w-full px-2 py-1.5 bg-[#0B0F17] border border-[#243047] rounded text-xs font-mono text-white min-h-[34px]"
                    />
                  </label>
                  <label className="block space-y-1 text-[11px] text-slate-300">
                    <span>Số từ / cụm</span>
                    <input
                      type="number"
                      min={3}
                      max={12}
                      value={draft.subtitleWordsPerCue ?? 7}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          subtitleWordsPerCue: Math.max(3, Math.min(12, Number(e.target.value || 7))),
                        }))
                      }
                      className="w-full px-2 py-1.5 bg-[#0B0F17] border border-[#243047] rounded text-xs font-mono text-white min-h-[34px]"
                    />
                  </label>
                  <label className="block space-y-1 text-[11px] text-slate-300">
                    <span>Vị trí đọc (%)</span>
                    <input
                      type="number"
                      min={15}
                      max={92}
                      value={draft.subtitlePosPercent ?? 80}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          subtitlePosPercent: Math.max(15, Math.min(92, Number(e.target.value || 80))),
                        }))
                      }
                      className="w-full px-2 py-1.5 bg-[#0B0F17] border border-[#243047] rounded text-xs font-mono text-white min-h-[34px]"
                    />
                  </label>
                </div>

                {/* Inline Voice TTS Strip matching ZataCut screenshot */}
                <div className="pt-2 border-t border-[#243047] space-y-2">
                  <span className="text-[11px] font-semibold text-slate-300 block">Tạo giọng đọc nhanh (AI TTS)</span>
                  <textarea
                    rows={2}
                    value={ttsText}
                    onChange={(e) => setTtsText(e.target.value)}
                    placeholder="Nhập lời đọc..."
                    className="w-full p-2 bg-[#0B0F17] border border-[#243047] rounded-lg text-xs text-white"
                  />
                  <div className="flex items-center gap-2">
                    <select
                      value={ttsVoice}
                      onChange={(e) => setTtsVoice(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 bg-[#0B0F17] border border-[#243047] rounded-lg text-xs text-slate-200 min-h-[36px]"
                    >
                      <option value="Kore">Kore · Nữ rõ nét</option>
                      <option value="Zephyr">Zephyr · Nữ tự nhiên</option>
                      <option value="Puck">Puck · Nam năng động</option>
                      <option value="Charon">Charon · Nam trầm ấm</option>
                      <option value="Fenrir">Fenrir · Nam mạnh mẽ</option>
                    </select>
                    <button
                      type="button"
                      disabled={aiBusy}
                      onClick={handleGenerateTts}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold rounded-lg min-h-[36px] whitespace-nowrap"
                    >
                      Tạo giọng thêm
                    </button>
                  </div>
                </div>
              </>
            )}

            {inspectorTab === 'properties' && (
              <div className="space-y-3">
                <label className="block space-y-1 text-xs text-slate-300">
                  <span>Tên dự án</span>
                  <input
                    type="text"
                    value={draft.title}
                    onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                    className="w-full px-3 py-2 bg-[#0B0F17] border border-[#243047] rounded-lg text-xs text-white min-h-[38px]"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1 text-xs text-slate-300">
                    <span>Chế độ dựng</span>
                    <select
                      value={draft.mode}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          mode: e.target.value === 'text_template' ? 'text_template' : 'image_slideshow',
                        }))
                      }
                      className="w-full px-2.5 py-2 bg-[#0B0F17] border border-[#243047] rounded-lg text-xs text-white min-h-[38px]"
                    >
                      <option value="image_slideshow">Từ video &amp; ảnh</option>
                      <option value="text_template">Văn bản theo mẫu</option>
                    </select>
                  </label>
                  <label className="block space-y-1 text-xs text-slate-300">
                    <span>Thời lượng (giây)</span>
                    <input
                      type="number"
                      min={3}
                      max={60}
                      value={draft.durationSeconds}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          durationSeconds: Math.max(3, Math.min(60, Number(e.target.value || 10))),
                        }))
                      }
                      className="w-full px-2.5 py-2 bg-[#0B0F17] border border-[#243047] rounded-lg text-xs font-mono text-white min-h-[38px]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1 text-xs text-slate-300">
                    <span>Mẫu phông nền</span>
                    <select
                      value={draft.templateTheme}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          templateTheme: e.target.value as VideoProject['templateTheme'],
                        }))
                      }
                      className="w-full px-2.5 py-2 bg-[#0B0F17] border border-[#243047] rounded-lg text-xs text-white min-h-[38px]"
                    >
                      <option value="cobalt_night">Cobalt Night</option>
                      <option value="emerald_studio">Emerald Studio</option>
                      <option value="amber_cinema">Amber Cinema</option>
                      <option value="crimson_stage">Crimson Stage</option>
                    </select>
                  </label>
                  <label className="block space-y-1 text-xs text-slate-300">
                    <span>Bộ lọc màu</span>
                    <select
                      value={draft.colorFilter || 'none'}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          colorFilter: e.target.value as VideoProject['colorFilter'],
                        }))
                      }
                      className="w-full px-2.5 py-2 bg-[#0B0F17] border border-[#243047] rounded-lg text-xs text-white min-h-[38px]"
                    >
                      <option value="none">Mặc định</option>
                      <option value="warm_cinema">Điện ảnh ấm</option>
                      <option value="high_contrast">Tương phản cao</option>
                      <option value="cool_tone">Tông lạnh sắc nét</option>
                    </select>
                  </label>
                </div>

                <label className="block space-y-1 text-xs text-slate-300">
                  <span>Tiêu đề chữ động (Track T1)</span>
                  <input
                    type="text"
                    value={draft.headlineText}
                    onChange={(e) => setDraft((p) => ({ ...p, headlineText: e.target.value }))}
                    className="w-full px-3 py-2 bg-[#0B0F17] border border-[#243047] rounded-lg text-xs text-white min-h-[38px]"
                  />
                </label>

                <label className="block space-y-1 text-xs text-slate-300">
                  <span>Nội dung phụ</span>
                  <input
                    type="text"
                    value={draft.bodyText}
                    onChange={(e) => setDraft((p) => ({ ...p, bodyText: e.target.value }))}
                    className="w-full px-3 py-2 bg-[#0B0F17] border border-[#243047] rounded-lg text-xs text-white min-h-[38px]"
                  />
                </label>

                <label className="block space-y-1 text-xs text-slate-300">
                  <span>Hiệu ứng chữ động</span>
                  <select
                    value={draft.motionStyle}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, motionStyle: e.target.value as VideoProject['motionStyle'] }))
                    }
                    className="w-full px-2.5 py-2 bg-[#0B0F17] border border-[#243047] rounded-lg text-xs text-white min-h-[38px]"
                  >
                    <option value="slide_up">Trượt từ dưới lên (Slide Up)</option>
                    <option value="fade">Hiện dần (Fade In)</option>
                    <option value="pulse">Nhấp nhô nhẹ (Float)</option>
                    <option value="none">Đứng yên (Static)</option>
                  </select>
                </label>

                <div className="pt-2 border-t border-[#243047] space-y-2.5">
                  <label className="block space-y-1 text-xs text-slate-300">
                    <span>Nhạc nền A1 ({Math.round(draft.musicVolume * 100)}%)</span>
                    <select
                      value={draft.audioPath}
                      onChange={(e) => setDraft((p) => ({ ...p, audioPath: e.target.value }))}
                      className="w-full px-2.5 py-1.5 bg-[#0B0F17] border border-[#243047] rounded-lg text-xs text-white min-h-[36px]"
                    >
                      <option value="">-- Không dùng nhạc nền --</option>
                      {audioAssets.map((a) => (
                        <option key={a.id} value={a.filePath}>
                          {a.originalName}
                        </option>
                      ))}
                    </select>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={draft.musicVolume}
                      onChange={(e) => setDraft((p) => ({ ...p, musicVolume: Number(e.target.value) }))}
                      className="w-full accent-blue-600"
                    />
                  </label>

                  <label className="block space-y-1 text-xs text-slate-300">
                    <span>Giọng đọc A2 ({Math.round((draft.voiceVolume ?? 0.95) * 100)}%)</span>
                    <select
                      value={draft.voicePath || ''}
                      onChange={(e) => setDraft((p) => ({ ...p, voicePath: e.target.value }))}
                      className="w-full px-2.5 py-1.5 bg-[#0B0F17] border border-[#243047] rounded-lg text-xs text-white min-h-[36px]"
                    >
                      <option value="">-- Không dùng giọng đọc --</option>
                      {voiceAssets.map((a) => (
                        <option key={a.id} value={a.filePath}>
                          {a.originalName}
                        </option>
                      ))}
                    </select>
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.05}
                      value={draft.voiceVolume ?? 0.95}
                      onChange={(e) => setDraft((p) => ({ ...p, voiceVolume: Number(e.target.value) }))}
                      className="w-full accent-emerald-500"
                    />
                  </label>
                </div>
              </div>
            )}

            {inspectorTab === 'tts' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-400">
                  Tạo file giọng đọc tiếng Việt sắc nét bằng AI và tự động đưa xuống track A2 để ghép vào video MP4.
                </p>

                <label className="block space-y-1 text-xs text-slate-300">
                  <span>Giọng đọc</span>
                  <select
                    value={ttsVoice}
                    onChange={(e) => setTtsVoice(e.target.value)}
                    className="w-full px-3 py-2 bg-[#0B0F17] border border-[#243047] rounded-lg text-xs text-white min-h-[38px]"
                  >
                    <option value="Kore">Kore · Nữ rõ nét</option>
                    <option value="Zephyr">Zephyr · Nữ tự nhiên</option>
                    <option value="Puck">Puck · Nam năng động</option>
                    <option value="Charon">Charon · Nam trầm ấm</option>
                    <option value="Fenrir">Fenrir · Nam mạnh mẽ</option>
                  </select>
                </label>

                <label className="block space-y-1 text-xs text-slate-300">
                  <span>Phong cách diễn đạt</span>
                  <input
                    type="text"
                    value={ttsStyle}
                    onChange={(e) => setTtsStyle(e.target.value)}
                    className="w-full px-3 py-2 bg-[#0B0F17] border border-[#243047] rounded-lg text-xs text-white min-h-[38px]"
                  />
                </label>

                <label className="block space-y-1 text-xs text-slate-300">
                  <span>Lời thoại cần đọc</span>
                  <textarea
                    rows={5}
                    value={ttsText}
                    onChange={(e) => setTtsText(e.target.value)}
                    placeholder="Nhập kịch bản lời đọc..."
                    className="w-full p-2.5 bg-[#0B0F17] border border-[#243047] rounded-lg text-xs text-white"
                  />
                </label>

                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={handleGenerateTts}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold rounded-lg min-h-[40px]"
                >
                  {aiBusy ? 'Đang tạo giọng đọc...' : 'Tạo giọng đọc & Đưa xuống Timeline'}
                </button>

                {voiceAssets.length > 0 && (
                  <div className="pt-2 border-t border-[#243047] space-y-1.5">
                    <span className="text-[11px] font-semibold text-slate-300">Giọng đọc đã tạo</span>
                    {voiceAssets.slice(0, 4).map((va) => (
                      <div
                        key={va.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#0B0F17] border border-[#243047] text-xs"
                      >
                        <span className="truncate text-slate-200">{va.originalName}</span>
                        <button
                          type="button"
                          onClick={() => setDraft((p) => ({ ...p, voicePath: va.filePath }))}
                          className="text-blue-400 hover:underline font-semibold shrink-0"
                        >
                          {draft.voicePath === va.filePath ? 'Đang dùng' : 'Gắn A2'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* BOTTOM MULTI-TRACK TIMELINE (CAP, T1, V1, A1, A2) */}
      <section className="bg-[#121826] border border-[#243047] rounded-xl overflow-hidden">
        <div className="px-4 py-2 border-b border-[#243047] flex flex-wrap items-center justify-between gap-2 bg-[#0B0F17]">
          <div className="flex items-center gap-2 text-xs">
            <Sliders className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-semibold text-white">Timeline đa track</span>
            <span className="text-slate-400">· Bấm vào thước hoặc thẻ phụ đề để nhảy nhanh</span>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-300">
            {formatSecShort(currentTime)} / {formatSecShort(draft.durationSeconds)}
          </span>
        </div>

        <div className="p-3 space-y-1.5 overflow-x-auto">
          <div className="min-w-[680px] space-y-1.5 relative">
            {/* Clickable Time Ruler */}
            <div className="grid grid-cols-[120px_minmax(0,1fr)] gap-2 items-center">
              <span className="text-[11px] font-mono text-slate-400">THƯỚC THỜI GIAN</span>
              <div
                ref={rulerRef}
                onClick={(e) => seekFromRuler(e.clientX)}
                className="relative h-6 bg-[#0B0F17] border border-[#243047] rounded cursor-pointer flex items-center justify-between px-2 text-[10px] font-mono text-slate-400 select-none"
              >
                {[0, 0.25, 0.5, 0.75, 1].map((frac) => (
                  <span key={frac}>{formatSecShort(draft.durationSeconds * frac)}</span>
                ))}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-sky-400 pointer-events-none"
                  style={{ left: `${playheadPct}%` }}
                />
              </div>
            </div>

            {/* Track CAP: Phụ đề */}
            <div className="grid grid-cols-[120px_minmax(0,1fr)] gap-2 items-center">
              <span className="text-[11px] font-semibold text-indigo-300">CAP · Phụ đề</span>
              <div className="relative h-8 bg-[#0B0F17] border border-[#243047] rounded overflow-hidden">
                {parsedCues.length === 0 ? (
                  <span className="text-[11px] text-slate-500 px-2.5 leading-8">Chưa có phụ đề SRT</span>
                ) : (
                  parsedCues.map((cue) => {
                    const left = Math.min(98, (cue.start / Math.max(1, draft.durationSeconds)) * 100);
                    const width = Math.max(
                      4,
                      ((cue.end - cue.start) / Math.max(1, draft.durationSeconds)) * 100
                    );
                    return (
                      <button
                        key={cue.index}
                        type="button"
                        onClick={() => setCurrentTime(cue.start)}
                        style={{ left: `${left}%`, width: `${Math.min(100 - left, width)}%` }}
                        className="absolute top-1 bottom-1 px-1.5 rounded bg-indigo-600/40 hover:bg-indigo-600/60 border border-indigo-400/50 text-[10px] text-indigo-100 truncate text-left"
                        title={cue.text}
                      >
                        {cue.text.replace(/[*\/]/g, ' ')}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Track T1: Văn bản */}
            <div className="grid grid-cols-[120px_minmax(0,1fr)] gap-2 items-center">
              <span className="text-[11px] font-semibold text-sky-300">T1 · Văn bản</span>
              <button
                type="button"
                onClick={() => setInspectorTab('properties')}
                className="h-8 px-2.5 rounded bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/40 text-[11px] text-sky-200 text-left truncate"
              >
                {draft.headlineText || 'Chưa nhập tiêu đề chữ động'} · {draft.motionStyle}
              </button>
            </div>

            {/* Track V1: Video / Ảnh */}
            <div className="grid grid-cols-[120px_minmax(0,1fr)] gap-2 items-center">
              <span className="text-[11px] font-semibold text-blue-300">V1 · Video / Ảnh</span>
              <div className="h-9 bg-[#0B0F17] border border-[#243047] rounded p-1 flex items-center gap-1 overflow-x-auto">
                {draft.mode === 'text_template' || normalizedClips.length === 0 ? (
                  <span className="text-[11px] text-slate-400 px-2 truncate">
                    {draft.mode === 'text_template'
                      ? `Nền mẫu: ${draft.templateTheme}`
                      : 'Chưa có clip — bấm + ở Kho Media để thêm vào V1'}
                  </span>
                ) : (
                  normalizedClips.map((clip, idx) => (
                    <div
                      key={`${clip.path}-${idx}`}
                      className="flex-1 min-w-[90px] h-full px-2 rounded bg-blue-600/25 border border-blue-500/50 flex items-center justify-between gap-1 text-[11px] text-blue-100"
                    >
                      <span className="truncate">
                        {idx + 1}. {clip.label || clip.path.split('/').pop()}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeClipAt(idx)}
                        className="text-slate-300 hover:text-white shrink-0"
                        title="Gỡ khỏi Timeline"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Track A1: Nhạc nền */}
            <div className="grid grid-cols-[120px_minmax(0,1fr)] gap-2 items-center">
              <div className="flex items-center justify-between pr-1">
                <span className="text-[11px] font-semibold text-amber-300">A1 · Nhạc</span>
                <button
                  type="button"
                  onClick={() => setMuteA1((m) => !m)}
                  className="text-slate-400 hover:text-white"
                  title={muteA1 ? 'Bật tiếng A1' : 'Tắt tiếng A1'}
                >
                  {muteA1 ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="h-7 px-2.5 rounded bg-amber-600/20 border border-amber-500/40 text-[11px] text-amber-200 flex items-center justify-between">
                <span className="truncate">
                  {draft.audioPath ? draft.audioPath.split('/').pop() : 'Chưa chọn nhạc nền'}
                </span>
                <span className="font-mono tabular-nums text-[10px] shrink-0">
                  {Math.round(draft.musicVolume * 100)}%
                </span>
              </div>
            </div>

            {/* Track A2: Giọng đọc */}
            <div className="grid grid-cols-[120px_minmax(0,1fr)] gap-2 items-center">
              <div className="flex items-center justify-between pr-1">
                <span className="text-[11px] font-semibold text-emerald-300">A2 · Giọng</span>
                <button
                  type="button"
                  onClick={() => setMuteA2((m) => !m)}
                  className="text-slate-400 hover:text-white"
                  title={muteA2 ? 'Bật tiếng A2' : 'Tắt tiếng A2'}
                >
                  {muteA2 ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="h-7 px-2.5 rounded bg-emerald-600/20 border border-emerald-500/40 text-[11px] text-emerald-200 flex items-center justify-between">
                <span className="truncate">
                  {draft.voicePath ? draft.voicePath.split('/').pop() : 'Chưa có giọng đọc AI'}
                </span>
                <span className="font-mono tabular-nums text-[10px] shrink-0">
                  {Math.round((draft.voiceVolume ?? 0.95) * 100)}%
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Clean Project Metadata Footer */}
        <div className="px-4 py-2 border-t border-[#243047] bg-[#0B0F17] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>
            Dự án: <strong className="text-slate-200 font-medium">{draft.title}</strong> · Tỷ lệ:{' '}
            <span className="font-mono text-slate-200">{draft.aspectRatio}</span> · Độ phân giải:{' '}
            <span className="font-mono text-slate-200">{dims.label}</span> · 30 FPS
          </span>
          <span className="font-mono tabular-nums">
            Tổng thời lượng: {formatSecShort(draft.durationSeconds)}
          </span>
        </div>
      </section>

      {showQuickEdit && (
        <QuickEditModal
          assets={assets}
          apiFetch={apiFetch}
          onApplyDraft={(patch, generatedVoiceAsset) => {
            if (generatedVoiceAsset) {
              setAssets((prev) => [generatedVoiceAsset, ...prev]);
            }
            setDraft((prev) => ({ ...prev, ...patch }));
            setNotice({ text: 'Đã đưa bản dựng nháp AI xuống Timeline.', isError: false });
          }}
          onClose={() => setShowQuickEdit(false)}
        />
      )}

      {showSubTable && (
        <SubtitleTableModal
          subtitlesSrt={draft.subtitlesSrt}
          onApply={(nextSrt) => {
            setDraft((p) => ({ ...p, subtitlesSrt: nextSrt }));
            setNotice({ text: 'Đã áp dụng bảng phụ đề vào Timeline.', isError: false });
          }}
          onClose={() => setShowSubTable(false)}
        />
      )}
    </div>
  );
}
