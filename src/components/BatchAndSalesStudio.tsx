import { useState } from 'react';
import {
  Layers,
  ShoppingBag,
  Image as ImageIcon,
  Send,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import type { LangCode, MediaAsset, SystemDefaults } from '../types/studio';
import { VISUAL_STYLES_20 } from '../utils/i18n';

interface BatchAndSalesStudioProps {
  lang: LangCode;
  assets: MediaAsset[];
  systemDefaults: SystemDefaults;
  apiFetch: (url: string, options?: RequestInit) => Promise<any>;
  onJobsChanged: () => Promise<void>;
  onAssetsChanged: () => Promise<void>;
}

export function BatchAndSalesStudio({
  lang,
  assets,
  systemDefaults,
  apiFetch,
  onJobsChanged,
  onAssetsChanged,
}: BatchAndSalesStudioProps) {
  // Batch queue state
  const [batchText, setBatchText] = useState(
    'Chú mèo phi hành gia lơ lửng giữa dải ngân hà\nQuán cà phê Sài Gòn buổi sớm mưa nhẹ, ánh nắng xuyên qua cửa kính\nPhòng studio quay review công nghệ ánh sáng neon tím xanh'
  );
  const [batchMode, setBatchMode] = useState<'batch_video' | 'batch_image'>('batch_video');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16' | '1:1'>(systemDefaults.defaultAspectRatio);
  const [resolution, setResolution] = useState<'720p' | '1080p'>('720p');
  const [clipDuration, setClipDuration] = useState(6);
  const [stylePreset, setStylePreset] = useState(VISUAL_STYLES_20[0]);

  // Quick single AI image
  const [singlePrompt, setSinglePrompt] = useState('');
  const [generatedImage, setGeneratedImage] = useState<MediaAsset | null>(null);

  // Quick Sales Ad state
  const [productName, setProductName] = useState('');
  const [pricePromo, setPricePromo] = useState('');
  const [highlights, setHighlights] = useState('');
  const [productImagePath, setProductImagePath] = useState('');
  const [adDuration, setAdDuration] = useState(12);
  const [enqueueAd, setEnqueueAd] = useState(true);
  const [salesResult, setSalesResult] = useState<{
    title: string;
    hook: string;
    voiceScript: string;
    cta: string;
    srt: string;
  } | null>(null);

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);

  const imageAssets = assets.filter((a) => a.assetType === 'image');

  async function handleEnqueueBatch() {
    const prompts = batchText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (prompts.length === 0) {
      setNotice({
        text: lang === 'vi' ? 'Vui lòng nhập ít nhất 1 dòng prompt.' : 'Please enter at least 1 prompt line.',
        isError: true,
      });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch('/api/pro/batch/enqueue', {
        method: 'POST',
        body: JSON.stringify({
          prompts,
          mode: batchMode,
          aspectRatio,
          resolution,
          clipDuration,
          stylePreset,
        }),
      });
      await onJobsChanged();
      setNotice({
        text:
          lang === 'vi'
            ? `Đã đẩy ${res.jobs.length} tác vụ ${batchMode === 'batch_image' ? 'tạo ảnh' : 'xuất video'} vào hàng đợi.`
            : `Queued ${res.jobs.length} batch tasks.`,
        isError: false,
      });
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleSingleImage() {
    if (singlePrompt.trim().length < 3) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch('/api/pro/ai/generate-image', {
        method: 'POST',
        body: JSON.stringify({ prompt: singlePrompt, aspectRatio }),
      });
      setGeneratedImage(res.asset);
      await onAssetsChanged();
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerateSalesAd() {
    if (productName.trim().length < 2) {
      setNotice({
        text: lang === 'vi' ? 'Vui lòng nhập tên sản phẩm.' : 'Please enter product name.',
        isError: true,
      });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch('/api/pro/sales-ad/generate', {
        method: 'POST',
        body: JSON.stringify({
          productName,
          pricePromo,
          highlights,
          durationSeconds: adDuration,
          aspectRatio,
          language: lang,
          imagePath: productImagePath || undefined,
          enqueueRender: enqueueAd,
        }),
      });
      setSalesResult(res.pack);
      if (res.job) await onJobsChanged();
      setNotice({
        text: enqueueAd
          ? lang === 'vi'
            ? 'Đã tạo kịch bản bán hàng & đẩy video vào hàng đợi MP4!'
            : 'Generated sales ad & queued MP4 render!'
          : lang === 'vi'
            ? 'Đã tạo bộ kịch bản bán hàng.'
            : 'Generated sales ad copy.',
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

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Batch Multi-Prompt Queue */}
        <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-500" />
              <span>{lang === 'vi' ? 'Tạo ảnh & video hàng loạt' : 'Batch Image & Video Queue'}</span>
            </h2>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] text-xs">
              <button
                type="button"
                onClick={() => setBatchMode('batch_video')}
                className={`px-3 py-1.5 rounded-md font-semibold ${
                  batchMode === 'batch_video' ? 'bg-indigo-600 text-white' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {lang === 'vi' ? 'Video Clip' : 'Video Clips'}
              </button>
              <button
                type="button"
                onClick={() => setBatchMode('batch_image')}
                className={`px-3 py-1.5 rounded-md font-semibold ${
                  batchMode === 'batch_image' ? 'bg-indigo-600 text-white' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {lang === 'vi' ? 'Ảnh AI' : 'AI Images'}
              </button>
            </div>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              {lang === 'vi'
                ? 'Danh sách Prompt (mỗi dòng tạo 1 tác vụ độc lập trong hàng đợi)'
                : 'Prompt list (1 line = 1 independent queue job)'}
            </span>
            <textarea
              rows={5}
              value={batchText}
              onChange={(e) => setBatchText(e.target.value)}
              className="w-full px-3 py-2.5 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-sm"
            />
          </label>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <label className="space-y-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Tỷ lệ' : 'Ratio'}
              </span>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as '16:9' | '9:16' | '1:1')}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[40px]"
              >
                <option value="9:16">9:16</option>
                <option value="16:9">16:9</option>
                <option value="1:1">1:1</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Chất lượng' : 'Resolution'}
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
            <label className="space-y-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Giây/clip' : 'Duration'}
              </span>
              <input
                type="number"
                min={3}
                max={15}
                value={clipDuration}
                onChange={(e) => setClipDuration(Math.max(3, Math.min(15, Number(e.target.value || 6))))}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[40px] font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Phong cách' : 'Style'}
              </span>
              <select
                value={stylePreset}
                onChange={(e) => setStylePreset(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[40px]"
              >
                {VISUAL_STYLES_20.slice(0, 8).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <button
            type="button"
            onClick={handleEnqueueBatch}
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg min-h-[44px]"
          >
            <Send className="w-4 h-4" />
            <span>
              {lang === 'vi'
                ? 'Đẩy toàn bộ vào hàng đợi (1 bấm)'
                : 'Enqueue All Prompts'}
            </span>
          </button>

          {/* Quick Single Image AI */}
          <div className="pt-4 border-t border-slate-200 dark:border-[#243047] space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <ImageIcon className="w-4 h-4 text-indigo-500" />
              <span>{lang === 'vi' ? 'Tạo nhanh 1 ảnh AI ngay lập tức' : 'Instant AI Image Generator'}</span>
            </h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={singlePrompt}
                onChange={(e) => setSinglePrompt(e.target.value)}
                placeholder={lang === 'vi' ? 'Mô tả bức ảnh cần tạo...' : 'Describe image prompt...'}
                className="flex-1 px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-sm min-h-[42px]"
              />
              <button
                type="button"
                onClick={handleSingleImage}
                disabled={busy}
                className="px-4 py-2 bg-slate-900 dark:bg-indigo-600 text-white text-xs font-semibold rounded-lg min-h-[42px] shrink-0"
              >
                {lang === 'vi' ? 'Tạo ảnh' : 'Generate'}
              </button>
            </div>
            {generatedImage && (
              <img
                src={generatedImage.filePath}
                alt={generatedImage.originalName}
                className="w-full max-h-56 object-contain rounded-lg bg-black"
              />
            )}
          </div>
        </section>

        {/* Sales Ad Generator */}
        <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-indigo-500" />
            <span>{lang === 'vi' ? 'Video bán hàng nhanh (TikTok Shop / Reels)' : 'Quick Sales Ad Video Generator'}</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <label className="space-y-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Tên sản phẩm' : 'Product Name'}
              </span>
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="VD: Tai nghe chống ồn Pro X"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Giá & Ưu đãi' : 'Price & Offer'}
              </span>
              <input
                type="text"
                value={pricePromo}
                onChange={(e) => setPricePromo(e.target.value)}
                placeholder="VD: Chỉ 399k · Freeship hôm nay"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px]"
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              {lang === 'vi' ? 'Điểm nổi bật & nỗi đau khách hàng' : 'Key Highlights & Pain Points'}
            </span>
            <textarea
              rows={3}
              value={highlights}
              onChange={(e) => setHighlights(e.target.value)}
              placeholder="Pin 40 giờ, chống ồn chủ động 45dB, mic lọc gió quay vlog cực rõ..."
              className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-sm"
            />
          </label>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <label className="space-y-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Ảnh sản phẩm trong thư viện' : 'Library Product Image'}
              </span>
              <select
                value={productImagePath}
                onChange={(e) => setProductImagePath(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px]"
              >
                <option value="">{lang === 'vi' ? '-- Tự tạo nền Studio --' : '-- Auto Studio Backdrop --'}</option>
                {imageAssets.map((img) => (
                  <option key={img.id} value={img.filePath}>
                    {img.originalName}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Thời lượng (5-30s)' : 'Duration (5-30s)'}
              </span>
              <input
                type="number"
                min={5}
                max={30}
                value={adDuration}
                onChange={(e) => setAdDuration(Math.max(5, Math.min(30, Number(e.target.value || 12))))}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px] font-mono tabular-nums"
              />
            </label>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={enqueueAd}
              onChange={(e) => setEnqueueAd(e.target.checked)}
              className="w-4 h-4 accent-indigo-600"
            />
            <span>{lang === 'vi' ? 'Tự động đưa vào hàng đợi xuất video MP4' : 'Auto enqueue FFmpeg MP4 render'}</span>
          </label>

          <button
            type="button"
            onClick={handleGenerateSalesAd}
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg min-h-[44px]"
          >
            <Sparkles className="w-4 h-4" />
            <span>{lang === 'vi' ? 'Tạo kịch bản & Video bán hàng' : 'Generate Sales Ad'}</span>
          </button>

          {salesResult && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] space-y-2 text-xs">
              <p className="font-semibold text-sm">{salesResult.title}</p>
              <p><span className="text-indigo-500 font-semibold">Hook 3s:</span> {salesResult.hook}</p>
              <p><span className="text-indigo-500 font-semibold">Voice Script:</span> {salesResult.voiceScript}</p>
              <p><span className="text-indigo-500 font-semibold">CTA:</span> {salesResult.cta}</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
