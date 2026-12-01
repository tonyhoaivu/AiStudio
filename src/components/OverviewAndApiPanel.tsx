import { useState } from 'react';
import {
  HardDrive,
  RefreshCw,
  Trash2,
  KeyRound,
  Sliders,
  PlayCircle,
  Layers,
  Mic,
  BookOpen,
  GitBranch,
  Film,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import type {
  ApiSlotStatus,
  LangCode,
  NavPage,
  SystemDefaults,
} from '../types/studio';

interface OverviewStats {
  totalProjects: number;
  completedVideos: number;
  renderingJobs: number;
  failedJobs: number;
  totalAssets: number;
  storageBytes: number;
}

interface UsageLogRow {
  id: string;
  action: string;
  creditsUsed: number;
  detail: string;
  createdAt: string;
}

interface OverviewAndApiPanelProps {
  mode: 'overview' | 'connections';
  lang: LangCode;
  stats: OverviewStats;
  pool: ApiSlotStatus[];
  systemDefaults: SystemDefaults;
  setSystemDefaults: React.Dispatch<React.SetStateAction<SystemDefaults>>;
  usageLogs: UsageLogRow[];
  ffmpegAvailable: boolean;
  apiFetch: (url: string, options?: RequestInit) => Promise<any>;
  onNavigate: (page: NavPage) => void;
  onRefreshOverview: () => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function OverviewAndApiPanel({
  mode,
  lang,
  stats,
  pool,
  systemDefaults,
  setSystemDefaults,
  usageLogs,
  ffmpegAvailable,
  apiFetch,
  onNavigate,
  onRefreshOverview,
}: OverviewAndApiPanelProps) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);

  async function handleCleanup() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch('/api/pro/storage/cleanup', { method: 'POST' });
      await onRefreshOverview();
      setNotice({
        text:
          lang === 'vi'
            ? `Đã dọn ${res.removedFiles} tệp tạm, giải phóng ${formatBytes(res.reclaimedBytes)}.`
            : `Removed ${res.removedFiles} orphan files, reclaimed ${formatBytes(res.reclaimedBytes)}.`,
        isError: false,
      });
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveDefaults() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch('/api/pro/system-defaults', {
        method: 'PUT',
        body: JSON.stringify(systemDefaults),
      });
      setSystemDefaults(res.systemDefaults);
      await onRefreshOverview();
      setNotice({
        text: lang === 'vi' ? 'Đã lưu cài đặt mặc định toàn hệ thống.' : 'System defaults saved.',
        isError: false,
      });
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleResetCooldown() {
    setBusy(true);
    setNotice(null);
    try {
      await apiFetch('/api/pro/pool/reset-cooldown', { method: 'POST' });
      await onRefreshOverview();
      setNotice({
        text: lang === 'vi' ? 'Đã đặt lại trạng thái cooldown cho tất cả API slot.' : 'Reset cooldown for all API slots.',
        isError: false,
      });
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  if (mode === 'overview') {
    const quickLaunchers: { id: NavPage; titleVi: string; titleEn: string; descVi: string; descEn: string; icon: typeof PlayCircle }[] = [
      {
        id: 'story',
        titleVi: 'Xưởng Đạo diễn & Kịch bản',
        titleEn: 'Story & Scene Director',
        descVi: 'Ý tưởng → AI chia cảnh không giới hạn, Khóa nhân vật, Nối cảnh & FFmpeg MP4.',
        descEn: 'Prompt → unlimited AI scenes, Character Lock, Continuity & FFmpeg MP4.',
        icon: PlayCircle,
      },
      {
        id: 'batch',
        titleVi: 'Tạo hàng loạt & Video bán hàng',
        titleEn: 'Batch Queue & Sales Ad',
        descVi: 'Đẩy nhiều prompt ảnh/video cùng lúc hoặc tạo video bán hàng 1 chạm.',
        descEn: 'Queue multi-line image/video prompts or generate quick sales ads.',
        icon: Layers,
      },
      {
        id: 'audio',
        titleVi: 'Âm thanh, Voice & Lip-Sync',
        titleEn: 'Audio, Voice & Lip-Sync',
        descVi: 'TTS đa ngôn ngữ, lọc ồn FFmpeg, Podcast sóng âm & dịch lồng tiếng.',
        descEn: 'Multilingual TTS, FFmpeg denoise, Podcast waveform & dubbing sync.',
        icon: Mic,
      },
      {
        id: 'novel',
        titleVi: 'Truyện dài & Kênh tự chạy',
        titleEn: 'Novel & Auto Channels',
        descVi: 'Tách chương truyện thành tập video & quản lý lịch đăng SEO đa kênh.',
        descEn: 'Split chapters to episodes & manage scheduled SEO channels.',
        icon: BookOpen,
      },
      {
        id: 'workflow',
        titleVi: 'Workflow kéo thả',
        titleEn: 'Node Workflow',
        descVi: 'Sắp xếp & bật/tắt các khối Script → Visual → Voice → Sub → Music → Export.',
        descEn: 'Order and toggle modular Script → Visual → Voice → Export blocks.',
        icon: GitBranch,
      },
      {
        id: 'studio',
        titleVi: 'Timeline Đa Track (NLE)',
        titleEn: 'Multi-Track Timeline',
        descVi: 'Chỉnh sửa chuyên sâu 5 track CAP/T1/V1/A1/A2, xuất MP4, SRT & Premiere XML.',
        descEn: 'Full 5-track CAP/T1/V1/A1/A2 editor with MP4, SRT & Premiere XML export.',
        icon: Film,
      },
    ];

    return (
      <div className="space-y-6">
        {notice && (
          <div
            className={`p-3.5 rounded-xl border text-sm flex items-center gap-2.5 ${
              notice.isError
                ? 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-700/60 text-red-700 dark:text-red-200'
                : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-700/60 text-emerald-800 dark:text-emerald-200'
            }`}
          >
            {notice.isError ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{notice.text}</span>
          </div>
        )}

        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-4 space-y-1">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'vi' ? 'Tổng dự án & kịch bản' : 'Total Projects & Stories'}
            </span>
            <p className="text-2xl font-bold font-mono tabular-nums">{stats.totalProjects}</p>
          </div>
          <div className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-4 space-y-1">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'vi' ? 'Video đã hoàn thành' : 'Completed Videos'}
            </span>
            <p className="text-2xl font-bold font-mono tabular-nums">{stats.completedVideos}</p>
          </div>
          <div className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-4 space-y-1">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'vi' ? 'Đang trong hàng đợi' : 'Queued / Rendering'}
            </span>
            <p className="text-2xl font-bold font-mono tabular-nums">{stats.renderingJobs}</p>
          </div>
          <div className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-4 flex items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5" />
                {lang === 'vi' ? 'Dung lượng lưu trữ' : 'Storage Used'}
              </span>
              <p className="text-xl font-bold font-mono tabular-nums truncate">{formatBytes(stats.storageBytes)}</p>
            </div>
            <button
              type="button"
              onClick={handleCleanup}
              disabled={busy}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#172033] dark:hover:bg-[#1e2942] border border-slate-200 dark:border-[#243047] min-h-[40px]"
              title={lang === 'vi' ? 'Xóa các file tạm không còn tham chiếu' : 'Remove unreferenced temporary files'}
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-500" />
              <span>{lang === 'vi' ? 'Dọn rác' : 'Cleanup'}</span>
            </button>
          </div>
        </section>

        <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">
                {lang === 'vi' ? 'Các phân xưởng sản xuất' : 'Production Studios'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                FFmpeg: {ffmpegAvailable ? (lang === 'vi' ? 'Sẵn sàng' : 'Ready') : 'Unavailable'} ·{' '}
                {lang === 'vi' ? 'Model mặc định' : 'Default model'}: {systemDefaults.defaultModel} ·{' '}
                {lang === 'vi' ? 'Tỷ lệ' : 'Ratio'}: {systemDefaults.defaultAspectRatio}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('connections')}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline min-h-[40px]"
            >
              {lang === 'vi' ? 'Cấu hình mặc định & Pool →' : 'System Defaults & Pool →'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {quickLaunchers.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className="p-4 text-left rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-[#172033] dark:hover:bg-[#1d2840] border border-slate-200 dark:border-[#243047] space-y-1.5 transition-colors"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Icon className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span>{lang === 'vi' ? item.titleVi : item.titleEn}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {lang === 'vi' ? item.descVi : item.descEn}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-[#243047] flex items-center justify-between">
            <h2 className="text-base font-semibold">
              {lang === 'vi' ? 'Nhật ký hoạt động gần đây' : 'Recent Activity Log'}
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {stats.totalAssets} {lang === 'vi' ? 'tài nguyên' : 'assets'}
            </span>
          </div>
          {usageLogs.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 dark:text-slate-400 text-center">
              {lang === 'vi' ? 'Chưa có nhật ký nào trong phiên này.' : 'No usage logs yet.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-[#243047]">
              {usageLogs.slice(0, 8).map((log) => (
                <div key={log.id} className="px-5 py-3 flex items-center justify-between gap-4 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{log.action}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{log.detail}</p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                    {new Date(log.createdAt).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-sm flex items-center gap-2.5 ${
            notice.isError
              ? 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-700/60 text-red-700 dark:text-red-200'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-700/60 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          {notice.isError ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Gemini Multi-Key Rotation Pool Status (Read-only server secrets) */}
        <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-base font-semibold flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-500" />
                <span>{lang === 'vi' ? 'Pool Xoay Vòng Gemini API (Server)' : 'Server Gemini API Key Rotation Pool'}</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {lang === 'vi'
                  ? 'Khóa API được bảo vệ phía máy chủ qua biến môi trường GEMINI_API_KEY / GEMINI_API_KEYS. Khi gặp giới hạn 429, hệ thống tự chuyển sang slot kế tiếp.'
                  : 'API keys stay strictly server-side via GEMINI_API_KEY / GEMINI_API_KEYS. Quota 429 automatically rotates to the next active slot.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetCooldown}
              disabled={busy}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#172033] dark:hover:bg-[#1d2840] border border-slate-200 dark:border-[#243047] min-h-[40px]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Đặt lại Cooldown' : 'Reset Cooldown'}</span>
            </button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-[#243047] border border-slate-200 dark:border-[#243047] rounded-lg">
            {pool.map((slot) => (
              <div key={slot.slotIndex} className="px-4 py-3 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium truncate">{slot.label}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {slot.status === 'active'
                      ? lang === 'vi'
                        ? 'Sẵn sàng'
                        : 'Active'
                      : slot.status === 'cooldown'
                        ? lang === 'vi'
                          ? 'Đang tạm nghỉ (429)'
                          : 'Cooldown'
                        : lang === 'vi'
                          ? 'Chưa gắn Secret trên Server'
                          : 'Not configured in Secrets'}{' '}
                    · Req: {slot.requestsCount} · Err: {slot.failureCount}
                  </p>
                  {slot.lastError && (
                    <p className="text-xs text-rose-500 truncate mt-0.5">{slot.lastError}</p>
                  )}
                </div>
                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded-md shrink-0 ${
                    slot.status === 'active'
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                      : slot.status === 'cooldown'
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                        : 'bg-slate-500/15 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {slot.status.toUpperCase()}
                </span>
              </div>
            ))}
          </div>

          <label className="flex items-center justify-between gap-3 p-3.5 rounded-lg bg-slate-50 dark:bg-[#172033] border border-slate-200 dark:border-[#243047] cursor-pointer">
            <div>
              <p className="text-sm font-medium">
                {lang === 'vi' ? 'Tự động xoay vòng Key khi quá tải' : 'Auto-rotate API keys on rate limit'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Áp dụng cho Story, Tạo ảnh hàng loạt & TTS' : 'Applies to Story, Batch Image & TTS'}
              </p>
            </div>
            <input
              type="checkbox"
              checked={systemDefaults.rotationEnabled}
              onChange={(e) => setSystemDefaults((s) => ({ ...s, rotationEnabled: e.target.checked }))}
              className="w-5 h-5 accent-indigo-600"
            />
          </label>
        </section>

        {/* Global System Defaults */}
        <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Sliders className="w-4 h-4 text-indigo-500" />
            <span>{lang === 'vi' ? 'Cài đặt mặc định toàn hệ thống' : 'Global Studio Defaults'}</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Model AI kịch bản' : 'Default AI Model'}
              </span>
              <select
                value={systemDefaults.defaultModel}
                onChange={(e) =>
                  setSystemDefaults((s) => ({
                    ...s,
                    defaultModel: e.target.value as SystemDefaults['defaultModel'],
                  }))
                }
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px]"
              >
                <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (Pro Reasoning)</option>
                <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite (Fast)</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Giọng đọc mặc định' : 'Default Voice'}
              </span>
              <select
                value={systemDefaults.defaultVoice}
                onChange={(e) =>
                  setSystemDefaults((s) => ({
                    ...s,
                    defaultVoice: e.target.value as SystemDefaults['defaultVoice'],
                  }))
                }
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px]"
              >
                <option value="Kore">Kore (Nữ truyền cảm)</option>
                <option value="Puck">Puck (Nam năng động)</option>
                <option value="Charon">Charon (Nam trầm ấm)</option>
                <option value="Fenrir">Fenrir (Mạnh mẽ điện ảnh)</option>
                <option value="Zephyr">Zephyr (Nhẹ nhàng kể chuyện)</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Tỷ lệ khung hình mặc định' : 'Default Aspect Ratio'}
              </span>
              <select
                value={systemDefaults.defaultAspectRatio}
                onChange={(e) =>
                  setSystemDefaults((s) => ({
                    ...s,
                    defaultAspectRatio: e.target.value as SystemDefaults['defaultAspectRatio'],
                  }))
                }
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px]"
              >
                <option value="9:16">9:16 (TikTok / Reels / Shorts)</option>
                <option value="16:9">16:9 (YouTube Ngang)</option>
                <option value="1:1">1:1 (Vuông Facebook/IG)</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Kiểu phụ đề mặc định' : 'Subtitle Style'}
              </span>
              <select
                value={systemDefaults.defaultSubtitleStyle}
                onChange={(e) =>
                  setSystemDefaults((s) => ({
                    ...s,
                    defaultSubtitleStyle: e.target.value as SystemDefaults['defaultSubtitleStyle'],
                  }))
                }
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px]"
              >
                <option value="two_tier_cyan">2 tầng Cyan & *Vàng nổi bật*</option>
                <option value="classic_clean">Cổ điển viền đen</option>
                <option value="karaoke_gold">Karaoke chữ lớn</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Nhạc nền mặc định' : 'Default Background Music'}
              </span>
              <select
                value={systemDefaults.defaultMusicPreset}
                onChange={(e) =>
                  setSystemDefaults((s) => ({
                    ...s,
                    defaultMusicPreset: e.target.value as SystemDefaults['defaultMusicPreset'],
                  }))
                }
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px]"
              >
                <option value="ambient_lofi">Ambient Lo-Fi nhẹ nhàng</option>
                <option value="upbeat_tech">Upbeat Tech sôi động</option>
                <option value="none">Không chèn nhạc mặc định</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Chế độ hàng đợi Render' : 'Render Queue Mode'}
              </span>
              <select
                value={systemDefaults.processingMode}
                onChange={(e) =>
                  setSystemDefaults((s) => ({
                    ...s,
                    processingMode: e.target.value as 'sequential' | 'parallel',
                  }))
                }
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px]"
              >
                <option value="sequential">Tuần tự (1 job/lần - An toàn CPU)</option>
                <option value="parallel">Song song ({systemDefaults.maxConcurrency} luồng)</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Số luồng tối đa (1-4)' : 'Max Concurrency (1-4)'}
              </span>
              <input
                type="number"
                min={1}
                max={4}
                value={systemDefaults.maxConcurrency}
                onChange={(e) =>
                  setSystemDefaults((s) => ({
                    ...s,
                    maxConcurrency: Math.max(1, Math.min(4, Number(e.target.value || 1))),
                  }))
                }
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px] font-mono tabular-nums"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Logo / Watermark kênh' : 'Channel Watermark Text'}
              </span>
              <input
                type="text"
                value={systemDefaults.channelLogoText}
                onChange={(e) => setSystemDefaults((s) => ({ ...s, channelLogoText: e.target.value }))}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px]"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={handleSaveDefaults}
            disabled={busy}
            className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg min-h-[44px]"
          >
            {busy
              ? lang === 'vi'
                ? 'Đang lưu...'
                : 'Saving...'
              : lang === 'vi'
                ? 'Lưu cài đặt mặc định toàn hệ thống'
                : 'Save Global Studio Defaults'}
          </button>
        </section>
      </div>
    </div>
  );
}
