import type { TextAnnotation, TableAnnotation } from '../types/pdf';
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
  | 'grid-8x-tags'
  | 'letter-din5008-b'
  | 'letter-din5008-a'
  | 'planner-meal-week'
  | 'planner-week-landscape'
  | 'planner-month'
  | 'planner-year';

export type CardGuidesPrintMode = 'screen-only' | 'edge-marks' | 'full-lines';
export type CardFrameStyle =
  | 'none'
  | 'thin'
  | 'double'
  | 'rounded'
  | 'dashed'
  | 'art-deco'
  | 'corner-stars'
  | 'crossed'
  | 'gala'
  | 'color-ribbon';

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
  category: 'fold' | 'grid' | 'letter' | 'planner';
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

  // --- Gruppe C: Briefbögen nach DIN 5008 ---
  {
    id: 'letter-din5008-b',
    category: 'letter',
    name: 'Briefbogen DIN 5008 Form B',
    shortDesc: 'Standard (45 mm Briefkopf, Faltmarken 105 / 210 mm)',
    orientation: 'portrait',
    recommendedPages: 1,
    defaultGuidesPrint: 'edge-marks',
    lines: [
      { kind: 'fold', orientation: 'h', pos: 105 / 297, from: 0, to: 0.14 },
      { kind: 'fold', orientation: 'h', pos: 148.5 / 297, from: 0, to: 0.18 },
      { kind: 'fold', orientation: 'h', pos: 210 / 297, from: 0, to: 0.14 },
    ],
    zones: [{ x: 0, y: 0, w: 1, h: 1 }],
  },
  {
    id: 'letter-din5008-a',
    category: 'letter',
    name: 'Briefbogen DIN 5008 Form A',
    shortDesc: 'Kompakt (27 mm Briefkopf, Faltmarken 87 / 192 mm)',
    orientation: 'portrait',
    recommendedPages: 1,
    defaultGuidesPrint: 'edge-marks',
    lines: [
      { kind: 'fold', orientation: 'h', pos: 87 / 297, from: 0, to: 0.14 },
      { kind: 'fold', orientation: 'h', pos: 148.5 / 297, from: 0, to: 0.18 },
      { kind: 'fold', orientation: 'h', pos: 192 / 297, from: 0, to: 0.14 },
    ],
    zones: [{ x: 0, y: 0, w: 1, h: 1 }],
  },

  // --- Gruppe D: Wochen-, Monats- & Jahresplaner ---
  {
    id: 'planner-meal-week',
    category: 'planner',
    name: 'Wochenplan / Meal Plan',
    shortDesc: 'A4 hoch · Mo–So × 4 Spalten (Essen, Aufgaben, Plan)',
    orientation: 'portrait',
    recommendedPages: 1,
    defaultGuidesPrint: 'full-lines',
    lines: [],
    zones: [{ x: 0, y: 0, w: 1, h: 1 }],
  },
  {
    id: 'planner-week-landscape',
    category: 'planner',
    name: 'Wochenplaner (quer)',
    shortDesc: 'A4 quer · 7 Tages-Spalten Mo–So + Notizen',
    orientation: 'landscape',
    recommendedPages: 1,
    defaultGuidesPrint: 'full-lines',
    lines: [],
    zones: [{ x: 0, y: 0, w: 1, h: 1 }],
  },
  {
    id: 'planner-month',
    category: 'planner',
    name: 'Monatsplaner / Kalender',
    shortDesc: 'A4 quer · Mo–So × 5 Wochen + Notizspalte',
    orientation: 'landscape',
    recommendedPages: 1,
    defaultGuidesPrint: 'full-lines',
    lines: [],
    zones: [{ x: 0, y: 0, w: 1, h: 1 }],
  },
  {
    id: 'planner-year',
    category: 'planner',
    name: 'Jahresübersicht (12 Monate)',
    shortDesc: 'A4 quer · Jan–Dez im 4×3-Raster',
    orientation: 'landscape',
    recommendedPages: 1,
    defaultGuidesPrint: 'full-lines',
    lines: [],
    zones: [{ x: 0, y: 0, w: 1, h: 1 }],
  },
];

export const CARD_LAYOUT_MAP = new Map<CardLayoutId, CardLayoutDefinition>(
  CARD_LAYOUTS.map((l) => [l.id, l])
);

/**
 * Zeichnet einen dekorativen Rahmen (auch Art-Déco mit nach innen gebogenen Ecken oder Eck-Sternen)
 * in das angegebene Rechteck. Wird sowohl für Karten-Zonen als auch für ganze Seiten genutzt.
 */
export function drawDecorativeFrame(
  ctx: CanvasRenderingContext2D,
  style: CardFrameStyle,
  color: string,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  scaleUnit: number
) {
  if (style === 'none' || rw <= 8 || rh <= 8) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1, 1.5 * scaleUnit);

  if (style === 'dashed') {
    ctx.setLineDash([6 * scaleUnit, 4 * scaleUnit]);
    ctx.strokeRect(rx, ry, rw, rh);
  } else if (style === 'rounded') {
    const r = Math.min(14 * scaleUnit, rw * 0.12, rh * 0.12);
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, rh, r);
    ctx.stroke();
  } else if (style === 'art-deco') {
    // Nach innen gebogene Ecken (wie edle Fine-Dining-Menükarten) + feiner Innenrahmen
    const c = Math.min(20 * scaleUnit, rw * 0.12, rh * 0.12);
    const traceNotched = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.arc(x + w, y, r, Math.PI, Math.PI / 2, true);
      ctx.lineTo(x + w, y + h - r);
      ctx.arc(x + w, y + h, r, -Math.PI / 2, Math.PI, true);
      ctx.lineTo(x + r, y + h);
      ctx.arc(x, y + h, r, 0, -Math.PI / 2, true);
      ctx.lineTo(x, y + r);
      ctx.arc(x, y, r, Math.PI / 2, 0, true);
      ctx.closePath();
      ctx.stroke();
    };
    traceNotched(rx, ry, rw, rh, c);
    const inset = Math.max(3.5, 5 * scaleUnit);
    ctx.lineWidth = Math.max(0.7, 0.9 * scaleUnit);
    traceNotched(rx + inset, ry + inset, rw - inset * 2, rh - inset * 2, Math.max(4, c * 0.72));
  } else if (style === 'corner-stars') {
    ctx.strokeRect(rx, ry, rw, rh);
    const inset = Math.max(3.5, 5 * scaleUnit);
    ctx.lineWidth = Math.max(0.7, 0.85 * scaleUnit);
    ctx.strokeRect(rx + inset, ry + inset, rw - inset * 2, rh - inset * 2);
    const starR = Math.max(4.5, 6.5 * scaleUnit);
    const drawFourPointStar = (cx: number, cy: number, r: number) => {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? r : r * 0.28;
        const a = (i * Math.PI) / 4;
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    };
    drawFourPointStar(rx, ry, starR);
    drawFourPointStar(rx + rw, ry, starR);
    drawFourPointStar(rx, ry + rh, starR);
    drawFourPointStar(rx + rw, ry + rh, starR);
  } else if (style === 'crossed') {
    // Gekreuzter Doppelrahmen (gerader + leicht gekippter 2. Rahmen wie Private Catering)
    ctx.lineWidth = Math.max(1.5, 2.2 * scaleUnit);
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.save();
    ctx.translate(rx + rw / 2, ry + rh / 2);
    ctx.rotate((2.4 * Math.PI) / 180);
    ctx.lineWidth = Math.max(1.3, 1.9 * scaleUnit);
    ctx.strokeRect(-rw / 2, -rh / 2, rw, rh);
    ctx.restore();
  } else if (style === 'gala') {
    // Gala-Schnörkel-Rahmen (schlanke Seitenlinien + geschwungene Ornament-Bögen oben & unten)
    const archH = Math.min(26 * scaleUnit, rh * 0.08);
    ctx.lineWidth = Math.max(1, 1.4 * scaleUnit);
    ctx.beginPath();
    // Seitenlinien
    ctx.moveTo(rx, ry + archH);
    ctx.lineTo(rx, ry + rh - archH);
    ctx.moveTo(rx + rw, ry + archH);
    ctx.lineTo(rx + rw, ry + rh - archH);
    // Oberer Schnörkel-Bogen
    ctx.moveTo(rx, ry + archH);
    ctx.bezierCurveTo(rx + rw * 0.16, ry - archH * 0.3, rx + rw * 0.34, ry + archH * 1.1, rx + rw * 0.5, ry + archH * 0.25);
    ctx.bezierCurveTo(rx + rw * 0.66, ry + archH * 1.1, rx + rw * 0.84, ry - archH * 0.3, rx + rw, ry + archH);
    // Unterer Schnörkel-Bogen
    const by = ry + rh;
    ctx.moveTo(rx, by - archH);
    ctx.bezierCurveTo(rx + rw * 0.16, by + archH * 0.3, rx + rw * 0.34, by - archH * 1.1, rx + rw * 0.5, by - archH * 0.25);
    ctx.bezierCurveTo(rx + rw * 0.66, by - archH * 1.1, rx + rw * 0.84, by + archH * 0.3, rx + rw, by - archH);
    ctx.stroke();
    // Kleine Zier-Kreise in den Ecken
    const rDot = Math.max(2.5, 4 * scaleUnit);
    for (const [cx, cy] of [
      [rx, ry + archH],
      [rx + rw, ry + archH],
      [rx, by - archH],
      [rx + rw, by - archH],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, rDot, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (style === 'color-ribbon') {
    // Moderner Farbband-Rahmen mit bunten Segmenten
    const bandW = Math.max(5, 8 * scaleUnit);
    const colors = ['#15803D', '#EAB308', '#F97316', '#DC2626', '#7E22CE', '#2563EB'];
    const segs: [number, number, number, number, string][] = [
      [rx, ry, rw * 0.5, bandW, colors[0]],
      [rx + rw * 0.5, ry, rw * 0.5, bandW, colors[1]],
      [rx + rw - bandW, ry, bandW, rh * 0.5, colors[2]],
      [rx + rw - bandW, ry + rh * 0.5, bandW, rh * 0.5, colors[3]],
      [rx, ry + rh - bandW, rw, bandW, colors[4]],
      [rx, ry, bandW, rh * 0.5, colors[5]],
      [rx, ry + rh * 0.5, bandW, rh * 0.5, colors[4]],
    ];
    for (const [sx, sy, sw, sh, col] of segs) {
      ctx.fillStyle = col;
      ctx.fillRect(sx, sy, sw, sh);
    }
  } else {
    ctx.strokeRect(rx, ry, rw, rh);
    if (style === 'double') {
      const inset = Math.max(3, 4.5 * scaleUnit);
      ctx.lineWidth = Math.max(0.75, 0.9 * scaleUnit);
      ctx.strokeRect(rx + inset, ry + inset, rw - inset * 2, rh - inset * 2);
    }
  }
  ctx.restore();
}

/**
 * Zeichnet millimetergenaue DIN-5008-Briefbogen-Hilfen (Form B oder Form A):
 * - Am Bildschirm: Briefkopf-Zone, Absenderzeile, 85×45 mm Adress-Sichtfenster,
 *   Infoblock, Satzspiegel-Ränder (25 / 20 mm), Fußzeile + Falt- & Lochmarken.
 * - Beim Export: je nach cardGuidesPrint entweder nichts (screen-only),
 *   echte DIN-Falt- & Lochmarken links (edge-marks) oder zusätzlich dezente
 *   Fenster-Eckmarkierungen (full-lines).
 */
function drawDin5008Overlay(
  ctx: CanvasRenderingContext2D,
  form: 'A' | 'B',
  design: PageDesign,
  w: number,
  h: number,
  forExport: boolean
) {
  const mmX = (mm: number) => (mm / 210) * w;
  const mmY = (mm: number) => (mm / 297) * h;
  const scaleUnit = Math.min(w, h) / 600;
  const showScreenGuides = !forExport && design.cardGuidesVisible !== false;
  const printMode: CardGuidesPrintMode = design.cardGuidesPrint ?? 'edge-marks';

  // Exakte DIN-5008-Maße in mm
  const headerH = form === 'B' ? 45 : 27;
  const addrTop = headerH;
  const senderBottom = addrTop + 5; // Rücksendezeile 5 mm hoch
  const recipientTop = addrTop + 17.7; // Empfängeradresse ab +17,7 mm
  const addrBottom = addrTop + 45; // Sichtfenster 45 mm hoch
  const infoTop = form === 'B' ? 50 : 32;
  const textTop = form === 'B' ? 98.5 : 80.5;
  const fold1 = form === 'B' ? 105 : 87;
  const punch = 148.5;
  const fold2 = form === 'B' ? 210 : 192;

  ctx.save();

  // 1. Optionaler dekorativer Seitenrahmen (wird immer mitgedruckt)
  const frameStyle: CardFrameStyle = design.cardFrame ?? 'none';
  if (frameStyle !== 'none') {
    const frameColor = design.cardFrameColor ?? '#94A3B8';
    const rx = mmX(12);
    const ry = mmY(10);
    const rw = w - mmX(24);
    const rh = h - mmY(20);
    ctx.save();
    ctx.strokeStyle = frameColor;
    ctx.lineWidth = Math.max(1, 1.3 * scaleUnit);
    if (frameStyle === 'dashed') ctx.setLineDash([6 * scaleUnit, 4 * scaleUnit]);
    if (frameStyle === 'rounded') {
      ctx.beginPath();
      ctx.roundRect(rx, ry, rw, rh, 12 * scaleUnit);
      ctx.stroke();
    } else {
      ctx.strokeRect(rx, ry, rw, rh);
      if (frameStyle === 'double') {
        const inset = Math.max(3, 4 * scaleUnit);
        ctx.lineWidth = Math.max(0.75, 0.9 * scaleUnit);
        ctx.strokeRect(rx + inset, ry + inset, rw - inset * 2, rh - inset * 2);
      }
    }
    ctx.restore();
  }

  // 2. DIN-5008-Faltmarken & Lochmarke (links am Rand)
  const shouldDrawFoldMarks = showScreenGuides || printMode !== 'screen-only';
  if (shouldDrawFoldMarks) {
    const marks = [
      { mm: fold1, lenMm: 5.5, label: `${fold1} mm` },
      { mm: punch, lenMm: 8, label: `148,5 mm` },
      { mm: fold2, lenMm: 5.5, label: `${fold2} mm` },
    ];
    ctx.save();
    ctx.strokeStyle =
      forExport || !showScreenGuides
        ? 'rgba(71, 85, 105, 0.75)'
        : 'rgba(124, 58, 237, 0.85)';
    ctx.lineWidth = Math.max(0.8, (forExport || !showScreenGuides ? 0.85 : 1.35) * scaleUnit);
    for (const m of marks) {
      const y = Math.round(mmY(m.mm)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(mmX(3), y);
      ctx.lineTo(mmX(3 + m.lenMm), y);
      ctx.stroke();

      if (showScreenGuides) {
        // Dezente gestrichelte Verlängerung & kompaktes Maß links im 25-mm-Rand
        ctx.save();
        ctx.strokeStyle = 'rgba(124, 58, 237, 0.16)';
        ctx.lineWidth = Math.max(0.7, 0.85 * scaleUnit);
        ctx.setLineDash([4 * scaleUnit, 4 * scaleUnit]);
        ctx.beginPath();
        ctx.moveTo(mmX(3 + m.lenMm + 1), y);
        ctx.lineTo(w - mmX(10), y);
        ctx.stroke();

        const fs = Math.max(7.5, Math.round(8 * scaleUnit));
        ctx.font = `600 ${fs}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.fillStyle = 'rgba(109, 40, 217, 0.75)';
        ctx.textBaseline = 'bottom';
        ctx.fillText(m.label, mmX(3), y - 2 * scaleUnit);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // 3. Optionale dezente Eckmarken des Adress-Sichtfensters (im Druck oder reiner Druckvorschau bei full-lines)
  if ((forExport || !showScreenGuides) && printMode === 'full-lines') {
    const x1 = mmX(20);
    const x2 = mmX(105);
    const y1 = mmY(addrTop);
    const y2 = mmY(addrBottom);
    const corner = mmX(4);
    ctx.save();
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
    ctx.lineWidth = Math.max(0.6, 0.75 * scaleUnit);
    ctx.beginPath();
    ctx.moveTo(x1, y1 + corner); ctx.lineTo(x1, y1); ctx.lineTo(x1 + corner, y1);
    ctx.moveTo(x2 - corner, y1); ctx.lineTo(x2, y1); ctx.lineTo(x2, y1 + corner);
    ctx.moveTo(x1, y2 - corner); ctx.lineTo(x1, y2); ctx.lineTo(x1 + corner, y2);
    ctx.moveTo(x2 - corner, y2); ctx.lineTo(x2, y2); ctx.lineTo(x2, y2 - corner);
    ctx.stroke();
    ctx.restore();
  }

  // 4. Bildschirm-Designer-Hilfen (Labels AUSSERHALB der Schreibflächen, damit eigener Text immer 100 % lesbar bleibt!)
  if (showScreenGuides) {
    const drawGuideBox = (
      xMm: number,
      yMm: number,
      wMm: number,
      hMm: number,
      label: string,
      fill: string,
      stroke: string,
      textColor: string,
      labelPos: 'above-left' | 'above-right' | 'below-left' | 'below-right' = 'above-left',
      dashed = true
    ) => {
      const rx = mmX(xMm);
      const ry = mmY(yMm);
      const rw = mmX(wMm);
      const rh = mmY(hMm);
      ctx.save();
      ctx.fillStyle = fill;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = Math.max(0.8, 1.0 * scaleUnit);
      if (dashed) ctx.setLineDash([4 * scaleUnit, 3 * scaleUnit]);
      ctx.strokeRect(rx, ry, rw, rh);

      const fs = Math.max(7.5, Math.round(8.2 * scaleUnit));
      ctx.font = `600 ${fs}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = textColor;
      const isRight = labelPos.endsWith('right');
      const isBelow = labelPos.startsWith('below');
      ctx.textAlign = isRight ? 'right' : 'left';
      ctx.textBaseline = isBelow ? 'top' : 'bottom';
      const lx = isRight ? rx + rw : rx;
      const ly = isBelow ? ry + rh + 2 * scaleUnit : ry - 2 * scaleUnit;
      ctx.fillText(label, lx, ly);
      ctx.restore();
    };

    // Satzspiegel-Randlinien (links 25 mm, rechts 20 mm -> x = 190 mm)
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
    ctx.lineWidth = Math.max(0.7, 0.85 * scaleUnit);
    ctx.setLineDash([3 * scaleUnit, 4 * scaleUnit]);
    ctx.beginPath();
    ctx.moveTo(mmX(25), 0); ctx.lineTo(mmX(25), h);
    ctx.moveTo(mmX(190), 0); ctx.lineTo(mmX(190), h);
    ctx.stroke();
    ctx.restore();

    // Briefkopf-Zone (Label außen oben rechts, überdeckt nie Logo oder Titel)
    drawGuideBox(
      25,
      6,
      165,
      headerH - 9,
      `Briefkopf (0–${headerH} mm)`,
      'rgba(59, 130, 246, 0.03)',
      'rgba(59, 130, 246, 0.35)',
      'rgba(30, 64, 175, 0.7)',
      'above-right'
    );

    // Sichtfenster-Außenrahmen (20..105 mm, 45 mm hoch)
    ctx.save();
    ctx.strokeStyle = 'rgba(14, 116, 144, 0.5)';
    ctx.lineWidth = Math.max(0.9, 1.1 * scaleUnit);
    ctx.setLineDash([5 * scaleUnit, 3 * scaleUnit]);
    ctx.strokeRect(mmX(20), mmY(addrTop), mmX(85), mmY(45));
    ctx.restore();

    // Absenderzeile im Fenster (oben 5 mm – Label AUSSERHALB darüber, innen komplett frei!)
    drawGuideBox(
      25,
      addrTop,
      80,
      senderBottom - addrTop,
      `Absenderzeile (${addrTop}–${senderBottom} mm · ca. 7–8 pt)`,
      'rgba(245, 158, 11, 0.09)',
      'rgba(217, 119, 6, 0.55)',
      'rgba(146, 64, 14, 0.85)',
      'above-left',
      false
    );

    // Empfängeradresse im Sichtfenster (Label AUSSERHALB unterhalb, innen komplett frei!)
    drawGuideBox(
      25,
      recipientTop,
      80,
      addrBottom - recipientTop,
      `Empfängeradresse · Fenster 85×45 mm (${recipientTop.toFixed(0)}–${addrBottom} mm)`,
      'rgba(6, 182, 212, 0.05)',
      'rgba(8, 145, 178, 0.45)',
      'rgba(14, 116, 144, 0.82)',
      'below-left'
    );

    // Informationsblock rechts (Label AUSSERHALB darüber)
    drawGuideBox(
      125,
      infoTop,
      75,
      addrBottom - infoTop,
      `Infoblock · Datum / Kontakt`,
      'rgba(100, 116, 139, 0.04)',
      'rgba(100, 116, 139, 0.35)',
      'rgba(71, 85, 105, 0.78)',
      'above-left'
    );

    // Textbereich / Betreff-Startlinie (Label AUSSERHALB oben rechts, kollidiert nie mit Betreff oder Faltmarke!)
    drawGuideBox(
      25,
      textTop,
      165,
      266 - textTop,
      `Textbereich ab ${textTop} mm (Rand 25 / 20 mm)`,
      'rgba(148, 163, 184, 0.02)',
      'rgba(148, 163, 184, 0.3)',
      'rgba(100, 116, 139, 0.7)',
      'above-right'
    );

    // Fußzeile unten (Label AUSSERHALB oben rechts)
    drawGuideBox(
      25,
      270,
      165,
      17,
      `Fußzeile (ab 270 mm)`,
      'rgba(99, 102, 241, 0.03)',
      'rgba(99, 102, 241, 0.32)',
      'rgba(67, 56, 202, 0.72)',
      'above-right'
    );
  }

  ctx.restore();
}

/**
 * Zeichnet druckfertige Wochen-, Monats- und Jahresplaner-Tabellen.
 */
function drawPlannerOverlay(
  ctx: CanvasRenderingContext2D,
  layoutId: 'planner-meal-week' | 'planner-week-landscape' | 'planner-month' | 'planner-year',
  design: PageDesign,
  w: number,
  h: number
) {
  const accent = design.cardFrameColor || '#E5D0D2';
  const scaleUnit = Math.min(w, h) / 600;
  const lineCol = 'rgba(100, 116, 139, 0.42)';
  const textCol = '#334155';

  ctx.save();

  if (layoutId === 'planner-meal-week') {
    // Wie das Meal-Plan-Beispiel: Mo–So Zeilen × 4 Spalten
    const leftLabelW = w * 0.085;
    const marginX = w * 0.06;
    const topY = h * 0.145;
    const headerH = h * 0.042;
    const gridX = marginX + leftLabelW + w * 0.012;
    const gridW = w - gridX - marginX;
    const gridY = topY + headerH + h * 0.01;
    const gridH = h - gridY - h * 0.06;
    const cols = ['Frühstück', 'Mittagessen', 'Abendessen', 'Snacks'];
    const days = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
    const colW = gridW / cols.length;
    const rowH = gridH / days.length;

    // Spaltenköpfe
    ctx.font = `600 ${Math.max(9, Math.round(10.5 * scaleUnit))}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    cols.forEach((c, idx) => {
      const cx = gridX + idx * colW;
      ctx.fillStyle = accent;
      ctx.fillRect(cx + 1, topY, colW - 2, headerH);
      ctx.fillStyle = textCol;
      ctx.fillText(c, cx + colW / 2, topY + headerH / 2);
    });

    // Zeilenköpfe (Wochentage vertikal gedreht wie im Beispiel!)
    days.forEach((d, idx) => {
      const ry = gridY + idx * rowH;
      ctx.fillStyle = accent;
      ctx.fillRect(marginX, ry + 1, leftLabelW, rowH - 2);
      ctx.save();
      ctx.translate(marginX + leftLabelW / 2, ry + rowH / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = textCol;
      ctx.font = `600 ${Math.max(8.5, Math.round(9.5 * scaleUnit))}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillText(d, 0, 0);
      ctx.restore();
    });

    // Zellen-Raster
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = Math.max(0.8, 1 * scaleUnit);
    ctx.strokeRect(gridX, gridY, gridW, gridH);
    ctx.beginPath();
    for (let c = 1; c < cols.length; c++) {
      const x = gridX + c * colW;
      ctx.moveTo(x, gridY);
      ctx.lineTo(x, gridY + gridH);
    }
    for (let r = 1; r < days.length; r++) {
      const y = gridY + r * rowH;
      ctx.moveTo(gridX, y);
      ctx.lineTo(gridX + gridW, y);
    }
    ctx.stroke();
  } else if (layoutId === 'planner-week-landscape') {
    // A4 quer: 7 Tages-Spalten Mo–So + Notizen-Zeile unten
    const marginX = w * 0.045;
    const topY = h * 0.16;
    const headerH = h * 0.055;
    const gridW = w - marginX * 2;
    const notesH = h * 0.16;
    const gap = h * 0.025;
    const gridH = h - topY - headerH - notesH - gap - h * 0.055;
    const days = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
    const colW = gridW / 7;

    ctx.font = `700 ${Math.max(9, Math.round(10.5 * scaleUnit))}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    days.forEach((d, idx) => {
      const cx = marginX + idx * colW;
      ctx.fillStyle = accent;
      ctx.fillRect(cx + 1, topY, colW - 2, headerH);
      ctx.fillStyle = textCol;
      ctx.fillText(d, cx + colW / 2, topY + headerH / 2);
    });

    ctx.strokeStyle = lineCol;
    ctx.lineWidth = Math.max(0.8, 1 * scaleUnit);
    ctx.strokeRect(marginX, topY + headerH, gridW, gridH);
    ctx.beginPath();
    for (let c = 1; c < 7; c++) {
      const x = marginX + c * colW;
      ctx.moveTo(x, topY + headerH);
      ctx.lineTo(x, topY + headerH + gridH);
    }
    ctx.stroke();

    // Notizen-Box unten
    const notesY = topY + headerH + gridH + gap;
    ctx.fillStyle = accent;
    ctx.fillRect(marginX, notesY, gridW, h * 0.042);
    ctx.fillStyle = textCol;
    ctx.textAlign = 'left';
    ctx.fillText('Notizen & Wochenziele', marginX + 10 * scaleUnit, notesY + h * 0.021);
    ctx.strokeRect(marginX, notesY + h * 0.042, gridW, notesH - h * 0.042);
  } else if (layoutId === 'planner-month') {
    // A4 quer: 7 Spalten Mo–So × 5 Wochen + Notizspalte rechts
    const marginX = w * 0.04;
    const topY = h * 0.16;
    const headerH = h * 0.05;
    const notesW = w * 0.18;
    const gap = w * 0.02;
    const calW = w - marginX * 2 - notesW - gap;
    const calH = h - topY - headerH - h * 0.055;
    const days = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
    const colW = calW / 7;
    const rowH = calH / 5;

    ctx.font = `700 ${Math.max(9, Math.round(10.5 * scaleUnit))}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    days.forEach((d, idx) => {
      const cx = marginX + idx * colW;
      ctx.fillStyle = accent;
      ctx.fillRect(cx + 1, topY, colW - 2, headerH);
      ctx.fillStyle = textCol;
      ctx.fillText(d, cx + colW / 2, topY + headerH / 2);
    });

    ctx.strokeStyle = lineCol;
    ctx.lineWidth = Math.max(0.8, 1 * scaleUnit);
    ctx.strokeRect(marginX, topY + headerH, calW, calH);
    ctx.beginPath();
    for (let c = 1; c < 7; c++) {
      const x = marginX + c * colW;
      ctx.moveTo(x, topY + headerH);
      ctx.lineTo(x, topY + headerH + calH);
    }
    for (let r = 1; r < 5; r++) {
      const y = topY + headerH + r * rowH;
      ctx.moveTo(marginX, y);
      ctx.lineTo(marginX + calW, y);
    }
    ctx.stroke();

    // Notizspalte rechts
    const nx = marginX + calW + gap;
    ctx.fillStyle = accent;
    ctx.fillRect(nx, topY, notesW, headerH);
    ctx.fillStyle = textCol;
    ctx.fillText('Notizen', nx + notesW / 2, topY + headerH / 2);
    ctx.strokeRect(nx, topY + headerH, notesW, calH);
  } else if (layoutId === 'planner-year') {
    // A4 quer: 12 Monate im 4×3-Raster
    const marginX = w * 0.04;
    const topY = h * 0.15;
    const gapX = w * 0.018;
    const gapY = h * 0.025;
    const cols = 4;
    const rows = 3;
    const boxW = (w - marginX * 2 - gapX * (cols - 1)) / cols;
    const boxH = (h - topY - h * 0.055 - gapY * (rows - 1)) / rows;
    const headerH = boxH * 0.2;
    const months = [
      'Januar', 'Februar', 'März', 'April',
      'Mai', 'Juni', 'Juli', 'August',
      'September', 'Oktober', 'November', 'Dezember',
    ];

    ctx.font = `700 ${Math.max(9, Math.round(10 * scaleUnit))}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = Math.max(0.8, 0.95 * scaleUnit);

    months.forEach((m, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      const bx = marginX + c * (boxW + gapX);
      const by = topY + r * (boxH + gapY);
      ctx.fillStyle = accent;
      ctx.fillRect(bx, by, boxW, headerH);
      ctx.fillStyle = textCol;
      ctx.fillText(m, bx + boxW / 2, by + headerH / 2);
      ctx.strokeRect(bx, by, boxW, boxH);
    });
  }

  ctx.restore();
}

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

  if (
    layoutId === 'planner-meal-week' ||
    layoutId === 'planner-week-landscape' ||
    layoutId === 'planner-month' ||
    layoutId === 'planner-year'
  ) {
    drawPlannerOverlay(ctx, layoutId, design, w, h);
    return;
  }

  if (layoutId === 'letter-din5008-b' || layoutId === 'letter-din5008-a') {
    drawDin5008Overlay(
      ctx,
      layoutId === 'letter-din5008-b' ? 'B' : 'A',
      design,
      w,
      h,
      Boolean(options?.forExport)
    );
    return;
  }

  const forExport = Boolean(options?.forExport);
  const printMode: CardGuidesPrintMode = design.cardGuidesPrint ?? layout.defaultGuidesPrint;
  const frameStyle: CardFrameStyle = design.cardFrame ?? 'none';
  const frameColor = design.cardFrameColor ?? '#B8934A';
  const minDim = Math.min(w, h);
  const scaleUnit = minDim / 600;

  ctx.save();

  // 1. Optionaler dekorativer Rahmen innerhalb jeder Karten-Zone (wird immer mitgedruckt!)
  if (frameStyle !== 'none') {
    for (const zone of layout.zones) {
      if (zone.label?.includes('Abschnitt')) continue;
      const pad = Math.min(zone.w * w, zone.h * h) * 0.065;
      const rx = zone.x * w + pad;
      const ry = zone.y * h + pad;
      const rw = zone.w * w - pad * 2;
      const rh = zone.h * h - pad * 2;
      drawDecorativeFrame(ctx, frameStyle, frameColor, rx, ry, rw, rh, scaleUnit);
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
  const showScreenGuides = !forExport && design.cardGuidesVisible !== false;
  const shouldDrawFullLines = showScreenGuides || printMode === 'full-lines';
  const shouldDrawEdgeMarks = !showScreenGuides && printMode === 'edge-marks';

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
  if (showScreenGuides) {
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
  letterSpacing?: number;
  lineHeight?: number;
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
  tables?: Omit<TableAnnotation, 'id' | 'type'>[];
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
  {
    id: 'letterhead-business-din5008b',
    name: 'Geschäftsbrief / Briefkopf',
    occasion: 'Briefkopf',
    subtitle: 'DIN 5008 Form B · Faltmarken, Absenderzeile & Sichtfenster',
    previewGradient: 'linear-gradient(135deg, #f8fafc, #e2e8f0)',
    badge: 'DIN 5008 B',
    orientation: 'portrait',
    pageCount: 1,
    pages: {
      1: makeDesign({
        start: '#FFFFFF',
        end: '#FFFFFF',
        gradient: false,
        opacity: 100,
        intensity: 100,
        cardLayout: 'letter-din5008-b',
        cardGuidesPrint: 'edge-marks',
        cardFrame: 'none',
        motifs: [],
      }),
    },
    texts: [
      {
        pageNumber: 1,
        x: 25 / 210,
        y: 12 / 297,
        width: 110 / 210,
        text: 'MUSTERFIRMA GMBH',
        fontSize: 18,
        color: '#0F172A',
        fontFamily: 'Montserrat',
        isBold: true,
        textAlign: 'left',
      },
      {
        pageNumber: 1,
        x: 25 / 210,
        y: 22 / 297,
        width: 110 / 210,
        text: 'Beratung · Service · Lösungen',
        fontSize: 9.5,
        color: '#64748B',
        fontFamily: 'Montserrat',
        textAlign: 'left',
      },
      {
        pageNumber: 1,
        x: 25 / 210,
        y: 45.8 / 297,
        width: 80 / 210,
        text: 'Musterfirma GmbH · Musterstraße 1 · 12345 Musterstadt',
        fontSize: 7.5,
        color: '#475569',
        fontFamily: 'Helvetica',
        textAlign: 'left',
      },
      {
        pageNumber: 1,
        x: 25 / 210,
        y: 63 / 297,
        width: 80 / 210,
        text: 'Max Mustermann\nBeispielstraße 12\n54321 Beispielstadt',
        fontSize: 10.5,
        color: '#0F172A',
        fontFamily: 'Helvetica',
        textAlign: 'left',
      },
      {
        pageNumber: 1,
        x: 126 / 210,
        y: 51 / 297,
        width: 64 / 210,
        text: 'Datum: 06.12.2026\nTelefon: 01234 / 567890\nE-Mail: info@musterfirma.de',
        fontSize: 9,
        color: '#334155',
        fontFamily: 'Helvetica',
        textAlign: 'left',
      },
      {
        pageNumber: 1,
        x: 25 / 210,
        y: 100 / 297,
        width: 165 / 210,
        text: 'Betreff: Ihr Anliegen vom …',
        fontSize: 11.5,
        color: '#0F172A',
        fontFamily: 'Helvetica',
        isBold: true,
        textAlign: 'left',
      },
      {
        pageNumber: 1,
        x: 25 / 210,
        y: 113 / 297,
        width: 165 / 210,
        text: 'Sehr geehrte Damen und Herren,\n\nvielen Dank für Ihre Nachricht. Gerne senden wir Ihnen hiermit die gewünschten Unterlagen.\n\nMit freundlichen Grüßen\n\nIhr Name',
        fontSize: 10.5,
        color: '#1E293B',
        fontFamily: 'Helvetica',
        textAlign: 'left',
      },
      {
        pageNumber: 1,
        x: 25 / 210,
        y: 274 / 297,
        width: 165 / 210,
        text: 'Musterfirma GmbH · Musterstraße 1 · 12345 Musterstadt · Tel. 01234 567890 · IBAN DE00 0000 0000 0000 0000 00',
        fontSize: 7.5,
        color: '#64748B',
        fontFamily: 'Helvetica',
        textAlign: 'center',
      },
    ],
  },
  {
    id: 'letterhead-private-din5008b',
    name: 'Privatbrief (DIN 5008)',
    occasion: 'Briefkopf',
    subtitle: 'Schlichter Briefbogen mit Faltmarken & Fenster-Hilfe',
    previewGradient: 'linear-gradient(135deg, #fafaf9, #e7e5e4)',
    badge: 'DIN 5008 B',
    orientation: 'portrait',
    pageCount: 1,
    pages: {
      1: makeDesign({
        start: '#FFFFFF',
        end: '#FFFFFF',
        gradient: false,
        opacity: 100,
        intensity: 100,
        cardLayout: 'letter-din5008-b',
        cardGuidesPrint: 'edge-marks',
        cardFrame: 'none',
        motifs: [],
      }),
    },
    texts: [
      {
        pageNumber: 1,
        x: 115 / 210,
        y: 13 / 297,
        width: 75 / 210,
        text: 'Vorname Nachname\nMusterweg 5 · 12345 Musterstadt\nE-Mail: name@beispiel.de',
        fontSize: 9.5,
        color: '#334155',
        fontFamily: 'Helvetica',
        textAlign: 'right',
      },
      {
        pageNumber: 1,
        x: 25 / 210,
        y: 45.8 / 297,
        width: 80 / 210,
        text: 'Vorname Nachname · Musterweg 5 · 12345 Musterstadt',
        fontSize: 7.5,
        color: '#475569',
        fontFamily: 'Helvetica',
        textAlign: 'left',
      },
      {
        pageNumber: 1,
        x: 25 / 210,
        y: 63 / 297,
        width: 80 / 210,
        text: 'Empfänger Name\nStraße und Hausnummer\nPLZ Ort',
        fontSize: 10.5,
        color: '#0F172A',
        fontFamily: 'Helvetica',
        textAlign: 'left',
      },
      {
        pageNumber: 1,
        x: 126 / 210,
        y: 78 / 297,
        width: 64 / 210,
        text: 'Musterstadt, 06.12.2026',
        fontSize: 10,
        color: '#334155',
        fontFamily: 'Helvetica',
        textAlign: 'right',
      },
      {
        pageNumber: 1,
        x: 25 / 210,
        y: 100 / 297,
        width: 165 / 210,
        text: 'Betreff',
        fontSize: 11.5,
        color: '#0F172A',
        fontFamily: 'Helvetica',
        isBold: true,
        textAlign: 'left',
      },
      {
        pageNumber: 1,
        x: 25 / 210,
        y: 113 / 297,
        width: 165 / 210,
        text: 'Sehr geehrte Damen und Herren,\n\nhier steht Ihr Brieftext …\n\nMit freundlichen Grüßen\n\nVorname Nachname',
        fontSize: 10.5,
        color: '#1E293B',
        fontFamily: 'Helvetica',
        textAlign: 'left',
      },
    ],
  },

  // --- Menü-, Café- & Event-Vorlagen ---
  {
    id: 'menu-fine-dining-emerald',
    name: 'Fine-Dining-Menü (Gold)',
    occasion: 'Menü & Event',
    subtitle: 'Dunkelgrün mit Art-Déco-Goldrahmen & Zierlinien',
    previewGradient: 'linear-gradient(135deg, #133429, #1f4f3e)',
    badge: 'Menükarte',
    orientation: 'portrait',
    pageCount: 1,
    pages: {
      1: makeDesign({
        start: '#133429',
        end: '#1B4637',
        gradient: true,
        opacity: 100,
        intensity: 85,
        texture: 'linen',
        cardFrame: 'art-deco',
        cardFrameColor: '#D4B26A',
        motifs: [
          { symbol: 'line-sparkles', x: 0.16, y: 0.12, size: 0.08, color: '#D4B26A', opacity: 80 },
          { symbol: 'line-sparkles', x: 0.84, y: 0.88, size: 0.08, color: '#D4B26A', opacity: 80 },
          { symbol: 'line-divider-star', x: 0.5, y: 0.21, size: 0.36, color: '#D4B26A' },
          { symbol: 'line-divider-diamond', x: 0.5, y: 0.78, size: 0.3, color: '#D4B26A', opacity: 85 },
        ],
      }),
    },
    texts: [
      {
        pageNumber: 1,
        x: 0.15,
        y: 0.1,
        width: 0.7,
        text: 'MENU',
        fontSize: 34,
        color: '#E8CC88',
        fontFamily: 'Cinzel',
        isBold: true,
        textAlign: 'center',
        letterSpacing: 10,
      },
      {
        pageNumber: 1,
        x: 0.18,
        y: 0.26,
        width: 0.64,
        text: 'VORSPEISEN',
        fontSize: 12,
        color: '#D4B26A',
        fontFamily: 'Montserrat',
        isBold: true,
        textAlign: 'center',
        letterSpacing: 4,
      },
      {
        pageNumber: 1,
        x: 0.18,
        y: 0.31,
        width: 0.64,
        text: 'Kürbiscremesuppe mit gerösteten Kernen · 8,50 €\nBurrata auf Strauchtomaten & Basilikumöl · 12,90 €',
        fontSize: 11.5,
        color: '#F4EFE4',
        fontFamily: 'Playfair Display',
        textAlign: 'center',
        lineHeight: 1.65,
      },
      {
        pageNumber: 1,
        x: 0.18,
        y: 0.44,
        width: 0.64,
        text: 'HAUPTGÄNGE',
        fontSize: 12,
        color: '#D4B26A',
        fontFamily: 'Montserrat',
        isBold: true,
        textAlign: 'center',
        letterSpacing: 4,
      },
      {
        pageNumber: 1,
        x: 0.18,
        y: 0.49,
        width: 0.64,
        text: 'Rinderfilet an Rosmarinjus & Kartoffelgratin · 29,50 €\nGebratenes Zanderfilet auf Safranrisotto · 24,90 €\nTrüffel-Tagliatelle mit gereiftem Parmesan · 19,50 €',
        fontSize: 11.5,
        color: '#F4EFE4',
        fontFamily: 'Playfair Display',
        textAlign: 'center',
        lineHeight: 1.65,
      },
      {
        pageNumber: 1,
        x: 0.18,
        y: 0.66,
        width: 0.64,
        text: 'DESSERTS',
        fontSize: 12,
        color: '#D4B26A',
        fontFamily: 'Montserrat',
        isBold: true,
        textAlign: 'center',
        letterSpacing: 4,
      },
      {
        pageNumber: 1,
        x: 0.18,
        y: 0.71,
        width: 0.64,
        text: 'Crème Brûlée mit Bourbon-Vanille · 8,90 €\nWarmes Schokoladenküchlein & Beerensorbet · 9,50 €',
        fontSize: 11.5,
        color: '#F4EFE4',
        fontFamily: 'Playfair Display',
        textAlign: 'center',
        lineHeight: 1.65,
      },
      {
        pageNumber: 1,
        x: 0.2,
        y: 0.84,
        width: 0.6,
        text: 'RESTAURANT · BISTRO · GENUSS',
        fontSize: 9.5,
        color: '#C7B07B',
        fontFamily: 'Montserrat',
        textAlign: 'center',
        letterSpacing: 3,
      },
    ],
  },
  {
    id: 'menu-coffee-arch',
    name: 'Coffee & Café Menu',
    occasion: 'Menü & Event',
    subtitle: 'Terrakotta mit cremefarbenem Rundbogen & Kaffeetasse',
    previewGradient: 'linear-gradient(135deg, #9a4b32, #fbf6ee)',
    badge: 'Café-Karte',
    orientation: 'portrait',
    pageCount: 1,
    pages: {
      1: makeDesign({
        start: '#9A4B32',
        end: '#863E28',
        gradient: true,
        opacity: 100,
        intensity: 100,
        texture: 'kraft',
        backdropStyle: 'arch',
        backdropColor: '#FBF6EE',
        motifs: [
          { symbol: 'line-coffee', x: 0.5, y: 0.14, size: 0.13, color: '#9A4B32' },
          { symbol: 'line-wave', x: 0.5, y: 0.34, size: 0.34, color: '#C48A6A' },
          { symbol: 'line-cake-slice', x: 0.5, y: 0.87, size: 0.11, color: '#9A4B32', opacity: 85 },
        ],
      }),
    },
    texts: [
      {
        pageNumber: 1,
        x: 0.18,
        y: 0.21,
        width: 0.64,
        text: 'coffee',
        fontSize: 38,
        color: '#7C321D',
        fontFamily: 'Playfair Display',
        isBold: true,
        textAlign: 'center',
      },
      {
        pageNumber: 1,
        x: 0.18,
        y: 0.29,
        width: 0.64,
        text: 'M E N U',
        fontSize: 13,
        color: '#9A4B32',
        fontFamily: 'Montserrat',
        isBold: true,
        textAlign: 'center',
        letterSpacing: 5,
      },
      {
        pageNumber: 1,
        x: 0.16,
        y: 0.4,
        width: 0.68,
        text: 'HEISSGETRÄNKE',
        fontSize: 11.5,
        color: '#9A4B32',
        fontFamily: 'Montserrat',
        isBold: true,
        textAlign: 'left',
        letterSpacing: 3,
      },
      {
        pageNumber: 1,
        x: 0.16,
        y: 0.44,
        width: 0.68,
        text: 'Espresso / Doppelter Espresso ................... 2,60 € / 3,40 €\nCappuccino mit feinem Milchschaum ..................... 3,80 €\nFlat White (Hafer- oder Vollmilch) .................... 4,20 €\nLatte Macchiato Karamell .............................. 4,50 €',
        fontSize: 10.5,
        color: '#3D271E',
        fontFamily: 'Montserrat',
        textAlign: 'left',
        lineHeight: 1.65,
      },
      {
        pageNumber: 1,
        x: 0.16,
        y: 0.63,
        width: 0.68,
        text: 'KUCHEN & GEBÄCK',
        fontSize: 11.5,
        color: '#9A4B32',
        fontFamily: 'Montserrat',
        isBold: true,
        textAlign: 'left',
        letterSpacing: 3,
      },
      {
        pageNumber: 1,
        x: 0.16,
        y: 0.67,
        width: 0.68,
        text: 'Hausgemachter Käsekuchen .............................. 4,20 €\nZimtschnecke ofenwarm ................................. 3,60 €\nButtercroissant mit Marmelade ......................... 3,20 €',
        fontSize: 10.5,
        color: '#3D271E',
        fontFamily: 'Montserrat',
        textAlign: 'left',
        lineHeight: 1.65,
      },
    ],
  },
  {
    id: 'menu-kraft-botanical',
    name: 'Kraftpapier & Botanik',
    occasion: 'Menü & Event',
    subtitle: 'Kraftpapier-Look mit linker Spalte & Eukalyptus-Zweigen',
    previewGradient: 'linear-gradient(135deg, #c6a989, #b2906c)',
    badge: 'Botanik-Stil',
    orientation: 'portrait',
    pageCount: 1,
    pages: {
      1: makeDesign({
        start: '#CBB193',
        end: '#C2A584',
        gradient: true,
        opacity: 100,
        intensity: 80,
        texture: 'kraft',
        backdropStyle: 'split-left',
        backdropColor: '#B89876',
        cardFrame: 'thin',
        cardFrameColor: '#4A3828',
        motifs: [
          { symbol: 'line-floral-corner', x: 0.17, y: 0.14, size: 0.22, color: '#3B2B1F', opacity: 80 },
          { symbol: 'line-eucalyptus', x: 0.17, y: 0.84, size: 0.26, color: '#3B2B1F', opacity: 80, rotation: 18 },
        ],
      }),
    },
    texts: [
      {
        pageNumber: 1,
        x: 0.06,
        y: 0.42,
        width: 0.22,
        text: 'M E\nN U',
        fontSize: 28,
        color: '#2F2218',
        fontFamily: 'Cinzel',
        isBold: true,
        textAlign: 'center',
        letterSpacing: 4,
        lineHeight: 1.3,
      },
      {
        pageNumber: 1,
        x: 0.4,
        y: 0.14,
        width: 0.5,
        text: 'SALATE & BOWLS',
        fontSize: 12,
        color: '#2F2218',
        fontFamily: 'Montserrat',
        isBold: true,
        textAlign: 'left',
        letterSpacing: 3,
      },
      {
        pageNumber: 1,
        x: 0.4,
        y: 0.19,
        width: 0.5,
        text: 'Wildkräutersalat mit Ziegenkäse · 11,50 €\nBuddha Bowl mit Avocado & Quinoa · 13,90 €',
        fontSize: 11,
        color: '#3B2B1F',
        fontFamily: 'Playfair Display',
        textAlign: 'left',
        lineHeight: 1.65,
      },
      {
        pageNumber: 1,
        x: 0.4,
        y: 0.38,
        width: 0.5,
        text: 'HAUPTGERICHTE',
        fontSize: 12,
        color: '#2F2218',
        fontFamily: 'Montserrat',
        isBold: true,
        textAlign: 'left',
        letterSpacing: 3,
      },
      {
        pageNumber: 1,
        x: 0.4,
        y: 0.43,
        width: 0.5,
        text: 'Ofengemüse auf Kräuterpolenta · 16,50 €\nPasta mit Waldpilzen & Thymian · 17,90 €\nSauerteig-Flammkuchen klassisch · 12,50 €',
        fontSize: 11,
        color: '#3B2B1F',
        fontFamily: 'Playfair Display',
        textAlign: 'left',
        lineHeight: 1.65,
      },
      {
        pageNumber: 1,
        x: 0.4,
        y: 0.67,
        width: 0.5,
        text: 'GETRÄNKE',
        fontSize: 12,
        color: '#2F2218',
        fontFamily: 'Montserrat',
        isBold: true,
        textAlign: 'left',
        letterSpacing: 3,
      },
      {
        pageNumber: 1,
        x: 0.4,
        y: 0.72,
        width: 0.5,
        text: 'Hausgemachte Zitronen-Minz-Limo · 4,50 €\nBio-Apfelschorle naturtrüb · 3,90 €\nGrauburgunder trocken 0,2 l · 6,80 €',
        fontSize: 11,
        color: '#3B2B1F',
        fontFamily: 'Playfair Display',
        textAlign: 'left',
        lineHeight: 1.65,
      },
    ],
  },
  {
    id: 'menu-dinner-party-cream',
    name: 'Dinner-Party-Menü',
    occasion: 'Menü & Event',
    subtitle: 'Minimalistisches Creme mit Botanik-Ecken & Schreibschrift',
    previewGradient: 'linear-gradient(135deg, #faf7f2, #efe8dc)',
    badge: 'Event-Menü',
    orientation: 'portrait',
    pageCount: 1,
    pages: {
      1: makeDesign({
        start: '#FAF7F2',
        end: '#F5EFE6',
        gradient: true,
        opacity: 100,
        intensity: 65,
        texture: 'linen',
        cardFrame: 'corner-stars',
        cardFrameColor: '#9C8A6E',
        motifs: [
          { symbol: 'line-vine', x: 0.15, y: 0.12, size: 0.2, color: '#6B7A62', opacity: 75, rotation: 90 },
          { symbol: 'line-vine', x: 0.85, y: 0.88, size: 0.2, color: '#6B7A62', opacity: 75, rotation: 270 },
          { symbol: 'line-cutlery', x: 0.5, y: 0.12, size: 0.1, color: '#9C8A6E', opacity: 85 },
        ],
      }),
    },
    texts: [
      {
        pageNumber: 1,
        x: 0.16,
        y: 0.18,
        width: 0.68,
        text: 'Dinner Party',
        fontSize: 36,
        color: '#2F362C',
        fontFamily: 'Dancing Script',
        isBold: true,
        textAlign: 'center',
      },
      {
        pageNumber: 1,
        x: 0.18,
        y: 0.27,
        width: 0.64,
        text: 'MENÜFOLGE',
        fontSize: 11,
        color: '#8C7A5B',
        fontFamily: 'Montserrat',
        isBold: true,
        textAlign: 'center',
        letterSpacing: 6,
      },
      {
        pageNumber: 1,
        x: 0.18,
        y: 0.36,
        width: 0.64,
        text: 'APERITIF\nWinzersekt & Rosmarin-Spritz\n\nVORSPEISE\nCarpaccio von der Roten Bete mit Walnüssen\n\nHAUPTGANG\nGeschmorte Ochsenbäckchen oder Pilzrisotto\n\nDESSERT\nTiramisu nach Hausrezept',
        fontSize: 12,
        color: '#333830',
        fontFamily: 'Playfair Display',
        textAlign: 'center',
        lineHeight: 1.6,
      },
    ],
  },
  {
    id: 'menu-cocktail-chalkboard',
    name: 'Cocktail- & Barkarte',
    occasion: 'Menü & Event',
    subtitle: 'Dunkle Schiefertafel mit goldenem Cocktailglas & Funken',
    previewGradient: 'linear-gradient(135deg, #1b2026, #2c3440)',
    badge: 'Barkarte',
    orientation: 'portrait',
    pageCount: 1,
    pages: {
      1: makeDesign({
        start: '#1B2026',
        end: '#262D36',
        gradient: true,
        opacity: 100,
        intensity: 90,
        texture: 'chalkboard',
        cardFrame: 'double',
        cardFrameColor: '#E0BE74',
        motifs: [
          { symbol: 'line-cocktail', x: 0.5, y: 0.14, size: 0.14, color: '#E0BE74' },
          { symbol: 'line-divider-star', x: 0.5, y: 0.32, size: 0.36, color: '#E0BE74' },
          { symbol: 'line-sparkles', x: 0.18, y: 0.2, size: 0.08, color: '#E0BE74', opacity: 70 },
          { symbol: 'line-sparkles', x: 0.82, y: 0.2, size: 0.08, color: '#E0BE74', opacity: 70 },
        ],
      }),
    },
    texts: [
      {
        pageNumber: 1,
        x: 0.15,
        y: 0.22,
        width: 0.7,
        text: 'COCKTAILS',
        fontSize: 30,
        color: '#F5DC98',
        fontFamily: 'Cinzel',
        isBold: true,
        textAlign: 'center',
        letterSpacing: 7,
      },
      {
        pageNumber: 1,
        x: 0.16,
        y: 0.38,
        width: 0.68,
        text: 'SIGNATURE DRINKS',
        fontSize: 11.5,
        color: '#E0BE74',
        fontFamily: 'Montserrat',
        isBold: true,
        textAlign: 'center',
        letterSpacing: 4,
      },
      {
        pageNumber: 1,
        x: 0.16,
        y: 0.44,
        width: 0.68,
        text: 'Gin Basil Smash · Frisches Basilikum, Zitrone · 10,50 €\nEspresso Martini · Vodka, Kaffeelikör, Espresso · 11,00 €\nAperol Spritz · Prosecco, Soda, Orange · 7,90 €\nMoscow Mule · Vodka, Ginger Beer, Limette · 9,80 €',
        fontSize: 11,
        color: '#F1F5F9',
        fontFamily: 'Montserrat',
        textAlign: 'center',
        lineHeight: 1.75,
      },
      {
        pageNumber: 1,
        x: 0.16,
        y: 0.69,
        width: 0.68,
        text: 'ALKOHOLFREI',
        fontSize: 11.5,
        color: '#E0BE74',
        fontFamily: 'Montserrat',
        isBold: true,
        textAlign: 'center',
        letterSpacing: 4,
      },
      {
        pageNumber: 1,
        x: 0.16,
        y: 0.74,
        width: 0.68,
        text: 'Virgin Mojito · Minze, Limette, Rohrzucker · 6,90 €\nMaracuja-Ingwer-Cooler · 6,50 €',
        fontSize: 11,
        color: '#F1F5F9',
        fontFamily: 'Montserrat',
        textAlign: 'center',
        lineHeight: 1.75,
      },
    ],
  },
  {
    id: 'menu-catering-crossed',
    name: 'Gala- & Catering-Menü',
    occasion: 'Menü & Event',
    subtitle: 'Tiefes Petrol mit gekreuztem Goldrahmen',
    previewGradient: 'linear-gradient(135deg, #0b3c49, #135465)',
    badge: 'Gekreuzt',
    orientation: 'portrait',
    pageCount: 1,
    pages: {
      1: makeDesign({
        start: '#0B3C49',
        end: '#124E5E',
        gradient: true,
        opacity: 100,
        intensity: 85,
        cardFrame: 'crossed',
        cardFrameColor: '#E5BD73',
        motifs: [
          { symbol: 'line-divider-diamond', x: 0.5, y: 0.24, size: 0.3, color: '#E5BD73' },
          { symbol: 'line-vine', x: 0.86, y: 0.18, size: 0.22, color: '#E5F2F0', opacity: 50 },
          { symbol: 'line-vine', x: 0.14, y: 0.82, size: 0.22, color: '#E5F2F0', opacity: 50, rotation: 180 },
        ],
      }),
    },
    texts: [
      {
        pageNumber: 1,
        x: 0.14,
        y: 0.1,
        width: 0.72,
        text: 'Private Catering',
        fontSize: 34,
        color: '#F0CF85',
        fontFamily: 'Dancing Script',
        isBold: true,
        textAlign: 'center',
      },
      {
        pageNumber: 1,
        x: 0.18,
        y: 0.18,
        width: 0.64,
        text: 'MENU',
        fontSize: 14,
        color: '#F0CF85',
        fontFamily: 'Cinzel',
        isBold: true,
        textAlign: 'center',
        letterSpacing: 6,
      },
      {
        pageNumber: 1,
        x: 0.18,
        y: 0.3,
        width: 0.64,
        text: 'VORSPEISEN\nBruschetta · Ziegenkäse-Tarte · Garnelen-Cocktail\n\nHAUPTGÄNGE\nLachsfilet an Dillsoße · Rinderfilet-Medaillons\n\nDESSERTS\nSchokoladenkuchen · Beeren-Kompott',
        fontSize: 12,
        color: '#F1F7F8',
        fontFamily: 'Playfair Display',
        textAlign: 'center',
        lineHeight: 1.65,
      },
    ],
  },
  {
    id: 'letterhead-diagonal-modern',
    name: 'Briefkopf Diagonal (Modern)',
    occasion: 'Briefkopf',
    subtitle: 'Moderner Schräg-Akzent links + DIN-5008-Faltmarken',
    previewGradient: 'linear-gradient(135deg, #d7c3be, #f6f1ef)',
    badge: 'Modern',
    orientation: 'portrait',
    pageCount: 1,
    pages: {
      1: makeDesign({
        start: '#F6F1EF',
        end: '#EFE7E4',
        gradient: true,
        opacity: 100,
        intensity: 80,
        texture: 'linen',
        backdropStyle: 'diagonal-left',
        backdropColor: '#CFB6B0',
        cardLayout: 'letter-din5008-b',
        cardGuidesPrint: 'edge-marks',
        motifs: [],
      }),
    },
    texts: [
      {
        pageNumber: 1,
        x: 118 / 210,
        y: 13 / 297,
        width: 72 / 210,
        text: 'STUDIO MUSTER\nBERATUNG & DESIGN',
        fontSize: 13,
        color: '#292524',
        fontFamily: 'Montserrat',
        isBold: true,
        textAlign: 'right',
        letterSpacing: 2,
      },
      {
        pageNumber: 1,
        x: 25 / 210,
        y: 45.8 / 297,
        width: 80 / 210,
        text: 'Studio Muster · Musterweg 1 · 12345 Musterstadt',
        fontSize: 7.5,
        color: '#57534E',
        fontFamily: 'Helvetica',
        textAlign: 'left',
      },
      {
        pageNumber: 1,
        x: 25 / 210,
        y: 63 / 297,
        width: 80 / 210,
        text: 'Empfänger Name\nStraße 10\n12345 Stadt',
        fontSize: 10.5,
        color: '#1C1917',
        fontFamily: 'Helvetica',
        textAlign: 'left',
      },
      {
        pageNumber: 1,
        x: 115 / 210,
        y: 274 / 297,
        width: 75 / 210,
        text: 'www.beispiel.de\nMusterweg 1 · 12345 Musterstadt',
        fontSize: 8,
        color: '#57534E',
        fontFamily: 'Helvetica',
        textAlign: 'right',
      },
    ],
  },

  // --- Planer & Kalender (frei bearbeitbare Tabellen) ---
  {
    id: 'planner-meal-week-preset',
    name: 'Wochenplan / Meal Plan',
    occasion: 'Planer & Kalender',
    subtitle: 'Mo–So × 4 Spalten — Tabelle voll anpassbar (Spalten, Zeilen, Farben)',
    previewGradient: 'linear-gradient(135deg, #ffffff, #e5d0d2)',
    badge: 'Wochenplan',
    orientation: 'portrait',
    pageCount: 1,
    pages: {
      1: makeDesign({
        start: '#FFFFFF',
        end: '#FFFFFF',
        gradient: false,
        opacity: 100,
        intensity: 100,
        cardLayout: 'none',
        motifs: [],
      }),
    },
    texts: [
      {
        pageNumber: 1,
        x: 0.15,
        y: 0.04,
        width: 0.7,
        text: 'Wochenplan',
        fontSize: 34,
        color: '#334155',
        fontFamily: 'Dancing Script',
        isBold: true,
        textAlign: 'center',
      },
    ],
    tables: [
      {
        pageNumber: 1,
        x: 0.06,
        y: 0.14,
        width: 0.88,
        height: 0.8,
        rows: 7,
        cols: 4,
        showColHeaders: true,
        colHeaders: ['Frühstück', 'Mittag', 'Abend', 'Snacks'],
        showRowHeaders: true,
        rowHeaders: ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'],
        rotateRowHeaders: true,
        cells: {},
        headerBgColor: '#E8D5D7',
        headerTextColor: '#334155',
        cellBgColor: '#FFFFFF',
        borderColor: '#94A3B8',
        borderWidth: 1,
        fontSize: 10,
      },
    ],
  },
  {
    id: 'planner-week-landscape-preset',
    name: 'Wochenplaner (quer)',
    occasion: 'Planer & Kalender',
    subtitle: '7 Tages-Spalten Mo–So + Notizen & Wochenziele — voll bearbeitbar',
    previewGradient: 'linear-gradient(135deg, #ffffff, #c8d8cc)',
    badge: 'A4 quer',
    orientation: 'landscape',
    pageCount: 1,
    pages: {
      1: makeDesign({
        start: '#FFFFFF',
        end: '#FFFFFF',
        gradient: false,
        opacity: 100,
        intensity: 100,
        cardLayout: 'none',
        motifs: [],
      }),
    },
    texts: [
      {
        pageNumber: 1,
        x: 0.05,
        y: 0.05,
        width: 0.5,
        text: 'WOCHENPLANER',
        fontSize: 22,
        color: '#1E293B',
        fontFamily: 'Montserrat',
        isBold: true,
        textAlign: 'left',
        letterSpacing: 4,
      },
      {
        pageNumber: 1,
        x: 0.65,
        y: 0.065,
        width: 0.3,
        text: 'KW ____ · Monat __________',
        fontSize: 11,
        color: '#64748B',
        fontFamily: 'Montserrat',
        textAlign: 'right',
      },
    ],
    tables: [
      {
        pageNumber: 1,
        x: 0.04,
        y: 0.14,
        width: 0.92,
        height: 0.56,
        rows: 1,
        cols: 7,
        showColHeaders: true,
        colHeaders: ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'],
        showRowHeaders: false,
        rowHeaders: [],
        cells: {},
        headerBgColor: '#CFE0D4',
        headerTextColor: '#1E293B',
        cellBgColor: '#FFFFFF',
        borderColor: '#94A3B8',
        borderWidth: 1,
        fontSize: 10,
      },
      {
        pageNumber: 1,
        x: 0.04,
        y: 0.73,
        width: 0.92,
        height: 0.22,
        rows: 1,
        cols: 2,
        showColHeaders: true,
        colHeaders: ['Notizen', 'Wochenziele'],
        showRowHeaders: false,
        rowHeaders: [],
        cells: {},
        headerBgColor: '#E2ECE5',
        headerTextColor: '#1E293B',
        cellBgColor: '#FFFFFF',
        borderColor: '#94A3B8',
        borderWidth: 1,
        fontSize: 10,
      },
    ],
  },
  {
    id: 'planner-month-preset',
    name: 'Monatsplaner / Kalender',
    occasion: 'Planer & Kalender',
    subtitle: 'Mo–So × 5 Wochen + Notizspalte rechts — voll bearbeitbar',
    previewGradient: 'linear-gradient(135deg, #ffffff, #cbddf0)',
    badge: 'Monatsplan',
    orientation: 'landscape',
    pageCount: 1,
    pages: {
      1: makeDesign({
        start: '#FFFFFF',
        end: '#FFFFFF',
        gradient: false,
        opacity: 100,
        intensity: 100,
        cardLayout: 'none',
        motifs: [],
      }),
    },
    texts: [
      {
        pageNumber: 1,
        x: 0.04,
        y: 0.05,
        width: 0.55,
        text: 'MONATSPLANER',
        fontSize: 22,
        color: '#1E3A5F',
        fontFamily: 'Montserrat',
        isBold: true,
        textAlign: 'left',
        letterSpacing: 4,
      },
      {
        pageNumber: 1,
        x: 0.64,
        y: 0.065,
        width: 0.32,
        text: 'Monat: ______________  2027',
        fontSize: 11.5,
        color: '#475569',
        fontFamily: 'Montserrat',
        textAlign: 'right',
      },
    ],
    tables: [
      {
        pageNumber: 1,
        x: 0.04,
        y: 0.14,
        width: 0.72,
        height: 0.8,
        rows: 5,
        cols: 7,
        showColHeaders: true,
        colHeaders: ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'],
        showRowHeaders: false,
        rowHeaders: [],
        cells: {},
        headerBgColor: '#D4E4F7',
        headerTextColor: '#1E3A5F',
        cellBgColor: '#FFFFFF',
        borderColor: '#94A3B8',
        borderWidth: 1,
        fontSize: 10,
      },
      {
        pageNumber: 1,
        x: 0.78,
        y: 0.14,
        width: 0.18,
        height: 0.8,
        rows: 1,
        cols: 1,
        showColHeaders: true,
        colHeaders: ['Notizen & Ziele'],
        showRowHeaders: false,
        rowHeaders: [],
        cells: {},
        headerBgColor: '#E2EDF9',
        headerTextColor: '#1E3A5F',
        cellBgColor: '#FFFFFF',
        borderColor: '#94A3B8',
        borderWidth: 1,
        fontSize: 10,
      },
    ],
  },
  {
    id: 'planner-year-preset',
    name: 'Jahresübersicht (12 Monate)',
    occasion: 'Planer & Kalender',
    subtitle: 'Alle 12 Monate Jan–Dez im 4×3-Raster — voll bearbeitbar',
    previewGradient: 'linear-gradient(135deg, #ffffff, #e8dfc8)',
    badge: 'Jahresplan',
    orientation: 'landscape',
    pageCount: 1,
    pages: {
      1: makeDesign({
        start: '#FFFFFF',
        end: '#FFFFFF',
        gradient: false,
        opacity: 100,
        intensity: 100,
        cardLayout: 'none',
        motifs: [],
      }),
    },
    texts: [
      {
        pageNumber: 1,
        x: 0.04,
        y: 0.045,
        width: 0.92,
        text: 'JAHRESÜBERSICHT 2027',
        fontSize: 22,
        color: '#334155',
        fontFamily: 'Cinzel',
        isBold: true,
        textAlign: 'center',
        letterSpacing: 5,
      },
    ],
    tables: [
      {
        pageNumber: 1,
        x: 0.04,
        y: 0.14,
        width: 0.92,
        height: 0.8,
        rows: 3,
        cols: 4,
        showColHeaders: false,
        colHeaders: [],
        showRowHeaders: false,
        rowHeaders: [],
        cells: {
          '0-0': 'Januar',
          '0-1': 'Februar',
          '0-2': 'März',
          '0-3': 'April',
          '1-0': 'Mai',
          '1-1': 'Juni',
          '1-2': 'Juli',
          '1-3': 'August',
          '2-0': 'September',
          '2-1': 'Oktober',
          '2-2': 'November',
          '2-3': 'Dezember',
        },
        headerBgColor: '#ECE3CE',
        headerTextColor: '#334155',
        cellBgColor: '#FFFFFF',
        borderColor: '#94A3B8',
        borderWidth: 1,
        fontSize: 11,
      },
    ],
  },
];

export type { Motif };
