import { useState } from 'react';
import {
  Download,
  Trash2,
  Tag,
  Search,
  Pause,
  Play,
  RotateCcw,
  XCircle,
  X,
  FolderKanban,
} from 'lucide-react';
import type {
  LangCode,
  LibraryFilter,
  MediaAsset,
  RenderJob,
  VideoProject,
} from '../types/studio';

interface MediaLibraryAndQueueProps {
  lang: LangCode;
  projects: VideoProject[];
  assets: MediaAsset[];
  libraryFilter: LibraryFilter;
  setLibraryFilter: (f: LibraryFilter) => void;
  onOpenProject: (p: VideoProject) => void;
  onDeleteProject: (id: string) => Promise<void>;
  onStartNewProject: () => void;
  apiFetch: (url: string, options?: RequestInit) => Promise<any>;
  onAssetsChanged: () => Promise<void>;
}

export function MediaLibraryView({
  lang,
  projects,
  assets,
  libraryFilter,
  setLibraryFilter,
  onOpenProject,
  onDeleteProject,
  onStartNewProject,
  apiFetch,
  onAssetsChanged,
}: MediaLibraryAndQueueProps) {
  const [assetFilter, setAssetFilter] = useState<'all' | 'video' | 'image' | 'audio'>('all');
  const [assetQuery, setAssetQuery] = useState('');
  const [editingTagId, setEditingTagId] = useState('');
  const [tagDraft, setTagDraft] = useState('');

  const filteredProjects = projects.filter((p) => {
    if (libraryFilter === 'real') return !p.isDemo;
    if (libraryFilter === 'demo') return p.isDemo;
    return true;
  });

  const filteredAssets = assets.filter((a) => {
    if (assetFilter === 'video' && a.assetType !== 'video') return false;
    if (assetFilter === 'image' && a.assetType !== 'image') return false;
    if (assetFilter === 'audio' && a.assetType !== 'audio' && a.assetType !== 'voice') return false;
    if (assetQuery.trim()) {
      const q = assetQuery.trim().toLowerCase();
      const hitName = a.originalName.toLowerCase().includes(q);
      const hitTag = (a.tags || []).some((t) => t.toLowerCase().includes(q));
      return hitName || hitTag;
    }
    return true;
  });

  async function saveTags(assetId: string) {
    const tags = tagDraft
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    await apiFetch(`/api/pro/assets/${assetId}`, {
      method: 'PATCH',
      body: JSON.stringify({ tags }),
    });
    setEditingTagId('');
    await onAssetsChanged();
  }

  async function deleteAsset(assetId: string) {
    await apiFetch(`/api/pro/assets/${assetId}`, { method: 'DELETE' });
    await onAssetsChanged();
  }

  return (
    <div className="space-y-6">
      {/* NLE Projects */}
      <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold">
              {lang === 'vi' ? 'Dự án NLE & Video đã xuất' : 'NLE Projects & Exported Videos'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'vi'
                ? 'Xem trước, chỉnh sửa trên Timeline hoặc tải tệp MP4 trực tiếp.'
                : 'Preview, reopen in Timeline, or download MP4 directly.'}
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg">
            {(
              [
                ['all', lang === 'vi' ? 'Tất cả' : 'All'],
                ['real', lang === 'vi' ? 'Của bạn' : 'Yours'],
                ['demo', 'Demo'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setLibraryFilter(id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md min-h-[36px] ${
                  libraryFilter === id ? 'bg-indigo-600 text-white' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filteredProjects.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {lang === 'vi' ? 'Chưa có dự án nào.' : 'No projects in this filter.'}
            </p>
            <button
              type="button"
              onClick={onStartNewProject}
              className="px-4 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg min-h-[40px]"
            >
              {lang === 'vi' ? 'Tạo dự án mới' : 'Create New Project'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredProjects.map((p) => (
              <article
                key={p.id}
                className="bg-slate-50 dark:bg-[#172033] border border-slate-200 dark:border-[#243047] rounded-xl p-4 flex flex-col gap-3"
              >
                <div className="aspect-video bg-black rounded-lg overflow-hidden flex items-center justify-center">
                  {p.outputMp4Path ? (
                    <video controls preload="metadata" className="w-full h-full object-cover" src={p.outputMp4Path} />
                  ) : (
                    <span className="text-xs text-slate-400 px-3 text-center">
                      {p.isDemo ? 'DEMO (Chưa xuất MP4)' : 'Bản nháp'}
                    </span>
                  )}
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold truncate">{p.title}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {p.aspectRatio} · {p.durationSeconds}s {p.isDemo ? '· DEMO' : ''}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenProject(p)}
                    className="px-3 py-1.5 text-xs font-semibold bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[36px]"
                  >
                    {lang === 'vi' ? 'Mở Timeline' : 'Open NLE'}
                  </button>
                  {p.outputMp4Path && (
                    <a
                      href={p.outputMp4Path}
                      download={`${p.title || 'video'}.mp4`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-indigo-600 text-white rounded-lg min-h-[36px]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>MP4</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteProject(p.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-rose-500/15 text-rose-600 dark:text-rose-300 rounded-lg min-h-[36px]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{lang === 'vi' ? 'Xóa' : 'Delete'}</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Raw & AI Media Assets Library */}
      <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-indigo-500" />
            <span>{lang === 'vi' ? 'Kho tài nguyên Media & Sản phẩm AI' : 'Media & Generated Assets Vault'}</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={assetQuery}
                onChange={(e) => setAssetQuery(e.target.value)}
                placeholder={lang === 'vi' ? 'Lọc theo tên hoặc tag...' : 'Filter name or tag...'}
                className="pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-xs min-h-[36px]"
              />
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-xs">
              {(['all', 'video', 'image', 'audio'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setAssetFilter(cat)}
                  className={`px-2.5 py-1 rounded font-semibold ${
                    assetFilter === cat ? 'bg-indigo-600 text-white' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {cat.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredAssets.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-8">
            {lang === 'vi' ? 'Chưa có tài nguyên nào khớp bộ lọc.' : 'No matching assets.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredAssets.map((a) => (
              <div
                key={a.id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-[#172033] border border-slate-200 dark:border-[#243047] space-y-2.5 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  {a.assetType === 'image' && (
                    <img src={a.filePath} alt={a.originalName} className="w-full h-36 object-cover rounded-lg bg-black" />
                  )}
                  {a.assetType === 'video' && (
                    <video controls preload="metadata" src={a.filePath} className="w-full h-36 object-cover rounded-lg bg-black" />
                  )}
                  {(a.assetType === 'audio' || a.assetType === 'voice') && (
                    <div className="h-24 flex items-center justify-center bg-slate-200/60 dark:bg-[#0B0F17] rounded-lg px-2">
                      <audio controls src={a.filePath} className="w-full" />
                    </div>
                  )}
                  <p className="text-xs font-semibold truncate" title={a.originalName}>
                    {a.originalName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                    {a.assetType.toUpperCase()} {(a.tags || []).length > 0 ? `· ${(a.tags || []).join(', ')}` : ''}
                  </p>
                </div>

                {editingTagId === a.id ? (
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={tagDraft}
                      onChange={(e) => setTagDraft(e.target.value)}
                      placeholder="tag1, tag2"
                      className="flex-1 px-2 py-1 text-xs bg-white dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded"
                    />
                    <button
                      type="button"
                      onClick={() => saveTags(a.id)}
                      className="px-2 py-1 bg-indigo-600 text-white text-xs rounded"
                    >
                      OK
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200 dark:border-[#243047]">
                    <div className="flex items-center gap-1.5">
                      <a
                        href={a.filePath}
                        download={a.originalName}
                        className="p-1.5 rounded-md bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] text-xs"
                        title="Tải xuống"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTagId(a.id);
                          setTagDraft((a.tags || []).join(', '));
                        }}
                        className="p-1.5 rounded-md bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] text-xs"
                        title="Gắn thẻ"
                      >
                        <Tag className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteAsset(a.id)}
                      className="p-1.5 rounded-md text-rose-500 hover:bg-rose-500/10"
                      title="Xóa tài nguyên"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

interface BackgroundQueueDrawerProps {
  open: boolean;
  onClose: () => void;
  lang: LangCode;
  jobs: RenderJob[];
  queuePaused: boolean;
  apiFetch: (url: string, options?: RequestInit) => Promise<any>;
  onJobsChanged: () => Promise<void>;
}

export function BackgroundQueueDrawer({
  open,
  onClose,
  lang,
  jobs,
  queuePaused,
  apiFetch,
  onJobsChanged,
}: BackgroundQueueDrawerProps) {
  if (!open) return null;

  async function jobAction(jobId: string, action: string) {
    try {
      await apiFetch(`/api/pro/jobs/${jobId}/action`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      await onJobsChanged();
    } catch {}
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
      <div className="w-full max-w-md bg-white dark:bg-[#121826] border-l border-slate-200 dark:border-[#243047] h-full flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#243047] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">
              {lang === 'vi' ? 'Hàng đợi xử lý chạy nền' : 'Background Render Queue'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {jobs.length} {lang === 'vi' ? 'tác vụ' : 'jobs'} · {queuePaused ? 'PAUSED' : 'RUNNING'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => jobAction('global', queuePaused ? 'resume_queue' : 'pause_queue')}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-[#172033] border border-slate-200 dark:border-[#243047] min-h-[36px]"
            >
              {queuePaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span>{queuePaused ? (lang === 'vi' ? 'Tiếp tục' : 'Resume') : lang === 'vi' ? 'Tạm dừng' : 'Pause'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
              aria-label="Đóng hàng đợi"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {jobs.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-12">
              {lang === 'vi' ? 'Hàng đợi đang trống.' : 'No background jobs yet.'}
            </p>
          ) : (
            jobs.map((job) => (
              <div
                key={job.id}
                className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#172033] border border-slate-200 dark:border-[#243047] space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm truncate">{job.title}</p>
                    <p className="text-slate-500 dark:text-slate-400">
                      {job.kind.toUpperCase()} · {job.currentStep}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums font-semibold shrink-0">
                    {job.progress}%
                  </span>
                </div>

                <div className="h-1.5 rounded bg-slate-200 dark:bg-[#0B0F17] overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      job.status === 'failed'
                        ? 'bg-rose-500'
                        : job.status === 'completed'
                          ? 'bg-emerald-500'
                          : 'bg-indigo-600'
                    }`}
                    style={{ width: `${job.progress}%` }}
                  />
                </div>

                {job.error && <p className="text-rose-500">{job.error}</p>}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="font-mono uppercase text-[11px] text-slate-500 dark:text-slate-400">
                    {job.status}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {job.outputPath && (
                      <a
                        href={job.outputPath}
                        download={`${job.title.slice(0, 28)}.${job.kind === 'batch_image' ? 'png' : 'mp4'}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 text-white font-semibold rounded-md"
                      >
                        <Download className="w-3 h-3" />
                        <span>{lang === 'vi' ? 'Tải về' : 'Download'}</span>
                      </a>
                    )}
                    {(job.status === 'failed' || job.status === 'cancelled') && (
                      <button
                        type="button"
                        onClick={() => jobAction(job.id, 'retry')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-600 text-white font-semibold rounded-md"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{lang === 'vi' ? 'Thử lại' : 'Retry'}</span>
                      </button>
                    )}
                    {(job.status === 'pending' || job.status === 'processing') && (
                      <button
                        type="button"
                        onClick={() => jobAction(job.id, 'cancel')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-500/15 text-rose-500 font-semibold rounded-md"
                      >
                        <XCircle className="w-3 h-3" />
                        <span>{lang === 'vi' ? 'Hủy' : 'Cancel'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
