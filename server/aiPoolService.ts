import { GoogleGenAI, Type } from '@google/genai';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { ApiSlotStatus, StoryScene } from './types.ts';

interface InternalKeySlot {
  slotIndex: number;
  label: string;
  key: string;
  status: 'active' | 'cooldown';
  cooldownUntil: number;
  requestsCount: number;
  failureCount: number;
  lastUsedAt?: string;
  lastError?: string;
}

class GeminiKeyPoolManager {
  private slots: InternalKeySlot[] = [];
  private cursor = 0;

  private syncFromEnv() {
    const rawPool = (process.env.GEMINI_API_KEYS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const primary = (process.env.GEMINI_API_KEY || '').trim();
    const combined = Array.from(new Set([...(primary ? [primary] : []), ...rawPool]));

    if (combined.length === 0) {
      this.slots = [];
      return;
    }

    // Preserve counters for keys still present
    const nextSlots: InternalKeySlot[] = combined.map((k, idx) => {
      const existing = this.slots.find((s) => s.key === k);
      if (existing) {
        existing.slotIndex = idx + 1;
        return existing;
      }
      return {
        slotIndex: idx + 1,
        label: idx === 0 ? 'Server Secret #1 (GEMINI_API_KEY)' : `Pool Secret #${idx + 1} (Env Rotation)`,
        key: k,
        status: 'active',
        cooldownUntil: 0,
        requestsCount: 0,
        failureCount: 0,
      };
    });
    this.slots = nextSlots;
  }

  getPublicStatus(): ApiSlotStatus[] {
    this.syncFromEnv();
    const now = Date.now();
    if (this.slots.length === 0) {
      return [
        {
          slotIndex: 1,
          label: 'Server Secret #1 (GEMINI_API_KEY)',
          status: 'unconfigured',
          requestsCount: 0,
          failureCount: 0,
          lastError: 'Chưa cấu hình GEMINI_API_KEY trong Settings > Secrets.',
        },
      ];
    }
    return this.slots.map((s) => {
      const active = s.cooldownUntil <= now ? 'active' : 'cooldown';
      return {
        slotIndex: s.slotIndex,
        label: s.label,
        status: active,
        requestsCount: s.requestsCount,
        failureCount: s.failureCount,
        lastUsedAt: s.lastUsedAt,
        lastError: s.lastError,
      };
    });
  }

  resetCooldowns() {
    for (const s of this.slots) {
      s.cooldownUntil = 0;
      s.status = 'active';
      s.lastError = undefined;
    }
  }

  async withClient<T>(rotateEnabled: boolean, fn: (ai: GoogleGenAI) => Promise<T>): Promise<T> {
    this.syncFromEnv();
    if (this.slots.length === 0) {
      throw new Error('Chưa cấu hình GEMINI_API_KEY trong Settings > Secrets của ứng dụng.');
    }

    const now = Date.now();
    const attempts = rotateEnabled ? this.slots.length : 1;
    let lastErr: Error | null = null;

    for (let i = 0; i < attempts; i++) {
      const idx = (this.cursor + i) % this.slots.length;
      const slot = this.slots[idx];
      if (slot.cooldownUntil > now && attempts > 1 && i < attempts - 1) {
        continue;
      }

      const ai = new GoogleGenAI({
        apiKey: slot.key,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      slot.requestsCount += 1;
      slot.lastUsedAt = new Date().toISOString();

      try {
        const result = await fn(ai);
        slot.status = 'active';
        slot.cooldownUntil = 0;
        slot.lastError = undefined;
        if (rotateEnabled && this.slots.length > 1) {
          this.cursor = (idx + 1) % this.slots.length;
        }
        return result;
      } catch (err) {
        const msg = (err as Error).message || 'Unknown error';
        slot.failureCount += 1;
        slot.lastError = msg;
        lastErr = err as Error;
        if (msg.includes('429') || msg.toLowerCase().includes('quota') || msg.includes('RESOURCE_EXHAUSTED')) {
          slot.status = 'cooldown';
          slot.cooldownUntil = Date.now() + 30_000;
          if (rotateEnabled && this.slots.length > 1) {
            continue;
          }
        }
        throw err;
      }
    }

    throw lastErr || new Error('Tất cả API Key trong pool đều đang giới hạn tốc độ.');
  }
}

export const geminiPool = new GeminiKeyPoolManager();

export async function aiGenerateStoryScenes(params: {
  premise: string;
  stylePreset: string;
  sceneCount: number;
  sceneDurationSeconds: number;
  aspectRatio: string;
  language: string;
  characterLockDesc?: string;
  frameContinuity: boolean;
  modelName?: string;
  rotateEnabled?: boolean;
}): Promise<{ title: string; characterSummary: string; scenes: StoryScene[] }> {
  const model = params.modelName || 'gemini-4-hydrogen';
  const count = Math.max(1, Math.min(40, params.sceneCount));
  const langLabel = params.language === 'en' ? 'English' : params.language === 'ko' ? 'Korean' : params.language === 'ja' ? 'Japanese' : 'Vietnamese';

  return geminiPool.withClient(params.rotateEnabled ?? true, async (ai) => {
    const response = await ai.models.generateContent({
      model,
      contents: `Bạn là Đạo diễn sản xuất phim AI chuyên nghiệp.
Hãy phân tích ý tưởng sau và chia thành ĐÚNG ${count} phân cảnh liền mạch (mỗi cảnh ${params.sceneDurationSeconds} giây, tổng ${count * params.sceneDurationSeconds} giây):
- Ý tưởng gốc: "${params.premise}"
- Phong cách hình ảnh: ${params.stylePreset}
- Tỷ lệ khung hình: ${params.aspectRatio}
- Ngôn ngữ lời thoại/lời bình: ${langLabel}
- Nhân vật khóa chủ thể (Character Lock): ${params.characterLockDesc || 'Tự thiết kế nhân vật chính nhất quán xuyên suốt các cảnh'}
- Nối cảnh liền mạch (Frame Continuity): ${params.frameContinuity ? 'Bật — cảnh sau kế thừa bối cảnh và ánh sáng của cảnh trước' : 'Tắt'}

Yêu cầu trả về JSON nghiêm ngặt gồm:
- title: tên phim thu hút bằng ${langLabel}
- characterSummary: mô tả ngoại hình nhân vật cố định bằng tiếng Anh/Việt để giữ đồng bộ hình ảnh
- scenes: mảng ĐÚNG ${count} phần tử, mỗi phần tử có sceneNumber (1..${count}), visualDescription (${langLabel}), dialogue (lời bình ngắn khớp ~${params.sceneDurationSeconds} giây đọc bằng ${langLabel}), imagePrompt (tiếng Anh chi tiết theo phong cách ${params.stylePreset}, có nhắc lại ngoại hình nhân vật nếu Character Lock bật), motionPrompt (chỉ dẫn góc máy / chuyển động mượt mà cho cảnh).`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            characterSummary: { type: Type.STRING },
            scenes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  sceneNumber: { type: Type.INTEGER },
                  visualDescription: { type: Type.STRING },
                  dialogue: { type: Type.STRING },
                  imagePrompt: { type: Type.STRING },
                  motionPrompt: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text || '{}').trim());
    const rawScenes: Array<Record<string, unknown>> = Array.isArray(parsed.scenes) ? parsed.scenes : [];
    const normalized: StoryScene[] = rawScenes.slice(0, count).map((s, idx) => ({
      id: crypto.randomUUID(),
      sceneNumber: Number(s.sceneNumber || idx + 1),
      durationSeconds: params.sceneDurationSeconds,
      visualDescription: String(s.visualDescription || ''),
      dialogue: String(s.dialogue || ''),
      imagePrompt: String(s.imagePrompt || ''),
      motionPrompt: String(s.motionPrompt || 'Slow cinematic dolly in'),
      status: 'draft',
    }));

    return {
      title: String(parsed.title || params.premise.slice(0, 60)),
      characterSummary: String(parsed.characterSummary || params.characterLockDesc || ''),
      scenes: normalized,
    };
  });
}

export async function aiGenerateImageFile(params: {
  prompt: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  uploadRoot: string;
  rotateEnabled?: boolean;
}): Promise<{ filePath: string; mimeType: string; byteSize: number }> {
  return geminiPool.withClient(params.rotateEnabled ?? true, async (ai) => {
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite-image',
      contents: {
        parts: [{ text: params.prompt }],
      },
      config: {
        imageConfig: {
          aspectRatio: params.aspectRatio,
        },
      },
    });

    const parts = response.candidates?.[0]?.content?.parts ?? [];
    for (const part of parts) {
      if (part.inlineData?.data) {
        const mimeType = part.inlineData.mimeType || 'image/png';
        const ext = mimeType.includes('jpeg') || mimeType.includes('jpg') ? 'jpg' : mimeType.includes('webp') ? 'webp' : 'png';
        const buf = Buffer.from(part.inlineData.data, 'base64');
        const imgDir = path.join(params.uploadRoot, 'images');
        fs.mkdirSync(imgDir, { recursive: true });
        const fileName = `ai_img_${crypto.randomBytes(8).toString('hex')}.${ext}`;
        const dest = path.join(imgDir, fileName);
        fs.writeFileSync(dest, buf);
        return {
          filePath: `/studio-uploads/images/${fileName}`,
          mimeType,
          byteSize: buf.length,
        };
      }
    }

    throw new Error('Mô hình tạo ảnh không trả về dữ liệu hình ảnh. Hãy kiểm tra billing-enabled API key trong Settings > Secrets.');
  });
}

export async function aiGenerateTtsFile(params: {
  text: string;
  voiceName: string;
  style: string;
  uploadRoot: string;
  rotateEnabled?: boolean;
}): Promise<{ filePath: string; byteSize: number }> {
  const validVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
  const selectedVoice = validVoices.includes(params.voiceName) ? params.voiceName : 'Kore';

  return geminiPool.withClient(params.rotateEnabled ?? true, async (ai) => {
    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: params.text,
              speechMetadata: { style: params.style },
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
      throw new Error('Mô hình TTS không trả về dữ liệu âm thanh.');
    }

    const wavBuf = Buffer.from(base64Audio, 'base64');
    const audioDir = path.join(params.uploadRoot, 'audio');
    fs.mkdirSync(audioDir, { recursive: true });
    const fileName = `voice_${crypto.randomBytes(8).toString('hex')}.wav`;
    fs.writeFileSync(path.join(audioDir, fileName), wavBuf);
    return {
      filePath: `/studio-uploads/audio/${fileName}`,
      byteSize: wavBuf.length,
    };
  });
}

export async function aiGenerateSalesAdPack(params: {
  productName: string;
  pricePromo: string;
  highlights: string;
  language: string;
  durationSeconds: number;
  rotateEnabled?: boolean;
}): Promise<{ title: string; hook: string; voiceScript: string; cta: string; subtitlesSrt: string; visualPrompt: string }> {
  return geminiPool.withClient(params.rotateEnabled ?? true, async (ai) => {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Tạo gói video quảng cáo bán hàng ngắn (${params.durationSeconds} giây, ngôn ngữ ${params.language === 'en' ? 'English' : 'Tiếng Việt'}):
- Sản phẩm: ${params.productName}
- Giá / Khuyến mãi: ${params.pricePromo}
- Điểm nổi bật: ${params.highlights}
Trả về JSON gồm: title, hook (câu mở đầu thu hút 3s đầu), voiceScript (lời đọc ~${Math.round(params.durationSeconds * 2.5)} từ), cta (lời kêu gọi chốt đơn cuối video), subtitlesSrt (SRT 2 tầng chuẩn với dấu / và *từ khóa* khớp ${params.durationSeconds} giây), visualPrompt (prompt ảnh quảng cáo sản phẩm chuyên nghiệp).`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            hook: { type: Type.STRING },
            voiceScript: { type: Type.STRING },
            cta: { type: Type.STRING },
            subtitlesSrt: { type: Type.STRING },
            visualPrompt: { type: Type.STRING },
          },
        },
      },
    });
    return JSON.parse((response.text || '{}').trim());
  });
}

export async function aiGenerateChannelMetadata(params: {
  channelName: string;
  topic: string;
  platform: string;
  language: string;
  rotateEnabled?: boolean;
}): Promise<{ title: string; description: string; hashtags: string[] }> {
  return geminiPool.withClient(params.rotateEnabled ?? true, async (ai) => {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Tạo gói SEO metadata đăng video cho kênh "${params.channelName}" trên nền tảng ${params.platform}:
- Chủ đề: ${params.topic}
- Ngôn ngữ bài đăng: ${params.language === 'en' ? 'English' : 'Tiếng Việt'}
Trả về JSON gồm: title (tiêu đề chuẩn SEO), description (mô tả thu hút + CTA), hashtags (mảng 6 hashtag không dấu #).`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
        },
      },
    });
    return JSON.parse((response.text || '{}').trim());
  });
}

export async function aiTranslateAndSyncDialogue(params: {
  sourceText: string;
  targetLang: 'vi' | 'en' | 'ko' | 'ja';
  targetDurationSec: number;
  rotateEnabled?: boolean;
}): Promise<{ translatedText: string; subtitlesSrt: string }> {
  const langName = { vi: 'Tiếng Việt', en: 'English', ko: 'Korean', ja: 'Japanese' }[params.targetLang];
  return geminiPool.withClient(params.rotateEnabled ?? true, async (ai) => {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Dịch và cô đọng nội dung sau sang ${langName} sao cho người đọc nói vừa khít trong ${params.targetDurationSec} giây để lồng tiếng (lip-sync timing):
"${params.sourceText}"
Trả về JSON gồm translatedText và subtitlesSrt (SRT chuẩn khớp ${params.targetDurationSec} giây).`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            translatedText: { type: Type.STRING },
            subtitlesSrt: { type: Type.STRING },
          },
        },
      },
    });
    return JSON.parse((response.text || '{}').trim());
  });
}
