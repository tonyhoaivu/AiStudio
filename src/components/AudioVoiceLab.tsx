import { useEffect, useState } from 'react';
import {
  Mic,
  AudioWaveform,
  SlidersHorizontal,
  Languages,
  UserSquare2,
  Plus,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Wand2,
} from 'lucide-react';
import type { LangCode, MediaAsset, VoicePersona } from '../types/studio';

interface AudioVoiceLabProps {
  lang: LangCode;
  assets: MediaAsset[];
  apiFetch: (url: string, options?: RequestInit) => Promise<any>;
  onJobsChanged: () => Promise<void>;
  onAssetsChanged: () => Promise<void>;
}

export function AudioVoiceLab({
  lang,
  assets,
  apiFetch,
  onJobsChanged,
  onAssetsChanged,
}: AudioVoiceLabProps) {
  const [voices, setVoices] = useState<VoicePersona[]>([]);
  const [personaName, setPersonaName] = useState('');
  const [personaLang, setPersonaLang] = useState<'vi' | 'en' | 'ko' | 'ja'>('vi');
  const [personaBaseVoice, setPersonaBaseVoice] = useState<'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr'>('Kore');
  const [personaStyle, setPersonaStyle] = useState('Ấm áp, rõ chữ, nhịp kể chuyện chậm rãi');

  // Direct TTS generator
  const [ttsText, setTtsText] = useState('');
  const [ttsVoice, setTtsVoice] = useState('Kore');
  const [ttsStyle, setTtsStyle] = useState('Đọc truyền cảm, rõ ràng, tự nhiên');

  // Audio Denoise + Podcast/Avatar video
  const [selectedAudioPath, setSelectedAudioPath] = useState('');
  const [selectedAvatarPath, setSelectedAvatarPath] = useState('');
  const [avMode, setAvMode] = useState<'podcast' | 'lipsync'>('podcast');
  const [avTitle, setAvTitle] = useState('Podcast Sóng Âm AI Studio');
  const [avRatio, setAvRatio] = useState<'9:16' | '16:9' | '1:1'>('9:16');
  const [avDuration, setAvDuration] = useState(12);
  const [avSubtitles, setAvSubtitles] = useState('1\n00:00:00,500 --> 00:00:05,500\nChào mừng bạn đến với / *PODCAST STUDIO PRO*');

  // Dubbing & Translate
  const [dubSourceText, setDubSourceText] = useState('');
  const [dubTargetLang, setDubTargetLang] = useState<'vi' | 'en' | 'ko' | 'ja'>('vi');
  const [dubDuration, setDubDuration] = useState(12);
  const [dubWithVoice, setDubWithVoice] = useState(true);
  const [dubResult, setDubResult] = useState<{ translatedText: string; voiceAsset?: MediaAsset | null } | null>(null);

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);

  const audioAssets = assets.filter((a) => a.assetType === 'audio' || a.assetType === 'voice');
  const imageAssets = assets.filter((a) => a.assetType === 'image');

  async function loadVoices() {
    try {
      const res = await apiFetch('/api/pro/voices');
      setVoices(res.voices || []);
    } catch {}
  }

  useEffect(() => {
    loadVoices();
  }, []);

  async function handleSavePersona() {
    if (personaName.trim().length < 2) return;
    try {
      const res = await apiFetch('/api/pro/voices', {
        method: 'POST',
        body: JSON.stringify({
          name: personaName,
          language: personaLang,
          baseVoice: personaBaseVoice,
          styleInstruction: personaStyle,
        }),
      });
      setVoices((prev) => [res.persona, ...prev]);
      setPersonaName('');
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    }
  }

  async function handleDeletePersona(id: string) {
    try {
      await apiFetch(`/api/pro/voices/${id}`, { method: 'DELETE' });
      setVoices((prev) => prev.filter((v) => v.id !== id));
    } catch {}
  }

  async function handleGenerateTts() {
    if (ttsText.trim().length < 3) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch('/api/studio/tts', {
        method: 'POST',
        body: JSON.stringify({ text: ttsText, voice: ttsVoice, style: ttsStyle }),
      });
      await onAssetsChanged();
      setSelectedAudioPath(res.asset.filePath);
      setNotice({
        text: lang === 'vi' ? 'Đã tạo file giọng đọc WAV & thêm vào Thư viện.' : 'Generated TTS WAV and added to Library.',
        isError: false,
      });
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleDenoise() {
    if (!selectedAudioPath) {
      setNotice({ text: lang === 'vi' ? 'Hãy chọn một file âm thanh.' : 'Select an audio file first.', isError: true });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch('/api/pro/audio/denoise', {
        method: 'POST',
        body: JSON.stringify({ audioPath: selectedAudioPath }),
      });
      await onAssetsChanged();
      setSelectedAudioPath(res.asset.filePath);
      setNotice({
        text: lang === 'vi' ? 'Đã lọc tạp âm FFmpeg và lưu bản sạch vào Thư viện!' : 'Audio denoised and saved.',
        isError: false,
      });
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleRenderAv() {
    if (!selectedAudioPath) {
      setNotice({ text: lang === 'vi' ? 'Hãy chọn file âm thanh đầu vào.' : 'Select an input audio file.', isError: true });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await apiFetch('/api/pro/audio/render-av', {
        method: 'POST',
        body: JSON.stringify({
          mode: avMode,
          title: avTitle,
          audioPath: selectedAudioPath,
          imagePath: selectedAvatarPath || undefined,
          aspectRatio: avRatio,
          durationSeconds: avDuration,
          subtitlesSrt: avSubtitles,
        }),
      });
      await onJobsChanged();
      setNotice({
        text:
          lang === 'vi'
            ? 'Đã đưa tác vụ tạo Podcast sóng âm / Talking Avatar vào hàng đợi MP4!'
            : 'Queued Podcast / Talking Avatar MP4 render!',
        isError: false,
      });
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleTranslateDub() {
    if (dubSourceText.trim().length < 3) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch('/api/pro/audio/translate-dub', {
        method: 'POST',
        body: JSON.stringify({
          sourceText: dubSourceText,
          targetLang: dubTargetLang,
          targetDurationSec: dubDuration,
          voiceName: ttsVoice,
          generateVoice: dubWithVoice,
        }),
      });
      setDubResult(res);
      if (res.voiceAsset) {
        await onAssetsChanged();
        setSelectedAudioPath(res.voiceAsset.filePath);
      }
      setNotice({ text: lang === 'vi' ? 'Đã dịch khớp thời lượng!' : 'Translation synced!', isError: false });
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
        {/* TTS & Voice Personas */}
        <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Mic className="w-4 h-4 text-indigo-500" />
            <span>{lang === 'vi' ? 'Tổng hợp Giọng đọc AI (TTS) & Hồ sơ Giọng' : 'AI Voice TTS & Voice Personas'}</span>
          </h2>

          <textarea
            rows={3}
            value={ttsText}
            onChange={(e) => setTtsText(e.target.value)}
            placeholder={lang === 'vi' ? 'Nhập lời thoại cần đọc...' : 'Enter narration script...'}
            className="w-full px-3 py-2.5 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-sm"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <select
              value={ttsVoice}
              onChange={(e) => setTtsVoice(e.target.value)}
              className="px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px]"
            >
              <option value="Kore">Kore (Nữ chuẩn)</option>
              <option value="Puck">Puck (Nam trẻ)</option>
              <option value="Charon">Charon (Nam trầm)</option>
              <option value="Fenrir">Fenrir (Hùng tráng)</option>
              <option value="Zephyr">Zephyr (Nhẹ nhàng)</option>
            </select>
            <input
              type="text"
              value={ttsStyle}
              onChange={(e) => setTtsStyle(e.target.value)}
              placeholder={lang === 'vi' ? 'Phong cách đọc...' : 'Delivery instruction'}
              className="px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px]"
            />
          </div>

          <button
            type="button"
            onClick={handleGenerateTts}
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg min-h-[44px]"
          >
            <Wand2 className="w-4 h-4" />
            <span>{lang === 'vi' ? 'Tạo file Giọng đọc WAV' : 'Generate TTS Audio'}</span>
          </button>

          <div className="pt-4 border-t border-slate-200 dark:border-[#243047] space-y-3">
            <h3 className="text-sm font-semibold">{lang === 'vi' ? 'Quản lý mẫu giọng (Voice Persona)' : 'Saved Voice Personas'}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={personaName}
                onChange={(e) => setPersonaName(e.target.value)}
                placeholder={lang === 'vi' ? 'Tên mẫu giọng' : 'Persona name'}
                className="px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-xs min-h-[38px]"
              />
              <select
                value={personaLang}
                onChange={(e) => setPersonaLang(e.target.value as 'vi' | 'en' | 'ko' | 'ja')}
                className="px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-xs min-h-[38px]"
              >
                <option value="vi">Tiếng Việt</option>
                <option value="en">English</option>
                <option value="ko">Korean</option>
                <option value="ja">Japanese</option>
              </select>
              <button
                type="button"
                onClick={handleSavePersona}
                className="inline-flex items-center justify-center gap-1 px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#172033] border border-slate-200 dark:border-[#243047] rounded-lg text-xs font-semibold min-h-[38px]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'vi' ? 'Lưu mẫu' : 'Save'}</span>
              </button>
            </div>
            {voices.length > 0 && (
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {voices.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#172033] text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setTtsVoice(v.baseVoice);
                        setTtsStyle(v.styleInstruction);
                      }}
                      className="text-left min-w-0 flex-1"
                    >
                      <p className="font-semibold truncate">{v.name} ({v.baseVoice} · {v.language})</p>
                      <p className="text-slate-500 dark:text-slate-400 truncate">{v.styleInstruction}</p>
                    </button>
                    <button type="button" onClick={() => handleDeletePersona(v.id)} className="text-slate-400 hover:text-rose-500 p-1">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Podcast Waveform + Talking Avatar + FFmpeg Denoise */}
        <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <AudioWaveform className="w-4 h-4 text-indigo-500" />
            <span>{lang === 'vi' ? 'Podcast Sóng âm, Ảnh biết nói & Lọc ồn FFmpeg' : 'Podcast Waveform, Talking Avatar & Denoise'}</span>
          </h2>

          <div className="space-y-2 text-sm">
            <label className="block space-y-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Chọn âm thanh đầu vào' : 'Input Audio Asset'}
              </span>
              <div className="flex gap-2">
                <select
                  value={selectedAudioPath}
                  onChange={(e) => setSelectedAudioPath(e.target.value)}
                  className="flex-1 px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px]"
                >
                  <option value="">{lang === 'vi' ? '-- Chọn tệp âm thanh --' : '-- Select audio --'}</option>
                  {audioAssets.map((a) => (
                    <option key={a.id} value={a.filePath}>
                      {a.originalName}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleDenoise}
                  disabled={busy || !selectedAudioPath}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#172033] border border-slate-200 dark:border-[#243047] min-h-[42px] disabled:opacity-50"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-500" />
                  <span>{lang === 'vi' ? 'Lọc ồn FFmpeg' : 'Denoise'}</span>
                </button>
              </div>
            </label>

            {selectedAudioPath && <audio controls src={selectedAudioPath} className="w-full h-9" />}
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <label className="space-y-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Chế độ dựng' : 'Mode'}
              </span>
              <select
                value={avMode}
                onChange={(e) => setAvMode(e.target.value as 'podcast' | 'lipsync')}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[40px]"
              >
                <option value="podcast">Podcast Sóng Âm (Showwaves)</option>
                <option value="lipsync">Talking Avatar / Ảnh nhân vật + Sóng âm</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Ảnh nhân vật / Nền' : 'Portrait / Background Image'}
              </span>
              <select
                value={selectedAvatarPath}
                onChange={(e) => setSelectedAvatarPath(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[40px]"
              >
                <option value="">{lang === 'vi' ? '-- Nền tối Studio --' : '-- Dark Studio Backdrop --'}</option>
                {imageAssets.map((img) => (
                  <option key={img.id} value={img.filePath}>
                    {img.originalName}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Tỷ lệ' : 'Ratio'}
              </span>
              <select
                value={avRatio}
                onChange={(e) => setAvRatio(e.target.value as '9:16' | '16:9' | '1:1')}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[40px]"
              >
                <option value="9:16">9:16</option>
                <option value="16:9">16:9</option>
                <option value="1:1">1:1</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Thời lượng (giây)' : 'Duration (s)'}
              </span>
              <input
                type="number"
                min={3}
                max={120}
                value={avDuration}
                onChange={(e) => setAvDuration(Math.max(3, Math.min(120, Number(e.target.value || 12))))}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[40px] font-mono tabular-nums"
              />
            </label>
          </div>

          <input
            type="text"
            value={avTitle}
            onChange={(e) => setAvTitle(e.target.value)}
            placeholder={lang === 'vi' ? 'Tên video Podcast/Avatar' : 'Podcast / Avatar video title'}
            className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-sm min-h-[40px]"
          />

          <button
            type="button"
            onClick={handleRenderAv}
            disabled={busy || !selectedAudioPath}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold rounded-lg min-h-[44px]"
          >
            <UserSquare2 className="w-4 h-4" />
            <span>{lang === 'vi' ? 'Xuất Video Podcast / Talking Avatar (MP4)' : 'Render Podcast / Avatar MP4'}</span>
          </button>
        </section>
      </div>

      {/* Foreign Dialogue Translate & Dub */}
      <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-5 space-y-4">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <Languages className="w-4 h-4 text-indigo-500" />
          <span>{lang === 'vi' ? 'Dịch & Lồng tiếng Video Nước ngoài (Khớp thời lượng)' : 'Video Dialogue Translate & Time-Sync Dubbing'}</span>
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <textarea
            rows={3}
            value={dubSourceText}
            onChange={(e) => setDubSourceText(e.target.value)}
            placeholder={lang === 'vi' ? 'Dán lời thoại gốc (Trung/Anh/Hàn/Nhật)...' : 'Paste foreign source dialogue...'}
            className="lg:col-span-2 px-3 py-2.5 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-sm"
          />
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={dubTargetLang}
                onChange={(e) => setDubTargetLang(e.target.value as 'vi' | 'en' | 'ko' | 'ja')}
                className="px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[40px]"
              >
                <option value="vi">→ Tiếng Việt</option>
                <option value="en">→ English</option>
                <option value="ko">→ Korean</option>
                <option value="ja">→ Japanese</option>
              </select>
              <input
                type="number"
                min={3}
                max={90}
                value={dubDuration}
                onChange={(e) => setDubDuration(Number(e.target.value || 12))}
                className="px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[40px] font-mono tabular-nums"
              />
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={dubWithVoice}
                onChange={(e) => setDubWithVoice(e.target.checked)}
                className="w-4 h-4 accent-indigo-600"
              />
              <span>{lang === 'vi' ? 'Tạo luôn file âm thanh lồng tiếng WAV' : 'Also generate dubbed TTS WAV'}</span>
            </label>
            <button
              type="button"
              onClick={handleTranslateDub}
              disabled={busy}
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold rounded-lg min-h-[40px]"
            >
              {lang === 'vi' ? 'Dịch & Khớp thời lượng AI' : 'Translate & Time-Sync'}
            </button>
          </div>
        </div>

        {dubResult && (
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] space-y-2 text-sm">
            <p className="font-medium">{dubResult.translatedText}</p>
            {dubResult.voiceAsset && <audio controls src={dubResult.voiceAsset.filePath} className="w-full h-9" />}
          </div>
        )}
      </section>
    </div>
  );
}
