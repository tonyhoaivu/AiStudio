import { useEffect, useState } from 'react';
import {
  Sparkles,
  UserCheck,
  Plus,
  Trash2,
  Image as ImageIcon,
  Mic,
  Film,
  Save,
  Download,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Link2,
} from 'lucide-react';
import type {
  CharacterProfile,
  LangCode,
  StoryProject,
  StoryScene,
  SystemDefaults,
} from '../types/studio';
import { VISUAL_STYLES_20 } from '../utils/i18n';

interface StoryDirectorStudioProps {
  lang: LangCode;
  systemDefaults: SystemDefaults;
  apiFetch: (url: string, options?: RequestInit) => Promise<any>;
  onJobsChanged: () => Promise<void>;
}

export function StoryDirectorStudio({
  lang,
  systemDefaults,
  apiFetch,
  onJobsChanged,
}: StoryDirectorStudioProps) {
  const [stories, setStories] = useState<StoryProject[]>([]);
  const [characters, setCharacters] = useState<CharacterProfile[]>([]);
  const [activeStory, setActiveStory] = useState<StoryProject | null>(null);

  const [premise, setPremise] = useState('');
  const [stylePreset, setStylePreset] = useState(VISUAL_STYLES_20[0]);
  const [sceneCount, setSceneCount] = useState(8);
  const [sceneDurationSeconds, setSceneDurationSeconds] = useState(8);
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16' | '1:1'>(systemDefaults.defaultAspectRatio);
  const [resolution, setResolution] = useState<'720p' | '1080p'>('720p');
  const [language, setLanguage] = useState<'vi' | 'en' | 'ja' | 'ko'>('vi');
  const [voiceName, setVoiceName] = useState<string>(systemDefaults.defaultVoice);
  const [characterLockId, setCharacterLockId] = useState<string>('');
  const [frameContinuity, setFrameContinuity] = useState(true);

  const [newCharName, setNewCharName] = useState('');
  const [newCharDesc, setNewCharDesc] = useState('');
  const [showCharModal, setShowCharModal] = useState(false);

  const [busy, setBusy] = useState(false);
  const [sceneBusyId, setSceneBusyId] = useState<string>('');
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);

  async function loadAll() {
    try {
      const [sRes, cRes] = await Promise.all([
        apiFetch('/api/pro/stories'),
        apiFetch('/api/pro/characters'),
      ]);
      const list: StoryProject[] = sRes.stories || [];
      setStories(list);
      setCharacters(cRes.characters || []);
      if (!activeStory && list.length > 0) {
        setActiveStory(list[0]);
      } else if (activeStory) {
        const refreshed = list.find((item) => item.id === activeStory.id);
        if (refreshed) setActiveStory(refreshed);
      }
    } catch {}
  }

  useEffect(() => {
    loadAll();
  }, []);

  const totalDuration = sceneCount * sceneDurationSeconds;

  async function handleGenerateStory() {
    if (premise.trim().length < 4) {
      setNotice({
        text: lang === 'vi' ? 'Vui lòng nhập ý tưởng kịch bản (tối thiểu 4 ký tự).' : 'Please enter a story premise.',
        isError: true,
      });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch('/api/pro/stories/generate', {
        method: 'POST',
        body: JSON.stringify({
          premise,
          stylePreset,
          sceneCount,
          sceneDurationSeconds,
          aspectRatio,
          resolution,
          language,
          voiceName,
          characterLockId: characterLockId || undefined,
          frameContinuity,
        }),
      });
      setActiveStory(res.story);
      await loadAll();
      setNotice({
        text:
          lang === 'vi'
            ? `Đã tạo kịch bản "${res.story.title}" gồm ${res.story.scenes.length} phân cảnh.`
            : `Generated "${res.story.title}" with ${res.story.scenes.length} scenes.`,
        isError: false,
      });
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateCharacter() {
    if (newCharName.trim().length < 2 || newCharDesc.trim().length < 4) {
      setNotice({
        text: lang === 'vi' ? 'Nhập tên nhân vật và mô tả ngoại hình chi tiết.' : 'Enter character name and visual traits.',
        isError: true,
      });
      return;
    }
    try {
      const res = await apiFetch('/api/pro/characters', {
        method: 'POST',
        body: JSON.stringify({
          name: newCharName,
          visualDescription: newCharDesc,
          styleTag: stylePreset,
        }),
      });
      setCharacters((prev) => [res.character, ...prev]);
      setCharacterLockId(res.character.id);
      setNewCharName('');
      setNewCharDesc('');
      setShowCharModal(false);
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    }
  }

  async function handleDeleteCharacter(id: string) {
    try {
      await apiFetch(`/api/pro/characters/${id}`, { method: 'DELETE' });
      setCharacters((prev) => prev.filter((c) => c.id !== id));
      if (characterLockId === id) setCharacterLockId('');
    } catch {}
  }

  async function handleSaveStoryEdits() {
    if (!activeStory) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/pro/stories/${activeStory.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: activeStory.title,
          frameContinuity: activeStory.frameContinuity,
          scenes: activeStory.scenes,
        }),
      });
      setActiveStory(res.story);
      setStories((prev) => prev.map((s) => (s.id === res.story.id ? res.story : s)));
      setNotice({ text: lang === 'vi' ? 'Đã lưu thay đổi phân cảnh.' : 'Scene edits saved.', isError: false });
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleSceneImage(sceneId: string) {
    if (!activeStory) return;
    setSceneBusyId(sceneId);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/pro/stories/${activeStory.id}/scenes/${sceneId}/generate-image`, {
        method: 'POST',
      });
      setActiveStory(res.story);
      await loadAll();
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
      await loadAll();
    } finally {
      setSceneBusyId('');
    }
  }

  async function handleSceneTts(sceneId: string) {
    if (!activeStory) return;
    setSceneBusyId(sceneId);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/pro/stories/${activeStory.id}/scenes/${sceneId}/generate-tts`, {
        method: 'POST',
      });
      setActiveStory(res.story);
      await loadAll();
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setSceneBusyId('');
    }
  }

  async function handleEnqueueMp4() {
    if (!activeStory) return;
    setBusy(true);
    setNotice(null);
    try {
      await apiFetch(`/api/pro/stories/${activeStory.id}`, {
        method: 'PUT',
        body: JSON.stringify({ scenes: activeStory.scenes, title: activeStory.title }),
      });
      await apiFetch(`/api/pro/stories/${activeStory.id}/enqueue`, { method: 'POST' });
      await onJobsChanged();
      await loadAll();
      setNotice({
        text:
          lang === 'vi'
            ? 'Đã đưa dự án vào hàng đợi render FFmpeg chạy nền! Theo dõi tiến trình ở bảng Hàng đợi.'
            : 'Story enqueued for background FFmpeg MP4 render!',
        isError: false,
      });
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  function updateSceneField(sceneId: string, patch: Partial<StoryScene>) {
    if (!activeStory) return;
    setActiveStory({
      ...activeStory,
      scenes: activeStory.scenes.map((sc) => (sc.id === sceneId ? { ...sc, ...patch } : sc)),
    });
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

      {/* Top Composer + Character Lock */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="xl:col-span-2 bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-500" />
              <span>{lang === 'vi' ? 'Đạo diễn AI & Chia cảnh tự động' : 'AI Director & Auto Scene Planner'}</span>
            </h2>
            <span className="text-xs font-mono tabular-nums text-indigo-600 dark:text-indigo-400 font-semibold">
              {lang === 'vi' ? 'Tổng thời lượng' : 'Total duration'}: {sceneCount} × {sceneDurationSeconds}s = {totalDuration}s
            </span>
          </div>

          <textarea
            rows={3}
            value={premise}
            onChange={(e) => setPremise(e.target.value)}
            placeholder={
              lang === 'vi'
                ? 'Nhập ý tưởng video của bạn (VD: Câu chuyện chú mèo tí hon thám hiểm khu rừng phát sáng ban đêm, giọng kể ấm áp...)'
                : 'Describe your video idea (e.g. A tiny cat exploring a glowing forest at night...)'
            }
            className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-sm"
          />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <label className="space-y-1 col-span-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Phong cách hình ảnh (20+)' : 'Visual Style (20+)'}
              </span>
              <select
                value={stylePreset}
                onChange={(e) => setStylePreset(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px]"
              >
                {VISUAL_STYLES_20.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Số cảnh (1-40)' : 'Scenes (1-40)'}
              </span>
              <input
                type="number"
                min={1}
                max={40}
                value={sceneCount}
                onChange={(e) => setSceneCount(Math.max(1, Math.min(40, Number(e.target.value || 1))))}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px] font-mono tabular-nums"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Giây / cảnh (3-15s)' : 'Sec / scene (3-15s)'}
              </span>
              <input
                type="number"
                min={3}
                max={15}
                value={sceneDurationSeconds}
                onChange={(e) => setSceneDurationSeconds(Math.max(3, Math.min(15, Number(e.target.value || 6))))}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px] font-mono tabular-nums"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Tỷ lệ' : 'Ratio'}
              </span>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as '16:9' | '9:16' | '1:1')}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px]"
              >
                <option value="9:16">9:16</option>
                <option value="16:9">16:9</option>
                <option value="1:1">1:1</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Độ phân giải' : 'Resolution'}
              </span>
              <select
                value={resolution}
                onChange={(e) => setResolution(e.target.value as '720p' | '1080p')}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px]"
              >
                <option value="720p">720p HD</option>
                <option value="1080p">1080p Full HD</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Ngôn ngữ' : 'Language'}
              </span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'vi' | 'en' | 'ja' | 'ko')}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px]"
              >
                <option value="vi">Tiếng Việt</option>
                <option value="en">English</option>
                <option value="ko">한국어 (Korean)</option>
                <option value="ja">日本語 (Japanese)</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Giọng đọc' : 'Voice'}
              </span>
              <select
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[42px]"
              >
                <option value="Kore">Kore</option>
                <option value="Puck">Puck</option>
                <option value="Charon">Charon</option>
                <option value="Fenrir">Fenrir</option>
                <option value="Zephyr">Zephyr</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={frameContinuity}
                onChange={(e) => setFrameContinuity(e.target.checked)}
                className="w-4 h-4 accent-indigo-600"
              />
              <Link2 className="w-3.5 h-3.5 text-indigo-500" />
              <span>
                {lang === 'vi'
                  ? 'Nối cảnh liền mạch (dùng khung hình cuối cảnh trước làm tham chiếu cảnh sau)'
                  : 'Frame Continuity (carry visual anchor across consecutive scenes)'}
              </span>
            </label>

            <button
              type="button"
              onClick={handleGenerateStory}
              disabled={busy}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg min-h-[44px]"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {busy
                  ? lang === 'vi'
                    ? 'Đang lên kịch bản...'
                    : 'Generating...'
                  : lang === 'vi'
                    ? 'Tạo kịch bản & chia phân cảnh AI'
                    : 'Generate AI Story & Scenes'}
              </span>
            </button>
          </div>
        </section>

        {/* Character Lock Manager */}
        <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-indigo-500" />
              <span>{lang === 'vi' ? 'Khóa nhân vật chủ thể' : 'Character Lock'}</span>
            </h2>
            <button
              type="button"
              onClick={() => setShowCharModal((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#172033] dark:hover:bg-[#1d2840] border border-slate-200 dark:border-[#243047] min-h-[36px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Thêm mẫu' : 'Add'}</span>
            </button>
          </div>

          {showCharModal && (
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] space-y-2.5">
              <input
                type="text"
                value={newCharName}
                onChange={(e) => setNewCharName(e.target.value)}
                placeholder={lang === 'vi' ? 'Tên nhân vật (VD: Mèo Bơ)' : 'Character name'}
                className="w-full px-3 py-2 bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-lg text-xs min-h-[38px]"
              />
              <textarea
                rows={2}
                value={newCharDesc}
                onChange={(e) => setNewCharDesc(e.target.value)}
                placeholder={lang === 'vi' ? 'Ngoại hình cố định (màu áo, tóc, phụ kiện...)' : 'Consistent visual traits'}
                className="w-full px-3 py-2 bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-lg text-xs"
              />
              <button
                type="button"
                onClick={handleCreateCharacter}
                className="w-full py-2 bg-indigo-600 text-white text-xs font-semibold rounded-lg min-h-[36px]"
              >
                {lang === 'vi' ? 'Lưu nhân vật khóa' : 'Save Character Lock'}
              </button>
            </div>
          )}

          <div className="space-y-2 max-h-[210px] overflow-y-auto">
            <label className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-[#243047] cursor-pointer text-xs">
              <input
                type="radio"
                name="char-lock"
                checked={!characterLockId}
                onChange={() => setCharacterLockId('')}
              />
              <span>{lang === 'vi' ? 'Không khóa (AI tự sáng tạo từng cảnh)' : 'No character lock'}</span>
            </label>
            {characters.map((ch) => (
              <div
                key={ch.id}
                className={`flex items-start justify-between gap-2 p-2.5 rounded-lg border text-xs ${
                  characterLockId === ch.id
                    ? 'border-indigo-500 bg-indigo-500/10'
                    : 'border-slate-200 dark:border-[#243047]'
                }`}
              >
                <label className="flex items-start gap-2 cursor-pointer min-w-0 flex-1">
                  <input
                    type="radio"
                    name="char-lock"
                    checked={characterLockId === ch.id}
                    onChange={() => setCharacterLockId(ch.id)}
                    className="mt-0.5"
                  />
                  <div className="min-w-0">
                    <p className="font-semibold truncate">{ch.name}</p>
                    <p className="text-slate-500 dark:text-slate-400 line-clamp-2">{ch.visualDescription}</p>
                  </div>
                </label>
                <button
                  type="button"
                  onClick={() => handleDeleteCharacter(ch.id)}
                  className="text-slate-400 hover:text-rose-500 p-1"
                  aria-label="Xóa nhân vật"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Saved Stories Selector + Active Scene Editor */}
      {stories.length > 0 && (
        <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <label className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0">
                {lang === 'vi' ? 'Dự án Story:' : 'Story Project:'}
              </label>
              <select
                value={activeStory?.id || ''}
                onChange={(e) => {
                  const found = stories.find((s) => s.id === e.target.value);
                  if (found) setActiveStory(found);
                }}
                className="px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-sm font-medium min-h-[40px] max-w-md w-full"
              >
                {stories.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.title} ({st.scenes.length} cảnh · {st.status})
                  </option>
                ))}
              </select>
            </div>

            {activeStory && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveStoryEdits}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#172033] dark:hover:bg-[#1d2840] border border-slate-200 dark:border-[#243047] min-h-[40px]"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{lang === 'vi' ? 'Lưu kịch bản' : 'Save Edits'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleEnqueueMp4}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white min-h-[40px]"
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>{lang === 'vi' ? 'Đẩy vào hàng đợi Render MP4' : 'Enqueue MP4 Render'}</span>
                </button>
                {activeStory.finalVideoPath && (
                  <a
                    href={activeStory.finalVideoPath}
                    download={`${activeStory.title}.mp4`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white min-h-[40px]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{lang === 'vi' ? 'Tải MP4' : 'Download MP4'}</span>
                  </a>
                )}
              </div>
            )}
          </div>

          {activeStory && (
            <>
              {activeStory.finalVideoPath && (
                <div className="bg-black rounded-xl overflow-hidden max-w-xl">
                  <video controls preload="metadata" src={activeStory.finalVideoPath} className="w-full max-h-[300px]" />
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {activeStory.scenes.map((sc) => {
                  const isSceneBusy = sceneBusyId === sc.id;
                  return (
                    <article
                      key={sc.id}
                      className="p-4 rounded-xl bg-slate-50 dark:bg-[#172033] border border-slate-200 dark:border-[#243047] space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                          CẢNH #{sc.sceneNumber} · {sc.durationSeconds}s · {sc.status.toUpperCase()}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSceneImage(sc.id)}
                            disabled={isSceneBusy}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] hover:border-indigo-500 min-h-[34px]"
                          >
                            {sc.imagePath ? <RefreshCw className="w-3 h-3" /> : <ImageIcon className="w-3 h-3" />}
                            <span>{sc.imagePath ? (lang === 'vi' ? 'Vẽ lại' : 'Regen') : lang === 'vi' ? 'Tạo ảnh AI' : 'Gen Image'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSceneTts(sc.id)}
                            disabled={isSceneBusy}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] hover:border-indigo-500 min-h-[34px]"
                          >
                            <Mic className="w-3 h-3" />
                            <span>TTS</span>
                          </button>
                        </div>
                      </div>

                      {sc.imagePath && (
                        <img
                          src={sc.imagePath}
                          alt={`Cảnh ${sc.sceneNumber}`}
                          className="w-full h-40 object-cover rounded-lg bg-slate-900"
                        />
                      )}

                      {sc.error && <p className="text-xs text-rose-500">{sc.error}</p>}

                      <label className="block space-y-1 text-xs">
                        <span className="text-slate-500 dark:text-slate-400">
                          {lang === 'vi' ? 'Lời bình / Phụ đề' : 'Dialogue / Narration'}
                        </span>
                        <textarea
                          rows={2}
                          value={sc.dialogue}
                          onChange={(e) => updateSceneField(sc.id, { dialogue: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-white dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-xs"
                        />
                      </label>

                      <label className="block space-y-1 text-xs">
                        <span className="text-slate-500 dark:text-slate-400">Image Prompt (EN)</span>
                        <textarea
                          rows={2}
                          value={sc.imagePrompt}
                          onChange={(e) => updateSceneField(sc.id, { imagePrompt: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-white dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-xs font-mono"
                        />
                      </label>

                      {sc.audioPath && (
                        <audio controls src={sc.audioPath} className="w-full h-8" />
                      )}
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
