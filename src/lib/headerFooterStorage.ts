import { HeaderFooterConfig, HeaderFooterPageNumFormat, HeaderFooterPageRange } from '../types/pdf';

const TEMPLATES_STORAGE_KEY = 'pdf_tool_header_footer_templates';
const LOGOS_STORAGE_KEY = 'pdf_tool_saved_logos';

export interface SavedLogoItem {
  id: string;
  name: string;
  dataUrl: string;
  createdAt: number;
}

export interface HeaderFooterTemplate {
  id: string;
  name: string;
  config: HeaderFooterConfig;
  isBuiltIn?: boolean;
  updatedAt: number;
}

export const BUILT_IN_HEADER_FOOTER_TEMPLATES: HeaderFooterTemplate[] = [
  {
    id: 'builtin_business',
    name: 'Business Briefkopf',
    isBuiltIn: true,
    updatedAt: 0,
    config: {
      enableHeader: true,
      enableFooter: true,
      headerLeft: 'Musterfirma GmbH',
      headerSubtitle: 'Beratung · Entwicklung · Service',
      headerCenter: '',
      headerRight: 'Stand: {datum}',
      logoDataUrl: '',
      logoPosition: 'left',
      logoHeightPx: 26,
      logoRounded: false,
      footerLeft: 'Musterfirma GmbH · Musterstraße 1 · 80331 München',
      footerCenter: 'www.musterfirma.de',
      footerRight: '',
      showFooterLogo: false,
      pageNumFormat: 'page_x_of_y',
      pageNumPosition: 'right',
      style: 'business',
      theme: 'light',
      accentColor: '#0071E3',
      dividerStyle: 'accent',
      fontSize: 9,
      pageRange: 'all',
      customPageRange: '',
    },
  },
  {
    id: 'builtin_editorial_dark',
    name: 'Editorial Guide (Dunkel)',
    isBuiltIn: true,
    updatedAt: 0,
    config: {
      enableHeader: true,
      enableFooter: true,
      headerLeft: 'PRAXIS-GUIDE · EINFÜHRUNG',
      headerSubtitle: '',
      headerCenter: '',
      headerRight: '{titel}',
      logoDataUrl: '',
      logoPosition: 'none',
      logoHeightPx: 22,
      logoRounded: false,
      footerLeft: 'Praxis-Guide',
      footerCenter: '',
      footerRight: 'pberthold.com',
      showFooterLogo: true,
      pageNumFormat: 'two_digit',
      pageNumPosition: 'right',
      style: 'editorial',
      theme: 'dark',
      accentColor: '#F59E0B',
      dividerStyle: 'thin',
      fontSize: 8.5,
      pageRange: 'all',
      customPageRange: '',
    },
  },
  {
    id: 'builtin_minimal',
    name: 'Minimalistisch',
    isBuiltIn: true,
    updatedAt: 0,
    config: {
      enableHeader: true,
      enableFooter: true,
      headerLeft: '{titel}',
      headerSubtitle: '',
      headerCenter: '',
      headerRight: '{datum}',
      logoDataUrl: '',
      logoPosition: 'left',
      logoHeightPx: 20,
      logoRounded: false,
      footerLeft: 'Vertraulich',
      footerCenter: '',
      footerRight: '',
      showFooterLogo: false,
      pageNumFormat: 'x_slash_y',
      pageNumPosition: 'right',
      style: 'minimal',
      theme: 'light',
      accentColor: '#475569',
      dividerStyle: 'thin',
      fontSize: 8.5,
      pageRange: 'skip-first',
      customPageRange: '',
    },
  },
  {
    id: 'builtin_banner',
    name: 'Modernes Banner',
    isBuiltIn: true,
    updatedAt: 0,
    config: {
      enableHeader: true,
      enableFooter: true,
      headerLeft: '{titel}',
      headerSubtitle: 'Schritt-für-Schritt-Dokumentation',
      headerCenter: '',
      headerRight: '{datum}',
      logoDataUrl: '',
      logoPosition: 'left',
      logoHeightPx: 26,
      logoRounded: true,
      footerLeft: 'Erstellt mit Toolbox',
      footerCenter: '',
      footerRight: '',
      showFooterLogo: false,
      pageNumFormat: 'page_x_of_y',
      pageNumPosition: 'right',
      style: 'banner',
      theme: 'light',
      accentColor: '#0F172A',
      dividerStyle: 'thin',
      fontSize: 9,
      pageRange: 'all',
      customPageRange: '',
    },
  },
];

export function loadUserHeaderFooterTemplates(): HeaderFooterTemplate[] {
  try {
    const raw = localStorage.getItem(TEMPLATES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((t) => t && typeof t.id === 'string' && typeof t.name === 'string' && t.config);
  } catch {
    return [];
  }
}

export function loadAllHeaderFooterTemplates(): HeaderFooterTemplate[] {
  return [...loadUserHeaderFooterTemplates(), ...BUILT_IN_HEADER_FOOTER_TEMPLATES];
}

export function saveUserHeaderFooterTemplate(template: HeaderFooterTemplate): HeaderFooterTemplate[] {
  const existing = loadUserHeaderFooterTemplates();
  const clean: HeaderFooterTemplate = {
    ...template,
    isBuiltIn: false,
    updatedAt: Date.now(),
  };
  const idx = existing.findIndex((t) => t.id === clean.id);
  const next = idx >= 0 ? existing.map((t, i) => (i === idx ? clean : t)) : [clean, ...existing];
  try {
    localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    console.warn('Vorlage konnte nicht gespeichert werden (Speicher voll?):', err);
  }
  return next;
}

export function deleteUserHeaderFooterTemplate(id: string): HeaderFooterTemplate[] {
  const next = loadUserHeaderFooterTemplates().filter((t) => t.id !== id);
  try {
    localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function exportTemplatesJson(templates: HeaderFooterTemplate[], logos: SavedLogoItem[]): string {
  return JSON.stringify(
    {
      format: 'toolbox-header-footer-templates',
      version: 1,
      exportedAt: new Date().toISOString(),
      templates: templates.filter((t) => !t.isBuiltIn),
      logos,
    },
    null,
    2
  );
}

export function importTemplatesJson(jsonText: string): { addedTemplates: number; addedLogos: number } {
  const parsed = JSON.parse(jsonText);
  let addedTemplates = 0;
  let addedLogos = 0;

  if (Array.isArray(parsed?.templates)) {
    const existing = loadUserHeaderFooterTemplates();
    const existingIds = new Set(existing.map((t) => t.id));
    const toAdd: HeaderFooterTemplate[] = [];
    for (const item of parsed.templates) {
      if (!item || typeof item.name !== 'string' || !item.config) continue;
      const id = existingIds.has(item.id)
        ? `hft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
        : String(item.id || `hft_${Date.now()}`);
      toAdd.push({
        id,
        name: item.name,
        config: item.config,
        isBuiltIn: false,
        updatedAt: Date.now(),
      });
      addedTemplates++;
    }
    if (toAdd.length > 0) {
      localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify([...toAdd, ...existing]));
    }
  }

  if (Array.isArray(parsed?.logos)) {
    const existingLogos = loadSavedLogos();
    const existingUrls = new Set(existingLogos.map((l) => l.dataUrl));
    const newLogos: SavedLogoItem[] = [];
    for (const item of parsed.logos) {
      if (!item || typeof item.dataUrl !== 'string' || existingUrls.has(item.dataUrl)) continue;
      newLogos.push({
        id: `logo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: String(item.name || 'Logo'),
        dataUrl: item.dataUrl,
        createdAt: Date.now(),
      });
      addedLogos++;
    }
    if (newLogos.length > 0) {
      localStorage.setItem(LOGOS_STORAGE_KEY, JSON.stringify([...newLogos, ...existingLogos]));
    }
  }

  return { addedTemplates, addedLogos };
}

export function loadSavedLogos(): SavedLogoItem[] {
  try {
    const raw = localStorage.getItem(LOGOS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((l) => l && typeof l.id === 'string' && typeof l.dataUrl === 'string');
  } catch {
    return [];
  }
}

export function saveLogoToLibrary(name: string, dataUrl: string): SavedLogoItem[] {
  const existing = loadSavedLogos();
  const duplicate = existing.find((l) => l.dataUrl === dataUrl);
  if (duplicate) return existing;
  const item: SavedLogoItem = {
    id: `logo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: name.replace(/\.[^.]+$/, '').slice(0, 32) || 'Logo',
    dataUrl,
    createdAt: Date.now(),
  };
  const next = [item, ...existing].slice(0, 20);
  try {
    localStorage.setItem(LOGOS_STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    console.warn('Logo konnte nicht in Bibliothek gespeichert werden:', err);
  }
  return next;
}

export function deleteLogoFromLibrary(id: string): SavedLogoItem[] {
  const next = loadSavedLogos().filter((l) => l.id !== id);
  try {
    localStorage.setItem(LOGOS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

/**
 * Verkleinert hochgeladene Logos sauber auf max. 480 px Breite/Höhe (PNG mit Transparenz),
 * damit sie sowohl gestochen scharf im PDF sind als auch problemlos in localStorage passen.
 */
export async function optimizeLogoFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden.'));
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Bildformat wird nicht unterstützt.'));
      img.onload = () => {
        const maxDim = 480;
        let w = img.naturalWidth || img.width || 200;
        let h = img.naturalHeight || img.height || 80;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function formatHeaderFooterPageNum(
  format: HeaderFooterPageNumFormat,
  pageNumber: number,
  totalPages: number
): string {
  switch (format) {
    case 'page_x_of_y':
      return `Seite ${pageNumber} von ${totalPages}`;
    case 'x_slash_y':
      return `${pageNumber} / ${totalPages}`;
    case 'two_digit':
      return String(pageNumber).padStart(2, '0');
    case 'only_x':
      return String(pageNumber);
    case 'none':
    default:
      return '';
  }
}

export function resolveHeaderFooterPlaceholders(
  text: string | undefined,
  pageNumber: number,
  totalPages: number,
  documentTitle?: string
): string {
  if (!text) return '';
  const today = new Date().toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const cleanTitle = (documentTitle || 'Dokument').replace(/\.pdf$/i, '');
  return text
    .replace(/\{seite\}/gi, String(pageNumber))
    .replace(/\{gesamt\}/gi, String(totalPages))
    .replace(/\{datum\}/gi, today)
    .replace(/\{titel\}/gi, cleanTitle);
}

export function resolveTargetPages(
  pageRange: HeaderFooterPageRange,
  currentPage: number,
  numPages: number,
  customRange?: string
): number[] {
  const safeTotal = Math.max(1, numPages);
  if (pageRange === 'current') {
    return [Math.min(Math.max(1, currentPage), safeTotal)];
  }
  if (pageRange === 'skip-first') {
    const pages: number[] = [];
    for (let p = 2; p <= safeTotal; p++) pages.push(p);
    return pages.length > 0 ? pages : [1];
  }
  if (pageRange === 'custom' && customRange && customRange.trim()) {
    const result = new Set<number>();
    const parts = customRange.split(/[,;]+/);
    for (const part of parts) {
      const trimmed = part.trim();
      const rangeMatch = trimmed.match(/^(\d+)\s*-\s*(\d+)$/);
      if (rangeMatch) {
        const start = Math.max(1, parseInt(rangeMatch[1], 10));
        const end = Math.min(safeTotal, parseInt(rangeMatch[2], 10));
        for (let p = start; p <= end; p++) result.add(p);
      } else if (/^\d+$/.test(trimmed)) {
        const p = parseInt(trimmed, 10);
        if (p >= 1 && p <= safeTotal) result.add(p);
      }
    }
    const sorted = Array.from(result).sort((a, b) => a - b);
    if (sorted.length > 0) return sorted;
  }
  const all: number[] = [];
  for (let p = 1; p <= safeTotal; p++) all.push(p);
  return all;
}
