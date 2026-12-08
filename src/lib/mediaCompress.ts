/**
 * Engine zum Komprimieren und Konvertieren von Bildern und Videos.
 *
 * - Bilder: WebP, JPEG, PNG, AVIF oder Originalformat (Browser-Canvas + FFmpeg-Fallback)
 * - Videos: WebM (VP9), MP4 (H.264), MP4 kompakt (H.265), GIF, Audio (MP3)
 *   über lokales FFmpeg in der Desktop-App, plus WebM-Browser-Fallback.
 */

export type MediaKind = 'image' | 'video';

export type ImageTargetFormat = 'webp' | 'jpeg' | 'png' | 'avif' | 'original';
export type VideoTargetFormat = 'webm' | 'mp4' | 'mp4_hevc' | 'gif' | 'mp3';

export type CompressionStrength = 'light' | 'medium' | 'strong' | 'extreme' | 'custom';

export interface CompressionSettings {
  strength: CompressionStrength;
  /** 10..100 */
  quality: number;
  imageFormat: ImageTargetFormat;
  /** 0 = Originalgröße */
  imageMaxDim: number;
  videoFormat: VideoTargetFormat;
  /** 0 = Originalgröße, sonst max. lange Kante (1920, 1280, 854, 480) */
  videoMaxDim: number;
  /** 0 = Original-FPS */
  videoFps: number;
  videoMute: boolean;
  /** Optionales Trimmen (z. B. "00:05" oder "5") */
  videoTrimStart: string;
  videoTrimEnd: string;
  /** Suffix an den Dateinamen anhängen (z. B. "_web" oder leer) */
  fileNameSuffix: string;
}

export interface MediaCompressItem {
  id: string;
  kind: MediaKind;
  originalName: string;
  sourcePath?: string;
  sourceDir?: string;
  file?: File;
  originalSize: number;
  width?: number;
  height?: number;
  durationSec?: number;
  thumbnailUrl?: string;
  selected: boolean;
  status: 'idle' | 'working' | 'done' | 'error';
  error?: string;
  /** Ergebnis nach Konvertierung */
  resultBlob?: Blob;
  resultUrl?: string;
  resultSize?: number;
  resultName?: string;
  resultSavedPath?: string;
}

export const STRENGTH_PRESETS: {
  id: Exclude<CompressionStrength, 'custom'>;
  label: string;
  quality: number;
  hint: string;
}[] = [
  { id: 'light', label: 'Leicht', quality: 90, hint: 'Sehr hohe Qualität, sanfte Einsparung' },
  { id: 'medium', label: 'Mittel', quality: 78, hint: 'Ausgewogen für Homepage & Alltag' },
  { id: 'strong', label: 'Stark', quality: 62, hint: 'Deutlich kleiner für WhatsApp & E-Mail' },
  { id: 'extreme', label: 'Sehr stark', quality: 45, hint: 'Maximal klein, spürbare Kompression' },
];

export interface QuickMediaPreset {
  id: string;
  label: string;
  subtitle: string;
  patch: Partial<CompressionSettings>;
}

export const QUICK_MEDIA_PRESETS: QuickMediaPreset[] = [
  {
    id: 'homepage',
    label: 'Homepage / Web',
    subtitle: 'WebP (1920 px) & WebM (1080p) · Mittel',
    patch: {
      strength: 'medium',
      quality: 78,
      imageFormat: 'webp',
      imageMaxDim: 1920,
      videoFormat: 'webm',
      videoMaxDim: 1920,
      videoFps: 30,
      videoMute: false,
    },
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp / E-Mail',
    subtitle: 'JPEG (1280 px) & MP4 (720p) · Stark',
    patch: {
      strength: 'strong',
      quality: 65,
      imageFormat: 'jpeg',
      imageMaxDim: 1280,
      videoFormat: 'mp4',
      videoMaxDim: 1280,
      videoFps: 30,
      videoMute: false,
    },
  },
  {
    id: 'ultra_small',
    label: 'Maximal klein',
    subtitle: 'WebP (1024 px) & WebM (480p) · Sehr stark',
    patch: {
      strength: 'extreme',
      quality: 46,
      imageFormat: 'webp',
      imageMaxDim: 1024,
      videoFormat: 'webm',
      videoMaxDim: 854,
      videoFps: 24,
      videoMute: false,
    },
  },
  {
    id: 'archive',
    label: 'Hohe Qualität',
    subtitle: 'Originalgröße · Leicht (90 %)',
    patch: {
      strength: 'light',
      quality: 90,
      imageFormat: 'original',
      imageMaxDim: 0,
      videoFormat: 'mp4_hevc',
      videoMaxDim: 0,
      videoFps: 0,
      videoMute: false,
    },
  },
  {
    id: 'gif_clip',
    label: 'GIF-Clip (Videos)',
    subtitle: 'Animiertes GIF · 480 px · 12 fps',
    patch: {
      videoFormat: 'gif',
      videoMaxDim: 480,
      videoFps: 12,
    },
  },
];

export const DEFAULT_COMPRESSION_SETTINGS: CompressionSettings = {
  strength: 'medium',
  quality: 78,
  imageFormat: 'webp',
  imageMaxDim: 1920,
  videoFormat: 'webm',
  videoMaxDim: 1280,
  videoFps: 30,
  videoMute: false,
  videoTrimStart: '',
  videoTrimEnd: '',
  fileNameSuffix: '',
};

export const IMAGE_FORMAT_OPTIONS: { id: ImageTargetFormat; label: string; ext: string }[] = [
  { id: 'webp', label: 'WebP (modern & sehr klein)', ext: 'webp' },
  { id: 'jpeg', label: 'JPEG (universell, WhatsApp)', ext: 'jpg' },
  { id: 'png', label: 'PNG (verlustfrei / Transparenz)', ext: 'png' },
  { id: 'avif', label: 'AVIF (ultrakompakt)', ext: 'avif' },
  { id: 'original', label: 'Originalformat beibehalten', ext: '' },
];

export const VIDEO_FORMAT_OPTIONS: { id: VideoTargetFormat; label: string; ext: string }[] = [
  { id: 'webm', label: 'WebM / VP9 (Homepage & Web)', ext: 'webm' },
  { id: 'mp4', label: 'MP4 / H.264 (WhatsApp & überall)', ext: 'mp4' },
  { id: 'mp4_hevc', label: 'MP4 / H.265 (sehr klein & scharf)', ext: 'mp4' },
  { id: 'gif', label: 'Animiertes GIF (kurze Clips)', ext: 'gif' },
  { id: 'mp3', label: 'Nur Audio (MP3 extrahieren)', ext: 'mp3' },
];

export function detectMediaKind(fileName: string, mimeType = ''): MediaKind | null {
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('image/')) return 'image';
  const lower = fileName.toLowerCase();
  if (/\.(mp4|mov|webm|mkv|avi|m4v|mpeg|mpg|3gp)$/i.test(lower)) return 'video';
  if (/\.(jpe?g|png|webp|gif|bmp|heic|heif|tif|tiff|avif)$/i.test(lower)) return 'image';
  return null;
}

export function resolveImageOutputFormat(
  originalName: string,
  target: ImageTargetFormat,
): 'webp' | 'jpeg' | 'png' | 'avif' {
  if (target !== 'original') return target;
  const lower = originalName.toLowerCase();
  if (lower.endsWith('.png')) return 'png';
  if (lower.endsWith('.webp')) return 'webp';
  if (lower.endsWith('.avif')) return 'avif';
  return 'jpeg';
}

export function buildCompressedFileName(
  originalName: string,
  kind: MediaKind,
  settings: CompressionSettings,
): string {
  const dot = originalName.lastIndexOf('.');
  const stem = dot > 0 ? originalName.slice(0, dot) : originalName;
  const suffix = settings.fileNameSuffix.trim().replace(/[<>:"/\\|?*]/g, '');

  let ext = 'webp';
  if (kind === 'image') {
    const resolved = resolveImageOutputFormat(originalName, settings.imageFormat);
    ext = resolved === 'jpeg' ? 'jpg' : resolved;
  } else {
    const found = VIDEO_FORMAT_OPTIONS.find((o) => o.id === settings.videoFormat);
    ext = found?.ext || 'webm';
  }
  return `${stem}${suffix}.${ext}`;
}

export function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function calcSavingsPercent(origSize: number, newSize?: number): number | null {
  if (!origSize || newSize === undefined) return null;
  return Math.round(((origSize - newSize) / origSize) * 100);
}

/* ------------------------------------------------------------------ */
/* Thumbnails für Bilder & Videos                                      */
/* ------------------------------------------------------------------ */

export async function createMediaThumbnail(
  blob: Blob,
  kind: MediaKind,
): Promise<{ url?: string; width?: number; height?: number; durationSec?: number }> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    if (kind === 'image') {
      const img = new Image();
      img.decoding = 'async';
      img.src = objectUrl;
      await img.decode();
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      const scale = Math.min(1, 160 / Math.max(w, h, 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return { width: w, height: h };
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const thumbBlob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.78));
      return { url: thumbBlob ? URL.createObjectURL(thumbBlob) : undefined, width: w, height: h };
    }

    // Video-Thumbnail & Dauer
    return await new Promise((resolve) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      video.src = objectUrl;

      const finish = (res: { url?: string; width?: number; height?: number; durationSec?: number }) => {
        video.removeAttribute('src');
        video.load();
        resolve(res);
      };

      const timer = setTimeout(() => finish({}), 5000);

      video.onloadeddata = () => {
        const w = video.videoWidth || undefined;
        const h = video.videoHeight || undefined;
        const durationSec = Number.isFinite(video.duration) ? video.duration : undefined;
        try {
          video.currentTime = Math.min(0.5, (durationSec || 1) / 3);
        } catch {
          clearTimeout(timer);
          finish({ width: w, height: h, durationSec });
        }
      };

      video.onseeked = () => {
        clearTimeout(timer);
        const w = video.videoWidth;
        const h = video.videoHeight;
        const durationSec = Number.isFinite(video.duration) ? video.duration : undefined;
        if (!w || !h) {
          finish({ durationSec });
          return;
        }
        const scale = Math.min(1, 160 / Math.max(w, h, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish({ width: w, height: h, durationSec });
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (tb) => finish({ url: tb ? URL.createObjectURL(tb) : undefined, width: w, height: h, durationSec }),
          'image/jpeg',
          0.75,
        );
      };

      video.onerror = () => {
        clearTimeout(timer);
        finish({});
      };
    });
  } catch {
    return {};
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/* ------------------------------------------------------------------ */
/* Browser-Bildkomprimierung (Canvas)                                  */
/* ------------------------------------------------------------------ */

export async function compressImageInBrowser(
  blob: Blob,
  originalName: string,
  settings: CompressionSettings,
): Promise<Blob> {
  const fmt = resolveImageOutputFormat(originalName, settings.imageFormat);
  const mime =
    fmt === 'webp'
      ? 'image/webp'
      : fmt === 'png'
        ? 'image/png'
        : fmt === 'avif'
          ? 'image/avif'
          : 'image/jpeg';

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = objectUrl;
    await img.decode();

    const origW = img.naturalWidth;
    const origH = img.naturalHeight;
    let targetW = origW;
    let targetH = origH;

    if (settings.imageMaxDim > 0 && Math.max(origW, origH) > settings.imageMaxDim) {
      const scale = settings.imageMaxDim / Math.max(origW, origH);
      targetW = Math.max(1, Math.round(origW * scale));
      targetH = Math.max(1, Math.round(origH * scale));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas-Kontext konnte nicht erstellt werden.');

    if (fmt === 'jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const quality = Math.max(0.1, Math.min(1, settings.quality / 100));
    const outBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), mime, fmt === 'png' ? undefined : quality),
    );
    if (!outBlob) throw new Error(`Format ${fmt.toUpperCase()} wird von diesem Browser nicht unterstützt.`);
    if (fmt === 'avif' && outBlob.type !== 'image/avif') {
      throw new Error('AVIF-Export wird von diesem Browser nicht direkt unterstützt (benötigt Desktop-App mit FFmpeg).');
    }
    return outBlob;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/* ------------------------------------------------------------------ */
/* Desktop FFmpeg-Konvertierung über server.py                         */
/* ------------------------------------------------------------------ */

export async function convertMediaViaFfmpeg(
  item: MediaCompressItem,
  settings: CompressionSettings,
  targetDir?: string,
): Promise<{ blob?: Blob; size: number; targetPath?: string }> {
  const targetFileName = buildCompressedFileName(item.originalName, item.kind, settings);
  const format =
    item.kind === 'image'
      ? resolveImageOutputFormat(item.originalName, settings.imageFormat)
      : settings.videoFormat;

  const optionsPayload = {
    mediaType: item.kind,
    format,
    quality: settings.quality,
    maxDim: item.kind === 'image' ? settings.imageMaxDim : settings.videoMaxDim,
    fps: settings.videoFps,
    mute: settings.videoMute,
    trimStart: settings.videoTrimStart,
    trimEnd: settings.videoTrimEnd,
    targetDir: targetDir || '',
    targetFileName,
  };

  const headers: Record<string, string> = {
    'X-Convert-Options': encodeURIComponent(JSON.stringify(optionsPayload)),
    'X-Source-Name': encodeURIComponent(item.originalName),
  };

  let body: BodyInit | undefined;
  if (item.sourcePath) {
    headers['X-Source-Path'] = encodeURIComponent(item.sourcePath);
  } else if (item.file) {
    headers['Content-Type'] = 'application/octet-stream';
    body = item.file;
  } else {
    throw new Error('Keine Quelldatei vorhanden.');
  }

  const resp = await fetch('/api/media/convert', {
    method: 'POST',
    headers,
    body,
  });

  const ctype = resp.headers.get('content-type') || '';
  if (!resp.ok) {
    let errMsg = `Konvertierung fehlgeschlagen (HTTP ${resp.status})`;
    if (ctype.includes('application/json')) {
      const data = await resp.json().catch(() => ({}));
      if (data?.error) errMsg = data.error;
    }
    throw new Error(errMsg);
  }

  if (targetDir && ctype.includes('application/json')) {
    const data = await resp.json();
    if (!data.ok) throw new Error(data.error || 'Speichern fehlgeschlagen.');
    return { size: Number(data.size || 0), targetPath: data.targetPath };
  }

  const blob = await resp.blob();
  return { blob, size: blob.size };
}

/* ------------------------------------------------------------------ */
/* Browser-Video-Fallback (WebM via MediaRecorder)                     */
/* ------------------------------------------------------------------ */

export async function compressVideoInBrowserWebM(
  sourceBlob: Blob,
  settings: CompressionSettings,
): Promise<Blob> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video-Konvertierung im Browser wird hier nicht unterstützt. Bitte Desktop-App mit FFmpeg nutzen.');
  }
  const mimeCandidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
  if (!mimeType) {
    throw new Error('WebM-Aufnahme wird von diesem Browser nicht unterstützt. Bitte Desktop-App mit FFmpeg nutzen.');
  }

  const url = URL.createObjectURL(sourceBlob);
  try {
    const video = document.createElement('video');
    video.src = url;
    video.muted = true;
    video.playsInline = true;
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Video konnte im Browser nicht geladen werden.'));
    });

    const origW = video.videoWidth || 1280;
    const origH = video.videoHeight || 720;
    let w = origW;
    let h = origH;
    if (settings.videoMaxDim > 0 && Math.max(origW, origH) > settings.videoMaxDim) {
      const scale = settings.videoMaxDim / Math.max(origW, origH);
      w = Math.max(2, Math.round((origW * scale) / 2) * 2);
      h = Math.max(2, Math.round((origH * scale) / 2) * 2);
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Zeichenfläche für Video konnte nicht erstellt werden.');

    const fps = settings.videoFps > 0 ? settings.videoFps : 24;
    const stream = canvas.captureStream(fps);
    const bitrate = Math.round(300_000 + (settings.quality / 100) * 2_700_000);
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrate });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const donePromise = new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
    });

    let rafId = 0;
    const drawFrame = () => {
      if (video.paused || video.ended) return;
      ctx.drawImage(video, 0, 0, w, h);
      rafId = requestAnimationFrame(drawFrame);
    };

    recorder.start(250);
    await video.play();
    drawFrame();

    await new Promise<void>((resolve) => {
      video.onended = () => resolve();
    });
    cancelAnimationFrame(rafId);
    recorder.stop();
    return await donePromise;
  } finally {
    URL.revokeObjectURL(url);
  }
}
