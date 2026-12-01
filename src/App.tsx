import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  LayoutDashboard,
  KeyRound,
  Sparkles,
  Layers,
  Mic,
  BookOpen,
  GitBranch,
  Film,
  FolderKanban,
  UserCircle,
  ShieldCheck,
  Menu,
  X,
  LogOut,
  Plus,
  AlertTriangle,
  Search,
  Sun,
  Moon,
  Languages,
  ListChecks,
  Crown,
  Lock,
  Unlock,
} from 'lucide-react';
import type {
  AdminProjectRow,
  AdminUserRow,
  ApiSlotStatus,
  LangCode,
  LibraryFilter,
  MediaAsset,
  NavPage,
  RenderJob,
  StudioUser,
  SystemDefaults,
  VideoProject,
} from './types/studio';
import { NAV_LABELS, UI_COPY } from './utils/i18n';
import { StudioWorkspace } from './components/StudioWorkspace';
import { OverviewAndApiPanel } from './components/OverviewAndApiPanel';
import { StoryDirectorStudio } from './components/StoryDirectorStudio';
import { BatchAndSalesStudio } from './components/BatchAndSalesStudio';
import { AudioVoiceLab } from './components/AudioVoiceLab';
import { NovelAndChannelsStudio } from './components/NovelAndChannelsStudio';
import { NodeWorkflowStudio } from './components/NodeWorkflowStudio';
import { BackgroundQueueDrawer, MediaLibraryView } from './components/MediaLibraryAndQueue';

const DEFAULT_SRT = `1
00:00:00,500 --> 00:00:04,500
Dựng video nhanh / *TIẾT KIỆM THỜI GIAN*

2
00:00:05,000 --> 00:00:09,500
Hỗ trợ phụ đề 2 tầng / và *GIỌNG ĐỌC AI*`;

const INITIAL_DEFAULTS: SystemDefaults = {
  brandName: 'AI Video Studio Pro',
  primaryColor: '#6366F1',
  defaultModel: 'gemini-4-hydrogen',
  defaultVoice: 'Kore',
  defaultAspectRatio: '9:16',
  defaultSubtitleStyle: 'two_tier_cyan',
  defaultMusicPreset: 'ambient_lofi',
  channelLogoText: 'AI Studio Pro',
  processingMode: 'sequential',
  maxConcurrency: 2,
  rotationEnabled: true,
};

function createBlankProject(mode: 'image_slideshow' | 'text_template' = 'image_slideshow'): VideoProject {
  return {
    id: '',
    userId: '',
    title: 'Dự án video mới',
    mode,
    aspectRatio: '9:16',
    durationSeconds: 10,
    templateTheme: 'cobalt_night',
    colorFilter: 'none',
    headlineText: 'Tiêu đề video của bạn',
    bodyText: 'Dựng video bán tự động với phụ đề 2 tầng và FFmpeg.',
    motionStyle: 'slide_up',
    images: [],
    clips: [],
    audioPath: '',
    musicVolume: 0.5,
    voicePath: '',
    voiceVolume: 0.95,
    subtitlesSrt: DEFAULT_SRT,
    subtitleFontSize: 44,
    subtitlePosPercent: 80,
    subtitleWordsPerCue: 7,
    outputMp4Path: '',
    status: 'draft',
    isDemo: false,
    updatedAt: new Date().toISOString(),
  };
}

interface SearchFeatureItem {
  page: NavPage;
  titleVi: string;
  titleEn: string;
  keywords: string;
}

const FEATURE_DIRECTORY: SearchFeatureItem[] = [
  { page: 'overview', titleVi: 'Tổng quan & Dọn rác', titleEn: 'Overview & Storage Cleanup', keywords: 'dashboard stats cleanup storage dọn rác' },
  { page: 'connections', titleVi: 'Pool Gemini API & Mặc định', titleEn: 'API Pool & System Defaults', keywords: 'gemini key rotation defaults voice ratio model' },
  { page: 'story', titleVi: 'Xưởng Đạo diễn & Kịch bản', titleEn: 'Story & Scene Director', keywords: 'story scene kịch bản đạo diễn khóa nhân vật character lock continuity 20 styles' },
  { page: 'batch', titleVi: 'Tạo hàng loạt & Video bán hàng', titleEn: 'Batch Queue & Sales Ad', keywords: 'batch hàng loạt ảnh video bán hàng tiktok shop sales ad' },
  { page: 'audio', titleVi: 'Âm thanh, Voice, Podcast & Lip-Sync', titleEn: 'Audio, TTS, Podcast & Lip-Sync', keywords: 'tts voice podcast sóng âm waveform denoise lọc ồn avatar dubbing dịch' },
  { page: 'novel', titleVi: 'Truyện dài & Kênh tự chạy', titleEn: 'Novel & Auto Channels', keywords: 'novel truyện dài tách chương channel seo youtube tiktok' },
  { page: 'workflow', titleVi: 'Workflow kéo thả (Nodes)', titleEn: 'Node Workflow Pipeline', keywords: 'workflow node pipeline kéo thả automation' },
  { page: 'studio', titleVi: 'Timeline Đa Track (NLE)', titleEn: 'Multi-Track NLE Timeline', keywords: 'timeline cap t1 v1 a1 a2 premiere xml srt ffmpeg' },
  { page: 'library', titleVi: 'Thư viện tài nguyên & Video', titleEn: 'Media & Video Library', keywords: 'library thư viện download mp4 tag asset' },
  { page: 'account', titleVi: 'Gói VIP & Tài khoản', titleEn: 'VIP Plan & Account', keywords: 'vip plan credits password account tài khoản' },
];

export default function App() {
  const [lang, setLang] = useState<LangCode>('vi');
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  const [token, setToken] = useState<string>('');
  const [user, setUser] = useState<StudioUser | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'admin'>('register');
  const [adminStatus, setAdminStatus] = useState<{ configured: boolean; claimed: boolean }>({
    configured: false,
    claimed: false,
  });
  const [adminUsers, setAdminUsers] = useState<AdminUserRow[]>([]);
  const [adminProjects, setAdminProjects] = useState<AdminProjectRow[]>([]);
  const [authForm, setAuthForm] = useState({
    username: 'admin',
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    seedDemo: true,
  });
  const [authError, setAuthError] = useState<string>('');
  const [authBusy, setAuthBusy] = useState(false);

  const [capabilities, setCapabilities] = useState({
    ffmpegAvailable: false,
    zipUrl: '/ai-video-studio-v1.0.zip',
    zipAvailable: false,
  });

  const [activePage, setActivePage] = useState<NavPage>('overview');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [queueDrawerOpen, setQueueDrawerOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>('all');

  // Pro SaaS overview/queue state
  const [overviewStats, setOverviewStats] = useState({
    totalProjects: 0,
    completedVideos: 0,
    renderingJobs: 0,
    failedJobs: 0,
    totalAssets: 0,
    storageBytes: 0,
  });
  const [apiPool, setApiPool] = useState<ApiSlotStatus[]>([]);
  const [systemDefaults, setSystemDefaults] = useState<SystemDefaults>(INITIAL_DEFAULTS);
  const [usageLogs, setUsageLogs] = useState<{ id: string; action: string; creditsUsed: number; detail: string; createdAt: string }[]>([]);
  const [jobs, setJobs] = useState<RenderJob[]>([]);
  const [queuePaused, setQueuePaused] = useState(false);

  const [draft, setDraft] = useState<VideoProject>(() => createBlankProject('image_slideshow'));
  const [studioNotice, setStudioNotice] = useState<{ text: string; isError: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [rendering, setRendering] = useState(false);

  const [profileName, setProfileName] = useState('');
  const [passForm, setPassForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [accountMsg, setAccountMsg] = useState<{ text: string; isError: boolean } | null>(null);

  const prevActiveJobsRef = useRef(0);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    fetch('/api/studio/capabilities')
      .then((r) => r.json())
      .then((d) => setCapabilities(d))
      .catch(() => {});
    fetch('/api/studio/admin/status')
      .then((r) => r.json())
      .then((d) => setAdminStatus(d))
      .catch(() => {});
  }, []);

  async function apiFetch(url: string, options: RequestInit = {}, overrideToken?: string) {
    const activeToken = overrideToken ?? token;
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
        ...(options.headers || {}),
      },
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Yêu cầu thất bại.');
    }
    return data;
  }

  async function refreshAdminOverview(activeToken?: string) {
    try {
      const data = await apiFetch('/api/studio/admin/overview', {}, activeToken);
      setAdminUsers(data.users || []);
      setAdminProjects(data.projects || []);
    } catch {}
  }

  async function refreshWorkspace(activeToken?: string) {
    const data = await apiFetch('/api/studio/workspace', {}, activeToken);
    setProjects(data.projects || []);
    setAssets(data.assets || []);
  }

  async function refreshProOverview(activeToken?: string) {
    try {
      const data = await apiFetch('/api/pro/overview', {}, activeToken);
      if (data.stats) setOverviewStats(data.stats);
      if (data.pool) setApiPool(data.pool);
      if (data.systemDefaults) setSystemDefaults(data.systemDefaults);
      if (data.usageLogs) setUsageLogs(data.usageLogs);
      if (typeof data.queuePaused === 'boolean') setQueuePaused(data.queuePaused);
    } catch {}
  }

  async function refreshJobs(activeToken?: string) {
    try {
      const data = await apiFetch('/api/pro/jobs', {}, activeToken);
      const nextJobs: RenderJob[] = data.jobs || [];
      setJobs(nextJobs);
      if (typeof data.queuePaused === 'boolean') setQueuePaused(data.queuePaused);
      const activeNow = nextJobs.filter((j) => j.status === 'pending' || j.status === 'processing').length;
      if (prevActiveJobsRef.current > 0 && activeNow < prevActiveJobsRef.current) {
        refreshWorkspace(activeToken).catch(() => {});
        refreshProOverview(activeToken).catch(() => {});
      }
      prevActiveJobsRef.current = activeNow;
    } catch {}
  }

  // Poll queue every 2s when jobs are active
  useEffect(() => {
    if (!token) return;
    const hasActive = jobs.some((j) => j.status === 'pending' || j.status === 'processing');
    if (!hasActive) return;
    const timer = setInterval(() => {
      refreshJobs();
    }, 2000);
    return () => clearInterval(timer);
  }, [token, jobs]);

  async function handleAuthSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError('');
    if (
      (authMode === 'register' || (authMode === 'admin' && !adminStatus.configured && !adminStatus.claimed)) &&
      authForm.password !== authForm.confirmPassword
    ) {
      setAuthError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setAuthBusy(true);
    try {
      let endpoint = '/api/studio/login';
      let payload: Record<string, unknown> = {
        identifier: authForm.email,
        password: authForm.password,
      };

      if (authMode === 'register') {
        endpoint = '/api/studio/register';
        payload = {
          fullName: authForm.fullName,
          email: authForm.email,
          password: authForm.password,
          seedDemo: authForm.seedDemo,
        };
      } else if (authMode === 'admin') {
        const adminUsername = (authForm.username || 'admin').trim() || 'admin';
        if (!adminStatus.configured && !adminStatus.claimed) {
          endpoint = '/api/studio/admin/claim';
          payload = {
            username: adminUsername,
            fullName: authForm.fullName || 'Quản trị viên',
            email: authForm.email || 'admin@aivideostudio.local',
            password: authForm.password,
          };
        } else {
          endpoint = '/api/studio/admin/login';
          payload = {
            identifier: adminUsername,
            password: authForm.password,
          };
        }
      }

      const data = await apiFetch(endpoint, { method: 'POST', body: JSON.stringify(payload) }, '');
      setToken(data.token);
      setUser(data.user);
      setProfileName(data.user.fullName);
      await Promise.all([
        refreshWorkspace(data.token),
        refreshProOverview(data.token),
        refreshJobs(data.token),
      ]);
      if (data.user.role === 'admin') {
        setAdminStatus((prev) => ({ ...prev, claimed: true }));
        await refreshAdminOverview(data.token);
        setActivePage('admin');
      } else {
        setActivePage('overview');
      }
    } catch (err) {
      setAuthError((err as Error).message);
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    try {
      await apiFetch('/api/studio/logout', { method: 'POST' });
    } catch {}
    setToken('');
    setUser(null);
    setProjects([]);
    setAssets([]);
    setJobs([]);
    setDraft(createBlankProject('image_slideshow'));
  }

  function openProjectInStudio(proj: VideoProject) {
    setDraft({ ...proj });
    setStudioNotice(null);
    setActivePage('studio');
    setMobileDrawerOpen(false);
  }

  function startNewProject(mode: 'image_slideshow' | 'text_template') {
    const next = createBlankProject(mode);
    next.aspectRatio = systemDefaults.defaultAspectRatio;
    setDraft(next);
    setStudioNotice(null);
    setActivePage('studio');
    setMobileDrawerOpen(false);
  }

  async function handleSaveProject(): Promise<VideoProject | null> {
    setSaving(true);
    setStudioNotice(null);
    try {
      const data = await apiFetch('/api/studio/projects', {
        method: 'POST',
        body: JSON.stringify(draft),
      });
      const saved: VideoProject = data.project;
      setDraft(saved);
      await Promise.all([refreshWorkspace(), refreshProOverview()]);
      setStudioNotice({ text: 'Đã lưu dự án thành công.', isError: false });
      return saved;
    } catch (err) {
      setStudioNotice({ text: (err as Error).message, isError: true });
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function handleRenderMp4() {
    const saved = await handleSaveProject();
    if (!saved) return;

    setRendering(true);
    setStudioNotice({ text: 'Đang xuất video MP4 bằng FFmpeg, vui lòng chờ...', isError: false });
    try {
      const data = await apiFetch('/api/studio/render-mp4', {
        method: 'POST',
        body: JSON.stringify({ projectId: saved.id }),
      });
      setDraft(data.project);
      await Promise.all([refreshWorkspace(), refreshProOverview()]);
      setStudioNotice({ text: 'Xuất file MP4 hoàn tất! Bạn có thể tải ngay hoặc xem trong Thư viện.', isError: false });
    } catch (err) {
      setStudioNotice({ text: (err as Error).message, isError: true });
    } finally {
      setRendering(false);
    }
  }

  async function handleDeleteProject(projectId: string) {
    try {
      await apiFetch(`/api/studio/projects/${projectId}`, { method: 'DELETE' });
      await Promise.all([refreshWorkspace(), refreshProOverview()]);
      if (draft.id === projectId) {
        setDraft(createBlankProject('image_slideshow'));
      }
    } catch (err) {
      setStudioNotice({ text: (err as Error).message, isError: true });
    }
  }

  async function handleUpdateProfile(e: FormEvent) {
    e.preventDefault();
    setAccountMsg(null);
    try {
      const data = await apiFetch('/api/studio/account', {
        method: 'PATCH',
        body: JSON.stringify({ fullName: profileName }),
      });
      setUser(data.user);
      setAccountMsg({ text: 'Đã cập nhật họ tên hiển thị.', isError: false });
    } catch (err) {
      setAccountMsg({ text: (err as Error).message, isError: true });
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setAccountMsg(null);
    if (passForm.newPassword !== passForm.confirmPassword) {
      setAccountMsg({ text: 'Mật khẩu xác nhận không khớp.', isError: true });
      return;
    }
    try {
      await apiFetch('/api/studio/account', {
        method: 'PATCH',
        body: JSON.stringify({
          currentPassword: passForm.currentPassword,
          newPassword: passForm.newPassword,
        }),
      });
      setPassForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setAccountMsg({ text: 'Đã đổi mật khẩu thành công.', isError: false });
    } catch (err) {
      setAccountMsg({ text: (err as Error).message, isError: true });
    }
  }

  async function updateAdminMember(id: string, patch: { plan?: 'free' | 'pro' | 'agency'; renderCredits?: number; locked?: boolean }) {
    try {
      await apiFetch(`/api/studio/admin/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await refreshAdminOverview();
    } catch {}
  }

  const searchMatches = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    if (!q) return [];
    return FEATURE_DIRECTORY.filter(
      (item) =>
        item.titleVi.toLowerCase().includes(q) ||
        item.titleEn.toLowerCase().includes(q) ||
        item.keywords.includes(q)
    ).slice(0, 6);
  }, [quickSearch]);

  const activeJobsCount = jobs.filter((j) => j.status === 'pending' || j.status === 'processing').length;
  const labels = NAV_LABELS[lang];
  const copy = UI_COPY[lang];

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex items-center justify-center p-5">
        <main className="w-full max-w-md bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-2xl p-7 space-y-6">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5">
              <h1 className="text-2xl font-bold tracking-tight">AI Video Studio Pro</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {authMode === 'register' && 'Đăng ký tài khoản để bắt đầu sản xuất video AI đa kênh.'}
                {authMode === 'login' && 'Đăng nhập vào không gian Studio Pro & Thư viện MP4.'}
                {authMode === 'admin' &&
                  (!adminStatus.configured && !adminStatus.claimed
                    ? 'Thiết lập tài khoản Admin lần đầu để quản lý nền tảng.'
                    : 'Đăng nhập khu vực Quản trị viên (Admin).')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="p-2 rounded-lg bg-slate-100 dark:bg-[#172033] border border-slate-200 dark:border-[#243047]"
              aria-label="Đổi giao diện Sáng/Tối"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg">
            {(
              [
                ['register', 'Đăng ký'],
                ['login', 'Đăng nhập'],
                ['admin', 'Admin'],
              ] as const
            ).map(([m, lbl]) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setAuthMode(m);
                  setAuthError('');
                  if (m === 'admin') setAuthForm((p) => ({ ...p, username: p.username || 'admin' }));
                }}
                className={`py-2 text-xs sm:text-sm font-semibold rounded-md min-h-[40px] transition-colors ${
                  authMode === m ? 'bg-indigo-600 text-white' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {authError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-700/60 text-sm text-red-700 dark:text-red-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-500" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {authMode === 'admin' && (
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-600 dark:text-slate-300">Tên đăng nhập Admin</span>
                <input
                  type="text"
                  required
                  value={authForm.username}
                  onChange={(e) => setAuthForm((p) => ({ ...p, username: e.target.value }))}
                  placeholder="admin"
                  autoComplete="username"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[44px]"
                />
              </label>
            )}

            {(authMode === 'register' || (authMode === 'admin' && !adminStatus.configured && !adminStatus.claimed)) && (
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-600 dark:text-slate-300">Họ và tên</span>
                <input
                  type="text"
                  required={authMode === 'register'}
                  value={authForm.fullName}
                  onChange={(e) => setAuthForm((p) => ({ ...p, fullName: e.target.value }))}
                  placeholder={authMode === 'admin' ? 'Quản trị viên' : 'Nguyễn Văn A'}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[44px]"
                />
              </label>
            )}

            {authMode !== 'admin' && (
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  {authMode === 'login' ? 'Tên đăng nhập hoặc Email' : 'Email'}
                </span>
                <input
                  type={authMode === 'login' ? 'text' : 'email'}
                  required
                  value={authForm.email}
                  onChange={(e) => setAuthForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder={authMode === 'login' ? 'admin hoặc ban@example.com' : 'ban@example.com'}
                  autoComplete={authMode === 'login' ? 'username' : 'email'}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[44px]"
                />
              </label>
            )}

            <label className="block space-y-1.5 text-sm">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                {authMode === 'admin' ? 'Mật khẩu Admin' : 'Mật khẩu'}
              </span>
              <input
                type="password"
                required
                minLength={8}
                value={authForm.password}
                onChange={(e) => setAuthForm((p) => ({ ...p, password: e.target.value }))}
                placeholder="Tối thiểu 8 ký tự"
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[44px]"
              />
            </label>

            {(authMode === 'register' || (authMode === 'admin' && !adminStatus.configured && !adminStatus.claimed)) && (
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-600 dark:text-slate-300">Nhập lại mật khẩu</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={authForm.confirmPassword}
                  onChange={(e) => setAuthForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                  placeholder="Nhập lại mật khẩu"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[44px]"
                />
              </label>
            )}

            {authMode === 'register' && (
              <label className="flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={authForm.seedDemo}
                  onChange={(e) => setAuthForm((p) => ({ ...p, seedDemo: e.target.checked }))}
                  className="mt-0.5 accent-indigo-600"
                />
                <span>Tạo sẵn 1 dự án mẫu (đánh dấu rõ DỮ LIỆU DEMO) để thử nghiệm nhanh</span>
              </label>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold rounded-lg min-h-[44px] transition-colors"
            >
              {authBusy
                ? 'Đang xử lý...'
                : authMode === 'register'
                  ? 'Đăng ký tài khoản'
                  : authMode === 'admin'
                    ? !adminStatus.configured && !adminStatus.claimed
                      ? 'Thiết lập & Đăng nhập Admin'
                      : 'Đăng nhập Admin'
                    : 'Đăng nhập'}
            </button>
          </form>

          {capabilities.zipAvailable && (
            <div className="pt-4 border-t border-slate-200 dark:border-[#243047] flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Mã nguồn PHP / MySQL (XAMPP)</span>
              <a
                href={capabilities.zipUrl}
                download="ai-video-studio-v1.0.zip"
                className="text-indigo-500 hover:underline font-medium"
              >
                Tải gói ZIP
              </a>
            </div>
          )}
        </main>
      </div>
    );
  }

  const sidebarGroups: { groupTitle: string; items: { id: NavPage; icon: typeof LayoutDashboard }[] }[] = [
    {
      groupTitle: lang === 'vi' ? 'Tổng quan & Kết nối' : 'Overview & Pool',
      items: [
        { id: 'overview', icon: LayoutDashboard },
        { id: 'connections', icon: KeyRound },
      ],
    },
    {
      groupTitle: lang === 'vi' ? 'Phân xưởng AI' : 'AI Studios',
      items: [
        { id: 'story', icon: Sparkles },
        { id: 'batch', icon: Layers },
        { id: 'audio', icon: Mic },
        { id: 'novel', icon: BookOpen },
        { id: 'workflow', icon: GitBranch },
      ],
    },
    {
      groupTitle: lang === 'vi' ? 'Hậu kỳ & Quản lý' : 'Post & Account',
      items: [
        { id: 'studio', icon: Film },
        { id: 'library', icon: FolderKanban },
        { id: 'account', icon: UserCircle },
        ...(user.role === 'admin' ? [{ id: 'admin' as NavPage, icon: ShieldCheck }] : []),
      ],
    },
  ];

  function selectPage(id: NavPage) {
    setActivePage(id);
    if (id === 'admin') refreshAdminOverview();
    if (id === 'overview' || id === 'connections') refreshProOverview();
    setMobileDrawerOpen(false);
  }

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100">
      {/* Grouped Left Studio Sidebar */}
      <aside
        className={`${
          mobileDrawerOpen ? 'fixed inset-y-0 left-0 z-40 flex' : 'hidden'
        } lg:flex w-64 shrink-0 flex-col justify-between bg-white dark:bg-[#121826] border-r border-slate-200 dark:border-[#243047] p-4`}
      >
        <div className="space-y-4 overflow-y-auto">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-[#243047]">
            <button
              type="button"
              onClick={() => selectPage('overview')}
              className="text-base font-bold tracking-tight whitespace-nowrap text-left"
            >
              {systemDefaults.brandName || 'AI Video Studio Pro'}
            </button>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              className="lg:hidden p-2 text-slate-400 min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Đóng menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="space-y-4" aria-label="Điều hướng Studio">
            {sidebarGroups.map((group) => (
              <div key={group.groupTitle} className="space-y-1">
                <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {group.groupTitle}
                </p>
                {group.items.map(({ id, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => selectPage(id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors min-h-[40px] ${
                      activePage === id
                        ? 'bg-indigo-600/15 text-indigo-600 dark:text-indigo-300 font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#172033]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{labels[id]}</span>
                  </button>
                ))}
              </div>
            ))}
          </nav>
        </div>

        <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-[#243047]">
          <div className="p-3 rounded-xl bg-slate-100 dark:bg-[#172033] border border-slate-200 dark:border-[#243047] space-y-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{user.fullName}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono">
                {(user.plan || 'pro').toUpperCase()} · {user.renderCredits ?? 100} credits
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-white dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[38px]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{copy.logout}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-white dark:bg-[#121826] border-b border-slate-200 dark:border-[#243047] px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden p-2 -ml-2 min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Mở menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-semibold whitespace-nowrap truncate">
              {labels[activePage]}
            </h1>
          </div>

          {/* Quick Feature Search */}
          <div className="hidden md:block relative flex-1 max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={quickSearch}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              onChange={(e) => setQuickSearch(e.target.value)}
              placeholder={copy.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg min-h-[38px]"
            />
            {searchFocused && searchMatches.length > 0 && (
              <div className="absolute left-0 right-0 mt-1 bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl shadow-xl overflow-hidden z-40">
                {searchMatches.map((m) => (
                  <button
                    key={m.page}
                    type="button"
                    onMouseDown={() => {
                      selectPage(m.page);
                      setQuickSearch('');
                    }}
                    className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-slate-100 dark:hover:bg-[#172033] flex items-center justify-between"
                  >
                    <span className="font-semibold">{lang === 'vi' ? m.titleVi : m.titleEn}</span>
                    <span className="text-slate-400 font-mono">{m.page}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'vi' ? 'en' : 'vi'))}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-[#172033] border border-slate-200 dark:border-[#243047] min-h-[38px]"
              title="Switch Language VI / EN"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{lang.toUpperCase()}</span>
            </button>

            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="p-2 rounded-lg bg-slate-100 dark:bg-[#172033] border border-slate-200 dark:border-[#243047] min-h-[38px] min-w-[38px] flex items-center justify-center"
              aria-label="Toggle Light/Dark Mode"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                refreshJobs();
                setQueueDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-[#172033] border border-slate-200 dark:border-[#243047] min-h-[38px] font-mono tabular-nums"
            >
              <ListChecks className={`w-4 h-4 ${activeJobsCount > 0 ? 'text-indigo-500 animate-pulse' : ''}`} />
              <span>
                {copy.queueLabel} ({activeJobsCount}/{jobs.length})
              </span>
            </button>

            <button
              type="button"
              onClick={() => startNewProject('image_slideshow')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold rounded-lg min-h-[38px]"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{copy.newProject}</span>
            </button>
          </div>
        </header>

        <main
          className={`flex-1 p-4 sm:p-5 pb-24 lg:pb-8 w-full mx-auto space-y-6 ${
            activePage === 'studio' ? 'max-w-[1680px]' : 'max-w-[1440px]'
          }`}
        >
          {(activePage === 'overview' || activePage === 'connections') && (
            <OverviewAndApiPanel
              mode={activePage}
              lang={lang}
              stats={overviewStats}
              pool={apiPool}
              systemDefaults={systemDefaults}
              setSystemDefaults={setSystemDefaults}
              usageLogs={usageLogs}
              ffmpegAvailable={capabilities.ffmpegAvailable}
              apiFetch={(url, opts) => apiFetch(url, opts)}
              onNavigate={selectPage}
              onRefreshOverview={() => refreshProOverview()}
            />
          )}

          {activePage === 'story' && (
            <StoryDirectorStudio
              lang={lang}
              systemDefaults={systemDefaults}
              apiFetch={(url, opts) => apiFetch(url, opts)}
              onJobsChanged={() => refreshJobs()}
            />
          )}

          {activePage === 'batch' && (
            <BatchAndSalesStudio
              lang={lang}
              assets={assets}
              systemDefaults={systemDefaults}
              apiFetch={(url, opts) => apiFetch(url, opts)}
              onJobsChanged={() => refreshJobs()}
              onAssetsChanged={() => refreshWorkspace()}
            />
          )}

          {activePage === 'audio' && (
            <AudioVoiceLab
              lang={lang}
              assets={assets}
              apiFetch={(url, opts) => apiFetch(url, opts)}
              onJobsChanged={() => refreshJobs()}
              onAssetsChanged={() => refreshWorkspace()}
            />
          )}

          {activePage === 'novel' && (
            <NovelAndChannelsStudio
              lang={lang}
              apiFetch={(url, opts) => apiFetch(url, opts)}
              onJobsChanged={() => refreshJobs()}
            />
          )}

          {activePage === 'workflow' && (
            <NodeWorkflowStudio
              lang={lang}
              systemDefaults={systemDefaults}
              apiFetch={(url, opts) => apiFetch(url, opts)}
              onJobsChanged={() => refreshJobs()}
            />
          )}

          {activePage === 'studio' && (
            <StudioWorkspace
              draft={draft}
              setDraft={setDraft}
              assets={assets}
              setAssets={setAssets}
              apiFetch={(url, opts) => apiFetch(url, opts)}
              onSaveProject={handleSaveProject}
              onRenderMp4={handleRenderMp4}
              saving={saving}
              rendering={rendering}
              notice={studioNotice}
              setNotice={setStudioNotice}
            />
          )}

          {activePage === 'library' && (
            <MediaLibraryView
              lang={lang}
              projects={projects}
              assets={assets}
              libraryFilter={libraryFilter}
              setLibraryFilter={setLibraryFilter}
              onOpenProject={openProjectInStudio}
              onDeleteProject={handleDeleteProject}
              onStartNewProject={() => startNewProject('image_slideshow')}
              apiFetch={(url, opts) => apiFetch(url, opts)}
              onAssetsChanged={() => refreshWorkspace()}
            />
          )}

          {activePage === 'account' && (
            <div className="space-y-6">
              {accountMsg && (
                <div
                  className={`p-3.5 rounded-xl border text-sm ${
                    accountMsg.isError
                      ? 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-700/60 text-red-700 dark:text-red-200'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-700/60 text-emerald-800 dark:text-emerald-200'
                  }`}
                >
                  {accountMsg.text}
                </div>
              )}

              <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 text-amber-500" />
                    {lang === 'vi' ? 'Gói thành viên hiện tại' : 'Current VIP Plan'}
                  </span>
                  <p className="text-xl font-bold font-mono uppercase">{user.plan || 'pro'}</p>
                </div>
                <div className="space-y-1">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'vi' ? 'Lượt Render / AI Credits còn lại' : 'Remaining Render Credits'}
                  </span>
                  <p className="text-xl font-bold font-mono tabular-nums">{user.renderCredits ?? 100}</p>
                </div>
                <div className="space-y-1">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'vi' ? 'Trạng thái tài khoản' : 'Account Status'}
                  </span>
                  <p className="text-xl font-bold">{user.locked ? 'Locked' : 'Active'}</p>
                </div>
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-5 space-y-4">
                  <h2 className="text-base font-semibold">Thông tin tài khoản</h2>
                  <form onSubmit={handleUpdateProfile} className="space-y-3.5">
                    <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-300">
                      <span>Email</span>
                      <input
                        type="email"
                        disabled
                        value={user.email}
                        className="w-full px-3 py-2 bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-sm min-h-[44px]"
                      />
                    </label>
                    <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-300">
                      <span>Họ và tên hiển thị</span>
                      <input
                        type="text"
                        required
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-sm min-h-[44px]"
                      />
                    </label>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg min-h-[44px]"
                    >
                      Lưu thông tin
                    </button>
                  </form>
                </section>

                <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-5 space-y-4">
                  <h2 className="text-base font-semibold">Đổi mật khẩu</h2>
                  <form onSubmit={handleChangePassword} className="space-y-3.5">
                    <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-300">
                      <span>Mật khẩu hiện tại</span>
                      <input
                        type="password"
                        required
                        value={passForm.currentPassword}
                        onChange={(e) => setPassForm((p) => ({ ...p, currentPassword: e.target.value }))}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-sm min-h-[44px]"
                      />
                    </label>
                    <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-300">
                      <span>Mật khẩu mới (tối thiểu 8 ký tự)</span>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={passForm.newPassword}
                        onChange={(e) => setPassForm((p) => ({ ...p, newPassword: e.target.value }))}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-sm min-h-[44px]"
                      />
                    </label>
                    <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-300">
                      <span>Nhập lại mật khẩu mới</span>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={passForm.confirmPassword}
                        onChange={(e) => setPassForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047] rounded-lg text-sm min-h-[44px]"
                      />
                    </label>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg min-h-[44px]"
                    >
                      Cập nhật mật khẩu
                    </button>
                  </form>
                </section>
              </div>
            </div>
          )}

          {activePage === 'admin' && user.role === 'admin' && (
            <div className="space-y-6">
              <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-4 space-y-1">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Tổng thành viên</span>
                  <p className="text-2xl font-bold font-mono tabular-nums">{adminUsers.length}</p>
                </div>
                <div className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-4 space-y-1">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Tổng dự án toàn hệ thống</span>
                  <p className="text-2xl font-bold font-mono tabular-nums">{adminProjects.length}</p>
                </div>
                <div className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl p-4 space-y-1">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Video đã xuất MP4</span>
                  <p className="text-2xl font-bold font-mono tabular-nums">
                    {adminProjects.filter((p) => p.status === 'rendered').length}
                  </p>
                </div>
              </section>

              <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-[#243047]">
                  <h2 className="text-base font-semibold">Quản lý thành viên, Gói VIP & Credits</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-[#243047] text-slate-500 dark:text-slate-400 text-xs">
                        <th className="py-3 px-5 font-semibold">Họ tên</th>
                        <th className="py-3 px-4 font-semibold">Email</th>
                        <th className="py-3 px-4 font-semibold">Gói VIP</th>
                        <th className="py-3 px-4 font-semibold">Credits</th>
                        <th className="py-3 px-4 font-semibold text-right">Dự án</th>
                        <th className="py-3 px-5 font-semibold text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-[#243047]">
                      {adminUsers.map((u) => (
                        <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-[#172033]">
                          <td className="py-3 px-5 font-medium">{u.fullName}</td>
                          <td className="py-3 px-4 text-slate-500 dark:text-slate-300 font-mono text-xs">{u.email}</td>
                          <td className="py-3 px-4">
                            <select
                              value={u.plan || 'pro'}
                              onChange={(e) =>
                                updateAdminMember(u.id, { plan: e.target.value as 'free' | 'pro' | 'agency' })
                              }
                              className="px-2 py-1 text-xs rounded bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047]"
                            >
                              <option value="free">FREE</option>
                              <option value="pro">PRO</option>
                              <option value="agency">AGENCY</option>
                            </select>
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-xs">
                            <button
                              type="button"
                              onClick={() =>
                                updateAdminMember(u.id, { renderCredits: (u.renderCredits ?? 100) + 100 })
                              }
                              className="px-2 py-1 rounded bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#243047]"
                              title="Cộng thêm 100 credits"
                            >
                              {u.renderCredits ?? 100} (+100)
                            </button>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">{u.projectCount}</td>
                          <td className="py-3 px-5 text-right space-x-3">
                            {u.role !== 'admin' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => updateAdminMember(u.id, { locked: !u.locked })}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-amber-500 hover:underline"
                                >
                                  {u.locked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                                  <span>{u.locked ? 'Mở khóa' : 'Khóa'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await apiFetch(`/api/studio/admin/users/${u.id}`, { method: 'DELETE' });
                                    await refreshAdminOverview();
                                  }}
                                  className="text-xs font-semibold text-rose-500 hover:underline"
                                >
                                  Xóa
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-[#243047] rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-[#243047]">
                  <h2 className="text-base font-semibold">Tất cả dự án video</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-[#243047] text-slate-500 dark:text-slate-400 text-xs">
                        <th className="py-3 px-5 font-semibold">Tên dự án</th>
                        <th className="py-3 px-4 font-semibold">Chủ sở hữu</th>
                        <th className="py-3 px-4 font-semibold">Trạng thái</th>
                        <th className="py-3 px-5 font-semibold text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-[#243047]">
                      {adminProjects.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-[#172033]">
                          <td className="py-3 px-5 font-medium">
                            {p.title}
                            {p.isDemo && <span className="ml-2 text-xs text-amber-500">· DỮ LIỆU DEMO</span>}
                          </td>
                          <td className="py-3 px-4 text-slate-500 dark:text-slate-300 font-mono text-xs">{p.ownerEmail}</td>
                          <td className="py-3 px-4">{p.status}</td>
                          <td className="py-3 px-5 text-right">
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/studio/admin/projects/${p.id}`, { method: 'DELETE' });
                                await Promise.all([refreshAdminOverview(), refreshWorkspace()]);
                              }}
                              className="text-xs font-semibold text-rose-500 hover:underline"
                            >
                              Xóa
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </main>
      </div>

      {/* Background Queue Slide-Over Drawer */}
      <BackgroundQueueDrawer
        open={queueDrawerOpen}
        onClose={() => setQueueDrawerOpen(false)}
        lang={lang}
        jobs={jobs}
        queuePaused={queuePaused}
        apiFetch={(url, opts) => apiFetch(url, opts)}
        onJobsChanged={() => refreshJobs()}
      />

      {/* Mobile Bottom Nav */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-white dark:bg-[#121826] border-t border-slate-200 dark:border-[#243047] grid grid-cols-5"
        aria-label="Điều hướng nhanh"
      >
        {(
          [
            ['overview', lang === 'vi' ? 'Tổng quan' : 'Home'],
            ['story', 'Story AI'],
            ['batch', 'Batch'],
            ['studio', 'Timeline'],
            ['library', lang === 'vi' ? 'Thư viện' : 'Library'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => selectPage(id)}
            className={`text-xs font-semibold ${
              activePage === id ? 'text-indigo-500' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
