import { useState } from 'react';
import { X, Check, Wand2, Film, Image as ImageIcon, ArrowRight, ArrowLeft } from 'lucide-react';
import type { MediaAsset, TimelineClip, VideoProject } from '../types/studio';

interface QuickEditModalProps {
  assets: MediaAsset[];
  apiFetch: (url: string, options?: RequestInit) => Promise<any>;
  onApplyDraft: (patch: Partial<VideoProject>, generatedVoiceAsset?: MediaAsset) => void;
  onClose: () => void;
}

const EDIT_STYLES = [
  {
    id: 'review_ban_hang',
    title: 'Review / Quảng cáo sản phẩm',
    desc: 'Mở đầu thu hút, nhịp nhanh 2 tầng chữ nổi bật, kèm lời kêu gọi hành động.',
  },
  {
    id: 'ke_chuyen_2_tang',
    title: 'Kể chuyện / Chia sẻ 2 tầng',
    desc: 'Phụ đề ngắt nhịp dễ đọc trên điện thoại, làm nổi bật từ khóa chính.',
  },
  {
    id: 'slideshow_anh',
    title: 'Slideshow ảnh nghệ thuật',
    desc: 'Trình chiếu bộ ảnh mượt mà kết hợp tiêu đề chuyển động và nhạc nền.',
  },
  {
    id: 'huong_dan_nhanh',
    title: 'Hướng dẫn từng bước',
    desc: 'Cấu trúc rõ ràng theo từng ý, tông màu tương phản cao dễ theo dõi.',
  },
] as const;

export function QuickEditModal({ assets, apiFetch, onApplyDraft, onClose }: QuickEditModalProps) {
  const visualAssets = assets.filter((a) => a.assetType === 'video' || a.assetType === 'image');
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedPaths, setSelectedPaths] = useState<string[]>(() =>
    visualAssets.slice(0, 6).map((a) => a.filePath)
  );
  const [editStyle, setEditStyle] = useState<string>('review_ban_hang');
  const [aspectRatio, setAspectRatio] = useState<'9:16' | '16:9' | '1:1'>('9:16');
  const [durationSeconds, setDurationSeconds] = useState<number>(12);
  const [voiceName, setVoiceName] = useState<string>('Kore');
  const [generateVoice, setGenerateVoice] = useState<boolean>(true);
  const [topic, setTopic] = useState<string>(
    'Giới thiệu mẹo dựng video ngắn chuyên nghiệp, tiết kiệm thời gian và hoàn toàn tự chủ trên trình duyệt.'
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [draftResult, setDraftResult] = useState<{
    title: string;
    headlineText: string;
    bodyText: string;
    voiceScript: string;
    subtitlesSrt: string;
    templateTheme: VideoProject['templateTheme'];
    motionStyle: VideoProject['motionStyle'];
    colorFilter: VideoProject['colorFilter'];
    sceneNotes: string[];
    voiceAsset?: MediaAsset;
  } | null>(null);

  function togglePath(filePath: string) {
    setSelectedPaths((prev) =>
      prev.includes(filePath) ? prev.filter((p) => p !== filePath) : [...prev, filePath]
    );
  }

  async function handleAnalyzeAndBuild() {
    setError('');
    setBusy(true);
    try {
      const chosenAssets = visualAssets.filter((a) => selectedPaths.includes(a.filePath));
      const res = await apiFetch('/api/studio/ai/quick-edit', {
        method: 'POST',
        body: JSON.stringify({
          topic,
          editStyle,
          aspectRatio,
          durationSeconds,
          assetNames: chosenAssets.map((a) => `${a.assetType === 'video' ? '[Video]' : '[Ảnh]'} ${a.originalName}`),
        }),
      });

      let voiceAsset: MediaAsset | undefined;
      if (generateVoice && res.voiceScript) {
        try {
          const ttsRes = await apiFetch('/api/studio/ai/tts', {
            method: 'POST',
            body: JSON.stringify({
              text: res.voiceScript,
              voiceName,
              style: 'Đọc tự nhiên, rõ nét, thu hút người xem video ngắn',
            }),
          });
          voiceAsset = ttsRes.asset;
        } catch {
          // Keep draft even if TTS fails; user can inspect and retry TTS in Inspector
        }
      }

      setDraftResult({
        title: res.title || 'Dự án Dựng nhanh AI',
        headlineText: res.headlineText || 'Điểm nổi bật',
        bodyText: res.bodyText || topic,
        voiceScript: res.voiceScript || '',
        subtitlesSrt: res.subtitlesSrt || '',
        templateTheme: ['cobalt_night', 'emerald_studio', 'amber_cinema', 'crimson_stage'].includes(
          res.templateTheme
        )
          ? res.templateTheme
          : 'cobalt_night',
        motionStyle: ['none', 'fade', 'slide_up', 'pulse'].includes(res.motionStyle)
          ? res.motionStyle
          : 'slide_up',
        colorFilter: ['none', 'warm_cinema', 'high_contrast', 'cool_tone'].includes(res.colorFilter)
          ? res.colorFilter
          : 'none',
        sceneNotes: Array.isArray(res.sceneNotes) ? res.sceneNotes : [],
        voiceAsset,
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function handleCommitToTimeline() {
    if (!draftResult) return;
    const chosenAssets = visualAssets.filter((a) => selectedPaths.includes(a.filePath));
    const clips: TimelineClip[] = chosenAssets.map((a) => ({
      path: a.filePath,
      type: a.assetType === 'video' ? 'video' : 'image',
      label: a.originalName,
    }));

    onApplyDraft(
      {
        title: draftResult.title,
        mode: clips.length > 0 ? 'image_slideshow' : 'text_template',
        aspectRatio,
        durationSeconds,
        templateTheme: draftResult.templateTheme,
        colorFilter: draftResult.colorFilter,
        headlineText: draftResult.headlineText,
        bodyText: draftResult.bodyText,
        motionStyle: draftResult.motionStyle,
        images: clips.filter((c) => c.type === 'image').map((c) => c.path),
        clips,
        subtitlesSrt: draftResult.subtitlesSrt,
        voicePath: draftResult.voiceAsset?.filePath || '',
      },
      draftResult.voiceAsset
    );
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-[#121826] border border-[#243047] rounded-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 border-b border-[#243047] flex items-center justify-between">
          <div className="space-y-0.5">
            <h2 className="text-base font-semibold text-white">Dựng nhanh AI (4 bước)</h2>
            <p className="text-xs text-slate-400">
              AI hỗ trợ sắp xếp bản dựng nháp, phụ đề 2 tầng và giọng đọc — bạn giữ toàn quyền chỉnh sửa trên Timeline.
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

        {/* 4-Step Tabs */}
        <div className="grid grid-cols-4 border-b border-[#243047] bg-[#0B0F17] text-xs font-semibold">
          {(
            [
              [1, '1. Chọn nguồn'],
              [2, '2. Kiểu dựng'],
              [3, '3. Cấu hình'],
              [4, '4. Bản dựng nháp'],
            ] as const
          ).map(([n, label]) => (
            <button
              key={n}
              type="button"
              onClick={() => setStep(n)}
              className={`py-3 px-2 text-center border-b-2 transition-colors ${
                step === n
                  ? 'border-blue-500 text-white bg-[#121826]'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-950/50 border border-red-700/60 text-xs text-red-200">
              {error}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-200">
                  Chọn video / hình ảnh từ Kho Media ({selectedPaths.length} đã chọn)
                </p>
                {visualAssets.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedPaths(
                        selectedPaths.length === visualAssets.length ? [] : visualAssets.map((a) => a.filePath)
                      )
                    }
                    className="text-xs text-blue-400 hover:underline font-medium"
                  >
                    {selectedPaths.length === visualAssets.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                  </button>
                )}
              </div>

              {visualAssets.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#0B0F17] border border-[#243047] text-center space-y-1.5">
                  <p className="text-sm text-slate-300">Chưa có tệp video hoặc ảnh nào được tải lên.</p>
                  <p className="text-xs text-slate-400">
                    Bạn vẫn có thể sang Bước 2 để AI dựng video dạng Văn bản theo mẫu, hoặc đóng bảng này để tải thêm Media.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {visualAssets.map((asset) => {
                    const active = selectedPaths.includes(asset.filePath);
                    return (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() => togglePath(asset.filePath)}
                        className={`p-2 rounded-lg border text-left transition-colors space-y-2 ${
                          active
                            ? 'bg-blue-600/15 border-blue-500'
                            : 'bg-[#0B0F17] border-[#243047] hover:border-slate-500'
                        }`}
                      >
                        <div className="aspect-video bg-black rounded overflow-hidden flex items-center justify-center relative">
                          {asset.assetType === 'video' ? (
                            <video src={asset.filePath} className="w-full h-full object-cover" muted />
                          ) : (
                            <img src={asset.filePath} alt={asset.originalName} className="w-full h-full object-cover" />
                          )}
                          <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded bg-black/70 flex items-center justify-center text-white">
                            {active ? (
                              <Check className="w-3.5 h-3.5 text-blue-400" />
                            ) : asset.assetType === 'video' ? (
                              <Film className="w-3 h-3" />
                            ) : (
                              <ImageIcon className="w-3 h-3" />
                            )}
                          </span>
                        </div>
                        <p className="text-xs text-slate-200 truncate">{asset.originalName}</p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {EDIT_STYLES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setEditStyle(st.id)}
                  className={`p-4 rounded-xl border text-left space-y-1.5 transition-colors ${
                    editStyle === st.id
                      ? 'bg-blue-600/15 border-blue-500'
                      : 'bg-[#0B0F17] border-[#243047] hover:border-slate-500'
                  }`}
                >
                  <h3 className="text-sm font-semibold text-white">{st.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{st.desc}</p>
                </button>
              ))}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1 text-xs font-medium text-slate-300">
                  <span>Tỷ lệ khung hình</span>
                  <select
                    value={aspectRatio}
                    onChange={(e) => setAspectRatio(e.target.value as '9:16' | '16:9' | '1:1')}
                    className="w-full px-3 py-2 bg-[#0B0F17] border border-[#243047] rounded-lg text-sm text-white min-h-[42px]"
                  >
                    <option value="9:16">9:16 (TikTok / Reels / Shorts)</option>
                    <option value="16:9">16:9 (YouTube / Ngang)</option>
                    <option value="1:1">1:1 (Vuông)</option>
                  </select>
                </label>

                <label className="block space-y-1 text-xs font-medium text-slate-300">
                  <span>Thời lượng mục tiêu (giây)</span>
                  <input
                    type="number"
                    min={5}
                    max={45}
                    value={durationSeconds}
                    onChange={(e) => setDurationSeconds(Math.max(5, Math.min(45, Number(e.target.value || 12))))}
                    className="w-full px-3 py-2 bg-[#0B0F17] border border-[#243047] rounded-lg text-sm text-white min-h-[42px]"
                  />
                </label>

                <label className="block space-y-1 text-xs font-medium text-slate-300">
                  <span>Giọng đọc AI (TTS)</span>
                  <select
                    value={voiceName}
                    onChange={(e) => setVoiceName(e.target.value)}
                    className="w-full px-3 py-2 bg-[#0B0F17] border border-[#243047] rounded-lg text-sm text-white min-h-[42px]"
                  >
                    <option value="Kore">Kore (Nữ rõ nét)</option>
                    <option value="Zephyr">Zephyr (Nữ tự nhiên)</option>
                    <option value="Puck">Puck (Nam năng động)</option>
                    <option value="Charon">Charon (Nam trầm ấm)</option>
                    <option value="Fenrir">Fenrir (Nam dứt khoát)</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1 text-xs font-medium text-slate-300">
                <span>Chủ đề / Kịch bản / Yêu cầu nội dung cho AI</span>
                <textarea
                  rows={4}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Ví dụ: Review sản phẩm đèn bàn học chống cận, nhấn mạnh giá ưu đãi hôm nay..."
                  className="w-full p-3 bg-[#0B0F17] border border-[#243047] rounded-lg text-sm text-white"
                />
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={generateVoice}
                  onChange={(e) => setGenerateVoice(e.target.checked)}
                />
                <span>Tự động tạo luôn file giọng đọc AI (WAV) đặt vào track A2 trên Timeline</span>
              </label>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              {!draftResult ? (
                <div className="p-6 rounded-xl bg-[#0B0F17] border border-[#243047] text-center space-y-3">
                  <p className="text-sm text-slate-300">
                    Sẵn sàng phân tích {selectedPaths.length} tệp media và sinh kịch bản + phụ đề 2 tầng + giọng đọc.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleAnalyzeAndBuild}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg min-h-[44px]"
                  >
                    <Wand2 className="w-4 h-4" />
                    <span>{busy ? 'AI đang phân tích & dựng nháp...' : 'Phân tích AI & Tạo bản dựng nháp'}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-lg bg-[#0B0F17] border border-[#243047] space-y-1.5">
                      <p className="text-xs font-semibold text-slate-400">Tiêu đề & Kịch bản nháp</p>
                      <p className="text-sm font-semibold text-white">{draftResult.title}</p>
                      <p className="text-xs text-sky-400">Chữ động: {draftResult.headlineText}</p>
                      <p className="text-xs text-slate-300">{draftResult.voiceScript}</p>
                    </div>
                    <div className="p-3.5 rounded-lg bg-[#0B0F17] border border-[#243047] space-y-1.5">
                      <p className="text-xs font-semibold text-slate-400">Phân cảnh đề xuất</p>
                      <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
                        {draftResult.sceneNotes.map((n, i) => (
                          <li key={i}>{n}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <div className="p-3.5 rounded-lg bg-[#0B0F17] border border-[#243047] space-y-1.5">
                    <p className="text-xs font-semibold text-slate-400">Phụ đề SRT 2 tầng đã tạo</p>
                    <pre className="text-xs font-mono text-slate-200 whitespace-pre-wrap max-h-40 overflow-y-auto">
                      {draftResult.subtitlesSrt}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#243047] flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#172033] hover:bg-slate-800 disabled:opacity-40 border border-[#243047] text-slate-200 text-xs font-semibold rounded-lg min-h-[40px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại</span>
          </button>

          <div className="flex items-center gap-2">
            {step < 4 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : s))}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg min-h-[40px]"
              >
                <span>Tiếp tục</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : draftResult ? (
              <button
                type="button"
                onClick={handleCommitToTimeline}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg min-h-[40px]"
              >
                <Check className="w-4 h-4" />
                <span>Tạo & Đưa xuống Timeline</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={handleAnalyzeAndBuild}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold rounded-lg min-h-[40px]"
              >
                <Wand2 className="w-4 h-4" />
                <span>{busy ? 'Đang dựng nháp...' : 'Phân tích AI ngay'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
