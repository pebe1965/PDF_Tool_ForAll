import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  FolderInput,
  FolderOpen,
  FolderOutput,
  FolderPen,
  GitBranch,
  Globe,
  Image as ImageIcon,
  Images,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  formatGpsShort,
  getCachedGeoLocation,
  gpsCacheKey,
  parseDetailedImageMeta,
  resolveGpsLocationsBatch,
} from '../lib/exifReader';
import {
  BatchImageItem,
  createRule,
  createStoreZipBlob,
  createToken,
  DEFAULT_RENAME_SCHEMA,
  doesRuleMatch,
  effectiveCity,
  buildRenamePlan,
  loadSavedRules,
  RenameRule,
  RenameSchemaConfig,
  RenameTokenKind,
  RULE_FIELD_LABELS,
  RULE_OPERATOR_LABELS,
  RuleField,
  RuleMatchMode,
  RuleOperator,
  saveRulesToStorage,
  SCHEMA_PRESETS,
  SeparatorChar,
  SortOrder,
  SubfolderMode,
  TOKEN_CATALOG,
} from '../lib/batchRename';
import { formatBytes, isSupportedImageFile, saveBlob } from '../lib/imageEngine';
import { folderBaseName, useWorkspaceFolders } from '../lib/workspaceFolders';

type OutputMode = 'rename' | 'copy' | 'move' | 'zip' | 'browser_dir';

interface UndoEntry {
  mode: string;
  sourcePath: string;
  targetPath: string;
}

interface DesktopFileMeta {
  path: string;
  name: string;
  dir: string;
  size: number;
  lastModified: number;
}

const TOKEN_STYLE: Record<string, string> = {
  date: 'bg-sky-50 text-sky-800 border-sky-200',
  location: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  meta: 'bg-violet-50 text-violet-800 border-violet-200',
  rule: 'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200',
  custom: 'bg-amber-50 text-amber-800 border-amber-200',
};

function tokenCategory(kind: RenameTokenKind): 'date' | 'location' | 'meta' | 'custom' | 'rule' {
  return TOKEN_CATALOG.find((t) => t.kind === kind)?.category ?? 'custom';
}

function tokenLabel(kind: RenameTokenKind): string {
  return TOKEN_CATALOG.find((t) => t.kind === kind)?.label ?? kind;
}

function formatDateGerman(d?: Date): string {
  if (!d || Number.isNaN(d.getTime())) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}.${mm}.${yyyy}, ${hh}:${mi}`;
}

async function createThumbnailUrl(blob: Blob): Promise<{ url?: string; width?: number; height?: number }> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = objectUrl;
    await img.decode();
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const maxDim = 160;
    const scale = Math.min(1, maxDim / Math.max(w, h, 1));
    const cw = Math.max(1, Math.round(w * scale));
    const ch = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { width: w, height: h };
    ctx.drawImage(img, 0, 0, cw, ch);
    const thumbBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.78),
    );
    return {
      url: thumbBlob ? URL.createObjectURL(thumbBlob) : undefined,
      width: w,
      height: h,
    };
  } catch {
    // z. B. HEIC in Browsern ohne HEIC-Decoder: Metadaten bleiben trotzdem vollständig erhalten
    return {};
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const ImageBatchRenameView: React.FC = () => {
  const [desktopAvailable, setDesktopAvailable] = useState(false);
  const { folders: wsFolders, exists: wsExists } = useWorkspaceFolders();
  const [items, setItems] = useState<BatchImageItem[]>([]);
  const [schema, setSchema] = useState<RenameSchemaConfig>(() => {
    const saved = loadSavedRules();
    return {
      ...DEFAULT_RENAME_SCHEMA,
      rules: saved.rules,
      ruleMatchMode: saved.ruleMatchMode,
      ruleFallbackText: saved.ruleFallbackText,
    };
  });
  const [includeSubfolders, setIncludeSubfolders] = useState(false);
  const [outputMode, setOutputMode] = useState<OutputMode>('zip');
  const [targetDir, setTargetDir] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const [loadingText, setLoadingText] = useState<string | null>(null);
  const [geoProgress, setGeoProgress] = useState<{ done: number; total: number } | null>(null);
  const geoAbortRef = useRef<AbortController | null>(null);

  const [bulkLocationInput, setBulkLocationInput] = useState('');
  const [editingLocationId, setEditingLocationId] = useState<string | null>(null);
  const [editingLocationVal, setEditingLocationVal] = useState('');

  const [running, setRunning] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [lastUndoLog, setLastUndoLog] = useState<UndoEntry[] | null>(null);
  const [expandedDetailId, setExpandedDetailId] = useState<string | null>(null);
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoadError, setPreviewLoadError] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<BatchImageItem[]>([]);
  itemsRef.current = items;

  const hasBrowserDirPicker = typeof window !== 'undefined' && 'showDirectoryPicker' in window;
  const isLocalHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost');

  const checkDesktopCapabilities = useCallback(async () => {
    try {
      const r = await fetch('/api/fs/capabilities', { cache: 'no-store' });
      if (!r.ok) return;
      const contentType = r.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return;
      const data = await r.json();
      if (data?.desktop) {
        setDesktopAvailable(true);
        setOutputMode((prev) => (prev === 'zip' ? 'copy' : prev));
      }
    } catch {
      // Browser-Modus ohne lokalen Server
    }
  }, []);

  // Prüfen, ob der lokale Desktop-Server (server.py) läuft
  useEffect(() => {
    void checkDesktopCapabilities();
  }, [checkDesktopCapabilities]);

  // Wenn-Dann-Regeln dauerhaft lokal speichern
  useEffect(() => {
    saveRulesToStorage(schema.rules, schema.ruleMatchMode, schema.ruleFallbackText);
  }, [schema.rules, schema.ruleMatchMode, schema.ruleFallbackText]);

  // Konfigurierten Bilder-Zielordner vorbelegen (manuelle Wahl bleibt jederzeit möglich)
  useEffect(() => {
    if (!targetDir && wsFolders.imagesTarget && wsExists.imagesTarget) {
      setTargetDir(wsFolders.imagesTarget);
    }
  }, [wsFolders.imagesTarget, wsExists.imagesTarget, targetDir]);

  const handleLoadFromImagesSource = async () => {
    if (!wsFolders.imagesSource) return;
    try {
      setStatusMessage(null);
      const listResp = await fetch('/api/fs/list-images', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: wsFolders.imagesSource, recursive: includeSubfolders }),
      });
      const listData = await listResp.json();
      if (!listData.ok) throw new Error(listData.error || 'Quellordner konnte nicht gelesen werden.');
      await ingestDesktopFiles(listData.files || []);
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Fehler beim Laden aus dem Bilder-Eingang.',
      });
    }
  };

  // Thumbnail-URLs beim Unmount freigeben
  useEffect(() => {
    return () => {
      geoAbortRef.current?.abort();
      for (const item of itemsRef.current) {
        if (item.thumbnailUrl) URL.revokeObjectURL(item.thumbnailUrl);
      }
    };
  }, []);

  const allSelectedHaveLocalPath = useMemo(() => {
    const sel = items.filter((i) => i.selected);
    return sel.length > 0 && sel.every((i) => Boolean(i.sourcePath));
  }, [items]);

  // Wenn Modus 'rename' oder 'move' aktiv ist, aber Drag&Drop-Dateien ohne Pfad geladen wurden
  useEffect(() => {
    if (!desktopAvailable && (outputMode === 'rename' || outputMode === 'copy' || outputMode === 'move')) {
      setOutputMode('zip');
    }
  }, [desktopAvailable, outputMode]);

  /* ---------------------------------------------------------------- */
  /* Bilder laden (Browser & Desktop)                                 */
  /* ---------------------------------------------------------------- */

  const ingestBrowserFiles = useCallback(async (fileList: File[]) => {
    const supported = fileList.filter((f) => isSupportedImageFile(f));
    if (supported.length === 0) {
      setStatusMessage({
        type: 'info',
        text: 'Keine unterstützten Bilddateien gefunden (JPG, PNG, WebP, HEIC, GIF, BMP).',
      });
      return;
    }

    setStatusMessage(null);
    setLoadingText(`Lese Metadaten (0 / ${supported.length}) …`);
    const newItems: BatchImageItem[] = [];

    for (let i = 0; i < supported.length; i++) {
      const f = supported[i];
      setLoadingText(`Lese Metadaten (${i + 1} / ${supported.length}) …`);
      try {
        const buffer = await f.arrayBuffer();
        const meta = parseDetailedImageMeta(buffer, f.lastModified);
        const thumb = await createThumbnailUrl(f);
        if (!meta.width && thumb.width) meta.width = thumb.width;
        if (!meta.height && thumb.height) meta.height = thumb.height;
        const cachedGeo = meta.gps ? getCachedGeoLocation(meta.gps) ?? undefined : undefined;

        newItems.push({
          id: `img_${Date.now().toString(36)}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          originalName: f.name,
          file: f,
          size: f.size,
          lastModified: f.lastModified,
          thumbnailUrl: thumb.url,
          meta,
          geo: cachedGeo,
          selected: true,
        });
      } catch {
        // Einzelne defekte Datei überspringen
      }
    }

    setItems((prev) => [...prev, ...newItems]);
    setLoadingText(null);
    if (desktopAvailable && !newItems.some((x) => x.sourcePath)) {
      setStatusMessage({
        type: 'info',
        text: `${newItems.length} Bild(er) geladen. Tipp: Für „Am Originalort umbenennen“ nutze links „Ordner öffnen“ oder „Bilder wählen“.`,
      });
    }
  }, [desktopAvailable]);

  const ingestDesktopFiles = useCallback(async (desktopFiles: DesktopFileMeta[]) => {
    if (desktopFiles.length === 0) {
      setStatusMessage({ type: 'info', text: 'Keine Bilddateien im gewählten Bereich gefunden.' });
      return;
    }

    // Duplikate (bereits geladener Pfad) überspringen
    const existingPaths = new Set(itemsRef.current.map((x) => x.sourcePath).filter(Boolean));
    const fresh = desktopFiles.filter((f) => !existingPaths.has(f.path));
    if (fresh.length === 0) {
      setStatusMessage({ type: 'info', text: 'Diese Bilder sind bereits in der Liste.' });
      return;
    }

    setStatusMessage(null);
    setLoadingText(`Lese EXIF- & GPS-Daten (0 / ${fresh.length}) …`);
    const newItems: BatchImageItem[] = [];

    for (let i = 0; i < fresh.length; i++) {
      const df = fresh[i];
      setLoadingText(`Lese EXIF- & GPS-Daten (${i + 1} / ${fresh.length}) …`);
      try {
        const resp = await fetch(`/api/fs/read-file?path=${encodeURIComponent(df.path)}`);
        if (!resp.ok) continue;
        const blob = await resp.blob();
        const buffer = await blob.arrayBuffer();
        const meta = parseDetailedImageMeta(buffer, df.lastModified);
        const thumb = await createThumbnailUrl(blob);
        if (!meta.width && thumb.width) meta.width = thumb.width;
        if (!meta.height && thumb.height) meta.height = thumb.height;
        const cachedGeo = meta.gps ? getCachedGeoLocation(meta.gps) ?? undefined : undefined;

        newItems.push({
          id: `dsk_${Date.now().toString(36)}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          originalName: df.name,
          sourcePath: df.path,
          sourceDir: df.dir,
          size: df.size,
          lastModified: df.lastModified,
          thumbnailUrl: thumb.url,
          meta,
          geo: cachedGeo,
          selected: true,
        });
      } catch {
        // Einzelne Datei überspringen
      }
    }

    setItems((prev) => [...prev, ...newItems]);
    setLoadingText(null);
    if (newItems.length > 0 && outputMode === 'zip') {
      setOutputMode('rename');
    }
  }, [outputMode]);

  const handleDesktopPickFolder = async () => {
    try {
      setStatusMessage(null);
      const resp = await fetch('/api/fs/pick-folder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'Ordner mit Bildern auswählen' }),
      });
      const data = await resp.json();
      if (!data.ok) throw new Error(data.error || 'Ordner konnte nicht geöffnet werden.');
      if (data.cancelled || !data.path) return;

      const listResp = await fetch('/api/fs/list-images', {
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

  const handleDesktopPickFiles = async () => {
    try {
      setStatusMessage(null);
      const resp = await fetch('/api/fs/pick-files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'Bilder zum Umbenennen auswählen' }),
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
        body: JSON.stringify({ prompt: 'Zielordner für umbenannte Bilder auswählen' }),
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
  /* GPS → Ortsnamen auflösen (Opt-in)                                */
  /* ---------------------------------------------------------------- */

  const gpsStats = useMemo(() => {
    const withGps = items.filter((i) => Boolean(i.meta.gps)).length;
    const withLocation = items.filter((i) => Boolean(effectiveCity(i))).length;
    const unresolvedGps = items.filter((i) => i.meta.gps && !i.geo).length;
    return { withGps, withLocation, unresolvedGps };
  }, [items]);

  const handleResolveLocations = async () => {
    const coords = items
      .filter((i) => i.meta.gps && !i.geo)
      .map((i) => i.meta.gps!);
    if (coords.length === 0) {
      setStatusMessage({ type: 'info', text: 'Alle Bilder mit GPS-Daten haben bereits einen Standort.' });
      return;
    }

    const controller = new AbortController();
    geoAbortRef.current = controller;
    setGeoProgress({ done: 0, total: coords.length });
    setStatusMessage(null);

    try {
      const resolvedMap = await resolveGpsLocationsBatch(
        coords,
        (done, total) => setGeoProgress({ done, total }),
        controller.signal,
      );
      setItems((prev) =>
        prev.map((item) => {
          if (!item.meta.gps) return item;
          const key = gpsCacheKey(item.meta.gps);
          const geo = resolvedMap[key] ?? item.geo;
          return geo ? { ...item, geo } : item;
        }),
      );
    } finally {
      setGeoProgress(null);
      geoAbortRef.current = null;
    }
  };

  const handleApplyBulkLocation = () => {
    const val = bulkLocationInput.trim();
    setItems((prev) =>
      prev.map((item) => (item.selected ? { ...item, manualLocation: val || undefined } : item)),
    );
  };

  /* ---------------------------------------------------------------- */
  /* Schema-Baukasten                                                 */
  /* ---------------------------------------------------------------- */

  const addToken = (kind: RenameTokenKind) => {
    setSchema((prev) => ({
      ...prev,
      tokens: [...prev.tokens, createToken(kind, kind === 'text' ? 'Text' : undefined)],
    }));
  };

  const removeToken = (id: string) => {
    setSchema((prev) => ({
      ...prev,
      tokens: prev.tokens.filter((t) => t.id !== id),
    }));
  };

  const moveToken = (index: number, delta: -1 | 1) => {
    setSchema((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.tokens.length) return prev;
      const next = [...prev.tokens];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return { ...prev, tokens: next };
    });
  };

  const updateTokenValue = (id: string, value: string) => {
    setSchema((prev) => ({
      ...prev,
      tokens: prev.tokens.map((t) => (t.id === id ? { ...t, value } : t)),
    }));
  };

  const applyPreset = (presetId: string) => {
    const preset = SCHEMA_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSchema((prev) => ({
      ...prev,
      separator: preset.separator,
      tokens: preset.tokens.map((t) => createToken(t.kind, t.value)),
    }));
  };

  /* ---------------------------------------------------------------- */
  /* Wenn-Dann-Regeln                                                 */
  /* ---------------------------------------------------------------- */

  const hasRuleTokenInSchema = useMemo(
    () => schema.tokens.some((t) => t.kind === 'rule_text'),
    [schema.tokens],
  );

  const detectedCameras = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      const cam = (item.meta.camera || '').trim();
      if (cam) counts.set(cam, (counts.get(cam) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [items]);

  const addNewRule = (partial?: Partial<RenameRule>, ensureToken = true) => {
    setSchema((prev) => {
      const hasTok = prev.tokens.some((t) => t.kind === 'rule_text');
      let nextTokens = prev.tokens;
      if (ensureToken && !hasTok) {
        // Sinnvoll vor einer abschließenden Laufnummer einfügen, sonst am Ende
        const lastIdx = prev.tokens.length - 1;
        if (lastIdx >= 0 && prev.tokens[lastIdx].kind === 'counter') {
          nextTokens = [...prev.tokens.slice(0, lastIdx), createToken('rule_text'), prev.tokens[lastIdx]];
        } else {
          nextTokens = [...prev.tokens, createToken('rule_text')];
        }
      }
      return {
        ...prev,
        tokens: nextTokens,
        rules: [...prev.rules, createRule(partial)],
      };
    });
  };

  const updateRule = (id: string, patch: Partial<RenameRule>) => {
    setSchema((prev) => ({
      ...prev,
      rules: prev.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));
  };

  const removeRule = (id: string) => {
    setSchema((prev) => ({
      ...prev,
      rules: prev.rules.filter((r) => r.id !== id),
    }));
  };

  /* ---------------------------------------------------------------- */
  /* Live-Vorschau-Plan                                               */
  /* ---------------------------------------------------------------- */

  const plan = useMemo(() => buildRenamePlan(items, schema), [items, schema]);

  const filteredPlan = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return plan;
    return plan.filter((entry) => {
      const hay = [
        entry.item.originalName,
        entry.newFileName,
        effectiveCity(entry.item),
        entry.item.geo?.country || '',
        entry.item.meta.camera || '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [plan, searchQuery]);

  const selectedPlan = useMemo(() => plan.filter((p) => p.item.selected), [plan]);

  // Aktuelles Vorschau-Bild in der gefilterten Liste finden
  const previewIndex = useMemo(
    () => (previewItemId ? filteredPlan.findIndex((e) => e.item.id === previewItemId) : -1),
    [filteredPlan, previewItemId],
  );
  const previewEntry = previewIndex >= 0 ? filteredPlan[previewIndex] : null;

  // Vollbild-Vorschau-URL erst bei Bedarf erzeugen und beim Wechsel sauber freigeben
  useEffect(() => {
    setPreviewLoadError(false);
    if (!previewEntry) {
      setPreviewUrl(null);
      return;
    }
    const { item } = previewEntry;
    if (item.file) {
      const objUrl = URL.createObjectURL(item.file);
      setPreviewUrl(objUrl);
      return () => URL.revokeObjectURL(objUrl);
    }
    if (item.sourcePath) {
      setPreviewUrl(`/api/fs/read-file?path=${encodeURIComponent(item.sourcePath)}`);
      return;
    }
    setPreviewUrl(item.thumbnailUrl ?? null);
  }, [previewEntry?.item.id, previewEntry?.item.sourcePath]);

  // Tastatur-Navigation für die Vorschau (Esc, Pfeil links/rechts)
  useEffect(() => {
    if (!previewEntry) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setPreviewItemId(null);
      } else if (e.key === 'ArrowLeft' && previewIndex > 0) {
        e.preventDefault();
        setPreviewItemId(filteredPlan[previewIndex - 1].item.id);
      } else if (e.key === 'ArrowRight' && previewIndex < filteredPlan.length - 1) {
        e.preventDefault();
        setPreviewItemId(filteredPlan[previewIndex + 1].item.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewEntry, previewIndex, filteredPlan]);

  // Beispiel-Vorschau für das Schema (nutzt 1. ausgewähltes Bild oder Musterdaten)
  const schemaExampleName = useMemo(() => {
    if (selectedPlan.length > 0) return selectedPlan[0].targetRelativePath;
    const sampleItem: BatchImageItem = {
      id: 'sample',
      originalName: 'IMG_4821.JPG',
      size: 2_400_000,
      lastModified: new Date(2026, 7, 14, 15, 32, 10).getTime(),
      meta: {
        hasExif: true,
        dateTaken: new Date(2026, 7, 14, 15, 32, 10),
        dateSource: 'exif',
        camera: 'iPhone 15 Pro',
      },
      geo: { city: 'München', region: 'Bayern', country: 'Deutschland', countryCode: 'DE' },
      selected: true,
    };
    return buildRenamePlan([sampleItem], schema)[0]?.targetRelativePath ?? 'Bild.jpg';
  }, [selectedPlan, schema]);

  /* ---------------------------------------------------------------- */
  /* Ausführung (Umbenennen / Kopieren / Verschieben / ZIP / Browser) */
  /* ---------------------------------------------------------------- */

  const readItemBytes = async (item: BatchImageItem): Promise<Uint8Array> => {
    if (item.file) {
      return new Uint8Array(await item.file.arrayBuffer());
    }
    if (item.sourcePath) {
      const resp = await fetch(`/api/fs/read-file?path=${encodeURIComponent(item.sourcePath)}`);
      if (!resp.ok) throw new Error(`Datei konnte nicht gelesen werden: ${item.originalName}`);
      return new Uint8Array(await resp.arrayBuffer());
    }
    throw new Error(`Keine Quelldaten für ${item.originalName}`);
  };

  const handleExecute = async () => {
    if (selectedPlan.length === 0) return;
    setRunning(true);
    setStatusMessage(null);

    try {
      // 1. Desktop-Dateisystem: Umbenennen / Kopieren / Verschieben
      if (desktopAvailable && (outputMode === 'rename' || outputMode === 'copy' || outputMode === 'move')) {
        if ((outputMode === 'rename' || outputMode === 'move') && !allSelectedHaveLocalPath) {
          throw new Error(
            'Für diesen Modus müssen alle markierten Bilder über „Ordner öffnen“ oder „Bilder wählen“ geladen worden sein.',
          );
        }
        if ((outputMode === 'copy' || outputMode === 'move') && !targetDir) {
          throw new Error('Bitte wähle zuerst einen Zielordner aus.');
        }

        // Kopieren von Drag&Drop-Dateien ohne sourcePath -> direkt über /api/fs/save-file in den Zielordner schreiben
        if (outputMode === 'copy' && !allSelectedHaveLocalPath) {
          let saved = 0;
          const undoEntries: UndoEntry[] = [];
          for (const entry of selectedPlan) {
            const bytes = await readItemBytes(entry.item);
            const saveResp = await fetch('/api/fs/save-file', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/octet-stream',
                'X-Target-Dir': encodeURIComponent(targetDir),
                'X-Relative-Path': encodeURIComponent(entry.targetRelativePath),
              },
              body: bytes as unknown as BodyInit,
            });
            const saveData = await saveResp.json();
            if (!saveResp.ok || !saveData.ok) {
              throw new Error(saveData.error || `Fehler beim Speichern von ${entry.newFileName}`);
            }
            saved += 1;
            if (saveData.targetPath) {
              undoEntries.push({
                mode: 'copy',
                sourcePath: entry.item.originalName,
                targetPath: saveData.targetPath,
              });
            }
          }
          if (undoEntries.length > 0) setLastUndoLog(undoEntries);
          setStatusMessage({
            type: 'success',
            text: `${saved} Bild(er) erfolgreich in den gewählten Zielordner gespeichert!`,
          });
          return;
        }

        const resp = await fetch('/api/fs/batch-rename', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: outputMode,
            targetDir: outputMode === 'rename' ? undefined : targetDir,
            items: selectedPlan.map((p) => ({
              sourcePath: p.item.sourcePath,
              targetRelativePath: p.targetRelativePath,
            })),
          }),
        });
        const data = await resp.json();
        if (!data.ok) throw new Error(data.error || 'Verarbeitung fehlgeschlagen.');

        const okList: { sourcePath: string; targetPath: string }[] = data.succeeded || [];
        const failList: { sourcePath: string; error: string }[] = data.failed || [];
        const undoLog: UndoEntry[] = data.undoLog || [];
        if (undoLog.length > 0) setLastUndoLog(undoLog);

        // Bei rename oder move die Pfade/Namen in der Liste aktualisieren
        if (outputMode === 'rename' || outputMode === 'move') {
          const mapBySource = new Map(okList.map((x) => [x.sourcePath, x.targetPath]));
          setItems((prev) =>
            prev.map((item) => {
              if (!item.sourcePath) return item;
              const nextPath = mapBySource.get(item.sourcePath);
              if (!nextPath) return item;
              const parts = nextPath.split(/[/\\]/);
              const nextName = parts[parts.length - 1] || item.originalName;
              const nextDir = parts.slice(0, -1).join('/');
              return {
                ...item,
                sourcePath: nextPath,
                sourceDir: nextDir,
                originalName: nextName,
              };
            }),
          );
        }

        const verb =
          outputMode === 'rename'
            ? 'umbenannt'
            : outputMode === 'move'
              ? 'verschoben & umbenannt'
              : 'kopiert & umbenannt';
        setStatusMessage({
          type: failList.length > 0 ? 'info' : 'success',
          text:
            failList.length > 0
              ? `${okList.length} Bild(er) ${verb}, ${failList.length} fehlgeschlagen (${failList[0].error}).`
              : `${okList.length} Bild(er) erfolgreich ${verb}!`,
        });
        return;
      }

      // 2. Browser File System Access API (direkt in gewählten Ordner schreiben)
      if (outputMode === 'browser_dir' && hasBrowserDirPicker) {
        const picker = (window as unknown as {
          showDirectoryPicker: (opts?: { mode?: string }) => Promise<FileSystemDirectoryHandle>;
        }).showDirectoryPicker;
        const rootHandle = await picker({ mode: 'readwrite' });
        let written = 0;

        for (const entry of selectedPlan) {
          const bytes = await readItemBytes(entry.item);
          const segments = entry.targetRelativePath.split('/').filter(Boolean);
          let dirHandle = rootHandle;
          for (let i = 0; i < segments.length - 1; i++) {
            dirHandle = await dirHandle.getDirectoryHandle(segments[i], { create: true });
          }
          const fileName = segments[segments.length - 1];
          const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
          const writable = await fileHandle.createWritable();
          await writable.write(bytes as unknown as BufferSource);
          await writable.close();
          written += 1;
        }
        setStatusMessage({
          type: 'success',
          text: `${written} Bild(er) erfolgreich im gewählten Zielordner gespeichert!`,
        });
        return;
      }

      // 3. ZIP-Archiv speichern (funktioniert immer)
      const zipEntries: { path: string; data: Uint8Array }[] = [];
      for (const entry of selectedPlan) {
        const bytes = await readItemBytes(entry.item);
        zipEntries.push({ path: entry.targetRelativePath, data: bytes });
      }
      const zipBlob = createStoreZipBlob(zipEntries);
      const today = new Date().toISOString().slice(0, 10);
      saveBlob(zipBlob, `Bilder_umbenannt_${today}.zip`);
      setStatusMessage({
        type: 'success',
        text: `ZIP-Archiv mit ${zipEntries.length} umbenannten Bild(ern) wurde erstellt und gespeichert.`,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Fehler beim Speichern.',
      });
    } finally {
      setRunning(false);
    }
  };

  const handleUndo = async () => {
    if (!lastUndoLog || lastUndoLog.length === 0) return;
    setRunning(true);
    try {
      const resp = await fetch('/api/fs/undo-rename', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ undoLog: lastUndoLog }),
      });
      const data = await resp.json();
      if (!data.ok) throw new Error(data.error || 'Rückgängig fehlgeschlagen.');

      // Pfade in der Liste wieder zurücksetzen
      const reverseMap = new Map(lastUndoLog.map((u) => [u.targetPath, u.sourcePath]));
      setItems((prev) =>
        prev.map((item) => {
          if (!item.sourcePath) return item;
          const origPath = reverseMap.get(item.sourcePath);
          if (!origPath) return item;
          const parts = origPath.split(/[/\\]/);
          return {
            ...item,
            sourcePath: origPath,
            sourceDir: parts.slice(0, -1).join('/'),
            originalName: parts[parts.length - 1] || item.originalName,
          };
        }),
      );
      setLastUndoLog(null);
      setStatusMessage({
        type: 'success',
        text: `Rückgängig erfolgreich: ${data.restored} Datei(en) wiederhergestellt.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Rückgängig fehlgeschlagen.',
      });
    } finally {
      setRunning(false);
    }
  };

  /* ---------------------------------------------------------------- */
  /* Drag & Drop / Liste verwalten                                    */
  /* ---------------------------------------------------------------- */

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = Array.from(e.dataTransfer.files || []);
    if (dropped.length > 0) {
      void ingestBrowserFiles(dropped);
    }
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const found = prev.find((x) => x.id === id);
      if (found?.thumbnailUrl) URL.revokeObjectURL(found.thumbnailUrl);
      return prev.filter((x) => x.id !== id);
    });
  };

  const clearAll = () => {
    for (const item of items) {
      if (item.thumbnailUrl) URL.revokeObjectURL(item.thumbnailUrl);
    }
    setItems([]);
    setLastUndoLog(null);
    setStatusMessage(null);
  };

  const toggleSelectAll = () => {
    const allSel = items.length > 0 && items.every((i) => i.selected);
    setItems((prev) => prev.map((i) => ({ ...i, selected: !allSel })));
  };

  const actionButtonLabel = useMemo(() => {
    const n = selectedPlan.length;
    if (n === 0) return 'Keine Bilder ausgewählt';
    switch (outputMode) {
      case 'rename':
        return `${n} Bild${n === 1 ? '' : 'er'} am Originalort umbenennen`;
      case 'copy':
        return `${n} Bild${n === 1 ? '' : 'er'} in Zielordner kopieren`;
      case 'move':
        return `${n} Bild${n === 1 ? '' : 'er'} in Zielordner verschieben`;
      case 'browser_dir':
        return `${n} Bild${n === 1 ? '' : 'er'} in Ordner speichern`;
      case 'zip':
        return `ZIP mit ${n} Bild${n === 1 ? '' : 'ern'} speichern`;
    }
  }, [selectedPlan.length, outputMode]);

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
      onDrop={handleDrop}
    >
      {/* Versteckter Browser-Datei-Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.heic,.heif"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length > 0) void ingestBrowserFiles(files);
          e.target.value = '';
        }}
      />

      {/* ============================================================ */}
      {/* LINKE SPALTE: Laden, Standort, Schema-Baukasten & Ausgabe     */}
      {/* ============================================================ */}
      <aside className="w-full lg:w-[410px] xl:w-[440px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200/80 flex flex-col lg:h-full lg:overflow-hidden">
        <div className="flex-1 lg:overflow-y-auto p-4 space-y-4">
        {/* 1. Bilder laden */}
        <section className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Images size={14} className="text-rose-500" />
              1. Bilder laden
            </h2>
            {desktopAvailable && (
              <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeSubfolders}
                  onChange={(e) => setIncludeSubfolders(e.target.checked)}
                  className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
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
                  onClick={handleDesktopPickFiles}
                  disabled={Boolean(loadingText)}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                >
                  <Upload size={14} />
                  Bilder wählen
                </button>
              </div>
              {wsFolders.imagesSource && wsExists.imagesSource && (
                <button
                  type="button"
                  onClick={() => void handleLoadFromImagesSource()}
                  disabled={Boolean(loadingText)}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-[11px] font-semibold transition cursor-pointer disabled:opacity-50"
                  title={wsFolders.imagesSource}
                >
                  <FolderOpen size={13} />
                  <span className="truncate">
                    Aus „{folderBaseName(wsFolders.imagesSource)}“ laden
                  </span>
                </button>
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
              Bilder auswählen (oder rechts ablegen)
            </button>
          )}

          {loadingText && (
            <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200/70 rounded-xl px-3 py-2">
              <Loader2 size={14} className="animate-spin shrink-0" />
              <span>{loadingText}</span>
            </div>
          )}
        </section>

        {/* 2. GPS & Standort */}
        <section className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <MapPin size={14} className="text-emerald-600" />
              2. Standort &amp; GPS
            </h2>
            <span className="text-[11px] font-medium text-slate-500">
              {gpsStats.withGps} / {items.length} mit GPS
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResolveLocations}
              disabled={Boolean(geoProgress) || gpsStats.unresolvedGps === 0}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {geoProgress ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  Ermittle Orte ({geoProgress.done}/{geoProgress.total}) …
                </>
              ) : (
                <>
                  <Globe size={14} />
                  {gpsStats.unresolvedGps > 0
                    ? `Ortsnamen aus GPS abrufen (${gpsStats.unresolvedGps})`
                    : 'Ortsnamen aus GPS abrufen'}
                </>
              )}
            </button>
            {geoProgress && (
              <button
                type="button"
                onClick={() => geoAbortRef.current?.abort()}
                className="px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Stopp
              </button>
            )}
          </div>
          <p className="text-[11px] text-slate-500 leading-snug">
            Optional: Fragt nur gerundete GPS-Koordinaten (~110 m) bei OpenStreetMap ab und speichert Orte lokal zwischen.
          </p>

          {/* Manueller Standort für alle markierten Bilder */}
          <div className="pt-1 flex items-center gap-1.5">
            <input
              type="text"
              value={bulkLocationInput}
              onChange={(e) => setBulkLocationInput(e.target.value)}
              placeholder="Ort manuell setzen (z. B. Urlaub_Kreta)"
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400"
            />
            <button
              type="button"
              onClick={handleApplyBulkLocation}
              disabled={selectedPlan.length === 0}
              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-xs font-semibold text-slate-700 hover:text-emerald-800 transition cursor-pointer disabled:opacity-40 whitespace-nowrap"
              title="Setzt diesen Ort für alle markierten Bilder (leer = zurücksetzen)"
            >
              Übernehmen
            </button>
          </div>
        </section>

        {/* 3. Schema-Baukasten */}
        <section className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Sparkles size={14} className="text-indigo-500" />
              3. Namens-Schema zusammenklicken
            </h2>
          </div>

          {/* Schnell-Vorlagen */}
          <div className="flex flex-wrap gap-1.5">
            {SCHEMA_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                title={preset.preview}
                className="px-2 py-1 rounded-lg bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 text-[11px] font-medium text-slate-700 hover:text-indigo-700 transition cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Aktive Baustein-Leiste */}
          <div className="rounded-xl bg-white border border-slate-200 p-2.5 space-y-2">
            <div className="text-[11px] font-semibold text-slate-500">Aktives Schema (Reihenfolge):</div>
            {schema.tokens.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-1">
                Klicke unten auf Bausteine, um dein Schema aufzubauen.
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {schema.tokens.map((tok, idx) => {
                  const cat = tokenCategory(tok.kind);
                  return (
                    <React.Fragment key={tok.id}>
                      <div
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-xs font-semibold ${TOKEN_STYLE[cat]}`}
                      >
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => moveToken(idx, -1)}
                            className="opacity-60 hover:opacity-100 cursor-pointer"
                            title="Nach links verschieben"
                          >
                            <ArrowLeft size={11} />
                          </button>
                        )}
                        {tok.kind === 'text' ? (
                          <input
                            type="text"
                            value={tok.value ?? ''}
                            onChange={(e) => updateTokenValue(tok.id, e.target.value)}
                            className="w-20 bg-white/80 px-1.5 py-0.5 rounded border border-amber-300 text-xs font-semibold text-amber-900 focus:outline-none"
                            placeholder="Text"
                          />
                        ) : (
                          <span>{tokenLabel(tok.kind)}</span>
                        )}
                        {idx < schema.tokens.length - 1 && (
                          <button
                            type="button"
                            onClick={() => moveToken(idx, 1)}
                            className="opacity-60 hover:opacity-100 cursor-pointer"
                            title="Nach rechts verschieben"
                          >
                            <ArrowRight size={11} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removeToken(tok.id)}
                          className="opacity-60 hover:opacity-100 hover:text-rose-600 cursor-pointer ml-0.5"
                          title="Baustein entfernen"
                        >
                          <X size={12} />
                        </button>
                      </div>
                      {idx < schema.tokens.length - 1 && schema.separator && (
                        <span className="text-xs font-mono text-slate-400 select-none">
                          {schema.separator === ' ' ? '␣' : schema.separator}
                        </span>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            )}

            {/* Live-Beispiel */}
            <div className="pt-1.5 border-t border-slate-100 flex items-center gap-1.5 text-[11px]">
              <span className="text-slate-400 shrink-0">Vorschau:</span>
              <span className="font-mono font-semibold text-emerald-700 truncate" title={schemaExampleName}>
                {schemaExampleName}
              </span>
            </div>
          </div>

          {/* Baustein-Palette zum Hinzufügen */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-500">Baustein hinzufügen:</div>
            <div className="flex flex-wrap gap-1.5">
              {TOKEN_CATALOG.map((def) => (
                <button
                  key={def.kind}
                  type="button"
                  onClick={() => addToken(def.kind)}
                  title={`Beispiel: ${def.example}`}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition hover:scale-[1.02] active:scale-95 cursor-pointer ${TOKEN_STYLE[def.category]}`}
                >
                  <Plus size={11} />
                  <span>{def.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Optionen: Trennzeichen, Laufnummer, Sortierung, Unterordner */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Trennzeichen</label>
              <select
                value={schema.separator}
                onChange={(e) => setSchema((s) => ({ ...s, separator: e.target.value as SeparatorChar }))}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
              >
                <option value="_">Unterstrich ( _ )</option>
                <option value="-">Bindestrich ( - )</option>
                <option value=" ">Leerzeichen</option>
                <option value="">Keines</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Sortierung</label>
              <select
                value={schema.sortOrder}
                onChange={(e) => setSchema((s) => ({ ...s, sortOrder: e.target.value as SortOrder }))}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
              >
                <option value="date_asc">Aufnahmedatum (alt → neu)</option>
                <option value="date_desc">Aufnahmedatum (neu → alt)</option>
                <option value="name_asc">Originalname (A → Z)</option>
                <option value="name_desc">Originalname (Z → A)</option>
                <option value="city_asc">Ort (A → Z)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Laufnummer ab / Stellen</label>
              <div className="flex gap-1">
                <input
                  type="number"
                  min={0}
                  max={99999}
                  value={schema.counterStart}
                  onChange={(e) =>
                    setSchema((s) => ({ ...s, counterStart: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-16 px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
                />
                <select
                  value={schema.counterDigits}
                  onChange={(e) =>
                    setSchema((s) => ({ ...s, counterDigits: Number(e.target.value) as 2 | 3 | 4 }))
                  }
                  className="flex-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
                >
                  <option value={2}>01</option>
                  <option value={3}>001</option>
                  <option value={4}>0001</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Unterordner</label>
              <select
                value={schema.subfolderMode}
                onChange={(e) => setSchema((s) => ({ ...s, subfolderMode: e.target.value as SubfolderMode }))}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
              >
                <option value="none">Keine (flach)</option>
                <option value="year">Nach Jahr (2026/)</option>
                <option value="year_month">Jahr / Monat (2026/2026-08/)</option>
                <option value="city">Nach Ort (München/)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px] text-slate-600">
            <label className="flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={schema.replaceUmlauts}
                onChange={(e) => setSchema((s) => ({ ...s, replaceUmlauts: e.target.checked }))}
                className="rounded border-slate-300 text-indigo-600"
              />
              Umlaute (ä→ae)
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={schema.replaceSpaces}
                onChange={(e) => setSchema((s) => ({ ...s, replaceSpaces: e.target.checked }))}
                className="rounded border-slate-300 text-indigo-600"
              />
              Leerzeichen ersetzen
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={schema.lowercaseExtension}
                onChange={(e) => setSchema((s) => ({ ...s, lowercaseExtension: e.target.checked }))}
                className="rounded border-slate-300 text-indigo-600"
              />
              Endung klein (.jpg)
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={schema.lowercaseName}
                onChange={(e) => setSchema((s) => ({ ...s, lowercaseName: e.target.checked }))}
                className="rounded border-slate-300 text-indigo-600"
              />
              Alles klein
            </label>
          </div>
        </section>

        {/* 3b. Wenn-Dann-Regeln (Bedingungen für die Benennung) */}
        <section className="rounded-2xl border border-fuchsia-200/80 bg-fuchsia-50/40 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-fuchsia-800 flex items-center gap-1.5">
              <GitBranch size={14} className="text-fuchsia-600" />
              Wenn-Dann-Regeln
            </h2>
            <button
              type="button"
              onClick={() => addNewRule()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-700 text-white text-[11px] font-semibold shadow-sm transition cursor-pointer"
            >
              <Plus size={12} />
              Neue Regel
            </button>
          </div>

          <p className="text-[11px] text-slate-600 leading-snug">
            Beispiel: Wenn <strong>Kamera</strong> enthält <em>Samsung</em> → schreibe <strong>Verena</strong>. Regeln werden dauerhaft gemerkt.
          </p>

          {/* Erkannte Kameras aus den geladenen Bildern als 1-Klick-Vorschlag */}
          {detectedCameras.length > 0 && (
            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Erkannte Kameras als Regel anlegen:
              </div>
              <div className="flex flex-wrap gap-1">
                {detectedCameras.map(([cam, count]) => (
                  <button
                    key={cam}
                    type="button"
                    onClick={() =>
                      addNewRule({
                        field: 'camera',
                        operator: 'contains',
                        matchValue: cam,
                        outputText: '',
                      })
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white hover:bg-fuchsia-50 border border-fuchsia-200 text-[11px] text-slate-700 hover:text-fuchsia-800 transition cursor-pointer"
                    title={`Regel für Kamera „${cam}“ hinzufügen`}
                  >
                    <Plus size={10} className="text-fuchsia-600" />
                    <span className="truncate max-w-[160px]">{cam}</span>
                    <span className="text-[10px] text-slate-400">({count})</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Hinweis, falls Regeln existieren, aber Baustein 'Regel-Text' fehlt */}
          {schema.rules.length > 0 && !hasRuleTokenInSchema && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-2.5 py-2 text-[11px] text-amber-900 flex items-center justify-between gap-2">
              <span>Der Baustein <strong>Regel-Text</strong> fehlt noch im Schema.</span>
              <button
                type="button"
                onClick={() => addToken('rule_text')}
                className="px-2 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
              >
                + Einfügen
              </button>
            </div>
          )}

          {/* Liste der Regeln */}
          {schema.rules.length > 0 && (
            <div className="space-y-2">
              {schema.rules.map((rule) => {
                const matchCount = items.reduce((acc, it) => acc + (doesRuleMatch(it, rule) ? 1 : 0), 0);
                return (
                  <div
                    key={rule.id}
                    className={`rounded-xl border bg-white p-2.5 space-y-2 transition ${
                      rule.enabled ? 'border-fuchsia-200/90' : 'border-slate-200 opacity-60'
                    }`}
                  >
                    {/* Kopfzeile der Regel */}
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-fuchsia-800 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={rule.enabled}
                          onChange={(e) => updateRule(rule.id, { enabled: e.target.checked })}
                          className="rounded border-slate-300 text-fuchsia-600"
                        />
                        WENN
                      </label>
                      <div className="flex items-center gap-1.5">
                        {items.length > 0 && (
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                              matchCount > 0
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {matchCount} Treffer
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => removeRule(rule.id)}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Regel löschen"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    </div>

                    {/* Feld & Operator */}
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={rule.field}
                        onChange={(e) => {
                          const nextField = e.target.value as RuleField;
                          const patch: Partial<RenameRule> = { field: nextField };
                          if (nextField === 'date' && rule.operator !== 'between_dates') {
                            patch.operator = 'between_dates';
                          } else if (nextField !== 'date' && rule.operator === 'between_dates') {
                            patch.operator = 'contains';
                          }
                          if (nextField === 'orientation') {
                            patch.operator = 'equals';
                            patch.matchValue = rule.matchValue || 'Hochformat';
                          }
                          updateRule(rule.id, patch);
                        }}
                        className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] text-slate-800"
                      >
                        {(Object.keys(RULE_FIELD_LABELS) as RuleField[]).map((f) => (
                          <option key={f} value={f}>
                            {RULE_FIELD_LABELS[f]}
                          </option>
                        ))}
                      </select>

                      <select
                        value={rule.operator}
                        onChange={(e) => updateRule(rule.id, { operator: e.target.value as RuleOperator })}
                        className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] text-slate-800"
                      >
                        {(Object.keys(RULE_OPERATOR_LABELS) as RuleOperator[])
                          .filter((op) => op !== 'between_dates' || rule.field === 'date')
                          .map((op) => (
                            <option key={op} value={op}>
                              {RULE_OPERATOR_LABELS[op]}
                            </option>
                          ))}
                      </select>
                    </div>

                    {/* Vergleichswert */}
                    {rule.operator !== 'is_empty' && (
                      rule.operator === 'between_dates' ? (
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="date"
                            value={rule.matchValue}
                            onChange={(e) => updateRule(rule.id, { matchValue: e.target.value })}
                            className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] text-slate-800"
                            title="Von Datum"
                          />
                          <input
                            type="date"
                            value={rule.matchValueTo || ''}
                            onChange={(e) => updateRule(rule.id, { matchValueTo: e.target.value })}
                            className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] text-slate-800"
                            title="Bis Datum"
                          />
                        </div>
                      ) : rule.field === 'orientation' ? (
                        <select
                          value={rule.matchValue || 'Hochformat'}
                          onChange={(e) => updateRule(rule.id, { matchValue: e.target.value })}
                          className="w-full px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] text-slate-800"
                        >
                          <option value="Querformat">Querformat</option>
                          <option value="Hochformat">Hochformat</option>
                          <option value="Quadratisch">Quadratisch</option>
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={rule.matchValue}
                          onChange={(e) => updateRule(rule.id, { matchValue: e.target.value })}
                          placeholder={
                            rule.field === 'camera'
                              ? 'z. B. Samsung oder iPhone'
                              : rule.field === 'city'
                                ? 'z. B. New York'
                                : rule.field === 'country'
                                  ? 'z. B. DE oder USA'
                                  : rule.field === 'extension'
                                    ? 'z. B. heic oder png'
                                    : 'Suchwert …'
                          }
                          className="w-full px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-fuchsia-500/25 focus:border-fuchsia-400"
                        />
                      )
                    )}

                    {/* DANN Ausgabe-Text */}
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-bold text-emerald-700 shrink-0">DANN</span>
                      <input
                        type="text"
                        value={rule.outputText}
                        onChange={(e) => updateRule(rule.id, { outputText: e.target.value })}
                        placeholder="Text schreiben (z. B. Verena)"
                        className="flex-1 min-w-0 px-2.5 py-1 rounded-lg border border-emerald-300 bg-emerald-50/40 text-xs font-semibold text-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
                      />
                    </div>
                  </div>
                );
              })}

              {/* Modus & Sonst-Text */}
              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                <div>
                  <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Bei mehreren Treffern</label>
                  <select
                    value={schema.ruleMatchMode}
                    onChange={(e) => setSchema((s) => ({ ...s, ruleMatchMode: e.target.value as RuleMatchMode }))}
                    className="w-full px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] text-slate-800"
                  >
                    <option value="first">Erste Regel gewinnt</option>
                    <option value="all">Alle kombinieren</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Sonst (Fallback)</label>
                  <input
                    type="text"
                    value={schema.ruleFallbackText}
                    onChange={(e) => setSchema((s) => ({ ...s, ruleFallbackText: e.target.value }))}
                    placeholder="leer = weglassen"
                    className="w-full px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] text-slate-800"
                  />
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 4. Ausgabe & Ausführen */}
        <section className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5 space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <FolderOutput size={14} className="text-rose-500" />
            4. Ausgabe festlegen
          </h2>

          <div className="space-y-1.5">
            {desktopAvailable && (
              <>
                <label
                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                    outputMode === 'rename'
                      ? 'bg-white border-rose-300 ring-1 ring-rose-200'
                      : 'bg-white/60 border-slate-200 hover:bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="outputMode"
                    checked={outputMode === 'rename'}
                    onChange={() => setOutputMode('rename')}
                    className="mt-0.5 text-rose-600"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                      <FolderPen size={13} className="text-rose-600" />
                      Am Originalort umbenennen
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Dateien bleiben in ihrem Ordner und werden direkt umbenannt (mit Rückgängig-Funktion).
                    </p>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                    outputMode === 'copy'
                      ? 'bg-white border-rose-300 ring-1 ring-rose-200'
                      : 'bg-white/60 border-slate-200 hover:bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="outputMode"
                    checked={outputMode === 'copy'}
                    onChange={() => setOutputMode('copy')}
                    className="mt-0.5 text-rose-600"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                      <FolderOutput size={13} className="text-emerald-600" />
                      In Zielordner kopieren
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Originale bleiben unverändert, umbenannte Kopien landen im gewählten Ordner.
                    </p>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                    outputMode === 'move'
                      ? 'bg-white border-rose-300 ring-1 ring-rose-200'
                      : 'bg-white/60 border-slate-200 hover:bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="outputMode"
                    checked={outputMode === 'move'}
                    onChange={() => setOutputMode('move')}
                    className="mt-0.5 text-rose-600"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                      <FolderInput size={13} className="text-indigo-600" />
                      In Zielordner verschieben
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Verschiebt die Originale umbenannt in den Zielordner (optional in Unterordner).
                    </p>
                  </div>
                </label>
              </>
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
                  name="outputMode"
                  checked={outputMode === 'browser_dir'}
                  onChange={() => setOutputMode('browser_dir')}
                  className="mt-0.5 text-rose-600"
                />
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                    <FolderOutput size={13} className="text-emerald-600" />
                    In Zielordner speichern (Browser)
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Speichert umbenannte Kopien direkt in einen gewählten Ordner auf deinem Rechner.
                  </p>
                </div>
              </label>
            )}

            <label
              className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                outputMode === 'zip'
                  ? 'bg-white border-rose-300 ring-1 ring-rose-200'
                  : 'bg-white/60 border-slate-200 hover:bg-white'
              }`}
            >
              <input
                type="radio"
                name="outputMode"
                checked={outputMode === 'zip'}
                onChange={() => setOutputMode('zip')}
                className="mt-0.5 text-rose-600"
              />
              <div className="min-w-0">
                <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                  <Download size={13} className="text-sky-600" />
                  Als ZIP-Archiv herunterladen
                </div>
                <p className="text-[11px] text-slate-500">
                  Originale bleiben unberührt; alle umbenannten Bilder landen in einer ZIP-Datei.
                </p>
              </div>
            </label>

            {/* Hinweis, wenn der lokale Desktop-Datei-Dienst nicht aktiv ist */}
            {!desktopAvailable && (
              <div className="rounded-xl bg-amber-50/90 border border-amber-200/80 p-2.5 text-[11px] text-amber-900 space-y-1.5">
                {isLocalHost ? (
                  <>
                    <p className="font-semibold">
                      Direktes Umbenennen &amp; Ordner-Speichern noch nicht aktiv
                    </p>
                    <p className="text-amber-800/90 leading-snug">
                      Falls du gerade über 1-Klick-Update aktualisiert hast: Bitte die Toolbox einmal komplett beenden (<strong>Cmd+Q</strong>) und neu öffnen, damit der lokale Datei-Dienst startet.
                    </p>
                    <button
                      type="button"
                      onClick={() => void checkDesktopCapabilities()}
                      className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100 transition cursor-pointer"
                    >
                      Verbindung erneut prüfen
                    </button>
                  </>
                ) : (
                  <>
                    <p className="font-semibold">Hinweis zur Browser-Version</p>
                    <p className="text-amber-800/90 leading-snug">
                      {hasBrowserDirPicker
                        ? 'Im Browser kannst du oben „In Zielordner speichern“ oder ZIP wählen. Direktes Umbenennen am Originalort ist nur in der Desktop-App (Mac/Windows) möglich.'
                        : 'Dieser Browser erlaubt keinen direkten Ordner-Zugriff ohne ZIP. Für „Am Originalort umbenennen“ und freies Speichern in einen Ordner nutze bitte die Desktop-App (Mac/Windows) oder Chrome/Edge.'}
                    </p>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Zielordner-Auswahl für Desktop Kopieren/Verschieben */}
          {desktopAvailable && (outputMode === 'copy' || outputMode === 'move') && (
            <div className="flex items-center gap-1.5 pt-1">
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
          )}
        </section>
        </div>

        {/* Fest sichtbare Aktions-Leiste am unteren Rand der linken Spalte */}
        <div className="shrink-0 p-3.5 border-t border-slate-200/80 bg-white/95 backdrop-blur-sm space-y-2 shadow-[0_-4px_12px_rgba(15,23,42,0.04)]">
          <button
            type="button"
            onClick={handleExecute}
            disabled={running || selectedPlan.length === 0}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-700 hover:to-indigo-700 text-white text-xs font-bold shadow-md shadow-rose-500/20 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {running ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
            <span>{running ? 'Verarbeite …' : actionButtonLabel}</span>
          </button>

          {lastUndoLog && lastUndoLog.length > 0 && (
            <button
              type="button"
              onClick={handleUndo}
              disabled={running}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-semibold transition cursor-pointer"
            >
              <Undo2 size={14} />
              Letzte Umbenennung rückgängig machen ({lastUndoLog.length})
            </button>
          )}
        </div>
      </aside>

      {/* ============================================================ */}
      {/* RECHTE HAUPTSPALTE: Live-Vorschau, GPS & Metadaten-Liste     */}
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

        {/* Toolbar über der Liste */}
        {items.length > 0 && (
          <div className="shrink-0 px-4 py-3 border-b border-slate-200/80 bg-white/80 backdrop-blur-sm flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={toggleSelectAll}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200/70 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {items.every((i) => i.selected) ? <CheckSquare size={14} /> : <Square size={14} />}
                <span>
                  {selectedPlan.length} / {items.length} ausgewählt
                </span>
              </button>
              <span className="text-xs text-slate-500">
                {gpsStats.withGps} mit GPS · {gpsStats.withLocation} mit Ortsname
              </span>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtern (Name, Ort, Kamera) …"
                  className="pl-7 pr-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 w-48 sm:w-56 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                />
              </div>
              <button
                type="button"
                onClick={clearAll}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition cursor-pointer"
                title="Alle Bilder aus der Liste entfernen"
              >
                <Trash2 size={13} />
                Leeren
              </button>
              <button
                type="button"
                onClick={handleExecute}
                disabled={running || selectedPlan.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-700 hover:to-indigo-700 text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
              >
                {running ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                <span>{running ? 'Verarbeite …' : actionButtonLabel}</span>
              </button>
            </div>
          </div>
        )}

        {/* Hauptbereich: Leerzustand oder Bilder-Tabelle */}
        <div className="flex-1 overflow-y-auto p-4">
          {items.length === 0 ? (
            <div
              className={`h-full min-h-[340px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center p-8 text-center transition ${
                isDragging
                  ? 'border-rose-400 bg-rose-50/70'
                  : 'border-slate-300/80 bg-white/70 hover:border-rose-300'
              }`}
            >
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-rose-500 to-indigo-500 text-white flex items-center justify-center shadow-lg shadow-rose-500/20 mb-4">
                <FolderPen size={30} />
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                Bilder stapelweise umbenennen
              </h3>
              <p className="text-sm text-slate-600 max-w-md mt-1.5 leading-relaxed">
                Lade beliebig viele Fotos (JPG, PNG, WebP, HEIC). Aufnahmedatum, GPS-Standort und
                Kameradaten werden automatisch ausgelesen – dein Wunsch-Schema klickst du links einfach zusammen.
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
                      onClick={handleDesktopPickFiles}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-semibold transition cursor-pointer"
                    >
                      <Upload size={15} />
                      Bilder auswählen
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
                  >
                    <Upload size={15} />
                    Bilder auswählen oder hier ablegen
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredPlan.map((entry) => {
                const { item } = entry;
                const city = effectiveCity(item);
                const isExpanded = expandedDetailId === item.id;
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border bg-white transition p-3 ${
                      item.selected
                        ? 'border-slate-200/90 shadow-sm'
                        : 'border-slate-200/50 opacity-55'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {/* Checkbox */}
                      <input
                        type="checkbox"
                        checked={item.selected}
                        onChange={() =>
                          setItems((prev) =>
                            prev.map((x) => (x.id === item.id ? { ...x, selected: !x.selected } : x)),
                          )
                        }
                        className="mt-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                      />

                      {/* Thumbnail (klickbar für große Vorschau) */}
                      <button
                        type="button"
                        onClick={() => setPreviewItemId(item.id)}
                        className="group relative w-14 h-14 rounded-lg bg-slate-100 border border-slate-200/80 overflow-hidden shrink-0 flex items-center justify-center cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                        title="Große Vorschau öffnen"
                      >
                        {item.thumbnailUrl ? (
                          <img
                            src={item.thumbnailUrl}
                            alt={item.originalName}
                            className="w-full h-full object-cover transition group-hover:scale-105"
                          />
                        ) : (
                          <ImageIcon size={20} className="text-slate-400" />
                        )}
                        <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/35 transition flex items-center justify-center">
                          <ZoomIn size={16} className="text-white opacity-0 group-hover:opacity-100 transition drop-shadow" />
                        </span>
                      </button>

                      {/* Original, Metadaten & Neuer Name */}
                      <div className="flex-1 min-w-0 space-y-1.5">
                        {/* Zeile 1: Vorher -> Nachher */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-xs font-mono text-slate-500 truncate max-w-[240px]" title={item.originalName}>
                            {item.originalName}
                          </span>
                          <ArrowRight size={13} className="text-slate-400 shrink-0" />
                          <span
                            className={`text-xs font-mono font-bold px-2 py-0.5 rounded-md truncate max-w-full ${
                              entry.changed
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                            title={entry.targetRelativePath}
                          >
                            {entry.targetRelativePath}
                          </span>
                          {entry.warning && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                              <AlertTriangle size={10} />
                              {entry.warning}
                            </span>
                          )}
                        </div>

                        {/* Zeile 2: Aufnahmedatum, Standort/GPS, Kamera, Größe */}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                          <span className="inline-flex items-center gap-1" title={item.meta.dateSource === 'exif' ? 'EXIF-Aufnahmedatum' : 'Datei-Änderungsdatum (kein EXIF-Datum)'}>
                            <Calendar size={11} className="text-sky-500" />
                            <span>{formatDateGerman(item.meta.dateTaken)}</span>
                            <span className="text-[9px] uppercase px-1 rounded bg-slate-100 text-slate-500">
                              {item.meta.dateSource === 'exif' ? 'EXIF' : 'Datei'}
                            </span>
                          </span>

                          {/* Standort / GPS */}
                          {editingLocationId === item.id ? (
                            <span className="inline-flex items-center gap-1">
                              <input
                                type="text"
                                autoFocus
                                value={editingLocationVal}
                                onChange={(e) => setEditingLocationVal(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    setItems((prev) =>
                                      prev.map((x) =>
                                        x.id === item.id
                                          ? { ...x, manualLocation: editingLocationVal.trim() || undefined }
                                          : x,
                                      ),
                                    );
                                    setEditingLocationId(null);
                                  } else if (e.key === 'Escape') {
                                    setEditingLocationId(null);
                                  }
                                }}
                                placeholder="Ortsname …"
                                className="w-32 px-1.5 py-0.5 rounded border border-emerald-400 text-[11px] bg-white focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setItems((prev) =>
                                    prev.map((x) =>
                                      x.id === item.id
                                        ? { ...x, manualLocation: editingLocationVal.trim() || undefined }
                                        : x,
                                    ),
                                  );
                                  setEditingLocationId(null);
                                }}
                                className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
                              >
                                <Check size={12} />
                              </button>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <MapPin size={11} className={city || item.meta.gps ? 'text-emerald-600' : 'text-slate-300'} />
                              {city ? (
                                <span className="font-medium text-emerald-800">
                                  {city}
                                  {item.geo?.countryCode ? ` (${item.geo.countryCode})` : ''}
                                </span>
                              ) : item.meta.gps ? (
                                <span className="text-slate-500 font-mono text-[10px]">
                                  {formatGpsShort(item.meta.gps)}
                                </span>
                              ) : (
                                <span className="text-slate-400">Kein GPS</span>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingLocationId(item.id);
                                  setEditingLocationVal(city);
                                }}
                                className="text-slate-400 hover:text-emerald-700 cursor-pointer"
                                title="Ortsname für dieses Bild bearbeiten"
                              >
                                <Pencil size={10} />
                              </button>
                              {item.meta.gps && (
                                <a
                                  href={`https://www.openstreetmap.org/?mlat=${item.meta.gps.lat}&mlon=${item.meta.gps.lon}#map=15/${item.meta.gps.lat}/${item.meta.gps.lon}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-slate-400 hover:text-sky-600"
                                  title="Auf OpenStreetMap anzeigen"
                                >
                                  <ExternalLink size={10} />
                                </a>
                              )}
                            </span>
                          )}

                          {item.meta.camera && (
                            <span className="inline-flex items-center gap-1">
                              <Camera size={11} className="text-violet-500" />
                              <span>{item.meta.camera}</span>
                            </span>
                          )}

                          <span className="text-slate-400">
                            {formatBytes(item.size)}
                            {item.meta.width && item.meta.height ? ` · ${item.meta.width}×${item.meta.height}` : ''}
                          </span>

                          <button
                            type="button"
                            onClick={() => setExpandedDetailId(isExpanded ? null : item.id)}
                            className="text-[11px] text-indigo-600 hover:underline cursor-pointer"
                          >
                            {isExpanded ? 'Weniger' : 'Details'}
                          </button>
                        </div>

                        {/* Ausklappbare EXIF-Details */}
                        {isExpanded && (
                          <div className="mt-2 pt-2 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 text-[11px] text-slate-600">
                            {item.sourcePath && (
                              <div className="col-span-2 sm:col-span-3 truncate">
                                <span className="text-slate-400">Pfad: </span>
                                <span className="font-mono text-[10px]">{item.sourcePath}</span>
                              </div>
                            )}
                            {item.meta.gps && (
                              <div>
                                <span className="text-slate-400">GPS: </span>
                                <span className="font-mono text-[10px]">
                                  {item.meta.gps.lat}, {item.meta.gps.lon}
                                  {item.meta.gps.altitude !== undefined ? ` (${item.meta.gps.altitude} m)` : ''}
                                </span>
                              </div>
                            )}
                            {item.geo?.displayName && (
                              <div className="col-span-2 truncate" title={item.geo.displayName}>
                                <span className="text-slate-400">Adresse: </span>
                                <span>{item.geo.displayName}</span>
                              </div>
                            )}
                            {item.meta.lens && (
                              <div>
                                <span className="text-slate-400">Objektiv: </span>
                                <span>{item.meta.lens}</span>
                              </div>
                            )}
                            {(item.meta.focalLength || item.meta.fNumber || item.meta.exposureTime || item.meta.iso) && (
                              <div>
                                <span className="text-slate-400">Aufnahme: </span>
                                <span>
                                  {[
                                    item.meta.focalLength,
                                    item.meta.fNumber,
                                    item.meta.exposureTime,
                                    item.meta.iso ? `ISO ${item.meta.iso}` : undefined,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Vorschau & Entfernen */}
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewItemId(item.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                          title="Bild-Vorschau anzeigen"
                        >
                          <Eye size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          title="Aus Liste entfernen"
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
              Bilder hier ablegen zum Hinzufügen
            </div>
          </div>
        )}
      </section>

      {/* ============================================================ */}
      {/* LIGHTBOX: Große Bild-Vorschau mit Navigation & Metadaten     */}
      {/* ============================================================ */}
      {previewEntry && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex flex-col"
          onClick={() => setPreviewItemId(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Bild-Vorschau"
        >
          {/* Kopfzeile */}
          <div
            className="shrink-0 px-4 sm:px-6 py-3 bg-slate-900/90 border-b border-white/10 flex items-center justify-between gap-3 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white/10 text-slate-200 shrink-0">
                {previewIndex + 1} / {filteredPlan.length}
              </span>
              <span className="text-xs font-mono text-slate-400 truncate max-w-[220px]" title={previewEntry.item.originalName}>
                {previewEntry.item.originalName}
              </span>
              <ArrowRight size={13} className="text-slate-500 shrink-0" />
              <span
                className="text-xs font-mono font-bold text-emerald-300 truncate max-w-[340px]"
                title={previewEntry.targetRelativePath}
              >
                {previewEntry.targetRelativePath}
              </span>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <label className="flex items-center gap-1.5 text-xs text-slate-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={previewEntry.item.selected}
                  onChange={() =>
                    setItems((prev) =>
                      prev.map((x) =>
                        x.id === previewEntry.item.id ? { ...x, selected: !x.selected } : x,
                      ),
                    )
                  }
                  className="rounded border-slate-500 text-rose-500"
                />
                Ausgewählt
              </label>
              <button
                type="button"
                onClick={() => setPreviewItemId(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
                title="Schließen (Esc)"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Bildfläche mit Vor/Zurück-Pfeilen */}
          <div className="flex-1 min-h-0 relative flex items-center justify-center p-4 sm:p-8 select-none">
            {previewIndex > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPreviewItemId(filteredPlan[previewIndex - 1].item.id);
                }}
                className="absolute left-3 sm:left-6 z-10 p-2.5 rounded-full bg-slate-900/75 hover:bg-slate-800 text-white border border-white/15 shadow-lg transition cursor-pointer"
                title="Vorheriges Bild (←)"
              >
                <ChevronLeft size={24} />
              </button>
            )}

            <div
              className="max-h-full max-w-full flex items-center justify-center"
              onClick={(e) => e.stopPropagation()}
            >
              {previewUrl && !previewLoadError ? (
                <img
                  src={previewUrl}
                  alt={previewEntry.item.originalName}
                  onError={() => setPreviewLoadError(true)}
                  className="max-h-[75vh] max-w-[88vw] object-contain rounded-lg shadow-2xl bg-slate-900/40"
                />
              ) : (
                <div className="bg-slate-900/90 border border-white/15 rounded-2xl p-8 text-center text-slate-300 max-w-md space-y-2">
                  <ImageIcon size={36} className="mx-auto text-slate-500" />
                  <p className="text-sm font-semibold text-white">Vorschau für dieses Format nicht verfügbar</p>
                  <p className="text-xs text-slate-400">
                    Metadaten (EXIF, Aufnahmedatum &amp; GPS) wurden dennoch ausgelesen und können zum Umbenennen genutzt werden.
                  </p>
                </div>
              )}
            </div>

            {previewIndex < filteredPlan.length - 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPreviewItemId(filteredPlan[previewIndex + 1].item.id);
                }}
                className="absolute right-3 sm:right-6 z-10 p-2.5 rounded-full bg-slate-900/75 hover:bg-slate-800 text-white border border-white/15 shadow-lg transition cursor-pointer"
                title="Nächstes Bild (→)"
              >
                <ChevronRight size={24} />
              </button>
            )}
          </div>

          {/* Fußzeile mit Metadaten */}
          <div
            className="shrink-0 px-4 sm:px-6 py-2.5 bg-slate-900/90 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <Calendar size={13} className="text-sky-400" />
                {formatDateGerman(previewEntry.item.meta.dateTaken)}
              </span>

              {(effectiveCity(previewEntry.item) || previewEntry.item.meta.gps) && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin size={13} className="text-emerald-400" />
                  <span>
                    {effectiveCity(previewEntry.item) ||
                      (previewEntry.item.meta.gps ? formatGpsShort(previewEntry.item.meta.gps) : '')}
                    {previewEntry.item.geo?.country ? `, ${previewEntry.item.geo.country}` : ''}
                  </span>
                  {previewEntry.item.meta.gps && (
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${previewEntry.item.meta.gps.lat}&mlon=${previewEntry.item.meta.gps.lon}#map=15/${previewEntry.item.meta.gps.lat}/${previewEntry.item.meta.gps.lon}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sky-400 hover:text-sky-300 inline-flex items-center gap-0.5 ml-1"
                    >
                      Karte <ExternalLink size={11} />
                    </a>
                  )}
                </span>
              )}

              {previewEntry.item.meta.camera && (
                <span className="inline-flex items-center gap-1.5">
                  <Camera size={13} className="text-violet-400" />
                  {previewEntry.item.meta.camera}
                </span>
              )}
            </div>

            <div className="text-[11px] text-slate-400 flex items-center gap-3">
              <span>
                {formatBytes(previewEntry.item.size)}
                {previewEntry.item.meta.width && previewEntry.item.meta.height
                  ? ` · ${previewEntry.item.meta.width} × ${previewEntry.item.meta.height} px`
                  : ''}
              </span>
              <span className="hidden sm:inline text-slate-500">← / → blättern · Esc schließen</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
