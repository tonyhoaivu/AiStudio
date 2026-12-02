import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import type { StudioStore, StudioUser, MediaAsset, TimelineClip, VideoProject } from './server/types.ts';
import { DEFAULT_SYSTEM_SETTINGS, registerProRoutes } from './server/proRoutes.ts';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PUBLIC_DIR = path.resolve(__dirname, 'public');
const DIST_DIR = path.resolve(__dirname, 'dist');
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'studio-store.json');
const UPLOAD_ROOT = path.resolve(__dirname, 'studio-uploads');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(path.join(UPLOAD_ROOT, 'images'), { recursive: true });
fs.mkdirSync(path.join(UPLOAD_ROOT, 'videos'), { recursive: true });
fs.mkdirSync(path.join(UPLOAD_ROOT, 'audio'), { recursive: true });
fs.mkdirSync(path.join(UPLOAD_ROOT, 'renders'), { recursive: true });

function emptyStore(): StudioStore {
  return {
    users: [],
    assets: [],
    projects: [],
    characters: [],
    stories: [],
    jobs: [],
    systemDefaults: { ...DEFAULT_SYSTEM_SETTINGS },
    voicePersonas: [],
    channels: [],
    novels: [],
    usageLogs: [],
  };
}

function loadStore(): StudioStore {
  if (!fs.existsSync(STORE_PATH)) {
    return emptyStore();
  }
  try {
    const raw = JSON.parse(fs.readFileSync(STORE_PATH, 'utf-8')) as Partial<StudioStore>;
    const base = emptyStore();
    return {
      ...base,
      ...raw,
      systemDefaults: { ...DEFAULT_SYSTEM_SETTINGS, ...(raw.systemDefaults || {}) },
    };
  } catch {
    return emptyStore();
  }
}

function saveStore(store: StudioStore): void {
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

const sessions = new Map<string, string>();

interface AuthedRequest extends Request {
  user?: StudioUser;
}

function authMiddleware(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token || !sessions.has(token)) {
    res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
    return;
  }
  const userId = sessions.get(token)!;
  const store = loadStore();
  const user = store.users.find((u) => u.id === userId);
  if (!user || user.locked) {
    sessions.delete(token);
    res.status(401).json({ error: user?.locked ? 'Tài khoản đã bị tạm khóa bởi Admin.' : 'Phiên đăng nhập không hợp lệ.' });
    return;
  }
  req.user = user;
  next();
}

function verifyEnvPasscode(input: string, envPasscode: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(envPasscode).digest();
  return crypto.timingSafeEqual(a, b);
}

function adminMiddleware(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ error: 'Chỉ quản trị viên (Admin) mới có quyền truy cập.' });
    return;
  }
  next();
}

function seedDemoProject(store: StudioStore, userId: string): void {
  store.projects.push({
    id: crypto.randomUUID(),
    userId,
    title: '[DEMO] Video giới thiệu sản phẩm mẫu',
    mode: 'text_template',
    aspectRatio: '16:9',
    durationSeconds: 8,
    templateTheme: 'cobalt_night',
    headlineText: 'Ra mắt bộ sưu tập mới 2026',
    bodyText: 'Dựng video từ mẫu có sẵn, chữ chuyển động và phụ đề.',
    motionStyle: 'slide_up',
    images: [],
    audioPath: '',
    musicVolume: 0.5,
    subtitlesSrt:
      '1\n00:00:00,500 --> 00:00:03,800\n[DỮ LIỆU DEMO] Chào mừng đến với AI Video Studio\n\n2\n00:00:04,000 --> 00:00:07,500\nTạo video từ ảnh, chữ chuyển động và nhạc nền.\n',
    outputMp4Path: '',
    status: 'draft',
    isDemo: true,
    updatedAt: new Date().toISOString(),
  });
}

function getDimensions(ratio: string): [number, number] {
  if (ratio === '9:16') return [720, 1280];
  if (ratio === '1:1') return [720, 720];
  return [1280, 720];
}

function getThemeColor(theme: string): string {
  if (theme === 'emerald_studio') return '0x062C22';
  if (theme === 'amber_cinema') return '0x2A1808';
  if (theme === 'crimson_stage') return '0x2A0B14';
  return '0x0B1324';
}

async function checkFfmpegAvailable(): Promise<boolean> {
  try {
    await execFileAsync('ffmpeg', ['-version']);
    return true;
  } catch {
    return false;
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('Chưa cấu hình GEMINI_API_KEY trong Settings > Secrets của ứng dụng.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function createSynthWavBuffer(preset: string): Buffer {
  const sampleRate = 24000;
  const durationSec = preset === 'chime_sfx' ? 1.5 : preset === 'whoosh_sfx' ? 1.2 : 6.0;
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;
    if (preset === 'chime_sfx') {
      const env = Math.exp(-t * 3.5);
      sample = (Math.sin(2 * Math.PI * 880 * t) * 0.5 + Math.sin(2 * Math.PI * 1318.5 * t) * 0.35) * env;
    } else if (preset === 'whoosh_sfx') {
      const env = Math.sin(Math.PI * (t / durationSec));
      const sweepFreq = 120 + 680 * (t / durationSec);
      const noise = ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 0.35;
      sample = (Math.sin(2 * Math.PI * sweepFreq * t) * 0.45 + noise) * env;
    } else if (preset === 'upbeat_tech') {
      const beat = (t * 2) % 1;
      const kick = Math.exp(-beat * 14) * Math.sin(2 * Math.PI * (90 - 45 * beat) * t);
      const chord =
        Math.sin(2 * Math.PI * 220 * t) * 0.18 +
        Math.sin(2 * Math.PI * 277.18 * t) * 0.14 +
        Math.sin(2 * Math.PI * 329.63 * t) * 0.14;
      const arpFreq = [440, 554.37, 659.25, 880][Math.floor(t * 4) % 4];
      const arp = Math.exp(-((t * 4) % 1) * 6) * Math.sin(2 * Math.PI * arpFreq * t) * 0.18;
      sample = kick * 0.45 + chord + arp;
    } else {
      // ambient_lofi default
      const fade = Math.min(1, t * 2) * Math.min(1, (durationSec - t) * 2);
      const pad =
        Math.sin(2 * Math.PI * 196 * t) * 0.22 +
        Math.sin(2 * Math.PI * 246.94 * t) * 0.18 +
        Math.sin(2 * Math.PI * 293.66 * t) * 0.16 +
        Math.sin(2 * Math.PI * 392 * t) * 0.1;
      sample = pad * fade;
    }
    const clamped = Math.max(-0.95, Math.min(0.95, sample));
    buf.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  return buf;
}

function srtToCleanAss(srtRaw: string, width: number, height: number, fontSizePx: number, posPercent: number): string {
  const blocks = srtRaw
    .replace(/\r/g, '')
    .trim()
    .split(/\n\s*\n/);

  const toAssTime = (srtTime: string) => {
    const m = srtTime.trim().match(/^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})$/);
    if (!m) return '0:00:00.00';
    const h = parseInt(m[1], 10);
    const min = m[2];
    const sec = m[3];
    const cs = m[4].slice(0, 2);
    return `${h}:${min}:${sec}.${cs}`;
  };

  const clampedPos = Math.max(15, Math.min(92, posPercent || 80));
  const marginV = Math.max(24, Math.round(((100 - clampedPos) / 100) * height));
  const scaledFont = Math.max(22, Math.min(84, Math.round(fontSizePx || 44)));
  const emphasisSize = Math.round(scaledFont * 1.18);

  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height}
WrapStyle: 1

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,DejaVu Sans,${scaledFont},&H00FFFFFF,&H0000FFFF,&H00090D16,&H80000000,-1,0,0,0,100,100,0,0,1,3,1,2,40,40,${marginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const events: string[] = [];
  for (const b of blocks) {
    const lines = b.split('\n').map((l) => l.trim()).filter(Boolean);
    const timeIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeIdx === -1) continue;
    const [startRaw, endRaw] = lines[timeIdx].split('-->').map((s) => s.trim());
    const start = toAssTime(startRaw);
    const end = toAssTime(endRaw);
    const rawText = lines.slice(timeIdx + 1).join(' ');
    if (!rawText) continue;

    const withBreaks = rawText.replace(/\s*\/\s*/g, '\\N');
    const formatted = withBreaks.replace(
      /\*([^*]+)\*/g,
      `{\\c&H0038D9FF&\\fs${emphasisSize}\\b1}$1{\\c&H00FFFFFF&\\fs${scaledFont}\\b1}`
    );
    events.push(`Dialogue: 0,${start},${end},Default,,0,0,0,,${formatted}`);
  }
  return header + events.join('\n') + '\n';
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/studio/capabilities', async (_req: Request, res: Response) => {
    const ffmpegAvailable = await checkFfmpegAvailable();
    res.json({
      ffmpegAvailable,
      zipUrl: '/ai-video-studio-v1.0.zip',
      zipAvailable: fs.existsSync(path.join(PUBLIC_DIR, 'ai-video-studio-v1.0.zip')),
    });
  });

  app.post('/api/studio/register', (req: Request, res: Response) => {
    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const seedDemo = Boolean(req.body?.seedDemo);

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Họ tên phải có ít nhất 2 ký tự.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Địa chỉ email không hợp lệ.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Mật khẩu phải từ 8 ký tự trở lên.' });
      return;
    }

    const store = loadStore();
    if (store.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'Email này đã được đăng ký.' });
      return;
    }

    const user: StudioUser = {
      id: crypto.randomUUID(),
      fullName,
      email,
      role: 'user',
      plan: 'free',
      renderCredits: 25,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };
    store.users.push(user);
    if (seedDemo) {
      seedDemoProject(store, user.id);
    }
    saveStore(store);

    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, user.id);
    res.json({
      token,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        plan: user.plan,
        renderCredits: user.renderCredits,
        createdAt: user.createdAt,
      },
    });
  });

  app.post('/api/studio/login', (req: Request, res: Response) => {
    const identifier = String(req.body?.identifier || req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const envPass = (process.env.ADMIN_PASSCODE || '').trim();
    const store = loadStore();

    if (envPass.length > 0 && (identifier === 'admin' || identifier === 'admin@aivideostudio.local')) {
      if (verifyEnvPasscode(password, envPass)) {
        let adminUser = store.users.find((u) => u.role === 'admin');
        if (!adminUser) {
          adminUser = {
            id: crypto.randomUUID(),
            username: 'admin',
            fullName: 'Quản trị viên',
            email: 'admin@aivideostudio.local',
            role: 'admin',
            plan: 'agency',
            renderCredits: 9999,
            passwordHash: hashPassword(envPass),
            createdAt: new Date().toISOString(),
          };
          store.users.push(adminUser);
          saveStore(store);
        }
        const token = crypto.randomBytes(32).toString('hex');
        sessions.set(token, adminUser.id);
        res.json({
          token,
          user: {
            id: adminUser.id,
            username: adminUser.username || 'admin',
            fullName: adminUser.fullName,
            email: adminUser.email,
            role: adminUser.role,
            plan: adminUser.plan || 'agency',
            renderCredits: adminUser.renderCredits ?? 9999,
            createdAt: adminUser.createdAt,
          },
        });
        return;
      }
    }

    const user = store.users.find(
      (u) => u.email === identifier || (u.username && u.username.toLowerCase() === identifier)
    );

    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Tên đăng nhập/Email hoặc mật khẩu không chính xác.' });
      return;
    }
    if (user.locked) {
      res.status(403).json({ error: 'Tài khoản này đang bị tạm khóa.' });
      return;
    }

    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, user.id);
    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        role: user.role || 'user',
        plan: user.plan || 'free',
        renderCredits: user.renderCredits ?? 25,
        vipExpiresAt: user.vipExpiresAt,
        createdAt: user.createdAt,
      },
    });
  });

  app.get('/api/studio/admin/status', (_req: Request, res: Response) => {
    const envPass = (process.env.ADMIN_PASSCODE || '').trim();
    const store = loadStore();
    const hasAdmin = store.users.some((u) => u.role === 'admin');
    res.json({
      configured: envPass.length > 0,
      claimed: hasAdmin,
    });
  });

  app.post('/api/studio/admin/claim', (req: Request, res: Response) => {
    const envPass = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPass.length > 0) {
      res.status(403).json({ error: 'Mật khẩu Admin đã được cấu hình qua biến môi trường.' });
      return;
    }

    const store = loadStore();
    if (store.users.some((u) => u.role === 'admin')) {
      res.status(409).json({ error: 'Tài khoản Admin đã được thiết lập trước đó.' });
      return;
    }

    const username = String(req.body?.username || 'admin').trim().toLowerCase();
    const fullName = String(req.body?.fullName || 'Quản trị viên').trim();
    const email = String(req.body?.email || 'admin@aivideostudio.local').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
      res.status(400).json({ error: 'Tên đăng nhập Admin chỉ gồm chữ, số, dấu gạch dưới hoặc chấm (3–32 ký tự).' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Mật khẩu Admin phải có tối thiểu 8 ký tự.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Email Admin không hợp lệ.' });
      return;
    }
    if (store.users.some((u) => u.email === email || u.username === username)) {
      res.status(409).json({ error: 'Tài khoản hoặc email này đã tồn tại.' });
      return;
    }

    const adminUser: StudioUser = {
      id: crypto.randomUUID(),
      username,
      fullName: fullName.length >= 2 ? fullName : 'Quản trị viên',
      email,
      role: 'admin',
      plan: 'agency',
      renderCredits: 9999,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };
    store.users.push(adminUser);
    seedDemoProject(store, adminUser.id);
    saveStore(store);

    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, adminUser.id);
    res.json({
      token,
      user: {
        id: adminUser.id,
        username: adminUser.username,
        fullName: adminUser.fullName,
        email: adminUser.email,
        role: adminUser.role,
        plan: adminUser.plan,
        renderCredits: adminUser.renderCredits,
        createdAt: adminUser.createdAt,
      },
    });
  });

  app.post('/api/studio/admin/login', (req: Request, res: Response) => {
    const password = String(req.body?.password || '');
    const identifier = String(req.body?.identifier || req.body?.email || 'admin').trim().toLowerCase();
    const envPass = (process.env.ADMIN_PASSCODE || '').trim();
    const store = loadStore();

    if (envPass.length > 0) {
      if ((identifier && identifier !== 'admin' && identifier !== 'admin@aivideostudio.local') || !verifyEnvPasscode(password, envPass)) {
        res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu Admin không chính xác.' });
        return;
      }
      let adminUser = store.users.find((u) => u.role === 'admin');
      if (!adminUser) {
        adminUser = {
          id: crypto.randomUUID(),
          username: 'admin',
          fullName: 'Quản trị viên',
          email: 'admin@aivideostudio.local',
          role: 'admin',
          plan: 'agency',
          renderCredits: 9999,
          passwordHash: hashPassword(envPass),
          createdAt: new Date().toISOString(),
        };
        store.users.push(adminUser);
        saveStore(store);
      }
      const token = crypto.randomBytes(32).toString('hex');
      sessions.set(token, adminUser.id);
      res.json({
        token,
        user: {
          id: adminUser.id,
          username: adminUser.username || 'admin',
          fullName: adminUser.fullName,
          email: adminUser.email,
          role: adminUser.role,
          plan: adminUser.plan || 'agency',
          renderCredits: adminUser.renderCredits ?? 9999,
          createdAt: adminUser.createdAt,
        },
      });
      return;
    }

    const adminUser = store.users.find(
      (u) =>
        u.role === 'admin' &&
        (u.email === identifier || (u.username && u.username.toLowerCase() === identifier))
    );

    if (!adminUser || !verifyPassword(password, adminUser.passwordHash)) {
      res.status(401).json({ error: 'Thông tin đăng nhập Admin không chính xác.' });
      return;
    }

    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, adminUser.id);
    res.json({
      token,
      user: {
        id: adminUser.id,
        username: adminUser.username || 'admin',
        fullName: adminUser.fullName,
        email: adminUser.email,
        role: adminUser.role,
        plan: adminUser.plan || 'agency',
        renderCredits: adminUser.renderCredits ?? 9999,
        createdAt: adminUser.createdAt,
      },
    });
  });

  app.post('/api/studio/logout', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (token) sessions.delete(token);
    res.json({ ok: true });
  });

  app.get('/api/studio/me', authMiddleware, (req: AuthedRequest, res: Response) => {
    const u = req.user!;
    res.json({
      user: {
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        role: u.role || 'user',
        createdAt: u.createdAt,
      },
    });
  });

  app.patch('/api/studio/account', authMiddleware, (req: AuthedRequest, res: Response) => {
    const store = loadStore();
    const user = store.users.find((u) => u.id === req.user!.id);
    if (!user) {
      res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
      return;
    }

    if (typeof req.body?.fullName === 'string') {
      const name = req.body.fullName.trim();
      if (name.length < 2) {
        res.status(400).json({ error: 'Họ tên phải có ít nhất 2 ký tự.' });
        return;
      }
      user.fullName = name;
    }

    if (req.body?.newPassword) {
      const currentPassword = String(req.body.currentPassword || '');
      const newPassword = String(req.body.newPassword || '');
      if (!verifyPassword(currentPassword, user.passwordHash)) {
        res.status(400).json({ error: 'Mật khẩu hiện tại không đúng.' });
        return;
      }
      if (newPassword.length < 8) {
        res.status(400).json({ error: 'Mật khẩu mới phải từ 8 ký tự trở lên.' });
        return;
      }
      user.passwordHash = hashPassword(newPassword);
    }

    saveStore(store);
    res.json({
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role || 'user',
        createdAt: user.createdAt,
      },
    });
  });

  app.get('/api/studio/admin/overview', authMiddleware, adminMiddleware, (_req: AuthedRequest, res: Response) => {
    const store = loadStore();
    const users = store.users.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      role: u.role || 'user',
      plan: u.plan || 'free',
      renderCredits: u.renderCredits ?? 25,
      vipExpiresAt: u.vipExpiresAt,
      locked: Boolean(u.locked),
      createdAt: u.createdAt,
      projectCount: store.projects.filter((p) => p.userId === u.id).length + store.stories.filter((s) => s.userId === u.id).length,
    }));
    const projects = store.projects.map((p) => {
      const owner = store.users.find((u) => u.id === p.userId);
      return {
        ...p,
        ownerEmail: owner ? owner.email : 'unknown',
      };
    });
    res.json({ users, projects });
  });

  app.delete('/api/studio/admin/projects/:id', authMiddleware, adminMiddleware, (req: AuthedRequest, res: Response) => {
    const store = loadStore();
    const idx = store.projects.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    const [removed] = store.projects.splice(idx, 1);
    if (removed.outputMp4Path) {
      const stripped = removed.outputMp4Path.replace(/^\/studio-uploads\//, '');
      const target = path.resolve(UPLOAD_ROOT, stripped);
      if (target.startsWith(UPLOAD_ROOT + path.sep) && fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    }
    saveStore(store);
    res.json({ ok: true });
  });

  app.delete('/api/studio/admin/users/:id', authMiddleware, adminMiddleware, (req: AuthedRequest, res: Response) => {
    const store = loadStore();
    const targetUser = store.users.find((u) => u.id === req.params.id);
    if (!targetUser) {
      res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
      return;
    }
    if (targetUser.role === 'admin') {
      res.status(400).json({ error: 'Không thể xóa tài khoản Admin đang hoạt động.' });
      return;
    }
    store.users = store.users.filter((u) => u.id !== targetUser.id);
    store.projects = store.projects.filter((p) => p.userId !== targetUser.id);
    store.assets = store.assets.filter((a) => a.userId !== targetUser.id);
    saveStore(store);
    res.json({ ok: true });
  });

  app.get('/api/studio/workspace', authMiddleware, (req: AuthedRequest, res: Response) => {
    const store = loadStore();
    const uid = req.user!.id;
    const projects = store.projects
      .filter((p) => p.userId === uid)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const assets = store.assets
      .filter((a) => a.userId === uid)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({ projects, assets });
  });

  app.post('/api/studio/upload', authMiddleware, (req: AuthedRequest, res: Response) => {
    const requestedType = req.body?.assetType;
    const assetType: MediaAsset['assetType'] =
      requestedType === 'audio'
        ? 'audio'
        : requestedType === 'voice'
          ? 'voice'
          : requestedType === 'video'
            ? 'video'
            : 'image';
    const originalName = path.basename(String(req.body?.originalName || 'file'));
    const mimeType = String(req.body?.mimeType || '').toLowerCase();
    const base64Data = String(req.body?.base64 || '');

    const imageExtMap: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    };
    const videoExtMap: Record<string, string> = {
      'video/mp4': 'mp4',
      'video/webm': 'webm',
      'video/quicktime': 'mov',
    };
    const audioExtMap: Record<string, string> = {
      'audio/mpeg': 'mp3',
      'audio/mp3': 'mp3',
      'audio/wav': 'wav',
      'audio/x-wav': 'wav',
      'audio/ogg': 'ogg',
      'audio/mp4': 'm4a',
      'audio/x-m4a': 'm4a',
    };

    const extMap =
      assetType === 'video' ? videoExtMap : assetType === 'audio' || assetType === 'voice' ? audioExtMap : imageExtMap;
    const ext = extMap[mimeType];
    if (!ext) {
      res.status(400).json({ error: `Định dạng tệp không được hỗ trợ (${mimeType || 'unknown'}).` });
      return;
    }

    const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
    const buf = Buffer.from(cleanBase64, 'base64');
    const maxBytes = assetType === 'video' ? 40 * 1024 * 1024 : 15 * 1024 * 1024;
    if (buf.length === 0 || buf.length > maxBytes) {
      res.status(400).json({
        error: `Dung lượng tệp không hợp lệ hoặc vượt quá ${assetType === 'video' ? '40 MB' : '15 MB'}.`,
      });
      return;
    }

    const subDir = assetType === 'audio' || assetType === 'voice' ? 'audio' : assetType === 'video' ? 'videos' : 'images';
    fs.mkdirSync(path.join(UPLOAD_ROOT, subDir), { recursive: true });
    const fileName = `${subDir}_${crypto.randomBytes(8).toString('hex')}.${ext}`;
    const dest = path.join(UPLOAD_ROOT, subDir, fileName);
    fs.writeFileSync(dest, buf);

    const store = loadStore();
    const asset: MediaAsset = {
      id: crypto.randomUUID(),
      userId: req.user!.id,
      assetType,
      originalName,
      filePath: `/studio-uploads/${subDir}/${fileName}`,
      createdAt: new Date().toISOString(),
    };
    store.assets.push(asset);
    saveStore(store);

    res.json({ asset });
  });

  app.post('/api/studio/sfx-preset', authMiddleware, (req: AuthedRequest, res: Response) => {
    const preset = String(req.body?.preset || 'ambient_lofi');
    const labelMap: Record<string, string> = {
      ambient_lofi: 'Nhạc nền Lo-fi êm dịu.wav',
      upbeat_tech: 'Nhạc nền Nhịp nhanh Tech.wav',
      chime_sfx: 'SFX Chuông nổi bật.wav',
      whoosh_sfx: 'SFX Chuyển cảnh Whoosh.wav',
    };
    const originalName = labelMap[preset] || labelMap.ambient_lofi;
    const wavBuf = createSynthWavBuffer(preset);

    const fileName = `audio_${crypto.randomBytes(8).toString('hex')}.wav`;
    const dest = path.join(UPLOAD_ROOT, 'audio', fileName);
    fs.writeFileSync(dest, wavBuf);

    const store = loadStore();
    const asset: MediaAsset = {
      id: crypto.randomUUID(),
      userId: req.user!.id,
      assetType: 'audio',
      originalName,
      filePath: `/studio-uploads/audio/${fileName}`,
      createdAt: new Date().toISOString(),
    };
    store.assets.push(asset);
    saveStore(store);

    res.json({ asset });
  });

  app.post('/api/studio/ai/tts', authMiddleware, async (req: AuthedRequest, res: Response) => {
    const text = String(req.body?.text || '').trim();
    const voiceName = String(req.body?.voiceName || 'Kore');
    const style = String(req.body?.style || 'Đọc tiếng Việt rõ ràng, truyền cảm, tốc độ tự nhiên').trim();
    const validVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
    const selectedVoice = validVoices.includes(voiceName) ? voiceName : 'Kore';

    if (text.length < 2 || text.length > 1500) {
      res.status(400).json({ error: 'Vui lòng nhập nội dung lời đọc từ 2 đến 1.500 ký tự.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                speechMetadata: { style },
              } as Record<string, unknown>,
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: selectedVoice },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'Mô hình TTS không trả về dữ liệu âm thanh.' });
        return;
      }

      const wavBuf = Buffer.from(base64Audio, 'base64');
      const fileName = `voice_${crypto.randomBytes(8).toString('hex')}.wav`;
      const dest = path.join(UPLOAD_ROOT, 'audio', fileName);
      fs.writeFileSync(dest, wavBuf);

      const snippet = text.slice(0, 28).replace(/[^\p{L}\p{N}\s_-]/gu, '').trim() || 'Giọng đọc AI';
      const store = loadStore();
      const asset: MediaAsset = {
        id: crypto.randomUUID(),
        userId: req.user!.id,
        assetType: 'voice',
        originalName: `[TTS ${selectedVoice}] ${snippet}.wav`,
        filePath: `/studio-uploads/audio/${fileName}`,
        createdAt: new Date().toISOString(),
      };
      store.assets.push(asset);
      saveStore(store);

      res.json({ asset });
    } catch (err) {
      res.status(500).json({ error: `Tạo giọng đọc AI thất bại: ${(err as Error).message}` });
    }
  });

  app.post('/api/studio/ai/split-subtitles', authMiddleware, async (req: AuthedRequest, res: Response) => {
    const rawText = String(req.body?.subtitlesSrt || req.body?.text || '').trim();
    const wordsPerCue = Math.max(3, Math.min(12, Number(req.body?.wordsPerCue || 7)));
    const duration = Math.max(3, Math.min(60, Number(req.body?.durationSeconds || 12)));

    if (!rawText) {
      res.status(400).json({ error: 'Chưa có nội dung phụ đề để chia thẻ.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Hãy định dạng lại nội dung sau thành phụ đề chuẩn SRT tiếng Việt (tổng thời lượng ${duration} giây).
Quy tắc bắt buộc:
- Mỗi thẻ phụ đề tối đa ${wordsPerCue} từ, ngắt 2 dòng bằng ký tự " / " nếu dài.
- Bọc 1–2 từ khóa quan trọng nhất mỗi thẻ trong dấu *...* (ví dụ: *MIỄN PHÍ*, *NHANH HƠN*).
- Chỉ trả về đúng nội dung định dạng SRT hợp lệ, không thêm lời giải thích hay markdown \`\`\`.

Nội dung đầu vào:
${rawText}`,
      });

      const srt = (response.text || '').replace(/^```[a-z]*\n?/i, '').replace(/```$/i, '').trim();
      if (!srt) {
        res.status(502).json({ error: 'Không nhận được kết quả phụ đề từ AI.' });
        return;
      }
      res.json({ subtitlesSrt: srt });
    } catch (err) {
      res.status(500).json({ error: `Chia thẻ phụ đề AI thất bại: ${(err as Error).message}` });
    }
  });

  app.post('/api/studio/ai/transcribe', authMiddleware, async (req: AuthedRequest, res: Response) => {
    const mediaPath = String(req.body?.mediaPath || '').trim();
    if (!mediaPath.startsWith('/studio-uploads/')) {
      res.status(400).json({ error: 'Vui lòng chọn tệp âm thanh hoặc giọng đọc đã tải lên để tạo phụ đề.' });
      return;
    }
    const resolved = path.resolve(UPLOAD_ROOT, mediaPath.replace(/^\/studio-uploads\//, ''));
    if (!resolved.startsWith(UPLOAD_ROOT + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Không tìm thấy tệp âm thanh đã chọn.' });
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    const mimeMap: Record<string, string> = {
      '.wav': 'audio/wav',
      '.mp3': 'audio/mp3',
      '.ogg': 'audio/ogg',
      '.m4a': 'audio/mp4',
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
    };
    const mimeType = mimeMap[ext] || 'audio/wav';

    try {
      const ai = getGeminiClient();
      const base64Data = fs.readFileSync(resolved).toString('base64');
      const transRes = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            { inlineData: { mimeType, data: base64Data } },
            { text: 'Transcribe this Vietnamese audio accurately with timestamps if possible.' },
          ],
        },
      });
      const transcript = (transRes.text || '').trim();
      if (!transcript) {
        res.status(502).json({ error: 'Không nhận diện được lời nói trong tệp.' });
        return;
      }

      const srtRes = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Chuyển đoạn chép lời sau thành phụ đề chuẩn SRT tiếng Việt (mỗi thẻ 4–7 từ, dùng *...* nhấn mạnh từ khóa, có thể dùng / ngắt 2 dòng). Chỉ trả về nội dung SRT thuần:\n\n${transcript}`,
      });
      const srt = (srtRes.text || '').replace(/^```[a-z]*\n?/i, '').replace(/```$/i, '').trim();
      res.json({ transcript, subtitlesSrt: srt });
    } catch (err) {
      res.status(500).json({ error: `Tạo phụ đề từ giọng nói thất bại: ${(err as Error).message}` });
    }
  });

  app.post('/api/studio/ai/agent', authMiddleware, async (req: AuthedRequest, res: Response) => {
    const prompt = String(req.body?.prompt || '').trim();
    const currentProject = req.body?.project || {};
    if (prompt.length < 3) {
      res.status(400).json({ error: 'Vui lòng nhập yêu cầu chỉnh sửa cho Agent AI.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Bạn là Trợ lý Đạo diễn Dựng Video (Agent AI) trong AI Video Studio.
Trạng thái dự án hiện tại:
- title: ${currentProject.title || ''}
- aspectRatio: ${currentProject.aspectRatio || '9:16'}
- durationSeconds: ${currentProject.durationSeconds || 10}
- headlineText: ${currentProject.headlineText || ''}
- bodyText: ${currentProject.bodyText || ''}
- motionStyle: ${currentProject.motionStyle || 'slide_up'}
- templateTheme: ${currentProject.templateTheme || 'cobalt_night'}
- colorFilter: ${currentProject.colorFilter || 'none'}

Yêu cầu của người dùng: "${prompt}"
Hãy trả về JSON cập nhật phù hợp nhất cho dự án.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING, description: 'Giải thích ngắn bằng tiếng Việt những gì đã cập nhật.' },
              title: { type: Type.STRING },
              aspectRatio: { type: Type.STRING, description: 'Chỉ nhận 16:9, 9:16 hoặc 1:1' },
              durationSeconds: { type: Type.INTEGER },
              headlineText: { type: Type.STRING },
              bodyText: { type: Type.STRING },
              motionStyle: { type: Type.STRING, description: 'Chỉ nhận slide_up, fade, pulse hoặc none' },
              templateTheme: {
                type: Type.STRING,
                description: 'Chỉ nhận cobalt_night, emerald_studio, amber_cinema hoặc crimson_stage',
              },
              colorFilter: {
                type: Type.STRING,
                description: 'Chỉ nhận none, warm_cinema, high_contrast hoặc cool_tone',
              },
              subtitlesSrt: {
                type: Type.STRING,
                description: 'Phụ đề SRT tiếng Việt hoàn chỉnh khớp thời lượng, dùng *từ khóa* và / ngắt dòng.',
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim());
      res.json(parsed);
    } catch (err) {
      res.status(500).json({ error: `Agent AI gặp lỗi: ${(err as Error).message}` });
    }
  });

  app.post('/api/studio/ai/quick-edit', authMiddleware, async (req: AuthedRequest, res: Response) => {
    const topic = String(req.body?.topic || '').trim();
    const editStyle = String(req.body?.editStyle || 'review_ban_hang');
    const aspectRatio = ['16:9', '9:16', '1:1'].includes(req.body?.aspectRatio) ? req.body.aspectRatio : '9:16';
    const durationSeconds = Math.max(5, Math.min(45, Number(req.body?.durationSeconds || 12)));
    const assetNames: string[] = Array.isArray(req.body?.assetNames) ? req.body.assetNames.map(String) : [];

    if (topic.length < 3) {
      res.status(400).json({ error: 'Vui lòng nhập chủ đề hoặc nội dung chính để AI dựng nháp.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Bạn là hệ thống Dựng nhanh AI (Zata Quick Edit).
Hãy thiết kế 1 bản dựng nháp hoàn chỉnh cho video:
- Phong cách dựng: ${editStyle}
- Tỷ lệ: ${aspectRatio}
- Thời lượng: ${durationSeconds} giây
- Danh sách tệp media người dùng chọn: ${assetNames.length ? assetNames.join(', ') : 'Dùng phông nền mẫu'}
- Chủ đề / Kịch bản mong muốn: ${topic}

Hãy trả về JSON gồm: tiêu đề dự án, headlineText ngắn gọn nổi bật, bodyText, voiceScript (lời đọc tự nhiên ~${Math.round(durationSeconds * 2.6)} từ), subtitlesSrt (định dạng SRT chuẩn, có / ngắt 2 dòng và *từ khóa* nhấn mạnh), templateTheme, motionStyle, colorFilter, và sceneNotes (mảng tóm tắt phân cảnh).`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              headlineText: { type: Type.STRING },
              bodyText: { type: Type.STRING },
              voiceScript: { type: Type.STRING },
              subtitlesSrt: { type: Type.STRING },
              templateTheme: { type: Type.STRING },
              motionStyle: { type: Type.STRING },
              colorFilter: { type: Type.STRING },
              sceneNotes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim());
      res.json(parsed);
    } catch (err) {
      res.status(500).json({ error: `Phân tích dựng nhanh AI thất bại: ${(err as Error).message}` });
    }
  });

  app.post('/api/studio/projects', authMiddleware, (req: AuthedRequest, res: Response) => {
    const store = loadStore();
    const uid = req.user!.id;
    const body = req.body || {};

    const duration = Math.max(3, Math.min(600, Number(body.durationSeconds || 10)));
    const mode = body.mode === 'text_template' ? 'text_template' : 'image_slideshow';
    const aspectRatio = ['16:9', '9:16', '1:1'].includes(body.aspectRatio) ? body.aspectRatio : '16:9';
    const motionStyle = ['none', 'fade', 'slide_up', 'pulse'].includes(body.motionStyle)
      ? body.motionStyle
      : 'slide_up';
    const templateTheme = ['cobalt_night', 'emerald_studio', 'amber_cinema', 'crimson_stage'].includes(
      body.templateTheme
    )
      ? body.templateTheme
      : 'cobalt_night';
    const colorFilter = ['none', 'warm_cinema', 'high_contrast', 'cool_tone'].includes(body.colorFilter)
      ? body.colorFilter
      : 'none';

    const clips: TimelineClip[] = Array.isArray(body.clips)
      ? body.clips
          .filter((c: unknown) => c && typeof (c as TimelineClip).path === 'string')
          .map((c: TimelineClip) => ({
            path: String(c.path),
            type: c.type === 'video' ? 'video' : 'image',
            durationSeconds: c.durationSeconds ? Number(c.durationSeconds) : undefined,
            label: c.label ? String(c.label) : undefined,
          }))
      : [];

    const images = Array.isArray(body.images) ? body.images.map(String) : [];

    if (body.id) {
      const existing = store.projects.find((p) => p.id === body.id && p.userId === uid);
      if (!existing) {
        res.status(404).json({ error: 'Không tìm thấy dự án.' });
        return;
      }
      existing.title = String(body.title || existing.title).trim();
      existing.mode = mode;
      existing.aspectRatio = aspectRatio;
      existing.durationSeconds = duration;
      existing.templateTheme = templateTheme;
      existing.colorFilter = colorFilter;
      existing.headlineText = String(body.headlineText || '');
      existing.bodyText = String(body.bodyText || '');
      existing.motionStyle = motionStyle;
      existing.images = images;
      existing.clips = clips;
      existing.audioPath = String(body.audioPath || '');
      existing.musicVolume = Number(body.musicVolume ?? 0.5);
      existing.voicePath = String(body.voicePath || '');
      existing.voiceVolume = Number(body.voiceVolume ?? 0.95);
      existing.subtitlesSrt = String(body.subtitlesSrt || '');
      existing.subtitleFontSize = Number(body.subtitleFontSize ?? 44);
      existing.subtitlePosPercent = Number(body.subtitlePosPercent ?? 80);
      existing.subtitleWordsPerCue = Number(body.subtitleWordsPerCue ?? 7);
      existing.isDemo = false;
      existing.updatedAt = new Date().toISOString();
      saveStore(store);
      res.json({ project: existing });
      return;
    }

    const project: VideoProject = {
      id: crypto.randomUUID(),
      userId: uid,
      title: String(body.title || 'Dự án mới').trim(),
      mode,
      aspectRatio,
      durationSeconds: duration,
      templateTheme,
      colorFilter,
      headlineText: String(body.headlineText || ''),
      bodyText: String(body.bodyText || ''),
      motionStyle,
      images,
      clips,
      audioPath: String(body.audioPath || ''),
      musicVolume: Number(body.musicVolume ?? 0.5),
      voicePath: String(body.voicePath || ''),
      voiceVolume: Number(body.voiceVolume ?? 0.95),
      subtitlesSrt: String(body.subtitlesSrt || ''),
      subtitleFontSize: Number(body.subtitleFontSize ?? 44),
      subtitlePosPercent: Number(body.subtitlePosPercent ?? 80),
      subtitleWordsPerCue: Number(body.subtitleWordsPerCue ?? 7),
      outputMp4Path: '',
      status: 'draft',
      isDemo: false,
      updatedAt: new Date().toISOString(),
    };
    store.projects.push(project);
    saveStore(store);
    res.json({ project });
  });

  app.post('/api/studio/render-mp4', authMiddleware, async (req: AuthedRequest, res: Response) => {
    const store = loadStore();
    const project = store.projects.find(
      (p) => p.id === req.body?.projectId && p.userId === req.user!.id
    );
    if (!project) {
      res.status(404).json({ error: 'Vui lòng lưu dự án trước khi xuất MP4.' });
      return;
    }

    const ffmpegOk = await checkFfmpegAvailable();
    if (!ffmpegOk) {
      res.status(422).json({ error: 'Môi trường chưa có FFmpeg.' });
      return;
    }

    const [width, height] = getDimensions(project.aspectRatio);
    const duration = Math.max(3, Math.min(600, project.durationSeconds));
    const jobId = crypto.randomBytes(8).toString('hex');
    const renderDir = path.join(UPLOAD_ROOT, 'renders');
    const outputFile = path.join(renderDir, `video_${jobId}.mp4`);
    const tempFiles: string[] = [];

    try {
      const args: string[] = ['-y'];
      const filterParts: string[] = [];
      let videoLabel = '[basev]';
      let nextInputIdx = 0;

      const clipList: TimelineClip[] =
        Array.isArray(project.clips) && project.clips.length > 0
          ? project.clips
          : (project.images || []).map((imgPath) => ({ path: imgPath, type: 'image' as const }));

      const resolvedClips: { resolved: string; type: 'image' | 'video' }[] = [];
      for (const c of clipList) {
        const stripped = c.path.replace(/^\/studio-uploads\//, '');
        const resolved = path.resolve(UPLOAD_ROOT, stripped);
        if (resolved.startsWith(UPLOAD_ROOT + path.sep) && fs.existsSync(resolved)) {
          resolvedClips.push({ resolved, type: c.type === 'video' ? 'video' : 'image' });
        }
      }

      if (project.mode === 'image_slideshow') {
        if (resolvedClips.length === 0) {
          res.status(400).json({ error: 'Vui lòng tải lên và chọn ít nhất 1 video hoặc hình ảnh.' });
          return;
        }
        const perClip = Math.max(1.5, Number((duration / resolvedClips.length).toFixed(2)));
        const concatLabels: string[] = [];
        resolvedClips.forEach((rc, idx) => {
          const inputIdx = nextInputIdx++;
          if (rc.type === 'image') {
            args.push('-loop', '1', '-t', String(perClip), '-i', rc.resolved);
          } else {
            args.push('-stream_loop', '-1', '-t', String(perClip), '-i', rc.resolved);
          }
          const lbl = `[clip${idx}]`;
          filterParts.push(
            `[${inputIdx}:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=#0B0F17,setsar=1,fps=30,format=yuv420p${lbl}`
          );
          concatLabels.push(lbl);
        });
        if (concatLabels.length === 1) {
          filterParts.push(`${concatLabels[0]}copy[basev]`);
        } else {
          filterParts.push(`${concatLabels.join('')}concat=n=${concatLabels.length}:v=1:a=0[basev]`);
        }
      } else {
        const bgHex = getThemeColor(project.templateTheme);
        args.push('-f', 'lavfi', '-i', `color=c=${bgHex}:s=${width}x${height}:d=${duration}:r=30`);
        nextInputIdx++;
        filterParts.push('[0:v]format=yuv420p[basev]');
      }

      if (project.colorFilter === 'warm_cinema') {
        filterParts.push(`${videoLabel}eq=contrast=1.08:saturation=1.18,colorbalance=rs=0.06:bs=-0.05[colv]`);
        videoLabel = '[colv]';
      } else if (project.colorFilter === 'high_contrast') {
        filterParts.push(`${videoLabel}eq=contrast=1.22:brightness=-0.02:saturation=1.12[colv]`);
        videoLabel = '[colv]';
      } else if (project.colorFilter === 'cool_tone') {
        filterParts.push(`${videoLabel}eq=contrast=1.05:saturation=0.92,colorbalance=rs=-0.04:bs=0.08[colv]`);
        videoLabel = '[colv]';
      }

      if (project.headlineText.trim()) {
        const titlePath = path.join(renderDir, `title_${jobId}.txt`);
        fs.writeFileSync(titlePath, project.headlineText.trim(), 'utf-8');
        tempFiles.push(titlePath);

        const safeTitlePath = titlePath.replace(/\\/g, '/').replace(/:/g, '\\:');
        const yExpr =
          project.motionStyle === 'slide_up'
            ? 'h*0.36+max(0,(1-t/1.1))*55'
            : project.motionStyle === 'pulse'
              ? 'h*0.36+sin(t*3)*10'
              : 'h*0.36';
        const alphaPart = project.motionStyle === 'fade' ? ":alpha='min(1,t/1.1)'" : '';
        const fontSize = Math.round(width * 0.044);
        filterParts.push(
          `${videoLabel}drawtext=textfile='${safeTitlePath}':fontcolor=white:fontsize=${fontSize}:x=(w-text_w)/2:y='${yExpr}'${alphaPart}[txtv]`
        );
        videoLabel = '[txtv]';
      }

      if (project.subtitlesSrt.trim()) {
        const assPath = path.join(renderDir, `subs_${jobId}.ass`);
        const assText = srtToCleanAss(
          project.subtitlesSrt,
          width,
          height,
          project.subtitleFontSize || 44,
          project.subtitlePosPercent || 80
        );
        fs.writeFileSync(assPath, assText, 'utf-8');
        tempFiles.push(assPath);
        const safeAssPath = assPath.replace(/\\/g, '/').replace(/:/g, '\\:');
        filterParts.push(`${videoLabel}ass='${safeAssPath}'[subv]`);
        videoLabel = '[subv]';
      }

      const audioLabels: string[] = [];
      if (project.audioPath) {
        const stripped = project.audioPath.replace(/^\/studio-uploads\//, '');
        const resolvedAudio = path.resolve(UPLOAD_ROOT, stripped);
        if (resolvedAudio.startsWith(UPLOAD_ROOT + path.sep) && fs.existsSync(resolvedAudio)) {
          const aIdx = nextInputIdx++;
          args.push('-stream_loop', '-1', '-i', resolvedAudio);
          const vol = Math.max(0, Math.min(1, Number(project.musicVolume ?? 0.5)));
          filterParts.push(`[${aIdx}:a]volume=${vol.toFixed(2)}[a1]`);
          audioLabels.push('[a1]');
        }
      }
      if (project.voicePath) {
        const stripped = project.voicePath.replace(/^\/studio-uploads\//, '');
        const resolvedVoice = path.resolve(UPLOAD_ROOT, stripped);
        if (resolvedVoice.startsWith(UPLOAD_ROOT + path.sep) && fs.existsSync(resolvedVoice)) {
          const vIdx = nextInputIdx++;
          args.push('-i', resolvedVoice);
          const vVol = Math.max(0, Math.min(1.5, Number(project.voiceVolume ?? 0.95)));
          filterParts.push(`[${vIdx}:a]volume=${vVol.toFixed(2)}[a2]`);
          audioLabels.push('[a2]');
        }
      }

      let finalAudioMap = '';
      if (audioLabels.length === 1) {
        finalAudioMap = audioLabels[0];
      } else if (audioLabels.length === 2) {
        filterParts.push(`${audioLabels[0]}${audioLabels[1]}amix=inputs=2:duration=longest:dropout_transition=2[amixed]`);
        finalAudioMap = '[amixed]';
      }

      args.push('-filter_complex', filterParts.join(';'));
      args.push('-map', videoLabel);
      if (finalAudioMap) {
        args.push('-map', finalAudioMap, '-c:a', 'aac', '-b:a', '128k');
      }
      args.push(
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-pix_fmt',
        'yuv420p',
        '-t',
        String(duration),
        '-movflags',
        '+faststart',
        outputFile
      );

      await execFileAsync('ffmpeg', args);

      project.outputMp4Path = `/studio-uploads/renders/${path.basename(outputFile)}`;
      project.status = 'rendered';
      project.updatedAt = new Date().toISOString();
      saveStore(store);

      res.json({ project });
    } catch (err) {
      project.status = 'failed';
      saveStore(store);
      res.status(500).json({ error: `Xuất MP4 thất bại: ${(err as Error).message}` });
    } finally {
      for (const tmp of tempFiles) {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      }
    }
  });

  app.delete('/api/studio/projects/:id', authMiddleware, (req: AuthedRequest, res: Response) => {
    const store = loadStore();
    const idx = store.projects.findIndex((p) => p.id === req.params.id && p.userId === req.user!.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    const [removed] = store.projects.splice(idx, 1);
    if (removed.outputMp4Path) {
      const stripped = removed.outputMp4Path.replace(/^\/studio-uploads\//, '');
      const target = path.resolve(UPLOAD_ROOT, stripped);
      if (target.startsWith(UPLOAD_ROOT + path.sep) && fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    }
    saveStore(store);
    res.json({ ok: true });
  });

  registerProRoutes({
    app,
    uploadRoot: UPLOAD_ROOT,
    loadStore,
    saveStore,
    authMiddleware,
    adminMiddleware,
    srtToCleanAss,
    createSynthWavBuffer,
  });

  app.use('/studio-uploads', express.static(UPLOAD_ROOT));
  app.use(express.static(PUBLIC_DIR));

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
