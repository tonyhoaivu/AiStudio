import { useState } from 'react';
import {
  GitBranch,
  ArrowUp,
  ArrowDown,
  Play,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import type { LangCode, SystemDefaults, WorkflowNodeConfig } from '../types/studio';
import { VISUAL_STYLES_20 } from '../utils/i18n';

interface NodeWorkflowStudioProps {
  lang: LangCode;
  systemDefaults: SystemDefaults;
  apiFetch: (url: string, options?: RequestInit) => Promise<any>;
  onJobsChanged: () => Promise<void>;
}

const INITIAL_NODES: WorkflowNodeConfig[] = [
  { id: 'n1', kind: 'script', label: '1. Kịch bản & Phân cảnh AI', enabled: true, params: { scenes: 2 } },
  { id: 'n2', kind: 'visual', label: '2. Phong cách hình ảnh', enabled: true, params: { style: VISUAL_STYLES_20[0] } },
  { id: 'n3', kind: 'voice', label: '3. Giọng đọc AI (TTS)', enabled: true, params: { voice: 'Kore' } },
  { id: 'n4', kind: 'subtitles', label: '4. Phụ đề 2 tầng ASS', enabled: true, params: { size: 44 } },
  { id: 'n5', kind: 'music', label: '5. Trộn nhạc nền WAV', enabled: true, params: { preset: 'ambient_lofi' } },
  { id: 'n6', kind: 'export', label: '6. Xuất Video MP4 FFmpeg', enabled: true, params: { ratio: '9:16' } },
];

export function NodeWorkflowStudio({
  lang,
  systemDefaults,
  apiFetch,
  onJobsChanged,
}: NodeWorkflowStudioProps) {
  const [nodes, setNodes] = useState<WorkflowNodeConfig[]>(INITIAL_NODES);
  const [title, setTitle] = useState('Quy trình Video tự động #1');
  const [prompt, setPrompt] = useState('Kể câu chuyện 15 giây về thói quen đọc sách mỗi sáng giúp thay đổi tư duy');
  const [aspectRatio, setAspectRatio] = useState<'9:16' | '16:9' | '1:1'>(systemDefaults.defaultAspectRatio);
  const [resolution, setResolution] = useState<'720p' | '1080p'>('720p');
  const [stylePreset, setStylePreset] = useState(VISUAL_STYLES_20[0]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);

  function moveNode(index: number, delta: -1 | 1) {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= nodes.length) return;
    setNodes((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  }

  function toggleNode(id: string) {
    setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, enabled: !n.enabled } : n)));
  }

  async function handleExecute() {
    if (prompt.trim().length < 4) {
      setNotice({ text: lang === 'vi' ? 'Vui lòng nhập nội dung đầu vào.' : 'Enter workflow input prompt.', isError: true });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch('/api/pro/workflow/execute', {
        method: 'POST',
        body: JSON.stringify({
          title,
          prompt,
          aspectRatio,
          resolution,
          stylePreset,
          nodes,
        }),
      });
      await onJobsChanged();
      setNotice({
        text:
          lang === 'vi'
            ? `Đã khởi chạy Workflow "${res.job.title}" trong hàng đợi nền.`
            : `Started workflow "${res.job.title}" in background queue.`,
        isError: false,
      });
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setBusy(false);
    }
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

      <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-indigo-500" />
              <span>{lang === 'vi' ? 'Workflow Dựng Video Dạng Khối (Pipeline)' : 'Modular Node Video Workflow'}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'vi'
                ? 'Sắp xếp thứ tự thực thi và bật/tắt từng khối xử lý trước khi đẩy vào hàng đợi FFmpeg.'
                : 'Reorder and toggle processing nodes before sending the pipeline to the background MP4 queue.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleExecute}
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg min-h-[42px]"
          >
            <Play className="w-4 h-4" />
            <span>{lang === 'vi' ? 'Chạy Workflow (Xuất MP4)' : 'Run Workflow Pipeline'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-sm">
          <label className="space-y-1">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'vi' ? 'Tên Pipeline' : 'Pipeline Name'}
            </span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[40px]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'vi' ? 'Phong cách hình ảnh' : 'Visual Style'}
            </span>
            <select
              value={stylePreset}
              onChange={(e) => setStylePreset(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[40px]"
            >
              {VISUAL_STYLES_20.slice(0, 10).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Tỷ lệ' : 'Ratio'}
              </span>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as '9:16' | '16:9' | '1:1')}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[40px]"
              >
                <option value="9:16">9:16</option>
                <option value="16:9">16:9</option>
                <option value="1:1">1:1</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Độ phân giải' : 'Resolution'}
              </span>
              <select
                value={resolution}
                onChange={(e) => setResolution(e.target.value as '720p' | '1080p')}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[40px]"
              >
                <option value="720p">720p</option>
                <option value="1080p">1080p</option>
              </select>
            </label>
          </div>
        </div>

        <textarea
          rows={2}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={lang === 'vi' ? 'Ý tưởng đầu vào cho Pipeline...' : 'Pipeline input prompt...'}
          className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-sm"
        />

        {/* Visual Node Chain */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 pt-2">
          {nodes.map((node, idx) => (
            <div
              key={node.id}
              className={`p-4 rounded-xl border transition-colors flex flex-col justify-between gap-3 ${
                node.enabled
                  ? 'bg-slate-50 dark:bg-[#172033] border-indigo-500/50'
                  : 'bg-slate-100/60 dark:bg-[#0B0F17] border-slate-200 dark:border-[#243047] opacity-60'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-mono text-indigo-500 font-semibold">
                    NODE #{idx + 1} · {node.kind.toUpperCase()}
                  </p>
                  <p className="text-sm font-semibold mt-0.5">{node.label}</p>
                </div>
                <input
                  type="checkbox"
                  checked={node.enabled}
                  onChange={() => toggleNode(node.id)}
                  className="w-5 h-5 accent-indigo-600 cursor-pointer"
                  aria-label={`Bật/tắt ${node.label}`}
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-[#243047] text-xs">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveNode(idx, -1)}
                    disabled={idx === 0}
                    className="p-1.5 rounded-md bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] disabled:opacity-40"
                    title="Đẩy lên"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveNode(idx, 1)}
                    disabled={idx === nodes.length - 1}
                    className="p-1.5 rounded-md bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] disabled:opacity-40"
                    title="Đẩy xuống"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
                {idx < nodes.length - 1 && (
                  <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                    <span>{lang === 'vi' ? 'Chuyển tiếp' : 'Next'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
