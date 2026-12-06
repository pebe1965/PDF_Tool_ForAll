import festiveMotifs from '../assets/festive-motifs.json';
import {
  drawCardLayoutOverlay,
  type CardFrameStyle,
  type CardGuidesPrintMode,
  type CardLayoutId,
} from './cardTemplates';

export interface Motif {
  symbol: string;
  x: number;
  y: number;
  size: number;
  style?: 'original' | 'silhouette';
  color?: string;
  opacity?: number;
  /** Drehung in Grad (0..360) */
  rotation?: number;
}

export type PaperPattern =
  | 'none'
  | 'lined-narrow'
  | 'lined-wide'
  | 'grid-small'
  | 'grid-large'
  | 'dotted';

export interface PageDesign {
  start: string;
  end: string;
  gradient: boolean;
  opacity: number;
  intensity: number;
  motifs: Motif[];
  locked: boolean;
  /** Papier-Lineatur (liniert, kariert, Punktraster) */
  pattern?: PaperPattern;
  /** true (Standard) = Linien werden mit ins PDF gespeichert/gedruckt; false = nur Schreibhilfe im Zeichenmodus */
  patternPrint?: boolean;
  /** Karten- oder A4-Mehrfachnutzen-Layout (Falt-/Schneidelinien) */
  cardLayout?: CardLayoutId;
  /** Wie Falt-/Schneidelinien beim Export gedruckt werden */
  cardGuidesPrint?: CardGuidesPrintMode;
  /** true (Standard) = Zonen-Hilfen & Beschriftungen am Bildschirm anzeigen; false = reine Druckvorschau */
  cardGuidesVisible?: boolean;
  /** Dekorativer Rahmen je Kartenfeld */
  cardFrame?: CardFrameStyle;
  /** Farbe des Kartenrahmens */
  cardFrameColor?: string;
}

// Earlier projects store a plain hex colour.
export type PageBackground = string | PageDesign;
export type PageBackgrounds = Record<number, PageBackground>;

export function asDesign(background: PageBackground): PageDesign {
  return typeof background === 'string'
    ? { start: background, end: '#ffffff', gradient: false, opacity: 100, intensity: 100, motifs: [], locked: false }
    : background;
}

export const gradients = [
  ['Tannenwald', '#195744', '#f4e8c2'],
  ['Winterabend', '#344477', '#e5eafa'],
  ['Frühlingswiese', '#87c8a5', '#fff0be'],
  ['Rosengarten', '#cb7895', '#fff1de'],
  ['Mitternacht', '#242440', '#c7a563'],
  ['Sommerhimmel', '#8ec5ef', '#fff4cf'],
];

export const occasions: Record<string, [string, string][]> = {
  Weihnachten: [['🕯️', 'Kerze'], ['Christbaumkugel', 'Christbaumkugel'], ['🎄', 'Tannenbaum'], ['⭐', 'Stern'], ['🎁', 'Geschenk']],
  Ostern: [['🥚', 'Ei'], ['🐇', 'Hase'], ['🌷', 'Tulpe']],
  Silvester: [['🎆', 'Feuerwerk'], ['🥂', 'Sektgläser'], ['🍀', 'Glücksklee']],
  Geburtstag: [['🎂', 'Torte'], ['🎈', 'Luftballon'], ['🎉', 'Konfetti']],
  Geburt: [['🧸', 'Teddybär'], ['🍼', 'Fläschchen'], ['👣', 'Fußabdrücke']],
  Hochzeit: [['💍', 'Ring'], ['💐', 'Brautstrauß'], ['🕊️', 'Taube']],
  Einschulung: [['🎒', 'Schulranzen'], ['✏️', 'Bleistift'], ['📚', 'Bücher']],
  Laternenfest: [['🏮', 'Laterne'], ['🌙', 'Mond'], ['✨', 'Sterne']],
  Sommerfest: [['🌻', 'Sonnenblume'], ['☀️', 'Sonne'], ['🦋', 'Schmetterling']],
};

// Artwork attribution is included in public/licenses/festive-motifs.txt.
const motifPaths = new Map(Object.entries(festiveMotifs).map(([symbol, layers]) =>
  [symbol, layers.map(layer => ({ fill: layer.fill, path: new Path2D(layer.path) }))] as const
));

function paintMotif(ctx: CanvasRenderingContext2D, motif: Motif, size: number, baseColor: string) {
  const tint = motif.style === 'silhouette' ? motif.color ?? baseColor : undefined;
  if (motif.symbol === 'Christbaumkugel') {
    ctx.scale(size, size);
    ctx.strokeStyle = tint ?? '#ab803e';
    ctx.lineWidth = .025;
    ctx.strokeRect(-.055, -.47, .11, .16);
    ctx.fillStyle = tint ?? '#be3846';
    ctx.beginPath();
    ctx.arc(0, .07, .37, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = tint ?? '#f1cd83';
    ctx.fillRect(-.10, -.34, .20, .08);
    ctx.fillRect(-.36, .04, .72, .07);
    return;
  }
  ctx.translate(-size / 2, -size / 2);
  ctx.scale(size / 36, size / 36);
  for (const layer of motifPaths.get(motif.symbol) ?? []) {
    ctx.fillStyle = tint ?? layer.fill;
    ctx.fill(layer.path);
  }
}

function drawPaperPattern(
  ctx: CanvasRenderingContext2D,
  pattern: PaperPattern,
  w: number,
  h: number
) {
  if (!pattern || pattern === 'none') return;
  ctx.save();
  // True A4 proportions: 210mm x 297mm -> px per mm
  const pxPerMm = w / 210;
  const lineWidth = Math.max(0.7, pxPerMm * 0.22);

  if (pattern === 'lined-narrow' || pattern === 'lined-wide') {
    const stepMm = pattern === 'lined-narrow' ? 7 : 10.5;
    const step = stepMm * pxPerMm;
    const topMargin = 22 * pxPerMm;
    const bottomMargin = 16 * pxPerMm;
    const sideMargin = 14 * pxPerMm;
    ctx.strokeStyle = 'rgba(100, 149, 210, 0.36)';
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    for (let y = topMargin; y <= h - bottomMargin; y += step) {
      const py = Math.round(y) + 0.5;
      ctx.moveTo(sideMargin, py);
      ctx.lineTo(w - sideMargin, py);
    }
    ctx.stroke();
    // Subtle red left margin line like classic writing paper
    ctx.strokeStyle = 'rgba(220, 95, 110, 0.28)';
    ctx.beginPath();
    const marginX = Math.round(24 * pxPerMm) + 0.5;
    ctx.moveTo(marginX, 0);
    ctx.lineTo(marginX, h);
    ctx.stroke();
  } else if (pattern === 'grid-small' || pattern === 'grid-large') {
    const stepMm = pattern === 'grid-small' ? 5 : 10;
    const step = stepMm * pxPerMm;
    const margin = 10 * pxPerMm;
    ctx.strokeStyle = 'rgba(100, 149, 210, 0.30)';
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    for (let x = margin; x <= w - margin + 0.5; x += step) {
      const px = Math.round(x) + 0.5;
      ctx.moveTo(px, margin);
      ctx.lineTo(px, h - margin);
    }
    for (let y = margin; y <= h - margin + 0.5; y += step) {
      const py = Math.round(y) + 0.5;
      ctx.moveTo(margin, py);
      ctx.lineTo(w - margin, py);
    }
    ctx.stroke();
  } else if (pattern === 'dotted') {
    const step = 6 * pxPerMm;
    const margin = 12 * pxPerMm;
    const radius = Math.max(0.8, pxPerMm * 0.32);
    ctx.fillStyle = 'rgba(100, 130, 175, 0.42)';
    for (let y = margin; y <= h - margin + 0.5; y += step) {
      for (let x = margin; x <= w - margin + 0.5; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

export function drawDesign(
  ctx: CanvasRenderingContext2D,
  design: PageDesign,
  w: number,
  h: number,
  options?: { forExport?: boolean; showGuidePattern?: boolean }
) {
  ctx.save();
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  const tone = (shift: number, blend: number) => {
    const start = (parseInt(design.start.slice(1), 16) >> shift) & 255;
    const end = (parseInt(design.end.slice(1), 16) >> shift) & 255;
    return Math.round(255 + (start + (end - start) * blend - 255) * design.opacity / 100);
  };
  const color = (blend: number) => `rgb(${[16, 8, 0].map(shift => tone(shift, blend)).join(',')})`;
  if (design.gradient) {
    const gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, color(0));
    gradient.addColorStop(1, color(design.intensity / 100));
    ctx.fillStyle = gradient;
  } else {
    ctx.fillStyle = color(0);
  }
  ctx.fillRect(0, 0, w, h);
  const shouldDrawPattern =
    design.pattern &&
    design.pattern !== 'none' &&
    (design.patternPrint !== false || (!options?.forExport && options?.showGuidePattern));
  if (shouldDrawPattern && design.pattern) {
    drawPaperPattern(ctx, design.pattern, w, h);
  }
  for (const motif of design.motifs) {
    const opacity = Math.max(0, Math.min(100, motif.opacity ?? 100)) / 100;
    const size = Math.min(w, h) * motif.size;
    if (!opacity || !(size > 0)) continue;
    ctx.save();
    ctx.translate(w * motif.x, h * motif.y);
    if (motif.rotation) {
      ctx.rotate((motif.rotation * Math.PI) / 180);
    }
    if (opacity === 1) {
      paintMotif(ctx, motif, size, design.start);
    } else {
      // Composite the finished illustration once, so overlapping colour areas
      // have the same opacity as the rest of the motif.
      const layer = document.createElement('canvas');
      const side = Math.max(1, Math.ceil(size));
      layer.width = layer.height = side;
      const layerCtx = layer.getContext('2d')!;
      layerCtx.translate(side / 2, side / 2);
      paintMotif(layerCtx, motif, side, design.start);
      ctx.globalAlpha = opacity;
      ctx.drawImage(layer, -size / 2, -size / 2, size, size);
    }
    ctx.restore();
  }
  if (design.cardLayout && design.cardLayout !== 'none') {
    drawCardLayoutOverlay(ctx, design, w, h, { forExport: options?.forExport });
  }
  ctx.restore();
}

export function designCanvas(
  design: PageDesign,
  width: number,
  height: number,
  options?: { forExport?: boolean }
) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  drawDesign(canvas.getContext('2d')!, design, canvas.width, canvas.height, {
    forExport: options?.forExport ?? true,
  });
  return canvas;
}
