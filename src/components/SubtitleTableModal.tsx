import { useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import type { SrtCue } from '../types/studio';
import { formatSrtTime, parseSrt, parseSrtTime, serializeSrt } from '../utils/srt';

interface SubtitleTableModalProps {
  subtitlesSrt: string;
  onApply: (nextSrt: string) => void;
  onClose: () => void;
}

export function SubtitleTableModal({ subtitlesSrt, onApply, onClose }: SubtitleTableModalProps) {
  const [rows, setRows] = useState<SrtCue[]>(() => {
    const parsed = parseSrt(subtitlesSrt);
    return parsed.length > 0
      ? parsed
      : [{ index: 1, start: 0.5, end: 3.5, text: 'Câu mở đầu / *TỪ KHÓA NỔI BẬT*' }];
  });

  function updateRow(idx: number, patch: Partial<SrtCue>) {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  }

  function addRow() {
    const lastEnd = rows.length > 0 ? rows[rows.length - 1].end : 0;
    setRows((prev) => [
      ...prev,
      {
        index: prev.length + 1,
        start: Number((lastEnd + 0.2).toFixed(2)),
        end: Number((lastEnd + 3.2).toFixed(2)),
        text: 'Dòng 1 / *Từ khóa*',
      },
    ]);
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-[#121826] border border-[#243047] rounded-xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-5 py-4 border-b border-[#243047] flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-white">Sửa phụ đề 2 dòng (dạng bảng)</h3>
            <p className="text-xs text-slate-400">
              Dùng dấu <span className="font-mono text-slate-200">/</span> để xuống dòng và{' '}
              <span className="font-mono text-sky-400">*chữ to*</span> để làm nổi bật từ khóa.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-lg min-h-[40px] min-w-[40px] flex items-center justify-center"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-2.5 flex-1">
          {rows.map((row, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 sm:grid-cols-[50px_115px_115px_minmax(0,1fr)_40px] gap-2 items-center p-2.5 rounded-lg bg-[#0B0F17] border border-[#243047]"
            >
              <span className="text-xs font-mono tabular-nums text-slate-400">#{idx + 1}</span>
              <input
                type="text"
                value={formatSrtTime(row.start)}
                onChange={(e) => updateRow(idx, { start: parseSrtTime(e.target.value) })}
                className="px-2 py-1.5 bg-[#121826] border border-[#243047] rounded text-xs font-mono text-slate-100 min-h-[38px]"
                title="Thời gian bắt đầu"
              />
              <input
                type="text"
                value={formatSrtTime(row.end)}
                onChange={(e) => updateRow(idx, { end: parseSrtTime(e.target.value) })}
                className="px-2 py-1.5 bg-[#121826] border border-[#243047] rounded text-xs font-mono text-slate-100 min-h-[38px]"
                title="Thời gian kết thúc"
              />
              <input
                type="text"
                value={row.text}
                onChange={(e) => updateRow(idx, { text: e.target.value })}
                className="px-2.5 py-1.5 bg-[#121826] border border-[#243047] rounded text-xs text-white min-h-[38px]"
                placeholder="Nội dung phụ đề"
              />
              <button
                type="button"
                onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                className="p-2 text-red-400 hover:text-red-300 rounded min-h-[38px] flex items-center justify-center"
                title="Xóa dòng"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="px-5 py-3.5 border-t border-[#243047] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#172033] hover:bg-slate-800 border border-[#243047] text-slate-200 text-xs font-semibold rounded-lg min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm thẻ phụ đề</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-[#172033] hover:bg-slate-800 border border-[#243047] text-slate-200 text-xs font-semibold rounded-lg min-h-[40px]"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(serializeSrt(rows));
                onClose();
              }}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg min-h-[40px]"
            >
              Áp dụng vào Timeline
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
