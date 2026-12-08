/**
 * Schema-Baukasten, Dateinamen-Generator und Store-ZIP-Export
 * für das Stapel-Umbenennen von Bildern.
 */

import { DetailedImageMeta, GeoLocationInfo } from './exifReader';

export type RenameTokenKind =
  | 'date_iso'     // 2026-08-14
  | 'date_compact' // 20260814
  | 'date_de'      // 14.08.2026
  | 'year'         // 2026
  | 'month'        // 08
  | 'time_hms'     // 15-32-10
  | 'time_hm'      // 15-32
  | 'city'         // München
  | 'region'       // Bayern
  | 'country'      // Deutschland
  | 'country_code' // DE
  | 'camera'       // iPhone 15 Pro
  | 'original'     // IMG_4821
  | 'counter'      // 001
  | 'rule_text'    // Wenn-Dann-Regel (z. B. Samsung → Verena)
  | 'text';        // Eigener Text

export type RuleField =
  | 'camera'
  | 'city'
  | 'country'
  | 'original'
  | 'date'
  | 'orientation'
  | 'extension';

export type RuleOperator =
  | 'contains'
  | 'equals'
  | 'starts_with'
  | 'not_contains'
  | 'is_empty'
  | 'between_dates';

export interface RenameRule {
  id: string;
  enabled: boolean;
  field: RuleField;
  operator: RuleOperator;
  matchValue: string;
  matchValueTo?: string;
  outputText: string;
}

export type RuleMatchMode = 'first' | 'all';

export interface RenameToken {
  id: string;
  kind: RenameTokenKind;
  /** Nur für kind === 'text' */
  value?: string;
}

export type SortOrder = 'date_asc' | 'date_desc' | 'name_asc' | 'name_desc' | 'city_asc';
export type SubfolderMode = 'none' | 'year' | 'year_month' | 'city';
export type SeparatorChar = '_' | '-' | ' ' | '';

export interface RenameSchemaConfig {
  tokens: RenameToken[];
  separator: SeparatorChar;
  counterStart: number;
  counterDigits: 2 | 3 | 4;
  replaceUmlauts: boolean;
  lowercaseName: boolean;
  lowercaseExtension: boolean;
  replaceSpaces: boolean;
  sortOrder: SortOrder;
  subfolderMode: SubfolderMode;
  rules: RenameRule[];
  ruleMatchMode: RuleMatchMode;
  ruleFallbackText: string;
}

export interface BatchImageItem {
  id: string;
  /** Original-Dateiname inkl. Endung */
  originalName: string;
  /** Lokaler Dateipfad (nur im Desktop-Modus gesetzt) */
  sourcePath?: string;
  /** Übergeordneter Ordnerpfad (nur im Desktop-Modus) */
  sourceDir?: string;
  /** Browser-File-Objekt (bei Drag & Drop oder nachdem lokal geladen) */
  file?: File;
  size: number;
  lastModified: number;
  thumbnailUrl?: string;
  meta: DetailedImageMeta;
  geo?: GeoLocationInfo;
  /** Vom Nutzer manuell überschriebener Ortsname */
  manualLocation?: string;
  selected: boolean;
}

export interface PlannedRenameEntry {
  item: BatchImageItem;
  /** Relativer Zielpfad inkl. optionalem Unterordner und Dateiname */
  targetRelativePath: string;
  /** Nur der neue Dateiname (ohne Unterordner) */
  newFileName: string;
  /** Optionaler Unterordner */
  subfolder: string;
  /** Warnung (z. B. fehlender Ort oder automatische Nummerierung wegen Konflikt) */
  warning?: string;
  /** Wurde der Name verändert? */
  changed: boolean;
}

export interface TokenDefinition {
  kind: RenameTokenKind;
  label: string;
  example: string;
  category: 'date' | 'location' | 'meta' | 'custom' | 'rule';
}

export const TOKEN_CATALOG: TokenDefinition[] = [
  { kind: 'date_iso', label: 'Datum (JJJJ-MM-TT)', example: '2026-08-14', category: 'date' },
  { kind: 'date_compact', label: 'Datum (JJJJMMTT)', example: '20260814', category: 'date' },
  { kind: 'date_de', label: 'Datum (TT.MM.JJJJ)', example: '14.08.2026', category: 'date' },
  { kind: 'year', label: 'Jahr', example: '2026', category: 'date' },
  { kind: 'month', label: 'Monat', example: '08', category: 'date' },
  { kind: 'time_hms', label: 'Uhrzeit (HH-MM-SS)', example: '15-32-10', category: 'date' },
  { kind: 'time_hm', label: 'Uhrzeit (HH-MM)', example: '15-32', category: 'date' },
  { kind: 'city', label: 'Ort / Stadt', example: 'München', category: 'location' },
  { kind: 'region', label: 'Region', example: 'Bayern', category: 'location' },
  { kind: 'country', label: 'Land', example: 'Deutschland', category: 'location' },
  { kind: 'country_code', label: 'Ländercode', example: 'DE', category: 'location' },
  { kind: 'camera', label: 'Kamera', example: 'iPhone_15_Pro', category: 'meta' },
  { kind: 'original', label: 'Originalname', example: 'IMG_4821', category: 'meta' },
  { kind: 'rule_text', label: 'Regel-Text', example: 'Verena', category: 'rule' },
  { kind: 'counter', label: 'Laufnummer', example: '001', category: 'custom' },
  { kind: 'text', label: 'Eigener Text', example: 'Urlaub', category: 'custom' },
];

export const RULE_FIELD_LABELS: Record<RuleField, string> = {
  camera: 'Kamera',
  city: 'Ort / Stadt',
  country: 'Land / Code',
  original: 'Originalname',
  date: 'Aufnahmedatum',
  orientation: 'Ausrichtung',
  extension: 'Dateiendung',
};

export const RULE_OPERATOR_LABELS: Record<RuleOperator, string> = {
  contains: 'enthält',
  equals: 'ist gleich',
  starts_with: 'beginnt mit',
  not_contains: 'enthält nicht',
  is_empty: 'ist leer',
  between_dates: 'zwischen (Datum)',
};

export interface SchemaPreset {
  id: string;
  label: string;
  preview: string;
  tokens: Omit<RenameToken, 'id'>[];
  separator: SeparatorChar;
}

export const SCHEMA_PRESETS: SchemaPreset[] = [
  {
    id: 'date_city_counter',
    label: 'Datum + Ort + Nummer',
    preview: '2026-08-14_Muenchen_001.jpg',
    separator: '_',
    tokens: [{ kind: 'date_iso' }, { kind: 'city' }, { kind: 'counter' }],
  },
  {
    id: 'date_time_orig',
    label: 'Datum + Uhrzeit + Original',
    preview: '2026-08-14_15-32-10_IMG_4821.jpg',
    separator: '_',
    tokens: [{ kind: 'date_iso' }, { kind: 'time_hms' }, { kind: 'original' }],
  },
  {
    id: 'date_text_counter',
    label: 'Datum + Eigener Text + Nummer',
    preview: '2026-08-14_Urlaub_001.jpg',
    separator: '_',
    tokens: [{ kind: 'date_iso' }, { kind: 'text', value: 'Urlaub' }, { kind: 'counter' }],
  },
  {
    id: 'city_date_camera',
    label: 'Ort + Datum + Kamera',
    preview: 'Muenchen_2026-08-14_iPhone15Pro.jpg',
    separator: '_',
    tokens: [{ kind: 'city' }, { kind: 'date_iso' }, { kind: 'camera' }],
  },
];

let tokenSeq = 1;
export function createToken(kind: RenameTokenKind, value?: string): RenameToken {
  tokenSeq += 1;
  return { id: `tok_${Date.now().toString(36)}_${tokenSeq}`, kind, value };
}

let ruleSeq = 1;
export function createRule(partial?: Partial<RenameRule>): RenameRule {
  ruleSeq += 1;
  return {
    id: `rule_${Date.now().toString(36)}_${ruleSeq}`,
    enabled: true,
    field: 'camera',
    operator: 'contains',
    matchValue: '',
    outputText: '',
    ...partial,
  };
}

const SAVED_RULES_KEY = 'pdf_tool_rename_rules_v1';

export function loadSavedRules(): {
  rules: RenameRule[];
  ruleMatchMode: RuleMatchMode;
  ruleFallbackText: string;
} {
  try {
    const raw = localStorage.getItem(SAVED_RULES_KEY);
    if (!raw) return { rules: [], ruleMatchMode: 'first', ruleFallbackText: '' };
    const parsed = JSON.parse(raw);
    return {
      rules: Array.isArray(parsed?.rules) ? parsed.rules : [],
      ruleMatchMode: parsed?.ruleMatchMode === 'all' ? 'all' : 'first',
      ruleFallbackText: typeof parsed?.ruleFallbackText === 'string' ? parsed.ruleFallbackText : '',
    };
  } catch {
    return { rules: [], ruleMatchMode: 'first', ruleFallbackText: '' };
  }
}

export function saveRulesToStorage(
  rules: RenameRule[],
  ruleMatchMode: RuleMatchMode,
  ruleFallbackText: string,
) {
  try {
    localStorage.setItem(
      SAVED_RULES_KEY,
      JSON.stringify({ rules, ruleMatchMode, ruleFallbackText }),
    );
  } catch {
    // Speicher voll ignorieren
  }
}

export const DEFAULT_RENAME_SCHEMA: RenameSchemaConfig = {
  tokens: [
    createToken('date_iso'),
    createToken('city'),
    createToken('counter'),
  ],
  separator: '_',
  counterStart: 1,
  counterDigits: 3,
  replaceUmlauts: false,
  lowercaseName: false,
  lowercaseExtension: true,
  replaceSpaces: true,
  sortOrder: 'date_asc',
  subfolderMode: 'none',
  rules: [],
  ruleMatchMode: 'first',
  ruleFallbackText: '',
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function splitNameAndExt(fileName: string): { stem: string; ext: string } {
  const dot = fileName.lastIndexOf('.');
  if (dot <= 0) return { stem: fileName, ext: '' };
  return { stem: fileName.slice(0, dot), ext: fileName.slice(dot) };
}

export function sanitizeSegment(
  raw: string,
  opts: Pick<RenameSchemaConfig, 'replaceUmlauts' | 'lowercaseName' | 'replaceSpaces' | 'separator'>,
): string {
  let s = raw.trim();
  if (opts.replaceUmlauts) {
    s = s
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/Ä/g, 'Ae')
      .replace(/Ö/g, 'Oe')
      .replace(/Ü/g, 'Ue')
      .replace(/ß/g, 'ss');
  }
  // Ungültige Dateisystemzeichen entfernen
  s = s.replace(/[<>:"/\\|?*\x00-\x1f]/g, '');
  if (opts.replaceSpaces) {
    const repl = opts.separator === '-' ? '-' : '_';
    s = s.replace(/\s+/g, repl);
  }
  if (opts.lowercaseName) {
    s = s.toLowerCase();
  }
  // Mehrfache Trennzeichen und führende/abschließende Punkte bereinigen
  s = s.replace(/[_-]{3,}/g, (m) => m.slice(0, 2)).replace(/^\.+|\.+$/g, '').trim();
  return s;
}

export function effectiveCity(item: BatchImageItem): string {
  return (item.manualLocation || item.geo?.city || '').trim();
}

export function getImageOrientationLabel(item: BatchImageItem): string {
  const w = item.meta.width;
  const h = item.meta.height;
  if (!w || !h) return '';
  if (Math.abs(w - h) <= Math.max(w, h) * 0.05) return 'Quadratisch';
  return w > h ? 'Querformat' : 'Hochformat';
}

function getRuleFieldValue(item: BatchImageItem, field: RuleField): string {
  switch (field) {
    case 'camera':
      return (item.meta.camera || [item.meta.make, item.meta.model].filter(Boolean).join(' ') || '').trim();
    case 'city':
      return effectiveCity(item);
    case 'country':
      return [item.geo?.country, item.geo?.countryCode].filter(Boolean).join(' ').trim();
    case 'original':
      return splitNameAndExt(item.originalName).stem;
    case 'date': {
      const d = item.meta.dateTaken ?? new Date(item.lastModified);
      return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    }
    case 'orientation':
      return getImageOrientationLabel(item);
    case 'extension':
      return splitNameAndExt(item.originalName).ext.replace(/^\./, '').toLowerCase();
  }
}

export function doesRuleMatch(item: BatchImageItem, rule: RenameRule): boolean {
  if (!rule.enabled) return false;
  const fieldVal = getRuleFieldValue(item, rule.field);
  const needle = rule.matchValue.trim();

  if (rule.operator === 'is_empty') {
    return fieldVal.length === 0;
  }

  if (rule.operator === 'between_dates') {
    if (!fieldVal) return false;
    const from = needle;
    const to = (rule.matchValueTo || '').trim();
    if (!from && !to) return false;
    if (from && fieldVal < from) return false;
    if (to && fieldVal > to) return false;
    return true;
  }

  if (!needle) return false;
  const hayLower = fieldVal.toLowerCase();
  const needleLower = needle.toLowerCase();

  switch (rule.operator) {
    case 'contains':
      return hayLower.includes(needleLower);
    case 'equals':
      // Bei Land auch direkten Match auf Land ODER Ländercode erlauben
      if (rule.field === 'country') {
        return (
          (item.geo?.country || '').toLowerCase() === needleLower ||
          (item.geo?.countryCode || '').toLowerCase() === needleLower
        );
      }
      return hayLower === needleLower;
    case 'starts_with':
      return hayLower.startsWith(needleLower);
    case 'not_contains':
      return !hayLower.includes(needleLower);
  }
}

export function evaluateRulesForItem(
  item: BatchImageItem,
  rules: RenameRule[],
  matchMode: RuleMatchMode,
  fallbackText: string,
  separator: SeparatorChar,
): string {
  const matchedTexts: string[] = [];
  for (const rule of rules) {
    if (!rule.outputText.trim()) continue;
    if (doesRuleMatch(item, rule)) {
      matchedTexts.push(rule.outputText.trim());
      if (matchMode === 'first') break;
    }
  }
  if (matchedTexts.length === 0) {
    return fallbackText.trim();
  }
  return matchedTexts.join(separator || '_');
}

export function sortBatchItems(items: BatchImageItem[], order: SortOrder): BatchImageItem[] {
  const copy = [...items];
  copy.sort((a, b) => {
    const ta = a.meta.dateTaken?.getTime() ?? a.lastModified ?? 0;
    const tb = b.meta.dateTaken?.getTime() ?? b.lastModified ?? 0;
    switch (order) {
      case 'date_asc':
        return ta - tb || a.originalName.localeCompare(b.originalName, 'de');
      case 'date_desc':
        return tb - ta || a.originalName.localeCompare(b.originalName, 'de');
      case 'name_asc':
        return a.originalName.localeCompare(b.originalName, 'de');
      case 'name_desc':
        return b.originalName.localeCompare(a.originalName, 'de');
      case 'city_asc': {
        const ca = effectiveCity(a) || 'zzz';
        const cb = effectiveCity(b) || 'zzz';
        return ca.localeCompare(cb, 'de') || ta - tb;
      }
    }
  });
  return copy;
}

export function buildRenamePlan(
  items: BatchImageItem[],
  schema: RenameSchemaConfig,
): PlannedRenameEntry[] {
  const sorted = sortBatchItems(items, schema.sortOrder);
  const usedTargets = new Set<string>();
  let counter = schema.counterStart;

  return sorted.map((item) => {
    const { stem: origStem, ext: rawExt } = splitNameAndExt(item.originalName);
    const ext = schema.lowercaseExtension ? rawExt.toLowerCase() : rawExt;
    const d = item.meta.dateTaken ?? new Date(item.lastModified);
    const yyyy = String(d.getFullYear());
    const mm = pad2(d.getMonth() + 1);
    const dd = pad2(d.getDate());
    const hh = pad2(d.getHours());
    const mi = pad2(d.getMinutes());
    const ss = pad2(d.getSeconds());

    const parts: string[] = [];
    const warnings: string[] = [];

    const currentCounter = item.selected ? counter : schema.counterStart;
    if (item.selected) counter += 1;

    for (const tok of schema.tokens) {
      let val = '';
      switch (tok.kind) {
        case 'date_iso':
          val = `${yyyy}-${mm}-${dd}`;
          break;
        case 'date_compact':
          val = `${yyyy}${mm}${dd}`;
          break;
        case 'date_de':
          val = `${dd}.${mm}.${yyyy}`;
          break;
        case 'year':
          val = yyyy;
          break;
        case 'month':
          val = mm;
          break;
        case 'time_hms':
          val = `${hh}-${mi}-${ss}`;
          break;
        case 'time_hm':
          val = `${hh}-${mi}`;
          break;
        case 'city':
          val = effectiveCity(item);
          if (!val) warnings.push('Kein Ort');
          break;
        case 'region':
          val = item.geo?.region || '';
          if (!val) warnings.push('Keine Region');
          break;
        case 'country':
          val = item.geo?.country || '';
          if (!val) warnings.push('Kein Land');
          break;
        case 'country_code':
          val = item.geo?.countryCode || '';
          if (!val) warnings.push('Kein Ländercode');
          break;
        case 'camera':
          val = item.meta.camera || '';
          if (!val) warnings.push('Keine Kamera');
          break;
        case 'original':
          val = origStem;
          break;
        case 'counter':
          val = String(currentCounter).padStart(schema.counterDigits, '0');
          break;
        case 'rule_text':
          val = evaluateRulesForItem(
            item,
            schema.rules,
            schema.ruleMatchMode,
            schema.ruleFallbackText,
            schema.separator,
          );
          break;
        case 'text':
          val = tok.value || '';
          break;
      }

      const cleaned = sanitizeSegment(val, schema);
      if (cleaned) parts.push(cleaned);
    }

    let baseStem = parts.join(schema.separator).trim();
    if (!baseStem) {
      baseStem = sanitizeSegment(origStem, schema) || `Bild_${String(currentCounter).padStart(schema.counterDigits, '0')}`;
    }

    // Optionaler Unterordner
    let subfolder = '';
    if (schema.subfolderMode === 'year') {
      subfolder = yyyy;
    } else if (schema.subfolderMode === 'year_month') {
      subfolder = `${yyyy}/${yyyy}-${mm}`;
    } else if (schema.subfolderMode === 'city') {
      const cityDir = sanitizeSegment(effectiveCity(item) || 'Ohne_Ort', schema);
      subfolder = cityDir || 'Ohne_Ort';
    }

    // Kollisionserkennung innerhalb des Stapels (case-insensitive für macOS/Windows)
    let candidateName = `${baseStem}${ext}`;
    let relPath = subfolder ? `${subfolder}/${candidateName}` : candidateName;
    if (item.selected) {
      let dedupe = 2;
      while (usedTargets.has(relPath.toLowerCase())) {
        candidateName = `${baseStem}_${dedupe}${ext}`;
        relPath = subfolder ? `${subfolder}/${candidateName}` : candidateName;
        dedupe += 1;
      }
      if (dedupe > 2) {
        warnings.push('Nummer angehängt');
      }
      usedTargets.add(relPath.toLowerCase());
    }

    return {
      item,
      targetRelativePath: relPath,
      newFileName: candidateName,
      subfolder,
      warning: warnings.length > 0 ? warnings.join(' · ') : undefined,
      changed: candidateName !== item.originalName || Boolean(subfolder),
    };
  });
}

/* ------------------------------------------------------------------ */
/* Minimaler Store-ZIP-Builder (Zero Dependencies, blitzschnell)       */
/* ------------------------------------------------------------------ */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function createStoreZipBlob(files: { path: string; data: Uint8Array }[]): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const file of files) {
    const nameBytes = encoder.encode(file.path.replace(/^\/+/, ''));
    const data = file.data;
    const crc = crc32(data);
    const size = data.length;

    // Local File Header (30 bytes + name)
    const lh = new ArrayBuffer(30 + nameBytes.length);
    const lv = new DataView(lh);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);      // version needed
    lv.setUint16(6, 0x0800, true);  // UTF-8 flag
    lv.setUint16(8, 0, true);       // method: STORE
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    new Uint8Array(lh, 30).set(nameBytes);

    localParts.push(new Uint8Array(lh), data);

    // Central Directory Header (46 bytes + name)
    const ch = new ArrayBuffer(46 + nameBytes.length);
    const cv = new DataView(ch);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    new Uint8Array(ch, 46).set(nameBytes);

    centralParts.push(new Uint8Array(ch));
    offset += 30 + nameBytes.length + size;
  }

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const eocd = new ArrayBuffer(22);
  const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const parts: BlobPart[] = [
    ...(localParts as unknown as BlobPart[]),
    ...(centralParts as unknown as BlobPart[]),
    new Uint8Array(eocd),
  ];
  return new Blob(parts, {
    type: 'application/zip',
  });
}
