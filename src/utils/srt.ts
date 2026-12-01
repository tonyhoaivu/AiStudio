import type { SrtCue, VideoProject } from '../types/studio';

export function parseSrtTime(raw: string): number {
  const m = raw.trim().match(/^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})$/);
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
}

export function formatSrtTime(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = Math.floor(s % 60);
  const ms = Math.round((s - Math.floor(s)) * 1000);
  const pad = (n: number, l = 2) => String(n).padStart(l, '0');
  return `${pad(h)}:${pad(m)}:${pad(r)},${pad(ms, 3)}`;
}

export function parseSrt(srt: string): SrtCue[] {
  if (!srt.trim()) return [];
  const blocks = srt.replace(/\r/g, '').trim().split(/\n\s*\n/);
  const cues: SrtCue[] = [];

  for (const b of blocks) {
    const lines = b.split('\n').map((l) => l.trim()).filter(Boolean);
    const timeIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeIdx === -1) continue;
    const [a, e] = lines[timeIdx].split('-->').map((s) => s.trim());
    const text = lines.slice(timeIdx + 1).join(' ');
    if (text) {
      cues.push({
        index: cues.length + 1,
        start: parseSrtTime(a),
        end: parseSrtTime(e),
        text,
      });
    }
  }
  return cues;
}

export function serializeSrt(cues: SrtCue[]): string {
  return cues
    .map((cue, idx) => `${idx + 1}\n${formatSrtTime(cue.start)} --> ${formatSrtTime(cue.end)}\n${cue.text.trim()}`)
    .join('\n\n');
}

export function formatSecShort(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const secs = Math.floor(s % 60);
  const cs = Math.floor((s - Math.floor(s)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function drawTwoTierSubtitle(
  ctx: CanvasRenderingContext2D,
  text: string,
  canvasWidth: number,
  canvasHeight: number,
  fontSizeSetting: number,
  posPercent: number
): void {
  const scaleFactor = canvasWidth / 1080;
  const baseFontSize = Math.max(18, Math.round((fontSizeSetting || 44) * scaleFactor));
  const bigFontSize = Math.round(baseFontSize * 1.24);
  const lines = text
    .split('/')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return;

  const lineHeight = Math.round(bigFontSize * 1.25);
  const totalHeight = lines.length * lineHeight;
  const centerY = Math.round((Math.max(15, Math.min(92, posPercent || 80)) / 100) * canvasHeight);
  const startY = centerY - totalHeight / 2 + lineHeight * 0.72;

  ctx.save();
  ctx.textBaseline = 'middle';

  lines.forEach((line, lineIdx) => {
    const tokens = line.split(/(\*[^*]+\*)/g).filter(Boolean);
    const measured = tokens.map((tok) => {
      const isEm = tok.startsWith('*') && tok.endsWith('*') && tok.length > 2;
      const clean = isEm ? tok.slice(1, -1) : tok;
      const fs = isEm ? bigFontSize : baseFontSize;
      ctx.font = `700 ${fs}px "Plus Jakarta Sans", sans-serif`;
      return { clean, isEm, fs, width: ctx.measureText(clean).width };
    });

    const totalLineWidth = measured.reduce((acc, item) => acc + item.width, 0);
    let cursorX = (canvasWidth - totalLineWidth) / 2;
    const y = startY + lineIdx * lineHeight;

    ctx.fillStyle = 'rgba(4, 7, 13, 0.72)';
    ctx.fillRect(cursorX - 16, y - lineHeight * 0.48, totalLineWidth + 32, lineHeight * 0.94);

    for (const part of measured) {
      ctx.font = `700 ${part.fs}px "Plus Jakarta Sans", sans-serif`;
      ctx.lineWidth = Math.max(3, Math.round(part.fs * 0.14));
      ctx.strokeStyle = '#04070D';
      ctx.strokeText(part.clean, cursorX, y);
      ctx.fillStyle = part.isEm ? '#38BDF8' : '#F8FAFC';
      ctx.fillText(part.clean, cursorX, y);
      cursorX += part.width;
    }
  });

  ctx.restore();
}

export function buildPremiereXml(project: VideoProject): string {
  const clips =
    project.clips && project.clips.length > 0
      ? project.clips
      : project.images.map((path, idx) => ({ path, type: 'image' as const, label: `Clip ${idx + 1}` }));
  const totalFrames = Math.round(project.durationSeconds * 30);
  const perClipFrames = Math.max(30, Math.round(totalFrames / Math.max(1, clips.length)));
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const clipItems = clips
    .map((clip, i) => {
      const start = i * perClipFrames;
      const end = start + perClipFrames;
      return `        <clipitem id="clip-${i + 1}">
          <name>${esc(clip.label || clip.path.split('/').pop() || `Clip ${i + 1}`)}</name>
          <duration>${perClipFrames}</duration>
          <start>${start}</start>
          <end>${end}</end>
          <file id="file-${i + 1}"><pathurl>${esc(clip.path)}</pathurl></file>
        </clipitem>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE xmeml>
<xmeml version="4">
  <sequence>
    <name>${esc(project.title || 'AI Video Studio Sequence')}</name>
    <duration>${totalFrames}</duration>
    <rate><timebase>30</timebase><ntsc>FALSE</ntsc></rate>
    <media>
      <video>
        <track>
${clipItems}
        </track>
      </video>
      <audio>
        ${project.audioPath ? `<track><clipitem id="music-1"><name>Nhac nen</name><file id="audio-1"><pathurl>${esc(project.audioPath)}</pathurl></file></clipitem></track>` : '<track/>'}
        ${project.voicePath ? `<track><clipitem id="voice-1"><name>Giong doc AI</name><file id="audio-2"><pathurl>${esc(project.voicePath)}</pathurl></file></clipitem></track>` : '<track/>'}
      </audio>
    </media>
  </sequence>
</xmeml>`;
}

export function triggerFileDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
