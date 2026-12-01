export type LangCode = 'vi' | 'en';

export interface StudioUser {
  id: string;
  username?: string;
  fullName: string;
  email: string;
  role: 'user' | 'admin';
  plan?: 'free' | 'pro' | 'agency';
  renderCredits?: number;
  vipExpiresAt?: string;
  locked?: boolean;
  createdAt: string;
}

export interface AdminUserRow {
  id: string;
  fullName: string;
  email: string;
  role: 'user' | 'admin';
  plan?: 'free' | 'pro' | 'agency';
  renderCredits?: number;
  vipExpiresAt?: string;
  locked?: boolean;
  createdAt: string;
  projectCount: number;
}

export interface MediaAsset {
  id: string;
  userId: string;
  assetType: 'image' | 'video' | 'audio' | 'voice' | 'script';
  originalName: string;
  filePath: string;
  tags?: string[];
  byteSize?: number;
  createdAt: string;
}

export interface TimelineClip {
  path: string;
  type: 'image' | 'video';
  durationSeconds?: number;
  label?: string;
}

export interface VideoProject {
  id: string;
  userId: string;
  title: string;
  mode: 'image_slideshow' | 'text_template';
  aspectRatio: '16:9' | '9:16' | '1:1';
  durationSeconds: number;
  templateTheme: 'cobalt_night' | 'emerald_studio' | 'amber_cinema' | 'crimson_stage';
  colorFilter?: 'none' | 'warm_cinema' | 'high_contrast' | 'cool_tone';
  headlineText: string;
  bodyText: string;
  motionStyle: 'none' | 'fade' | 'slide_up' | 'pulse';
  images: string[];
  clips?: TimelineClip[];
  audioPath: string;
  musicVolume: number;
  voicePath?: string;
  voiceVolume?: number;
  subtitlesSrt: string;
  subtitleFontSize?: number;
  subtitlePosPercent?: number;
  subtitleWordsPerCue?: number;
  outputMp4Path: string;
  status: 'draft' | 'rendered' | 'failed';
  isDemo: boolean;
  updatedAt: string;
}

export interface AdminProjectRow extends VideoProject {
  ownerEmail: string;
}

export interface SrtCue {
  index: number;
  start: number;
  end: number;
  text: string;
}

export interface CharacterProfile {
  id: string;
  userId: string;
  name: string;
  visualDescription: string;
  styleTag: string;
  referenceImagePath?: string;
  createdAt: string;
}

export interface StoryScene {
  id: string;
  sceneNumber: number;
  durationSeconds: number;
  visualDescription: string;
  dialogue: string;
  imagePrompt: string;
  motionPrompt: string;
  imagePath?: string;
  audioPath?: string;
  videoClipPath?: string;
  status: 'draft' | 'generating' | 'ready' | 'failed';
  error?: string;
}

export interface StoryProject {
  id: string;
  userId: string;
  title: string;
  premise: string;
  stylePreset: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  resolution: '720p' | '1080p';
  language: 'vi' | 'en' | 'ja' | 'ko';
  voiceName: string;
  sceneCount: number;
  sceneDurationSeconds: number;
  characterLockId?: string;
  frameContinuity: boolean;
  musicPath?: string;
  scenes: StoryScene[];
  finalVideoPath?: string;
  status: 'draft' | 'queued' | 'rendering' | 'completed' | 'failed';
  updatedAt: string;
}

export interface RenderJob {
  id: string;
  userId: string;
  projectId: string;
  kind: 'story' | 'batch_video' | 'batch_image' | 'sales_ad' | 'podcast' | 'lipsync' | 'workflow' | 'novel';
  title: string;
  status: 'pending' | 'processing' | 'paused' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  currentStep: string;
  retries: number;
  outputPath?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SystemDefaults {
  brandName: string;
  primaryColor: string;
  defaultModel: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';
  defaultVoice: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
  defaultAspectRatio: '16:9' | '9:16' | '1:1';
  defaultSubtitleStyle: 'two_tier_cyan' | 'classic_clean' | 'karaoke_gold';
  defaultMusicPreset: 'ambient_lofi' | 'upbeat_tech' | 'none';
  channelLogoText: string;
  processingMode: 'sequential' | 'parallel';
  maxConcurrency: number;
  rotationEnabled: boolean;
}

export interface ApiSlotStatus {
  slotIndex: number;
  label: string;
  status: 'active' | 'cooldown' | 'unconfigured';
  requestsCount: number;
  failureCount: number;
  lastUsedAt?: string;
  lastError?: string;
}

export interface VoicePersona {
  id: string;
  userId: string;
  name: string;
  language: 'vi' | 'en' | 'ko' | 'ja';
  baseVoice: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
  styleInstruction: string;
  sampleAudioPath?: string;
  createdAt: string;
}

export interface AutoChannel {
  id: string;
  userId: string;
  name: string;
  topic: string;
  platform: 'youtube' | 'tiktok' | 'facebook';
  scheduleTime: string;
  language: 'vi' | 'en';
  status: 'active' | 'paused';
  lastMetadata?: {
    title: string;
    description: string;
    hashtags: string[];
    generatedAt: string;
  };
  createdAt: string;
}

export interface NovelDraft {
  id: string;
  userId: string;
  title: string;
  rawText: string;
  chapters: {
    index: number;
    heading: string;
    summary: string;
    excerpt: string;
    enqueued?: boolean;
  }[];
  extractedCharacters: string[];
  createdAt: string;
}

export interface WorkflowNodeConfig {
  id: string;
  kind: 'script' | 'visual' | 'voice' | 'subtitles' | 'music' | 'export';
  label: string;
  enabled: boolean;
  params: Record<string, string | number | boolean>;
}

export type NavPage =
  | 'overview'
  | 'connections'
  | 'story'
  | 'batch'
  | 'audio'
  | 'novel'
  | 'workflow'
  | 'studio'
  | 'library'
  | 'account'
  | 'admin';

export type LeftBinTab = 'media' | 'audio' | 'agent';
export type MediaCategory = 'all' | 'video' | 'image' | 'audio';
export type InspectorTab = 'subtitles' | 'properties' | 'tts';
export type LibraryFilter = 'all' | 'real' | 'demo';
