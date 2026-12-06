import type { TextAnnotation } from '../types/pdf';
import type { Motif, PageDesign } from './pageDesign';

export type CardLayoutId =
  | 'none'
  | 'fold-a5-portrait'
  | 'fold-a5-landscape'
  | 'fold-a6-cross'
  | 'fold-din-lang'
  | 'fold-trifold'
  | 'grid-2x-a5-landscape'
  | 'grid-2x-a5-portrait'
  | 'grid-4x-a6'
  | 'grid-3x-voucher'
  | 'grid-4x-tent'
  | 'grid-10x-business'
  | 'grid-8x-tags';

export type CardGuidesPrintMode = 'screen-only' | 'edge-marks' | 'full-lines';
export type CardFrameStyle = 'none' | 'thin' | 'double' | 'rounded' | 'dashed';

export interface CardZone {
  x: number; // normalized 0..1
  y: number;
  w: number;
  h: number;
  label?: string;
  upsideDown?: boolean;
  punchHole?: boolean; // z. B. Geschenkanhänger
}

export interface GuideLine {
  kind: 'fold' | 'cut';
  orientation: 'v' | 'h';
  pos: number; // normalized 0..1
  from?: number; // normalized 0..1 (default 0)
  to?: number; // normalized 0..1 (default 1)
}

export interface CardLayoutDefinition {
  id: CardLayoutId;
  category: 'fold' | 'grid';
  name: string;
  shortDesc: string;
  orientation: 'portrait' | 'landscape';
  recommendedPages: number;
  defaultGuidesPrint: CardGuidesPrintMode;
  lines: GuideLine[];
  zones: CardZone[];
}

// Exakte A4-Verhältnisse für 10x Visitenkarten (85x55 mm auf 210x297 mm)
// 2 Spalten: 2*85 = 170 mm -> je 20 mm Rand links/rechts -> x: 20/210, 105/210, 190/210
// 5 Reihen: 5*55 = 275 mm -> je 11 mm Rand oben/unten -> y: 11/297, 66/297, ..., 286/297
const BC_X = [20 / 210, 105 / 210, 190 / 210];
const BC_Y = [11 / 297, 66 / 297, 121 / 297, 176 / 297, 231 / 297, 286 / 297];

const businessCardLines: GuideLine[] = [
  ...BC_X.map((pos): GuideLine => ({ kind: 'cut', orientation: 'v', pos, from: BC_Y[0], to: BC_Y[5] })),
  ...BC_Y.map((pos): GuideLine => ({ kind: 'cut', orientation: 'h', pos, from: BC_X[0], to: BC_X[2] })),
];

const businessCardZones: CardZone[] = [];
for (let r = 0; r < 5; r++) {
  for (let c = 0; c < 2; c++) {
    businessCardZones.push({
      x: BC_X[c],
      y: BC_Y[r],
      w: BC_X[c + 1] - BC_X[c],
      h: BC_Y[r + 1] - BC_Y[r],
      label: `Karte ${r * 2 + c + 1}`,
    });
  }
}

const tagZones: CardZone[] = [];
for (let r = 0; r < 4; r++) {
  for (let c = 0; c < 2; c++) {
    tagZones.push({
      x: c * 0.5,
      y: r * 0.25,
      w: 0.5,
      h: 0.25,
      label: `Anhänger ${r * 2 + c + 1}`,
      punchHole: true,
    });
  }
}

export const CARD_LAYOUTS: CardLayoutDefinition[] = [
  // --- Gruppe A: Falt- & Grußkarten ---
  {
    id: 'fold-a5-portrait',
    category: 'fold',
    name: 'A5-Klappkarte (hoch)',
    shortDesc: 'A4 quer, 1× mittig gefaltet',
    orientation: 'landscape',
    recommendedPages: 2,
    defaultGuidesPrint: 'edge-marks',
    lines: [{ kind: 'fold', orientation: 'v', pos: 0.5 }],
    zones: [
      { x: 0, y: 0, w: 0.5, h: 1, label: 'Rückseite' },
      { x: 0.5, y: 0, w: 0.5, h: 1, label: 'Titelseite' },
    ],
  },
  {
    id: 'fold-a5-landscape',
    category: 'fold',
    name: 'A5-Klappkarte (quer)',
    shortDesc: 'A4 hoch, 1× waagerecht gefaltet',
    orientation: 'portrait',
    recommendedPages: 2,
    defaultGuidesPrint: 'edge-marks',
    lines: [{ kind: 'fold', orientation: 'h', pos: 0.5 }],
    zones: [
      { x: 0, y: 0, w: 1, h: 0.5, label: 'Rückseite', upsideDown: true },
      { x: 0, y: 0.5, w: 1, h: 0.5, label: 'Titelseite' },
    ],
  },
  {
    id: 'fold-a6-cross',
    category: 'fold',
    name: 'A6-Kreuzfalz (1 Blatt)',
    shortDesc: 'A4 hoch, 2× gefaltet – kein Duplexdruck nötig',
    orientation: 'portrait',
    recommendedPages: 1,
    defaultGuidesPrint: 'screen-only',
    lines: [
      { kind: 'fold', orientation: 'v', pos: 0.5 },
      { kind: 'fold', orientation: 'h', pos: 0.5 },
    ],
    zones: [
      { x: 0, y: 0, w: 0.5, h: 0.5, label: 'Innen links', upsideDown: true },
      { x: 0.5, y: 0, w: 0.5, h: 0.5, label: 'Innen rechts', upsideDown: true },
      { x: 0, y: 0.5, w: 0.5, h: 0.5, label: 'Rückseite' },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.5, label: 'Titelseite' },
    ],
  },
  {
    id: 'fold-din-lang',
    category: 'fold',
    name: 'DIN-Lang-Klappkarte',
    shortDesc: '210 × 105 mm (1× schneiden, 1× falten)',
    orientation: 'portrait',
    recommendedPages: 2,
    defaultGuidesPrint: 'edge-marks',
    lines: [
      { kind: 'fold', orientation: 'h', pos: 105 / 297 },
      { kind: 'cut', orientation: 'h', pos: 210 / 297 },
    ],
    zones: [
      { x: 0, y: 0, w: 1, h: 105 / 297, label: 'Rückseite', upsideDown: true },
      { x: 0, y: 105 / 297, w: 1, h: 105 / 297, label: 'Titelseite (DIN Lang)' },
      { x: 0, y: 210 / 297, w: 1, h: 87 / 297, label: 'Abschnitt (abtrennen)' },
    ],
  },
  {
    id: 'fold-trifold',
    category: 'fold',
    name: 'Wickelfalz / Flyer (3-teilig)',
    shortDesc: 'A4 quer, 2× gefaltet (Menü & Programm)',
    orientation: 'landscape',
    recommendedPages: 2,
    defaultGuidesPrint: 'edge-marks',
    lines: [
      { kind: 'fold', orientation: 'v', pos: 1 / 3 },
      { kind: 'fold', orientation: 'v', pos: 2 / 3 },
    ],
    zones: [
      { x: 0, y: 0, w: 1 / 3, h: 1, label: 'Einklappseite' },
      { x: 1 / 3, y: 0, w: 1 / 3, h: 1, label: 'Rückseite' },
      { x: 2 / 3, y: 0, w: 1 / 3, h: 1, label: 'Titelseite' },
    ],
  },

  // --- Gruppe B: Einfache A4-Mehrfachnutzen ---
  {
    id: 'grid-2x-a5-landscape',
    category: 'grid',
    name: '2× DIN A5 quer auf A4',
    shortDesc: '2 Karten à 210 × 148 mm mit Schneidelinie',
    orientation: 'portrait',
    recommendedPages: 1,
    defaultGuidesPrint: 'full-lines',
    lines: [{ kind: 'cut', orientation: 'h', pos: 0.5 }],
    zones: [
      { x: 0, y: 0, w: 1, h: 0.5, label: 'Karte 1 (DIN A5 quer)' },
      { x: 0, y: 0.5, w: 1, h: 0.5, label: 'Karte 2 (DIN A5 quer)' },
    ],
  },
  {
    id: 'grid-2x-a5-portrait',
    category: 'grid',
    name: '2× DIN A5 hoch auf A4',
    shortDesc: 'A4 quer, 2 Karten nebeneinander (148 × 210 mm)',
    orientation: 'landscape',
    recommendedPages: 1,
    defaultGuidesPrint: 'full-lines',
    lines: [{ kind: 'cut', orientation: 'v', pos: 0.5 }],
    zones: [
      { x: 0, y: 0, w: 0.5, h: 1, label: 'Karte 1 (DIN A5 hoch)' },
      { x: 0.5, y: 0, w: 0.5, h: 1, label: 'Karte 2 (DIN A5 hoch)' },
    ],
  },
  {
    id: 'grid-4x-a6',
    category: 'grid',
    name: '4× DIN A6 Postkarten',
    shortDesc: '2×2 Raster auf A4 (105 × 148 mm)',
    orientation: 'portrait',
    recommendedPages: 1,
    defaultGuidesPrint: 'full-lines',
    lines: [
      { kind: 'cut', orientation: 'v', pos: 0.5 },
      { kind: 'cut', orientation: 'h', pos: 0.5 },
    ],
    zones: [
      { x: 0, y: 0, w: 0.5, h: 0.5, label: 'Karte 1 (A6)' },
      { x: 0.5, y: 0, w: 0.5, h: 0.5, label: 'Karte 2 (A6)' },
      { x: 0, y: 0.5, w: 0.5, h: 0.5, label: 'Karte 3 (A6)' },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.5, label: 'Karte 4 (A6)' },
    ],
  },
  {
    id: 'grid-3x-voucher',
    category: 'grid',
    name: '3× Gutschein / DIN Lang',
    shortDesc: '3 Streifen à 210 × 99 mm auf A4',
    orientation: 'portrait',
    recommendedPages: 1,
    defaultGuidesPrint: 'full-lines',
    lines: [
      { kind: 'cut', orientation: 'h', pos: 1 / 3 },
      { kind: 'cut', orientation: 'h', pos: 2 / 3 },
    ],
    zones: [
      { x: 0, y: 0, w: 1, h: 1 / 3, label: 'Gutschein 1' },
      { x: 0, y: 1 / 3, w: 1, h: 1 / 3, label: 'Gutschein 2' },
      { x: 0, y: 2 / 3, w: 1, h: 1 / 3, label: 'Gutschein 3' },
    ],
  },
  {
    id: 'grid-4x-tent',
    category: 'grid',
    name: '4× Tisch- / Platzkarten',
    shortDesc: '4 Zeltkarten mit Schneide- & Falzlinie',
    orientation: 'portrait',
    recommendedPages: 1,
    defaultGuidesPrint: 'full-lines',
    lines: [
      { kind: 'cut', orientation: 'v', pos: 0.5 },
      { kind: 'cut', orientation: 'h', pos: 0.5 },
      { kind: 'fold', orientation: 'h', pos: 0.25 },
      { kind: 'fold', orientation: 'h', pos: 0.75 },
    ],
    zones: [
      { x: 0, y: 0, w: 0.5, h: 0.25, label: 'Rückseite 1', upsideDown: true },
      { x: 0, y: 0.25, w: 0.5, h: 0.25, label: 'Tischkarte 1' },
      { x: 0.5, y: 0, w: 0.5, h: 0.25, label: 'Rückseite 2', upsideDown: true },
      { x: 0.5, y: 0.25, w: 0.5, h: 0.25, label: 'Tischkarte 2' },
      { x: 0, y: 0.5, w: 0.5, h: 0.25, label: 'Rückseite 3', upsideDown: true },
      { x: 0, y: 0.75, w: 0.5, h: 0.25, label: 'Tischkarte 3' },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.25, label: 'Rückseite 4', upsideDown: true },
      { x: 0.5, y: 0.75, w: 0.5, h: 0.25, label: 'Tischkarte 4' },
    ],
  },
  {
    id: 'grid-10x-business',
    category: 'grid',
    name: '10× Visitenkarten (85×55 mm)',
    shortDesc: 'Standardmaß, 2×5 zentriert auf A4',
    orientation: 'portrait',
    recommendedPages: 1,
    defaultGuidesPrint: 'edge-marks',
    lines: businessCardLines,
    zones: businessCardZones,
  },
  {
    id: 'grid-8x-tags',
    category: 'grid',
    name: '8× Geschenkanhänger',
    shortDesc: '2×4 Anhänger mit Lochmarkierung',
    orientation: 'portrait',
    recommendedPages: 1,
    defaultGuidesPrint: 'full-lines',
    lines: [
      { kind: 'cut', orientation: 'v', pos: 0.5 },
      { kind: 'cut', orientation: 'h', pos: 0.25 },
      { kind: 'cut', orientation: 'h', pos: 0.5 },
      { kind: 'cut', orientation: 'h', pos: 0.75 },
    ],
    zones: tagZones,
  },
];

export const CARD_LAYOUT_MAP = new Map<CardLayoutId, CardLayoutDefinition>(
  CARD_LAYOUTS.map((l) => [l.id, l])
);

/**
 * Zeichnet Falt-/Schneidelinien, Rahmen pro Karte und (nur am Bildschirm) dezente Zonen-Hinweise.
 */
export function drawCardLayoutOverlay(
  ctx: CanvasRenderingContext2D,
  design: PageDesign,
  w: number,
  h: number,
  options?: { forExport?: boolean }
) {
  const layoutId = design.cardLayout;
  if (!layoutId || layoutId === 'none') return;
  const layout = CARD_LAYOUT_MAP.get(layoutId);
  if (!layout) return;

  const forExport = Boolean(options?.forExport);
  const printMode: CardGuidesPrintMode = design.cardGuidesPrint ?? layout.defaultGuidesPrint;
  const frameStyle: CardFrameStyle = design.cardFrame ?? 'none';
  const frameColor = design.cardFrameColor ?? '#B8934A';
  const minDim = Math.min(w, h);
  const scaleUnit = minDim / 600;

  ctx.save();

  // 1. Optionaler dekorativer Rahmen innerhalb jeder Karten-Zone (wird immer mitgedruckt!)
  if (frameStyle !== 'none') {
    ctx.strokeStyle = frameColor;
    for (const zone of layout.zones) {
      if (zone.label?.includes('Abschnitt')) continue;
      const pad = Math.min(zone.w * w, zone.h * h) * 0.065;
      const rx = zone.x * w + pad;
      const ry = zone.y * h + pad;
      const rw = zone.w * w - pad * 2;
      const rh = zone.h * h - pad * 2;
      if (rw <= 8 || rh <= 8) continue;

      ctx.save();
      ctx.lineWidth = Math.max(1, 1.5 * scaleUnit);
      if (frameStyle === 'dashed') {
        ctx.setLineDash([6 * scaleUnit, 4 * scaleUnit]);
      }
      if (frameStyle === 'rounded') {
        const r = Math.min(14 * scaleUnit, rw * 0.12, rh * 0.12);
        ctx.beginPath();
        ctx.roundRect(rx, ry, rw, rh, r);
        ctx.stroke();
      } else {
        ctx.strokeRect(rx, ry, rw, rh);
        if (frameStyle === 'double') {
          const inset = Math.max(3, 4.5 * scaleUnit);
          ctx.lineWidth = Math.max(0.75, 0.9 * scaleUnit);
          ctx.strokeRect(rx + inset, ry + inset, rw - inset * 2, rh - inset * 2);
        }
      }
      ctx.restore();
    }
  }

  // 2. Loch-Markierungen für Geschenkanhänger (dezent, auch beim Export sichtbar)
  for (const zone of layout.zones) {
    if (!zone.punchHole) continue;
    const cx = (zone.x + zone.w / 2) * w;
    const cy = (zone.y + zone.h * 0.14) * h;
    const radius = Math.max(3, 5 * scaleUnit);
    ctx.save();
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.55)';
    ctx.lineWidth = Math.max(1, 1.2 * scaleUnit);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Falt- und Schneidelinien
  const shouldDrawFullLines = !forExport || printMode === 'full-lines';
  const shouldDrawEdgeMarks = forExport && printMode === 'edge-marks';

  if (shouldDrawFullLines) {
    for (const line of layout.lines) {
      const from = line.from ?? 0;
      const to = line.to ?? 1;
      ctx.save();
      ctx.lineWidth = Math.max(1, (forExport ? 0.9 : 1.3) * scaleUnit);
      if (line.kind === 'fold') {
        ctx.strokeStyle = forExport ? 'rgba(100, 116, 139, 0.45)' : 'rgba(124, 58, 237, 0.62)';
        ctx.setLineDash([8 * scaleUnit, 5 * scaleUnit]);
      } else {
        ctx.strokeStyle = forExport ? 'rgba(71, 85, 105, 0.55)' : 'rgba(225, 29, 72, 0.62)';
        ctx.setLineDash([4 * scaleUnit, 4 * scaleUnit]);
      }
      ctx.beginPath();
      if (line.orientation === 'v') {
        const x = Math.round(line.pos * w) + 0.5;
        ctx.moveTo(x, from * h);
        ctx.lineTo(x, to * h);
      } else {
        const y = Math.round(line.pos * h) + 0.5;
        ctx.moveTo(from * w, y);
        ctx.lineTo(to * w, y);
      }
      ctx.stroke();
      ctx.restore();
    }
  } else if (shouldDrawEdgeMarks) {
    const markLen = Math.max(8, 16 * scaleUnit);
    for (const line of layout.lines) {
      const from = line.from ?? 0;
      const to = line.to ?? 1;
      ctx.save();
      ctx.lineWidth = Math.max(0.8, 1 * scaleUnit);
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.65)';
      if (line.kind === 'fold') {
        ctx.setLineDash([3 * scaleUnit, 2.5 * scaleUnit]);
      }
      ctx.beginPath();
      if (line.orientation === 'v') {
        const x = Math.round(line.pos * w) + 0.5;
        const yStart = from * h;
        const yEnd = to * h;
        ctx.moveTo(x, Math.max(0, yStart - (from > 0 ? markLen : 0)));
        ctx.lineTo(x, yStart + markLen);
        ctx.moveTo(x, yEnd - markLen);
        ctx.lineTo(x, Math.min(h, yEnd + (to < 1 ? markLen : 0)));
      } else {
        const y = Math.round(line.pos * h) + 0.5;
        const xStart = from * w;
        const xEnd = to * w;
        ctx.moveTo(Math.max(0, xStart - (from > 0 ? markLen : 0)), y);
        ctx.lineTo(xStart + markLen, y);
        ctx.moveTo(xEnd - markLen, y);
        ctx.lineTo(Math.min(w, xEnd + (to < 1 ? markLen : 0)), y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  // 4. Bildschirm-Hinweise (Zonen-Beschriftungen & Linien-Legende – NIE im PDF-Export!)
  if (!forExport) {
    const fontSize = Math.max(9, Math.round(10.5 * scaleUnit));
    ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.textBaseline = 'top';

    for (const zone of layout.zones) {
      if (!zone.label) continue;
      const text = zone.upsideDown ? `${zone.label} (↑ Kopfstand)` : zone.label;
      const tx = zone.x * w + 8 * scaleUnit;
      const ty = zone.y * h + 7 * scaleUnit;
      const metrics = ctx.measureText(text);
      const pillW = metrics.width + 10 * scaleUnit;
      const pillH = fontSize + 6 * scaleUnit;

      ctx.save();
      ctx.fillStyle = zone.label.includes('Abschnitt')
        ? 'rgba(225, 29, 72, 0.12)'
        : 'rgba(15, 23, 42, 0.08)';
      ctx.beginPath();
      ctx.roundRect(tx, ty, pillW, pillH, 4 * scaleUnit);
      ctx.fill();
      ctx.fillStyle = zone.label.includes('Abschnitt')
        ? 'rgba(190, 18, 60, 0.85)'
        : 'rgba(51, 65, 85, 0.72)';
      ctx.fillText(text, tx + 5 * scaleUnit, ty + 3 * scaleUnit);
      ctx.restore();
    }
  }

  ctx.restore();
}

// --- Fertige Anlass-Designvorlagen ---

export interface StarterTextBlock {
  pageNumber: number;
  x: number;
  y: number;
  width: number;
  text: string;
  fontSize: number;
  color: string;
  fontFamily: TextAnnotation['fontFamily'];
  isBold?: boolean;
  isItalic?: boolean;
  textAlign?: 'left' | 'center' | 'right';
}

export interface DesignTemplatePreset {
  id: string;
  name: string;
  occasion: string;
  subtitle: string;
  previewGradient: string;
  badge: string;
  orientation: 'portrait' | 'landscape';
  pageCount: number;
  pages: Record<number, PageDesign>;
  texts: StarterTextBlock[];
}

function makeDesign(partial: Partial<PageDesign>): PageDesign {
  return {
    start: '#FFFFFF',
    end: '#FFFFFF',
    gradient: false,
    opacity: 100,
    intensity: 100,
    motifs: [],
    locked: false,
    ...partial,
  };
}

export const DESIGN_TEMPLATE_PRESETS: DesignTemplatePreset[] = [
  {
    id: 'christmas-a5-fold',
    name: 'Weihnachtskarte',
    occasion: 'Weihnachten',
    subtitle: 'A5-Klappkarte (2 Seiten: Außen & Innen)',
    previewGradient: 'linear-gradient(135deg, #195744, #f4e8c2)',
    badge: 'A5 Klappkarte',
    orientation: 'landscape',
    pageCount: 2,
    pages: {
      1: makeDesign({
        start: '#195744',
        end: '#2A6F58',
        gradient: true,
        opacity: 96,
        intensity: 100,
        cardLayout: 'fold-a5-portrait',
        cardGuidesPrint: 'edge-marks',
        cardFrame: 'double',
        cardFrameColor: '#E8C97A',
        motifs: [
          { symbol: '🎄', x: 0.75, y: 0.38, size: 0.28 },
          { symbol: '⭐', x: 0.63, y: 0.18, size: 0.09, rotation: -12 },
          { symbol: '⭐', x: 0.87, y: 0.21, size: 0.07, rotation: 15 },
          { symbol: '🎁', x: 0.25, y: 0.76, size: 0.14, opacity: 80 },
        ],
      }),
      2: makeDesign({
        start: '#F9F6EE',
        end: '#F4E8C2',
        gradient: true,
        opacity: 100,
        intensity: 60,
        cardLayout: 'fold-a5-portrait',
        cardGuidesPrint: 'screen-only',
        cardFrame: 'thin',
        cardFrameColor: '#C9A45C',
        motifs: [
          { symbol: '🕯️', x: 0.25, y: 0.78, size: 0.15, opacity: 85 },
          { symbol: '⭐', x: 0.87, y: 0.15, size: 0.08, opacity: 65 },
        ],
      }),
    },
    texts: [
      {
        pageNumber: 1,
        x: 0.56,
        y: 0.62,
        width: 0.38,
        text: 'Frohe Weihnachten',
        fontSize: 28,
        color: '#FBF3D5',
        fontFamily: 'Playfair Display',
        isBold: true,
        textAlign: 'center',
      },
      {
        pageNumber: 1,
        x: 0.56,
        y: 0.74,
        width: 0.38,
        text: 'und ein glückliches neues Jahr!',
        fontSize: 13,
        color: '#E8DFC5',
        fontFamily: 'Montserrat',
        textAlign: 'center',
      },
      {
        pageNumber: 2,
        x: 0.56,
        y: 0.28,
        width: 0.38,
        text: 'Liebe …,\n\nwir wünschen euch besinnliche Feiertage, viel Gesundheit und wunderbare Momente im neuen Jahr.\n\nHerzliche Grüße',
        fontSize: 13,
        color: '#1F3A30',
        fontFamily: 'Playfair Display',
        textAlign: 'center',
      },
    ],
  },
  {
    id: 'christmas-a6-cross',
    name: 'Weihnachten (1-Blatt)',
    occasion: 'Weihnachten',
    subtitle: 'A6-Kreuzfalz – einseitig drucken & 2× falten',
    previewGradient: 'linear-gradient(135deg, #344477, #e5eafa)',
    badge: 'A6 Kreuzfalz',
    orientation: 'portrait',
    pageCount: 1,
    pages: {
      1: makeDesign({
        start: '#344477',
        end: '#E5EAFA',
        gradient: true,
        opacity: 92,
        intensity: 85,
        cardLayout: 'fold-a6-cross',
        cardGuidesPrint: 'screen-only',
        cardFrame: 'thin',
        cardFrameColor: '#E5C77B',
        motifs: [
          { symbol: '🕯️', x: 0.75, y: 0.68, size: 0.17 },
          { symbol: '⭐', x: 0.64, y: 0.58, size: 0.07 },
          { symbol: '⭐', x: 0.86, y: 0.59, size: 0.06, rotation: 20 },
          { symbol: '🎄', x: 0.25, y: 0.75, size: 0.13, opacity: 75 },
        ],
      }),
    },
    texts: [
      {
        pageNumber: 1,
        x: 0.55,
        y: 0.8,
        width: 0.4,
        text: 'Frohe Festtage!',
        fontSize: 18,
        color: '#1E293B',
        fontFamily: 'Playfair Display',
        isBold: true,
        textAlign: 'center',
      },
    ],
  },
  {
    id: 'birthday-a5-fold',
    name: 'Geburtstagskarte',
    occasion: 'Geburtstag',
    subtitle: 'A5-Klappkarte mit Luftballons & Torte',
    previewGradient: 'linear-gradient(135deg, #8ec5ef, #fff4cf)',
    badge: 'A5 Klappkarte',
    orientation: 'landscape',
    pageCount: 2,
    pages: {
      1: makeDesign({
        start: '#8EC5EF',
        end: '#FFF4CF',
        gradient: true,
        opacity: 100,
        intensity: 100,
        cardLayout: 'fold-a5-portrait',
        cardGuidesPrint: 'edge-marks',
        cardFrame: 'rounded',
        cardFrameColor: '#FFFFFF',
        motifs: [
          { symbol: '🎈', x: 0.62, y: 0.28, size: 0.19, rotation: -8 },
          { symbol: '🎉', x: 0.86, y: 0.26, size: 0.16, rotation: 10 },
          { symbol: '🎂', x: 0.75, y: 0.52, size: 0.24 },
        ],
      }),
      2: makeDesign({
        start: '#FFFDF7',
        end: '#FFF4CF',
        gradient: true,
        opacity: 100,
        intensity: 45,
        cardLayout: 'fold-a5-portrait',
        cardGuidesPrint: 'screen-only',
        cardFrame: 'rounded',
        cardFrameColor: '#93C5FD',
        motifs: [{ symbol: '🎉', x: 0.25, y: 0.78, size: 0.14, opacity: 70 }],
      }),
    },
    texts: [
      {
        pageNumber: 1,
        x: 0.55,
        y: 0.7,
        width: 0.4,
        text: 'Alles Gute zum Geburtstag!',
        fontSize: 24,
        color: '#1E3A5F',
        fontFamily: 'Dancing Script',
        isBold: true,
        textAlign: 'center',
      },
      {
        pageNumber: 2,
        x: 0.56,
        y: 0.3,
        width: 0.38,
        text: 'Liebes Geburtstagskind,\n\nalles Liebe, viel Glück und Gesundheit für dein neues Lebensjahr!\n\nLass dich heute richtig feiern!',
        fontSize: 13,
        color: '#1E293B',
        fontFamily: 'Montserrat',
        textAlign: 'center',
      },
    ],
  },
  {
    id: 'wedding-a5-fold',
    name: 'Hochzeitseinladung',
    occasion: 'Hochzeit',
    subtitle: 'Elegante A5-Klappkarte in Creme & Gold',
    previewGradient: 'linear-gradient(135deg, #cb7895, #fff1de)',
    badge: 'A5 Klappkarte',
    orientation: 'landscape',
    pageCount: 2,
    pages: {
      1: makeDesign({
        start: '#FAF6F0',
        end: '#F7E7EC',
        gradient: true,
        opacity: 100,
        intensity: 80,
        cardLayout: 'fold-a5-portrait',
        cardGuidesPrint: 'edge-marks',
        cardFrame: 'double',
        cardFrameColor: '#B8934A',
        motifs: [
          { symbol: '💍', x: 0.75, y: 0.27, size: 0.17 },
          { symbol: '💐', x: 0.75, y: 0.79, size: 0.17, opacity: 90 },
        ],
      }),
      2: makeDesign({
        start: '#FAF6F0',
        end: '#FFFFFF',
        gradient: false,
        opacity: 100,
        intensity: 100,
        cardLayout: 'fold-a5-portrait',
        cardGuidesPrint: 'screen-only',
        cardFrame: 'thin',
        cardFrameColor: '#C9A45C',
        motifs: [{ symbol: '🕊️', x: 0.25, y: 0.25, size: 0.13, opacity: 75 }],
      }),
    },
    texts: [
      {
        pageNumber: 1,
        x: 0.56,
        y: 0.42,
        width: 0.38,
        text: 'Wir heiraten!',
        fontSize: 28,
        color: '#5C3A47',
        fontFamily: 'Playfair Display',
        isBold: true,
        textAlign: 'center',
      },
      {
        pageNumber: 1,
        x: 0.56,
        y: 0.56,
        width: 0.38,
        text: 'Anna & Lukas\n14. August 2027',
        fontSize: 15,
        color: '#7A5B47',
        fontFamily: 'Cinzel',
        textAlign: 'center',
      },
      {
        pageNumber: 2,
        x: 0.56,
        y: 0.28,
        width: 0.38,
        text: 'Wir möchten diesen besonderen Tag gemeinsam mit euch feiern.\n\nTrauung: 14:00 Uhr\nFeier: 16:00 Uhr\n\nBitte gebt uns bis zum … Bescheid.',
        fontSize: 12,
        color: '#3F3438',
        fontFamily: 'Playfair Display',
        textAlign: 'center',
      },
    ],
  },
  {
    id: 'wedding-tent-cards',
    name: '4× Tischkarten (Hochzeit)',
    occasion: 'Hochzeit',
    subtitle: '4 Zeltkarten zum Schneiden & Knicken',
    previewGradient: 'linear-gradient(135deg, #f4f3ef, #f7e7ec)',
    badge: '4× Tischkarte',
    orientation: 'portrait',
    pageCount: 1,
    pages: {
      1: makeDesign({
        start: '#FAF8F4',
        end: '#FAF8F4',
        gradient: false,
        opacity: 100,
        intensity: 100,
        cardLayout: 'grid-4x-tent',
        cardGuidesPrint: 'full-lines',
        cardFrame: 'thin',
        cardFrameColor: '#C5A059',
        motifs: [
          { symbol: '💍', x: 0.25, y: 0.31, size: 0.06, opacity: 80 },
          { symbol: '💍', x: 0.75, y: 0.31, size: 0.06, opacity: 80 },
          { symbol: '💍', x: 0.25, y: 0.81, size: 0.06, opacity: 80 },
          { symbol: '💍', x: 0.75, y: 0.81, size: 0.06, opacity: 80 },
        ],
      }),
    },
    texts: [
      { pageNumber: 1, x: 0.06, y: 0.37, width: 0.38, text: 'Gast 1', fontSize: 18, color: '#3F3438', fontFamily: 'Playfair Display', isBold: true, textAlign: 'center' },
      { pageNumber: 1, x: 0.56, y: 0.37, width: 0.38, text: 'Gast 2', fontSize: 18, color: '#3F3438', fontFamily: 'Playfair Display', isBold: true, textAlign: 'center' },
      { pageNumber: 1, x: 0.06, y: 0.87, width: 0.38, text: 'Gast 3', fontSize: 18, color: '#3F3438', fontFamily: 'Playfair Display', isBold: true, textAlign: 'center' },
      { pageNumber: 1, x: 0.56, y: 0.87, width: 0.38, text: 'Gast 4', fontSize: 18, color: '#3F3438', fontFamily: 'Playfair Display', isBold: true, textAlign: 'center' },
    ],
  },
  {
    id: 'voucher-2x-a5',
    name: '2× Geschenkgutschein',
    occasion: 'Gutschein',
    subtitle: '2× DIN A5 quer auf einer A4-Seite',
    previewGradient: 'linear-gradient(135deg, #242440, #c7a563)',
    badge: '2× DIN A5',
    orientation: 'portrait',
    pageCount: 1,
    pages: {
      1: makeDesign({
        start: '#242440',
        end: '#463C5A',
        gradient: true,
        opacity: 100,
        intensity: 90,
        cardLayout: 'grid-2x-a5-landscape',
        cardGuidesPrint: 'full-lines',
        cardFrame: 'double',
        cardFrameColor: '#E0BE74',
        motifs: [
          { symbol: '🎁', x: 0.16, y: 0.25, size: 0.15 },
          { symbol: '✨', x: 0.85, y: 0.15, size: 0.09 },
          { symbol: '🎁', x: 0.16, y: 0.75, size: 0.15 },
          { symbol: '✨', x: 0.85, y: 0.65, size: 0.09 },
        ],
      }),
    },
    texts: [
      { pageNumber: 1, x: 0.28, y: 0.11, width: 0.54, text: 'GUTSCHEIN', fontSize: 26, color: '#F5DC98', fontFamily: 'Cinzel', isBold: true, textAlign: 'center' },
      { pageNumber: 1, x: 0.28, y: 0.24, width: 0.54, text: 'Für: _______________________\nÜber: ______________________', fontSize: 13, color: '#F8FAFC', fontFamily: 'Montserrat', textAlign: 'left' },
      { pageNumber: 1, x: 0.28, y: 0.61, width: 0.54, text: 'GUTSCHEIN', fontSize: 26, color: '#F5DC98', fontFamily: 'Cinzel', isBold: true, textAlign: 'center' },
      { pageNumber: 1, x: 0.28, y: 0.74, width: 0.54, text: 'Für: _______________________\nÜber: ______________________', fontSize: 13, color: '#F8FAFC', fontFamily: 'Montserrat', textAlign: 'left' },
    ],
  },
  {
    id: 'thankyou-din-lang',
    name: 'Dankeskarte (DIN Lang)',
    occasion: 'Dankeskarte',
    subtitle: 'Passend für Standard-Briefumschläge',
    previewGradient: 'linear-gradient(135deg, #cb7895, #fff1de)',
    badge: 'DIN Lang',
    orientation: 'portrait',
    pageCount: 1,
    pages: {
      1: makeDesign({
        start: '#CB7895',
        end: '#FFF1DE',
        gradient: true,
        opacity: 85,
        intensity: 100,
        cardLayout: 'fold-din-lang',
        cardGuidesPrint: 'edge-marks',
        cardFrame: 'thin',
        cardFrameColor: '#FFFFFF',
        motifs: [
          { symbol: '💐', x: 0.18, y: 0.53, size: 0.16 },
          { symbol: '🕊️', x: 0.83, y: 0.46, size: 0.12, opacity: 85 },
        ],
      }),
    },
    texts: [
      {
        pageNumber: 1,
        x: 0.28,
        y: 0.46,
        width: 0.48,
        text: 'Herzlichen Dank!',
        fontSize: 26,
        color: '#4A2334',
        fontFamily: 'Dancing Script',
        isBold: true,
        textAlign: 'center',
      },
      {
        pageNumber: 1,
        x: 0.28,
        y: 0.56,
        width: 0.48,
        text: 'für die lieben Glückwünsche & Geschenke',
        fontSize: 12,
        color: '#5C3A47',
        fontFamily: 'Montserrat',
        textAlign: 'center',
      },
    ],
  },
  {
    id: 'party-4x-a6',
    name: '4× Einladung (DIN A6)',
    occasion: 'Einladung',
    subtitle: '4 Postkarten auf einer A4-Seite',
    previewGradient: 'linear-gradient(135deg, #87c8a5, #fff0be)',
    badge: '4× DIN A6',
    orientation: 'portrait',
    pageCount: 1,
    pages: {
      1: makeDesign({
        start: '#87C8A5',
        end: '#FFF0BE',
        gradient: true,
        opacity: 90,
        intensity: 100,
        cardLayout: 'grid-4x-a6',
        cardGuidesPrint: 'full-lines',
        cardFrame: 'rounded',
        cardFrameColor: '#FFFFFF',
        motifs: [
          { symbol: '🎉', x: 0.25, y: 0.14, size: 0.11 },
          { symbol: '🎉', x: 0.75, y: 0.14, size: 0.11 },
          { symbol: '🎉', x: 0.25, y: 0.64, size: 0.11 },
          { symbol: '🎉', x: 0.75, y: 0.64, size: 0.11 },
        ],
      }),
    },
    texts: [
      { pageNumber: 1, x: 0.06, y: 0.23, width: 0.38, text: 'EINLADUNG\n\nWann: …\nWo: …', fontSize: 13, color: '#1E3A2F', fontFamily: 'Montserrat', isBold: true, textAlign: 'center' },
      { pageNumber: 1, x: 0.56, y: 0.23, width: 0.38, text: 'EINLADUNG\n\nWann: …\nWo: …', fontSize: 13, color: '#1E3A2F', fontFamily: 'Montserrat', isBold: true, textAlign: 'center' },
      { pageNumber: 1, x: 0.06, y: 0.73, width: 0.38, text: 'EINLADUNG\n\nWann: …\nWo: …', fontSize: 13, color: '#1E3A2F', fontFamily: 'Montserrat', isBold: true, textAlign: 'center' },
      { pageNumber: 1, x: 0.56, y: 0.73, width: 0.38, text: 'EINLADUNG\n\nWann: …\nWo: …', fontSize: 13, color: '#1E3A2F', fontFamily: 'Montserrat', isBold: true, textAlign: 'center' },
    ],
  },
  {
    id: 'birth-a6-cross',
    name: 'Geburt / Babykarte',
    occasion: 'Geburt',
    subtitle: 'A6-Kreuzfalz mit Teddy & Fußabdrücken',
    previewGradient: 'linear-gradient(135deg, #e0f2fe, #fef9c3)',
    badge: 'A6 Kreuzfalz',
    orientation: 'portrait',
    pageCount: 1,
    pages: {
      1: makeDesign({
        start: '#E0F2FE',
        end: '#FEF9C3',
        gradient: true,
        opacity: 100,
        intensity: 95,
        cardLayout: 'fold-a6-cross',
        cardGuidesPrint: 'screen-only',
        cardFrame: 'rounded',
        cardFrameColor: '#93C5FD',
        motifs: [
          { symbol: '🧸', x: 0.75, y: 0.67, size: 0.16 },
          { symbol: '👣', x: 0.25, y: 0.75, size: 0.11, opacity: 75 },
        ],
      }),
    },
    texts: [
      {
        pageNumber: 1,
        x: 0.55,
        y: 0.79,
        width: 0.4,
        text: 'Willkommen auf der Welt!',
        fontSize: 15,
        color: '#1E3A5F',
        fontFamily: 'Dancing Script',
        isBold: true,
        textAlign: 'center',
      },
    ],
  },
  {
    id: 'gift-tags-8x',
    name: '8× Geschenkanhänger',
    occasion: 'Weihnachten',
    subtitle: '2×4 Anhänger mit Schnittlinie & Lochmarke',
    previewGradient: 'linear-gradient(135deg, #f4f3ef, #e8dfc5)',
    badge: '8× Anhänger',
    orientation: 'portrait',
    pageCount: 1,
    pages: {
      1: makeDesign({
        start: '#F9F6EE',
        end: '#F4E8C2',
        gradient: true,
        opacity: 100,
        intensity: 50,
        cardLayout: 'grid-8x-tags',
        cardGuidesPrint: 'full-lines',
        cardFrame: 'dashed',
        cardFrameColor: '#B8934A',
        motifs: [
          { symbol: '⭐', x: 0.14, y: 0.13, size: 0.06 },
          { symbol: '⭐', x: 0.64, y: 0.13, size: 0.06 },
          { symbol: '🎄', x: 0.14, y: 0.38, size: 0.07 },
          { symbol: '🎄', x: 0.64, y: 0.38, size: 0.07 },
          { symbol: '🎁', x: 0.14, y: 0.63, size: 0.07 },
          { symbol: '🎁', x: 0.64, y: 0.63, size: 0.07 },
          { symbol: '🕯️', x: 0.14, y: 0.88, size: 0.07 },
          { symbol: '🕯️', x: 0.64, y: 0.88, size: 0.07 },
        ],
      }),
    },
    texts: [
      { pageNumber: 1, x: 0.2, y: 0.11, width: 0.25, text: 'Für: …', fontSize: 13, color: '#334155', fontFamily: 'Playfair Display', textAlign: 'left' },
      { pageNumber: 1, x: 0.7, y: 0.11, width: 0.25, text: 'Für: …', fontSize: 13, color: '#334155', fontFamily: 'Playfair Display', textAlign: 'left' },
      { pageNumber: 1, x: 0.2, y: 0.36, width: 0.25, text: 'Für: …', fontSize: 13, color: '#334155', fontFamily: 'Playfair Display', textAlign: 'left' },
      { pageNumber: 1, x: 0.7, y: 0.36, width: 0.25, text: 'Für: …', fontSize: 13, color: '#334155', fontFamily: 'Playfair Display', textAlign: 'left' },
      { pageNumber: 1, x: 0.2, y: 0.61, width: 0.25, text: 'Für: …', fontSize: 13, color: '#334155', fontFamily: 'Playfair Display', textAlign: 'left' },
      { pageNumber: 1, x: 0.7, y: 0.61, width: 0.25, text: 'Für: …', fontSize: 13, color: '#334155', fontFamily: 'Playfair Display', textAlign: 'left' },
      { pageNumber: 1, x: 0.2, y: 0.86, width: 0.25, text: 'Für: …', fontSize: 13, color: '#334155', fontFamily: 'Playfair Display', textAlign: 'left' },
      { pageNumber: 1, x: 0.7, y: 0.86, width: 0.25, text: 'Für: …', fontSize: 13, color: '#334155', fontFamily: 'Playfair Display', textAlign: 'left' },
    ],
  },
];

export type { Motif };
