import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  CheckSquare,
  Download,
  Eye,
  Film,
  FolderOpen,
  FolderOutput,
  Image as ImageIcon,
  Images,
  Loader2,
  Minimize2,
  Play,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Upload,
  VolumeX,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  buildCompressedFileName,
  calcSavingsPercent,
  compressImageInBrowser,
  compressVideoInBrowserWebM,
  CompressionSettings,
  CompressionStrength,
  convertMediaViaFfmpeg,
  createMediaThumbnail,
  DEFAULT_COMPRESSION_SETTINGS,
  detectMediaKind,
  formatDuration,
  IMAGE_FORMAT_OPTIONS,
  ImageTargetFormat,
  MediaCompressItem,
  MediaKind,
  QUICK_MEDIA_PRESETS,
  STRENGTH_PRESETS,
  VIDEO_FORMAT_OPTIONS,
  VideoTargetFormat,
} from '../lib/mediaCompress';
import { createStoreZipBlob } from '../lib/batchRename';
import { formatBytes, saveBlob } from '../lib/imageEngine';
import { folderBaseName, useWorkspaceFolders } from '../lib/workspaceFolders';

type CompressOutputMode = 'preview_zip' | 'desktop_dir' | 'browser_dir';

interface DesktopMediaMeta {
  path: string;
  name: string;
  dir: string;
  size: number;
  lastModified: number;
  mediaType: MediaKind;
}

export const ImageCompressView: React.FC = () => {
  const [desktopAvailable, setDesktopAvailable] = useState(false);
  const [ffmpegAvailable, setFfmpegAvailable] = useState(false);
  const { folders: wsFolders, exists: wsExists } = useWorkspaceFolders();
  const [includeSubfolders, setIncludeSubfolders] = useState(false);

  const [items, setItems] = useState<MediaCompressItem[]>([]);
  const [settings, setSettings] = useState<CompressionSettings>(DEFAULT_COMPRESSION_SETTINGS);
  const [outputMode, setOutputMode] = useState<CompressOutputMode>('preview_zip');
  const [targetDir, setTargetDir] = useState('');

  const [isDragging, setIsDragging] = useState(false);
  const [loadingText, setLoadingText] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Lightbox-Vorschau (Original vs. Komprimiert)
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<'compressed' | 'original'>('compressed');
  const [previewOrigUrl, setPreviewOrigUrl] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<MediaCompressItem[]>([]);
  itemsRef.current = items;

  const hasBrowserDirPicker = typeof window !== 'undefined' && 'showDirectoryPicker' in window;

  const checkCapabilities = useCallback(async () => {
    try {
      const r = await fetch('/api/fs/capabilities', { cache: 'no-store' });
      if (!r.ok) return;
      const ctype = r.headers.get('content-type') || '';
      if (!ctype.includes('application/json')) return;
      const data = await r.json();
      if (data?.desktop) {
        setDesktopAvailable(true);
        setFfmpegAvailable(Boolean(data.ffmpeg));
      }
    } catch {
      // Browser-Modus
    }
  }, []);

  useEffect(() => {
    void checkCapabilities();
  }, [checkCapabilities]);

  // Konfigurierten Zielordner vorbelegen (manuelle Wahl bleibt jederzeit möglich)
  useEffect(() => {
    if (!targetDir) {
      if (wsFolders.imagesTarget && wsExists.imagesTarget) {
        setTargetDir(wsFolders.imagesTarget);
      } else if (wsFolders.videosTarget && wsExists.videosTarget) {
        setTargetDir(wsFolders.videosTarget);
      }
    }
  }, [wsFolders.imagesTarget, wsExists.imagesTarget, wsFolders.videosTarget, wsExists.videosTarget, targetDir]);

  const handleLoadFromWorkspaceMedia = async (folderPath: string, targetFallback?: string) => {
    try {
      setStatusMessage(null);
      const listResp = await fetch('/api/fs/list-media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: folderPath, recursive: includeSubfolders }),
      });
      const listData = await listResp.json();
      if (!listData.ok) throw new Error(listData.error || 'Quellordner konnte nicht gelesen werden.');
      await ingestDesktopFiles(listData.files || []);
      if (targetFallback) {
        setTargetDir(targetFallback);
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Fehler beim Laden aus dem Arbeitsordner.',
      });
    }
  };

  useEffect(() => {
    return () => {
      for (const it of itemsRef.current) {
        if (it.thumbnailUrl) URL.revokeObjectURL(it.thumbnailUrl);
        if (it.resultUrl) URL.revokeObjectURL(it.resultUrl);
      }
    };
  }, []);

  /* ---------------------------------------------------------------- */
  /* Dateien laden (Bilder & Videos)                                  */
  /* ---------------------------------------------------------------- */

  const ingestBrowserFiles = useCallback(async (files: File[]) => {
    const valid = files
      .map((f) => ({ file: f, kind: detectMediaKind(f.name, f.type) }))
      .filter((x): x is { file: File; kind: MediaKind } => x.kind !== null);

    if (valid.length === 0) {
      setStatusMessage({
        type: 'info',
        text: 'Keine unterstützten Bilder oder Videos gefunden (JPG, PNG, WebP, HEIC, MP4, MOV, WebM, MKV).',
      });
      return;
    }

    setStatusMessage(null);
    setLoadingText(`Lade Dateien (0 / ${valid.length}) …`);
    const created: MediaCompressItem[] = [];

    for (let i = 0; i < valid.length; i++) {
      const { file, kind } = valid[i];
      setLoadingText(`Lade Dateien (${i + 1} / ${valid.length}) …`);
      const thumb = await createMediaThumbnail(file, kind);
      created.push({
        id: `mc_${Date.now().toString(36)}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        kind,
        originalName: file.name,
        file,
        originalSize: file.size,
        width: thumb.width,
        height: thumb.height,
        durationSec: thumb.durationSec,
        thumbnailUrl: thumb.url,
        selected: true,
        status: 'idle',
      });
    }

    setItems((prev) => [...prev, ...created]);
    setLoadingText(null);
  }, []);

  const ingestDesktopFiles = useCallback(async (desktopFiles: DesktopMediaMeta[]) => {
    if (desktopFiles.length === 0) {
      setStatusMessage({ type: 'info', text: 'Keine Bilder oder Videos im gewählten Bereich gefunden.' });
      return;
    }
    const existing = new Set(itemsRef.current.map((x) => x.sourcePath).filter(Boolean));
    const fresh = desktopFiles.filter((f) => !existing.has(f.path));
    if (fresh.length === 0) {
      setStatusMessage({ type: 'info', text: 'Diese Dateien sind bereits in der Liste.' });
      return;
    }

    setStatusMessage(null);
    setLoadingText(`Lade Vorschauen (0 / ${fresh.length}) …`);
    const created: MediaCompressItem[] = [];

    for (let i = 0; i < fresh.length; i++) {
      const df = fresh[i];
      setLoadingText(`Lade Vorschauen (${i + 1} / ${fresh.length}) …`);
      let thumb: { url?: string; width?: number; height?: number; durationSec?: number } = {};
      try {
        // Nur für Dateien <= 80 MB direkt im Browser ein Thumbnail erzeugen, damit große Videos sofort laden
        if (df.size <= 80 * 1024 * 1024) {
          const resp = await fetch(`/api/fs/read-file?path=${encodeURIComponent(df.path)}`);
          if (resp.ok) {
            const blob = await resp.blob();
            thumb = await createMediaThumbnail(blob, df.mediaType);
          }
        }
      } catch {
        // Thumbnail optional
      }

      created.push({
        id: `dmc_${Date.now().toString(36)}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        kind: df.mediaType,
        originalName: df.name,
        sourcePath: df.path,
        sourceDir: df.dir,
        originalSize: df.size,
        width: thumb.width,
        height: thumb.height,
        durationSec: thumb.durationSec,
        thumbnailUrl: thumb.url,
        selected: true,
        status: 'idle',
      });
    }

    setItems((prev) => [...prev, ...created]);
    setLoadingText(null);
  }, []);

  const handleDesktopPickFolder = async () => {
    try {
      setStatusMessage(null);
      const resp = await fetch('/api/fs/pick-folder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'Ordner mit Bildern oder Videos auswählen' }),
      });
      const data = await resp.json();
      if (!data.ok) throw new Error(data.error || 'Ordner konnte nicht geöffnet werden.');
      if (data.cancelled || !data.path) return;

      const listResp = await fetch('/api/fs/list-media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: data.path, recursive: includeSubfolders }),
      });
      const listData = await listResp.json();
      if (!listData.ok) throw new Error(listData.error || 'Ordner konnte nicht gelesen werden.');
      await ingestDesktopFiles(listData.files || []);
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Fehler beim Öffnen des Ordners.',
      });
    }
  };

  const handleDesktopPickMedia = async () => {
    try {
      setStatusMessage(null);
      const resp = await fetch('/api/fs/pick-media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'Bilder & Videos zum Komprimieren auswählen' }),
      });
      const data = await resp.json();
      if (!data.ok) throw new Error(data.error || 'Dateien konnten nicht geöffnet werden.');
      if (data.cancelled) return;
      await ingestDesktopFiles(data.files || []);
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Fehler bei der Dateiauswahl.',
      });
    }
  };

  const handlePickTargetDir = async () => {
    try {
      const resp = await fetch('/api/fs/pick-folder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'Zielordner für komprimierte Dateien auswählen' }),
      });
      const data = await resp.json();
      if (data.ok && !data.cancelled && data.path) {
        setTargetDir(data.path);
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Zielordner konnte nicht gewählt werden.',
      });
    }
  };

  /* ---------------------------------------------------------------- */
  /* Statistiken & Einstellungen                                      */
  /* ---------------------------------------------------------------- */

  const stats = useMemo(() => {
    const selected = items.filter((i) => i.selected);
    const imagesCount = items.filter((i) => i.kind === 'image').length;
    const videosCount = items.filter((i) => i.kind === 'video').length;
    const doneItems = items.filter((i) => i.status === 'done' && i.resultSize !== undefined);
    const origTotal = doneItems.reduce((s, i) => s + i.originalSize, 0);
    const newTotal = doneItems.reduce((s, i) => s + (i.resultSize || 0), 0);
    const savingsPct = calcSavingsPercent(origTotal, newTotal);
    const downloadableCount = doneItems.filter((i) => Boolean(i.resultBlob)).length;
    return {
      selectedCount: selected.length,
      imagesCount,
      videosCount,
      doneCount: doneItems.length,
      origTotal,
      newTotal,
      savingsPct,
      downloadableCount,
    };
  }, [items]);

  const setStrength = (strength: Exclude<CompressionStrength, 'custom'>) => {
    const found = STRENGTH_PRESETS.find((s) => s.id === strength);
    setSettings((prev) => ({
      ...prev,
      strength,
      quality: found ? found.quality : prev.quality,
    }));
  };

  /* ---------------------------------------------------------------- */
  /* Komprimieren / Konvertieren ausführen                            */
  /* ---------------------------------------------------------------- */

  const getSourceBlob = async (item: MediaCompressItem): Promise<Blob> => {
    if (item.file) return item.file;
    if (item.sourcePath) {
      const resp = await fetch(`/api/fs/read-file?path=${encodeURIComponent(item.sourcePath)}`);
      if (!resp.ok) throw new Error(`Datei konnte nicht gelesen werden: ${item.originalName}`);
      return await resp.blob();
    }
    throw new Error('Keine Quelldaten gefunden.');
  };

  const handleCompressAll = async () => {
    const targets = items.filter((i) => i.selected);
    if (targets.length === 0) return;

    if (outputMode === 'desktop_dir' && !targetDir) {
      setStatusMessage({ type: 'error', text: 'Bitte wähle zuerst einen Zielordner aus.' });
      return;
    }

    let browserDirHandle: FileSystemDirectoryHandle | null = null;
    if (outputMode === 'browser_dir' && hasBrowserDirPicker) {
      try {
        const picker = (window as unknown as {
          showDirectoryPicker: (opts?: { mode?: string }) => Promise<FileSystemDirectoryHandle>;
        }).showDirectoryPicker;
        browserDirHandle = await picker({ mode: 'readwrite' });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setStatusMessage({ type: 'error', text: 'Zielordner konnte nicht geöffnet werden.' });
        return;
      }
    }

    setRunning(true);
    setStatusMessage(null);
    setProgress({ done: 0, total: targets.length });

    let okCount = 0;
    let errCount = 0;

    for (let idx = 0; idx < targets.length; idx++) {
      const item = targets[idx];
      const outName = buildCompressedFileName(item.originalName, item.kind, settings);

      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, status: 'working', error: undefined } : x)),
      );

      try {
        let outBlob: Blob | undefined;
        let outSize = 0;
        let savedPath: string | undefined;

        if (item.kind === 'video') {
          if (desktopAvailable && ffmpegAvailable) {
            const res = await convertMediaViaFfmpeg(
              item,
              settings,
              outputMode === 'desktop_dir' ? targetDir : undefined,
            );
            outBlob = res.blob;
            outSize = res.size;
            savedPath = res.targetPath;
          } else if (settings.videoFormat === 'webm') {
            const srcBlob = await getSourceBlob(item);
            outBlob = await compressVideoInBrowserWebM(srcBlob, settings);
            outSize = outBlob.size;
          } else {
            throw new Error(
              `Format ${settings.videoFormat.toUpperCase()} benötigt FFmpeg in der Desktop-App (im Browser steht WebM zur Verfügung).`,
            );
          }
        } else {
          // Bild: Prüfen ob Browser-Canvas reicht oder FFmpeg (z. B. AVIF / HEIC) besser ist
          const needsFfmpeg =
            settings.imageFormat === 'avif' ||
            /\.(heic|heif|tiff?)$/i.test(item.originalName);

          if (needsFfmpeg && desktopAvailable && ffmpegAvailable) {
            const res = await convertMediaViaFfmpeg(
              item,
              settings,
              outputMode === 'desktop_dir' ? targetDir : undefined,
            );
            outBlob = res.blob;
            outSize = res.size;
            savedPath = res.targetPath;
          } else {
            try {
              const srcBlob = await getSourceBlob(item);
              outBlob = await compressImageInBrowser(srcBlob, item.originalName, settings);
              outSize = outBlob.size;
            } catch (browserErr) {
              if (desktopAvailable && ffmpegAvailable) {
                const res = await convertMediaViaFfmpeg(
                  item,
                  settings,
                  outputMode === 'desktop_dir' ? targetDir : undefined,
                );
                outBlob = res.blob;
                outSize = res.size;
                savedPath = res.targetPath;
              } else {
                throw browserErr;
              }
            }

            // Falls Desktop-Zielordner gewählt wurde und Browser-Canvas das Bild erzeugt hat -> direkt speichern
            if (outputMode === 'desktop_dir' && outBlob && !savedPath) {
              const saveResp = await fetch('/api/fs/save-file', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/octet-stream',
                  'X-Target-Dir': encodeURIComponent(targetDir),
                  'X-Relative-Path': encodeURIComponent(outName),
                },
                body: outBlob,
              });
              const saveData = await saveResp.json();
              if (!saveResp.ok || !saveData.ok) {
                throw new Error(saveData.error || 'Speichern im Zielordner fehlgeschlagen.');
              }
              savedPath = saveData.targetPath;
            }
          }
        }

        // Browser-Ordner (File System Access API)
        if (outputMode === 'browser_dir' && browserDirHandle && outBlob) {
          const fh = await browserDirHandle.getFileHandle(outName, { create: true });
          const writable = await fh.createWritable();
          await writable.write(outBlob);
          await writable.close();
        }

        const nextResultUrl = outBlob ? URL.createObjectURL(outBlob) : undefined;
        setItems((prev) =>
          prev.map((x) => {
            if (x.id !== item.id) return x;
            if (x.resultUrl) URL.revokeObjectURL(x.resultUrl);
            return {
              ...x,
              status: 'done',
              error: undefined,
              resultBlob: outBlob,
              resultUrl: nextResultUrl,
              resultSize: outSize,
              resultName: outName,
              resultSavedPath: savedPath,
            };
          }),
        );
        okCount += 1;
      } catch (err) {
        errCount += 1;
        setItems((prev) =>
          prev.map((x) =>
            x.id === item.id
              ? { ...x, status: 'error', error: err instanceof Error ? err.message : 'Fehler' }
              : x,
          ),
        );
      }

      setProgress({ done: idx + 1, total: targets.length });
    }

    setRunning(false);
    setProgress(null);

    if (okCount > 0) {
      const targetHint =
        outputMode === 'desktop_dir' || outputMode === 'browser_dir'
          ? ' und direkt im Zielordner gespeichert'
          : ' – du kannst sie jetzt prüfen, einzeln laden oder als ZIP speichern';
      setStatusMessage({
        type: errCount > 0 ? 'info' : 'success',
        text:
          errCount > 0
            ? `${okCount} Datei(en) fertig${targetHint}, ${errCount} fehlgeschlagen.`
            : `${okCount} Datei(en) erfolgreich komprimiert${targetHint}!`,
      });
    } else if (errCount > 0) {
      setStatusMessage({
        type: 'error',
        text: `${errCount} Datei(en) konnten nicht verarbeitet werden. Siehe Fehlerhinweis in der Liste.`,
      });
    }
  };

  const handleDownloadAllZip = async () => {
    const ready = items.filter((i) => i.status === 'done' && i.resultBlob && i.resultName);
    if (ready.length === 0) return;
    if (ready.length === 1) {
      saveBlob(ready[0].resultBlob!, ready[0].resultName!);
      return;
    }
    const entries: { path: string; data: Uint8Array }[] = [];
    const used = new Set<string>();
    for (const it of ready) {
      let name = it.resultName!;
      if (used.has(name.toLowerCase())) {
        const dot = name.lastIndexOf('.');
        const stem = dot > 0 ? name.slice(0, dot) : name;
        const ext = dot > 0 ? name.slice(dot) : '';
        let n = 2;
        while (used.has(`${stem}_${n}${ext}`.toLowerCase())) n += 1;
        name = `${stem}_${n}${ext}`;
      }
      used.add(name.toLowerCase());
      entries.push({ path: name, data: new Uint8Array(await it.resultBlob!.arrayBuffer()) });
    }
    const zipBlob = createStoreZipBlob(entries);
    const today = new Date().toISOString().slice(0, 10);
    saveBlob(zipBlob, `Medien_komprimiert_${today}.zip`);
  };

  /* ---------------------------------------------------------------- */
  /* Vorschau-Lightbox                                                */
  /* ---------------------------------------------------------------- */

  const previewItem = useMemo(
    () => (previewItemId ? items.find((i) => i.id === previewItemId) ?? null : null),
    [items, previewItemId],
  );

  useEffect(() => {
    if (!previewItem) {
      setPreviewOrigUrl(null);
      return;
    }
    setPreviewMode(previewItem.resultUrl ? 'compressed' : 'original');
    if (previewItem.file) {
      const u = URL.createObjectURL(previewItem.file);
      setPreviewOrigUrl(u);
      return () => URL.revokeObjectURL(u);
    }
    if (previewItem.sourcePath) {
      setPreviewOrigUrl(`/api/fs/read-file?path=${encodeURIComponent(previewItem.sourcePath)}`);
      return;
    }
    setPreviewOrigUrl(previewItem.thumbnailUrl ?? null);
  }, [previewItem?.id]);

  useEffect(() => {
    if (!previewItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewItemId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewItem]);

  const removeItem = (id: string) => {
    setItems((prev) => {
      const found = prev.find((x) => x.id === id);
      if (found?.thumbnailUrl) URL.revokeObjectURL(found.thumbnailUrl);
      if (found?.resultUrl) URL.revokeObjectURL(found.resultUrl);
      return prev.filter((x) => x.id !== id);
    });
  };

  const clearAll = () => {
    for (const it of items) {
      if (it.thumbnailUrl) URL.revokeObjectURL(it.thumbnailUrl);
      if (it.resultUrl) URL.revokeObjectURL(it.resultUrl);
    }
    setItems([]);
    setStatusMessage(null);
  };

  const actionLabel = useMemo(() => {
    const n = stats.selectedCount;
    if (n === 0) return 'Keine Dateien ausgewählt';
    if (outputMode === 'desktop_dir' || outputMode === 'browser_dir') {
      return `${n} Datei${n === 1 ? '' : 'en'} komprimieren & speichern`;
    }
    return `${n} Datei${n === 1 ? '' : 'en'} jetzt komprimieren`;
  }, [stats.selectedCount, outputMode]);

  return (
    <div
      className="h-full w-full flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden bg-slate-50/70"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragging) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const dropped = Array.from(e.dataTransfer.files || []);
        if (dropped.length > 0) void ingestBrowserFiles(dropped);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,video/*,.heic,.heif,.mkv,.mov,.webm"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length > 0) void ingestBrowserFiles(files);
          e.target.value = '';
        }}
      />

      {/* ============================================================ */}
      {/* LINKE SPALTE: Laden, Presets, Stärke/Formate, Ausgabe        */}
      {/* ============================================================ */}
      <aside className="w-full lg:w-[410px] xl:w-[440px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200/80 flex flex-col lg:h-full lg:overflow-hidden">
        <div className="flex-1 lg:overflow-y-auto p-4 space-y-4">
          {/* 1. Laden */}
          <section className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Images size={14} className="text-rose-500" />
                1. Bilder &amp; Videos laden
              </h2>
              {desktopAvailable && (
                <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeSubfolders}
                    onChange={(e) => setIncludeSubfolders(e.target.checked)}
                    className="rounded border-slate-300 text-rose-600"
                  />
                  Unterordner
                </label>
              )}
            </div>

            {desktopAvailable ? (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleDesktopPickFolder}
                    disabled={Boolean(loadingText)}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm transition cursor-pointer disabled:opacity-50"
                  >
                    <FolderOpen size={14} />
                    Ordner öffnen
                  </button>
                  <button
                    type="button"
                    onClick={handleDesktopPickMedia}
                    disabled={Boolean(loadingText)}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                  >
                    <Upload size={14} />
                    Dateien wählen
                  </button>
                </div>

                {((wsFolders.imagesSource && wsExists.imagesSource) ||
                  (wsFolders.videosSource && wsExists.videosSource)) && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {wsFolders.imagesSource && wsExists.imagesSource && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleLoadFromWorkspaceMedia(
                            wsFolders.imagesSource,
                            wsExists.imagesTarget ? wsFolders.imagesTarget : undefined,
                          )
                        }
                        disabled={Boolean(loadingText)}
                        className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-[11px] font-semibold transition cursor-pointer disabled:opacity-50"
                        title={wsFolders.imagesSource}
                      >
                        <ImageIcon size={12} />
                        <span className="truncate">Bilder-Eingang</span>
                      </button>
                    )}
                    {wsFolders.videosSource && wsExists.videosSource && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleLoadFromWorkspaceMedia(
                            wsFolders.videosSource,
                            wsExists.videosTarget ? wsFolders.videosTarget : undefined,
                          )
                        }
                        disabled={Boolean(loadingText)}
                        className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-[11px] font-semibold transition cursor-pointer disabled:opacity-50"
                        title={wsFolders.videosSource}
                      >
                        <Film size={12} />
                        <span className="truncate">Videos-Eingang</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={Boolean(loadingText)}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm transition cursor-pointer disabled:opacity-50"
              >
                <Upload size={14} />
                Bilder &amp; Videos auswählen (oder ablegen)
              </button>
            )}

            {loadingText && (
              <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200/70 rounded-xl px-3 py-2">
                <Loader2 size={14} className="animate-spin shrink-0" />
                <span>{loadingText}</span>
              </div>
            )}
          </section>

          {/* 2. Schnell-Presets */}
          <section className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5 space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Sparkles size={14} className="text-indigo-500" />
              2. Schnell-Voreinstellungen
            </h2>
            <div className="grid grid-cols-2 gap-1.5">
              {QUICK_MEDIA_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSettings((prev) => ({ ...prev, ...p.patch }))}
                  className="text-left p-2 rounded-xl bg-white hover:bg-indigo-50/70 border border-slate-200 hover:border-indigo-300 transition cursor-pointer"
                >
                  <div className="text-xs font-semibold text-slate-800">{p.label}</div>
                  <div className="text-[10px] text-slate-500 leading-tight mt-0.5">{p.subtitle}</div>
                </button>
              ))}
            </div>
          </section>

          {/* 3. Stärke, Formate & Optionen */}
          <section className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <SlidersHorizontal size={14} className="text-rose-500" />
                3. Komprimierung &amp; Formate
              </h2>
              {desktopAvailable && (
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    ffmpegAvailable
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {ffmpegAvailable ? 'FFmpeg aktiv' : 'Ohne FFmpeg'}
                </span>
              )}
            </div>

            {/* Komprimierungs-Stärke */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-600">Komprimierungsstärke</span>
                <span className="font-mono font-bold text-rose-700">Qualität {settings.quality}%</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {STRENGTH_PRESETS.map((st) => {
                  const active = settings.strength === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setStrength(st.id)}
                      title={st.hint}
                      className={`py-1.5 px-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                        active
                          ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
              <input
                type="range"
                min={15}
                max={100}
                step={1}
                value={settings.quality}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    strength: 'custom',
                    quality: Number(e.target.value),
                  }))
                }
                className="w-full accent-rose-600 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>Kleinste Datei</span>
                <span>Ausgewogen</span>
                <span>Höchste Qualität</span>
              </div>
            </div>

            {/* Bild-Einstellungen */}
            <div className="rounded-xl bg-white border border-slate-200/90 p-2.5 space-y-2">
              <div className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                <ImageIcon size={13} className="text-sky-600" />
                Einstellungen für Bilder
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Zielformat</label>
                  <select
                    value={settings.imageFormat}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, imageFormat: e.target.value as ImageTargetFormat }))
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] text-slate-800"
                  >
                    {IMAGE_FORMAT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Max. Größe (Kante)</label>
                  <select
                    value={settings.imageMaxDim}
                    onChange={(e) => setSettings((s) => ({ ...s, imageMaxDim: Number(e.target.value) }))}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] text-slate-800"
                  >
                    <option value={0}>Originalgröße</option>
                    <option value={3840}>Max. 3840 px (4K)</option>
                    <option value={2560}>Max. 2560 px (QHD)</option>
                    <option value={1920}>Max. 1920 px (Full HD)</option>
                    <option value={1280}>Max. 1280 px (WhatsApp)</option>
                    <option value={1024}>Max. 1024 px (Web klein)</option>
                    <option value={800}>Max. 800 px (Vorschau)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Video-Einstellungen */}
            <div className="rounded-xl bg-white border border-slate-200/90 p-2.5 space-y-2">
              <div className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                <Film size={13} className="text-indigo-600" />
                Einstellungen für Videos
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="col-span-2">
                  <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Zielformat</label>
                  <select
                    value={settings.videoFormat}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, videoFormat: e.target.value as VideoTargetFormat }))
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] text-slate-800"
                  >
                    {VIDEO_FORMAT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Auflösung</label>
                  <select
                    value={settings.videoMaxDim}
                    onChange={(e) => setSettings((s) => ({ ...s, videoMaxDim: Number(e.target.value) }))}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] text-slate-800"
                  >
                    <option value={0}>Original</option>
                    <option value={1920}>1080p (Full HD)</option>
                    <option value={1280}>720p (WhatsApp)</option>
                    <option value={854}>480p (Sehr klein)</option>
                    <option value={480}>480 px (GIF / Mini)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Bildrate (FPS)</label>
                  <select
                    value={settings.videoFps}
                    onChange={(e) => setSettings((s) => ({ ...s, videoFps: Number(e.target.value) }))}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] text-slate-800"
                  >
                    <option value={0}>Original</option>
                    <option value={30}>30 fps (Standard)</option>
                    <option value={24}>24 fps (Kino / klein)</option>
                    <option value={15}>15 fps (Kompakt)</option>
                    <option value={12}>12 fps (GIF)</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={settings.videoMute}
                    onChange={(e) => setSettings((s) => ({ ...s, videoMute: e.target.checked }))}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <VolumeX size={12} className="text-slate-400" />
                  Ton entfernen (Stumm)
                </label>
              </div>

              {/* Optionales Video-Trimmen */}
              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">Start (optional, z. B. 00:05)</label>
                  <input
                    type="text"
                    value={settings.videoTrimStart}
                    onChange={(e) => setSettings((s) => ({ ...s, videoTrimStart: e.target.value }))}
                    placeholder="00:00"
                    className="w-full px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-mono text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">Ende (optional, z. B. 00:30)</label>
                  <input
                    type="text"
                    value={settings.videoTrimEnd}
                    onChange={(e) => setSettings((s) => ({ ...s, videoTrimEnd: e.target.value }))}
                    placeholder="Ende"
                    className="w-full px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-mono text-slate-800"
                  />
                </div>
              </div>

              {!ffmpegAvailable && (
                <p className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200/80 rounded-lg px-2 py-1.5 leading-snug">
                  {desktopAvailable
                    ? 'Hinweis: Für MP4, H.265, GIF und schnelles WebM bitte einmal FFmpeg installieren (Mac: brew install ffmpeg).'
                    : 'Im Browser steht für Videos WebM zur Verfügung. Für MP4, H.265, GIF & MP3 nutze bitte die Desktop-App.'}
                </p>
              )}
            </div>

            {/* Optionaler Dateinamen-Zusatz */}
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-medium text-slate-600 shrink-0">Dateiname-Zusatz:</label>
              <input
                type="text"
                value={settings.fileNameSuffix}
                onChange={(e) => setSettings((s) => ({ ...s, fileNameSuffix: e.target.value }))}
                placeholder="z. B. _web (oder leer)"
                className="flex-1 min-w-0 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
              />
            </div>
          </section>

          {/* 4. Ausgabe */}
          <section className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5 space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <FolderOutput size={14} className="text-rose-500" />
              4. Ausgabe festlegen
            </h2>

            <div className="space-y-1.5">
              {desktopAvailable && (
                <label
                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                    outputMode === 'desktop_dir'
                      ? 'bg-white border-rose-300 ring-1 ring-rose-200'
                      : 'bg-white/60 border-slate-200 hover:bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="compressOutput"
                    checked={outputMode === 'desktop_dir'}
                    onChange={() => setOutputMode('desktop_dir')}
                    className="mt-0.5 text-rose-600"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-800">Direkt in Zielordner speichern (ohne ZIP)</div>
                    <p className="text-[11px] text-slate-500">
                      Originale bleiben erhalten; komprimierte Dateien landen direkt im gewählten Ordner.
                    </p>
                  </div>
                </label>
              )}

              {!desktopAvailable && hasBrowserDirPicker && (
                <label
                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                    outputMode === 'browser_dir'
                      ? 'bg-white border-rose-300 ring-1 ring-rose-200'
                      : 'bg-white/60 border-slate-200 hover:bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="compressOutput"
                    checked={outputMode === 'browser_dir'}
                    onChange={() => setOutputMode('browser_dir')}
                    className="mt-0.5 text-rose-600"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-800">In Zielordner speichern (Browser)</div>
                    <p className="text-[11px] text-slate-500">
                      Schreibt komprimierte Dateien direkt in einen Ordner auf deinem Rechner.
                    </p>
                  </div>
                </label>
              )}

              <label
                className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                  outputMode === 'preview_zip'
                    ? 'bg-white border-rose-300 ring-1 ring-rose-200'
                    : 'bg-white/60 border-slate-200 hover:bg-white'
                }`}
              >
                <input
                  type="radio"
                  name="compressOutput"
                  checked={outputMode === 'preview_zip'}
                  onChange={() => setOutputMode('preview_zip')}
                  className="mt-0.5 text-rose-600"
                />
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800">Erst prüfen, dann einzeln oder als ZIP laden</div>
                  <p className="text-[11px] text-slate-500">
                    Ideal zum Qualitätsvergleich (Vorher/Nachher) vor dem Speichern.
                  </p>
                </div>
              </label>
            </div>

            {desktopAvailable && outputMode === 'desktop_dir' && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center gap-1.5">
                  <div
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-700 truncate font-mono"
                    title={targetDir || 'Noch kein Zielordner gewählt'}
                  >
                    {targetDir || 'Kein Zielordner gewählt …'}
                  </div>
                  <button
                    type="button"
                    onClick={handlePickTargetDir}
                    className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                  >
                    Wählen …
                  </button>
                </div>
                {((wsFolders.imagesTarget && wsExists.imagesTarget) ||
                  (wsFolders.videosTarget && wsExists.videosTarget)) && (
                  <div className="flex flex-wrap gap-1.5">
                    {wsFolders.imagesTarget && wsExists.imagesTarget && (
                      <button
                        type="button"
                        onClick={() => setTargetDir(wsFolders.imagesTarget)}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer transition ${
                          targetDir === wsFolders.imagesTarget
                            ? 'bg-sky-100 border-sky-300 text-sky-900'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        → {folderBaseName(wsFolders.imagesTarget)}
                      </button>
                    )}
                    {wsFolders.videosTarget && wsExists.videosTarget && (
                      <button
                        type="button"
                        onClick={() => setTargetDir(wsFolders.videosTarget)}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer transition ${
                          targetDir === wsFolders.videosTarget
                            ? 'bg-indigo-100 border-indigo-300 text-indigo-900'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        → {folderBaseName(wsFolders.videosTarget)}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Fest sichtbare Aktions-Leiste unten links */}
        <div className="shrink-0 p-3.5 border-t border-slate-200/80 bg-white/95 backdrop-blur-sm space-y-2 shadow-[0_-4px_12px_rgba(15,23,42,0.04)]">
          <button
            type="button"
            onClick={handleCompressAll}
            disabled={running || stats.selectedCount === 0}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-700 hover:to-indigo-700 text-white text-xs font-bold shadow-md shadow-rose-500/20 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {running ? <Loader2 size={15} className="animate-spin" /> : <Minimize2 size={15} />}
            <span>
              {running && progress
                ? `Komprimiere (${progress.done} / ${progress.total}) …`
                : actionLabel}
            </span>
          </button>

          {stats.downloadableCount > 0 && (
            <button
              type="button"
              onClick={handleDownloadAllZip}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer"
            >
              <Download size={14} />
              {stats.downloadableCount === 1
                ? 'Fertige Datei herunterladen'
                : `Alle ${stats.downloadableCount} Dateien als ZIP herunterladen`}
            </button>
          )}
        </div>
      </aside>

      {/* ============================================================ */}
      {/* RECHTE HAUPTSPALTE: Dateiliste, Ersparnis & Vorschau         */}
      {/* ============================================================ */}
      <section className="flex-1 min-w-0 flex flex-col overflow-hidden relative">
        {/* Status-Banner */}
        {statusMessage && (
          <div
            className={`shrink-0 mx-4 mt-3 px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
              statusMessage.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : statusMessage.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-sky-50 border-sky-200 text-sky-800'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {statusMessage.type === 'success' ? (
                <CheckCircle2 size={15} className="shrink-0" />
              ) : (
                <AlertTriangle size={15} className="shrink-0" />
              )}
              <span className="truncate">{statusMessage.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Gesamt-Ersparnis-Leiste */}
        {stats.doneCount > 0 && (
          <div className="shrink-0 mx-4 mt-3 px-4 py-2.5 rounded-xl bg-emerald-50/90 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
            <div className="flex items-center gap-2 flex-wrap">
              <CheckCircle2 size={15} className="text-emerald-600" />
              <span className="font-bold">
                {formatBytes(stats.origTotal)} → {formatBytes(stats.newTotal)}
              </span>
              {stats.savingsPct !== null && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white font-bold text-[11px]">
                  {stats.savingsPct >= 0 ? `-${stats.savingsPct}% gespart` : `+${Math.abs(stats.savingsPct)}%`}
                </span>
              )}
              <span className="text-emerald-700">({stats.doneCount} fertig)</span>
            </div>
            {stats.downloadableCount > 0 && (
              <button
                type="button"
                onClick={handleDownloadAllZip}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
              >
                <Download size={13} />
                {stats.downloadableCount === 1 ? 'Herunterladen' : 'Als ZIP laden'}
              </button>
            )}
          </div>
        )}

        {/* Toolbar über der Liste */}
        {items.length > 0 && (
          <div className="shrink-0 px-4 py-3 border-b border-slate-200/80 bg-white/80 backdrop-blur-sm flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  const allSel = items.every((i) => i.selected);
                  setItems((prev) => prev.map((i) => ({ ...i, selected: !allSel })));
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200/70 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {items.every((i) => i.selected) ? <CheckSquare size={14} /> : <Square size={14} />}
                <span>
                  {stats.selectedCount} / {items.length} ausgewählt
                </span>
              </button>
              <span className="text-xs text-slate-500">
                {stats.imagesCount} Bild{stats.imagesCount === 1 ? '' : 'er'} · {stats.videosCount} Video{stats.videosCount === 1 ? '' : 's'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={clearAll}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition cursor-pointer"
              >
                <Trash2 size={13} />
                Leeren
              </button>
              <button
                type="button"
                onClick={handleCompressAll}
                disabled={running || stats.selectedCount === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-700 hover:to-indigo-700 text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
              >
                {running ? <Loader2 size={13} className="animate-spin" /> : <Minimize2 size={13} />}
                <span>{running && progress ? `${progress.done}/${progress.total} …` : actionLabel}</span>
              </button>
            </div>
          </div>
        )}

        {/* Hauptbereich */}
        <div className="flex-1 overflow-y-auto p-4">
          {items.length === 0 ? (
            <div
              className={`h-full min-h-[340px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center p-8 text-center transition ${
                isDragging
                  ? 'border-rose-400 bg-rose-50/70'
                  : 'border-slate-300/80 bg-white/70 hover:border-rose-300'
              }`}
            >
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-rose-500 to-amber-500 text-white flex items-center justify-center shadow-lg shadow-rose-500/20 mb-4">
                <Minimize2 size={30} />
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                Bilder &amp; Videos komprimieren und konvertieren
              </h3>
              <p className="text-sm text-slate-600 max-w-md mt-1.5 leading-relaxed">
                Optimiere Fotos und Videos im Stapel für Homepage, WhatsApp oder E-Mail – mit
                <strong> WebP, JPEG, PNG, AVIF</strong> für Bilder sowie{' '}
                <strong>WebM, MP4 (H.264 / H.265), GIF &amp; MP3</strong> für Videos.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                {desktopAvailable ? (
                  <>
                    <button
                      type="button"
                      onClick={handleDesktopPickFolder}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
                    >
                      <FolderOpen size={15} />
                      Ordner öffnen
                    </button>
                    <button
                      type="button"
                      onClick={handleDesktopPickMedia}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-semibold transition cursor-pointer"
                    >
                      <Upload size={15} />
                      Bilder &amp; Videos wählen
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
                  >
                    <Upload size={15} />
                    Dateien auswählen oder hier ablegen
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((item) => {
                const plannedName = buildCompressedFileName(item.originalName, item.kind, settings);
                const savings = calcSavingsPercent(item.originalSize, item.resultSize);
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border bg-white transition p-3 ${
                      item.selected ? 'border-slate-200/90 shadow-sm' : 'border-slate-200/50 opacity-55'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={item.selected}
                        onChange={() =>
                          setItems((prev) =>
                            prev.map((x) => (x.id === item.id ? { ...x, selected: !x.selected } : x)),
                          )
                        }
                        className="mt-4 rounded border-slate-300 text-rose-600 cursor-pointer"
                      />

                      {/* Thumbnail */}
                      <button
                        type="button"
                        onClick={() => setPreviewItemId(item.id)}
                        className="group relative w-14 h-14 rounded-lg bg-slate-100 border border-slate-200/80 overflow-hidden shrink-0 flex items-center justify-center cursor-zoom-in"
                        title="Vorschau öffnen"
                      >
                        {item.thumbnailUrl ? (
                          <img
                            src={item.thumbnailUrl}
                            alt={item.originalName}
                            className="w-full h-full object-cover"
                          />
                        ) : item.kind === 'video' ? (
                          <Film size={20} className="text-indigo-400" />
                        ) : (
                          <ImageIcon size={20} className="text-slate-400" />
                        )}
                        {item.kind === 'video' && (
                          <span className="absolute bottom-1 right-1 bg-slate-900/75 text-white rounded px-1 py-0.5 text-[9px] font-bold flex items-center gap-0.5">
                            <Play size={8} fill="currentColor" />
                            {formatDuration(item.durationSec) || 'Video'}
                          </span>
                        )}
                        <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/35 transition flex items-center justify-center">
                          <ZoomIn size={16} className="text-white opacity-0 group-hover:opacity-100 transition" />
                        </span>
                      </button>

                      {/* Infos */}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-xs font-mono text-slate-600 truncate max-w-[240px]" title={item.originalName}>
                            {item.originalName}
                          </span>
                          <ArrowRight size={13} className="text-slate-400 shrink-0" />
                          <span className="text-xs font-mono font-bold text-indigo-800 bg-indigo-50 border border-indigo-200/70 px-2 py-0.5 rounded-md truncate max-w-full">
                            {item.resultName || plannedName}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                          <span className="uppercase text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            {item.kind === 'video' ? 'Video' : 'Bild'}
                          </span>
                          <span>
                            {formatBytes(item.originalSize)}
                            {item.width && item.height ? ` · ${item.width}×${item.height}` : ''}
                          </span>

                          {item.status === 'working' && (
                            <span className="inline-flex items-center gap-1 text-indigo-600 font-semibold">
                              <Loader2 size={12} className="animate-spin" />
                              Komprimiere …
                            </span>
                          )}

                          {item.status === 'done' && item.resultSize !== undefined && (
                            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                              <Check size={12} />
                              <span>{formatBytes(item.resultSize)}</span>
                              {savings !== null && (
                                <span
                                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                                    savings >= 0
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {savings >= 0 ? `-${savings}%` : `+${Math.abs(savings)}%`}
                                </span>
                              )}
                              {item.resultSavedPath && (
                                <span className="text-[10px] text-slate-400 font-normal truncate max-w-[200px]" title={item.resultSavedPath}>
                                  gespeichert
                                </span>
                              )}
                            </span>
                          )}

                          {item.status === 'error' && (
                            <span className="inline-flex items-center gap-1 text-rose-600 font-medium">
                              <AlertTriangle size={12} />
                              {item.error || 'Fehler'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Aktionen pro Datei */}
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewItemId(item.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                          title="Vorschau anzeigen"
                        >
                          <Eye size={14} />
                        </button>
                        {item.resultBlob && item.resultName && (
                          <button
                            type="button"
                            onClick={() => saveBlob(item.resultBlob!, item.resultName!)}
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 transition cursor-pointer"
                            title="Komprimierte Datei herunterladen"
                          >
                            <Download size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          title="Entfernen"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Drag-Overlay */}
        {isDragging && items.length > 0 && (
          <div className="absolute inset-0 bg-rose-500/10 backdrop-blur-[1px] border-2 border-dashed border-rose-400 m-3 rounded-2xl flex items-center justify-center pointer-events-none">
            <div className="bg-white px-5 py-3 rounded-xl shadow-lg text-sm font-bold text-rose-700">
              Bilder &amp; Videos hier ablegen zum Hinzufügen
            </div>
          </div>
        )}
      </section>

      {/* ============================================================ */}
      {/* LIGHTBOX: Vorher / Nachher Vorschau                          */}
      {/* ============================================================ */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex flex-col"
          onClick={() => setPreviewItemId(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="shrink-0 px-4 sm:px-6 py-3 bg-slate-900/90 border-b border-white/10 flex items-center justify-between gap-3 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-xs font-mono truncate max-w-[300px]">
                {previewMode === 'compressed' && previewItem.resultName
                  ? previewItem.resultName
                  : previewItem.originalName}
              </span>
              {previewItem.resultUrl && (
                <div className="inline-flex rounded-lg bg-white/10 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('compressed')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                      previewMode === 'compressed' ? 'bg-emerald-500 text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Komprimiert ({formatBytes(previewItem.resultSize || 0)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('original')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                      previewMode === 'original' ? 'bg-slate-600 text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Original ({formatBytes(previewItem.originalSize)})
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setPreviewItemId(null)}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          <div
            className="flex-1 min-h-0 flex items-center justify-center p-6"
            onClick={(e) => e.stopPropagation()}
          >
            {previewItem.kind === 'video' ? (
              <video
                key={previewMode}
                src={previewMode === 'compressed' && previewItem.resultUrl ? previewItem.resultUrl : previewOrigUrl || undefined}
                controls
                className="max-h-[78vh] max-w-[88vw] rounded-lg shadow-2xl bg-black"
              />
            ) : (
              <img
                src={previewMode === 'compressed' && previewItem.resultUrl ? previewItem.resultUrl : previewOrigUrl || undefined}
                alt={previewItem.originalName}
                className="max-h-[78vh] max-w-[88vw] object-contain rounded-lg shadow-2xl"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
