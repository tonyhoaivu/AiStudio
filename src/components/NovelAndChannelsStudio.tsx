import { useEffect, useState } from 'react';
import {
  BookOpen,
  Radio,
  Sparkles,
  Plus,
  Trash2,
  Play,
  Pause,
  Send,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import type { AutoChannel, LangCode, NovelDraft } from '../types/studio';
import { VISUAL_STYLES_20 } from '../utils/i18n';

interface NovelAndChannelsStudioProps {
  lang: LangCode;
  apiFetch: (url: string, options?: RequestInit) => Promise<any>;
  onJobsChanged: () => Promise<void>;
}

export function NovelAndChannelsStudio({
  lang,
  apiFetch,
  onJobsChanged,
}: NovelAndChannelsStudioProps) {
  const [novels, setNovels] = useState<NovelDraft[]>([]);
  const [channels, setChannels] = useState<AutoChannel[]>([]);

  // Novel input
  const [novelTitle, setNovelTitle] = useState('');
  const [novelText, setNovelText] = useState('');
  const [novelStyle, setNovelStyle] = useState(VISUAL_STYLES_20[3]);

  // Channel input
  const [channelName, setChannelName] = useState('');
  const [channelTopic, setChannelTopic] = useState('');
  const [channelPlatform, setChannelPlatform] = useState<'youtube' | 'tiktok' | 'facebook'>('tiktok');
  const [scheduleTime, setScheduleTime] = useState('19:30');

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);

  async function loadAll() {
    try {
      const [nRes, cRes] = await Promise.all([
        apiFetch('/api/pro/novels'),
        apiFetch('/api/pro/channels'),
      ]);
      setNovels(nRes.novels || []);
      setChannels(cRes.channels || []);
    } catch {}
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleParseNovel() {
    if (novelText.trim().length < 20) {
      setNotice({
        text: lang === 'vi' ? 'Vui lòng dán nội dung truyện tối thiểu 20 ký tự.' : 'Paste at least 20 characters.',
        isError: true,
      });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch('/api/pro/novels/parse', {
        method: 'POST',
        body: JSON.stringify({
          title: novelTitle || (lang === 'vi' ? 'Bộ truyện mới' : 'New Novel Series'),
          rawText: novelText,
        }),
      });
      setNovels((prev) => [res.novel, ...prev]);
      setNovelTitle('');
      setNovelText('');
      setNotice({
        text:
          lang === 'vi'
            ? `Đã tách thành ${res.novel.chapters.length} chương và trích xuất ${res.novel.extractedCharacters.length} tên nhân vật.`
            : `Parsed into ${res.novel.chapters.length} chapters.`,
        isError: false,
      });
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleEnqueueChapter(novelId: string, chapterIndex: number) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/pro/novels/${novelId}/enqueue-chapter`, {
        method: 'POST',
        body: JSON.stringify({ chapterIndex, stylePreset: novelStyle }),
      });
      setNovels((prev) => prev.map((n) => (n.id === novelId ? res.novel : n)));
      await onJobsChanged();
      setNotice({
        text:
          lang === 'vi'
            ? `Đã đưa Chương ${chapterIndex} vào hàng đợi dựng video MP4!`
            : `Enqueued Chapter ${chapterIndex} for MP4 render!`,
        isError: false,
      });
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateChannel() {
    if (channelName.trim().length < 2 || channelTopic.trim().length < 3) {
      setNotice({
        text: lang === 'vi' ? 'Vui lòng nhập tên kênh và chủ đề.' : 'Enter channel name and topic.',
        isError: true,
      });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch('/api/pro/channels', {
        method: 'POST',
        body: JSON.stringify({
          name: channelName,
          topic: channelTopic,
          platform: channelPlatform,
          scheduleTime,
          language: lang,
        }),
      });
      setChannels((prev) => [res.channel, ...prev]);
      setChannelName('');
      setChannelTopic('');
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleChannel(ch: AutoChannel) {
    try {
      const res = await apiFetch(`/api/pro/channels/${ch.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: ch.status === 'active' ? 'paused' : 'active' }),
      });
      setChannels((prev) => prev.map((c) => (c.id === ch.id ? res.channel : c)));
    } catch {}
  }

  async function handleGenerateSeo(chId: string) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/pro/channels/${chId}/metadata`, { method: 'POST' });
      setChannels((prev) => prev.map((c) => (c.id === chId ? res.channel : c)));
      setNotice({
        text: lang === 'vi' ? 'Đã tạo tiêu đề, mô tả & hashtag SEO cho kênh.' : 'SEO metadata pack generated.',
        isError: false,
      });
    } catch (err) {
      setNotice({ text: (err as Error).message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteChannel(chId: string) {
    try {
      await apiFetch(`/api/pro/channels/${chId}`, { method: 'DELETE' });
      setChannels((prev) => prev.filter((c) => c.id !== chId));
    } catch {}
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
        {/* Novel-to-Video */}
        <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-indigo-500" />
            <span>{lang === 'vi' ? 'Truyện dài thành chuỗi Tập Video' : 'Long Novel to Episode Video Series'}</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <input
              type="text"
              value={novelTitle}
              onChange={(e) => setNovelTitle(e.target.value)}
              placeholder={lang === 'vi' ? 'Tên bộ truyện (VD: Kiếm Đạo Độc Tôn)' : 'Novel series title'}
              className="px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[40px]"
            />
            <select
              value={novelStyle}
              onChange={(e) => setNovelStyle(e.target.value)}
              className="px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[40px]"
            >
              {VISUAL_STYLES_20.slice(0, 10).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <textarea
            rows={4}
            value={novelText}
            onChange={(e) => setNovelText(e.target.value)}
            placeholder={
              lang === 'vi'
                ? 'Dán văn bản truyện (có thể ngăn bằng Chương 1, Chương 2... hoặc đoạn văn). Hệ thống tự chia từng tập và lọc tên nhân vật.'
                : 'Paste novel chapters (split by Chapter 1, Chapter 2 or blank lines)...'
            }
            className="w-full px-3 py-2.5 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-sm"
          />

          <button
            type="button"
            onClick={handleParseNovel}
            disabled={busy}
            className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg min-h-[44px]"
          >
            {lang === 'vi' ? 'Tách chương & Trích xuất nhân vật' : 'Split Chapters & Extract Characters'}
          </button>

          {novels.length > 0 && (
            <div className="space-y-4 pt-2">
              {novels.map((nv) => (
                <div
                  key={nv.id}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-[#172033] border border-slate-200 dark:border-[#243047] space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold text-sm">{nv.title}</h3>
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {nv.chapters.length} {lang === 'vi' ? 'chương' : 'chapters'}
                    </span>
                  </div>
                  {nv.extractedCharacters.length > 0 && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'vi' ? 'Nhân vật phát hiện:' : 'Characters:'} {nv.extractedCharacters.join(' · ')}
                    </p>
                  )}
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {nv.chapters.map((ch) => (
                      <div
                        key={ch.index}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold truncate">{ch.heading}</p>
                          <p className="text-slate-500 dark:text-slate-400 truncate">{ch.summary}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleEnqueueChapter(nv.id, ch.index)}
                          disabled={busy}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-md min-h-[34px]"
                        >
                          <Send className="w-3 h-3" />
                          <span>{ch.enqueued ? (lang === 'vi' ? 'Dựng lại' : 'Re-queue') : lang === 'vi' ? 'Dựng MP4' : 'Render'}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Auto Channels & SEO Pack */}
        <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Radio className="w-4 h-4 text-indigo-500" />
            <span>{lang === 'vi' ? 'Kênh tự chạy & Bộ Metadata SEO' : 'Auto Channels & SEO Metadata Pack'}</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <input
              type="text"
              value={channelName}
              onChange={(e) => setChannelName(e.target.value)}
              placeholder={lang === 'vi' ? 'Tên kênh (VD: Góc Kể Chuyện Đêm)' : 'Channel name'}
              className="px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[40px]"
            />
            <input
              type="text"
              value={channelTopic}
              onChange={(e) => setChannelTopic(e.target.value)}
              placeholder={lang === 'vi' ? 'Chủ đề chính (VD: Bài học cuộc sống)' : 'Channel niche'}
              className="px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[40px]"
            />
            <select
              value={channelPlatform}
              onChange={(e) => setChannelPlatform(e.target.value as 'youtube' | 'tiktok' | 'facebook')}
              className="px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[40px]"
            >
              <option value="tiktok">TikTok</option>
              <option value="youtube">YouTube Shorts / Video</option>
              <option value="facebook">Facebook Reels</option>
            </select>
            <input
              type="time"
              value={scheduleTime}
              onChange={(e) => setScheduleTime(e.target.value)}
              className="px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[40px] font-mono"
            />
          </div>

          <button
            type="button"
            onClick={handleCreateChannel}
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            <span>{lang === 'vi' ? 'Thêm kênh lập lịch' : 'Create Scheduled Channel'}</span>
          </button>

          <div className="space-y-3 pt-2">
            {channels.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
                {lang === 'vi' ? 'Chưa có kênh tự chạy nào.' : 'No scheduled channels yet.'}
              </p>
            ) : (
              channels.map((ch) => (
                <div
                  key={ch.id}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-[#172033] border border-slate-200 dark:border-[#243047] space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm truncate">{ch.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {ch.platform.toUpperCase()} · {ch.scheduleTime} · {ch.topic}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleChannel(ch)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] min-h-[34px]"
                      >
                        {ch.status === 'active' ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                        <span>{ch.status === 'active' ? 'Active' : 'Paused'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleGenerateSeo(ch.id)}
                        disabled={busy}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-indigo-600 text-white min-h-[34px]"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>{lang === 'vi' ? 'Tạo SEO' : 'Gen SEO'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteChannel(ch.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-500"
                        aria-label="Xóa kênh"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {ch.lastMetadata && (
                    <div className="p-3 rounded-lg bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] text-xs space-y-1">
                      <p className="font-semibold">{ch.lastMetadata.title}</p>
                      <p className="text-slate-500 dark:text-slate-400">{ch.lastMetadata.description}</p>
                      <p className="text-indigo-500 font-mono">{ch.lastMetadata.hashtags.join(' ')}</p>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
