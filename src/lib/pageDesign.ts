import festiveMotifs from '../assets/festive-motifs.json';
import {
  drawCardLayoutOverlay,
  drawDecorativeFrame,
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

export type PaperTexture = 'none' | 'kraft' | 'linen' | 'chalkboard' | 'watercolor';
export type BackdropStyle =
  | 'none'
  | 'arch'
  | 'split-left'
  | 'split-top'
  | 'waves'
  | 'diagonal-left';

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
  /** Material-Textur (Kraftpapier, Leinen, Schiefertafel, Aquarell) */
  texture?: PaperTexture;
  /** Dekorative Hintergrund-Fläche (Rundbogen, Spalte links, Kopfbalken, Wellen) */
  backdropStyle?: BackdropStyle;
  /** Farbe der Hintergrund-Fläche */
  backdropColor?: string;
  /** Karten- oder A4-Mehrfachnutzen-Layout (Falt-/Schneidelinien) */
  cardLayout?: CardLayoutId;
  /** Wie Falt-/Schneidelinien beim Export gedruckt werden */
  cardGuidesPrint?: CardGuidesPrintMode;
  /** true (Standard) = Zonen-Hilfen & Beschriftungen am Bildschirm anzeigen; false = reine Druckvorschau */
  cardGuidesVisible?: boolean;
  /** Dekorativer Rahmen je Kartenfeld (oder ganze Seite, falls kein Layout gewählt) */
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

export const LINE_ART_SYMBOLS = new Set([
  'line-eucalyptus',
  'line-vine',
  'line-floral-corner',
  'line-laurel',
  'line-divider-star',
  'line-divider-diamond',
  'line-wave',
  'line-sparkles',
  'line-artdeco-corner',
  'line-coffee',
  'line-wine',
  'line-cutlery',
  'line-cocktail',
  'line-cake-slice',
]);

export function isLineArtSymbol(symbol: string): boolean {
  return LINE_ART_SYMBOLS.has(symbol);
}

export const occasions: Record<string, [string, string][]> = {
  'Botanik & Line-Art': [
    ['line-eucalyptus', 'Eukalyptus'],
    ['line-vine', 'Blatt-Ranke'],
    ['line-floral-corner', 'Blüten-Ecke'],
    ['line-laurel', 'Lorbeerkranz'],
  ],
  'Ornamente & Trenner': [
    ['line-divider-star', 'Zierlinie Stern'],
    ['line-divider-diamond', 'Zierlinie Raute'],
    ['line-wave', 'Wellenlinie'],
    ['line-sparkles', 'Funken-Sterne'],
    ['line-artdeco-corner', 'Art-Déco-Ecke'],
  ],
  'Kulinarik & Café': [
    ['line-coffee', 'Kaffeetasse'],
    ['line-wine', 'Weinglas'],
    ['line-cutlery', 'Besteck'],
    ['line-cocktail', 'Cocktailglas'],
    ['line-cake-slice', 'Tortenstück'],
  ],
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

function paintLineArtMotif(ctx: CanvasRenderingContext2D, symbol: string, size: number, color: string) {
  ctx.save();
  ctx.scale(size, size);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 0.026;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawLeaf = (x: number, y: number, angle: number, len: number, wid: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, -wid, len, 0);
    ctx.quadraticCurveTo(len * 0.5, wid, 0, 0);
    ctx.stroke();
    ctx.restore();
  };

  const drawStar4 = (cx: number, cy: number, r: number) => {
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

  switch (symbol) {
    case 'line-eucalyptus': {
      ctx.beginPath();
      ctx.moveTo(-0.08, 0.44);
      ctx.quadraticCurveTo(0.06, 0.05, 0.02, -0.42);
      ctx.stroke();
      const pairs = [
        { y: 0.28, x: -0.02, s: 0.16 },
        { y: 0.1, x: 0.02, s: 0.17 },
        { y: -0.08, x: 0.03, s: 0.15 },
        { y: -0.25, x: 0.03, s: 0.12 },
      ];
      for (const p of pairs) {
        drawLeaf(p.x, p.y, -2.55, p.s, p.s * 0.48);
        drawLeaf(p.x, p.y, -0.58, p.s, p.s * 0.48);
      }
      drawLeaf(0.02, -0.38, -Math.PI / 2, 0.13, 0.055);
      break;
    }
    case 'line-vine': {
      ctx.beginPath();
      ctx.moveTo(-0.36, 0.36);
      ctx.bezierCurveTo(-0.15, 0.05, 0.15, 0.08, 0.36, -0.36);
      ctx.stroke();
      drawLeaf(-0.22, 0.2, -2.2, 0.18, 0.075);
      drawLeaf(-0.1, 0.08, 0.4, 0.17, 0.07);
      drawLeaf(0.05, -0.02, -2.1, 0.16, 0.068);
      drawLeaf(0.18, -0.14, 0.35, 0.15, 0.062);
      drawLeaf(0.28, -0.26, -1.8, 0.13, 0.052);
      break;
    }
    case 'line-floral-corner': {
      ctx.beginPath();
      ctx.moveTo(-0.4, 0.35);
      ctx.quadraticCurveTo(-0.38, -0.38, 0.35, -0.4);
      ctx.stroke();
      // Kleine Blüte in der Ecke
      const fx = -0.22;
      const fy = -0.22;
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.ellipse(fx + Math.cos(a) * 0.08, fy + Math.sin(a) * 0.08, 0.065, 0.04, a, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(fx, fy, 0.032, 0, Math.PI * 2);
      ctx.fill();
      drawLeaf(-0.34, 0.04, -1.1, 0.18, 0.065);
      drawLeaf(0.04, -0.34, 0.45, 0.18, 0.065);
      break;
    }
    case 'line-laurel': {
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.beginPath();
        ctx.arc(0, 0, 0.35, Math.PI * 0.68, Math.PI * 1.42);
        ctx.stroke();
        for (let i = 0; i < 5; i++) {
          const a = Math.PI * (0.76 + i * 0.15);
          const lx = Math.cos(a) * 0.35;
          const ly = Math.sin(a) * 0.35;
          drawLeaf(lx, ly, a - 0.55, 0.13, 0.05);
          drawLeaf(lx, ly, a + 0.55, 0.11, 0.042);
        }
        ctx.restore();
      }
      drawStar4(0, -0.38, 0.075);
      break;
    }
    case 'line-divider-star': {
      ctx.lineWidth = 0.022;
      ctx.beginPath();
      ctx.moveTo(-0.46, 0);
      ctx.lineTo(-0.11, 0);
      ctx.moveTo(0.11, 0);
      ctx.lineTo(0.46, 0);
      ctx.stroke();
      drawStar4(0, 0, 0.09);
      ctx.beginPath();
      ctx.arc(-0.16, 0, 0.018, 0, Math.PI * 2);
      ctx.arc(0.16, 0, 0.018, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'line-divider-diamond': {
      ctx.lineWidth = 0.022;
      ctx.beginPath();
      ctx.moveTo(-0.46, 0);
      ctx.lineTo(-0.1, 0);
      ctx.moveTo(0.1, 0);
      ctx.lineTo(0.46, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -0.08);
      ctx.lineTo(0.08, 0);
      ctx.lineTo(0, 0.08);
      ctx.lineTo(-0.08, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -0.04);
      ctx.lineTo(0.04, 0);
      ctx.lineTo(0, 0.04);
      ctx.lineTo(-0.04, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'line-wave': {
      ctx.lineWidth = 0.026;
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const t = i / 40;
        const x = -0.45 + t * 0.9;
        const y = Math.sin(t * Math.PI * 6) * 0.065;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      break;
    }
    case 'line-sparkles': {
      drawStar4(-0.08, -0.06, 0.22);
      drawStar4(0.24, -0.22, 0.11);
      drawStar4(0.22, 0.2, 0.13);
      drawStar4(-0.26, 0.22, 0.075);
      break;
    }
    case 'line-artdeco-corner': {
      ctx.lineWidth = 0.024;
      ctx.beginPath();
      ctx.moveTo(-0.42, 0.38);
      ctx.lineTo(-0.42, -0.42);
      ctx.lineTo(0.38, -0.42);
      ctx.moveTo(-0.32, 0.24);
      ctx.lineTo(-0.32, -0.32);
      ctx.lineTo(0.24, -0.32);
      ctx.moveTo(-0.42, -0.22);
      ctx.lineTo(-0.22, -0.42);
      ctx.stroke();
      drawStar4(-0.24, -0.24, 0.065);
      break;
    }
    case 'line-coffee': {
      // Tasse
      ctx.beginPath();
      ctx.moveTo(-0.28, -0.08);
      ctx.lineTo(-0.22, 0.24);
      ctx.quadraticCurveTo(0, 0.34, 0.22, 0.24);
      ctx.lineTo(0.28, -0.08);
      ctx.closePath();
      ctx.stroke();
      // Henkel
      ctx.beginPath();
      ctx.arc(0.27, 0.06, 0.11, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
      // Untertasse
      ctx.beginPath();
      ctx.moveTo(-0.36, 0.34);
      ctx.quadraticCurveTo(0, 0.42, 0.36, 0.34);
      ctx.stroke();
      // Dampf
      for (const sx of [-0.1, 0, 0.1]) {
        ctx.beginPath();
        ctx.moveTo(sx, -0.16);
        ctx.quadraticCurveTo(sx - 0.04, -0.25, sx, -0.34);
        ctx.stroke();
      }
      break;
    }
    case 'line-wine': {
      ctx.beginPath();
      ctx.moveTo(-0.18, -0.38);
      ctx.lineTo(0.18, -0.38);
      ctx.quadraticCurveTo(0.22, 0.04, 0, 0.08);
      ctx.quadraticCurveTo(-0.22, 0.04, -0.18, -0.38);
      ctx.moveTo(0, 0.08);
      ctx.lineTo(0, 0.38);
      ctx.moveTo(-0.16, 0.38);
      ctx.lineTo(0.16, 0.38);
      ctx.moveTo(-0.15, -0.14);
      ctx.quadraticCurveTo(0, -0.1, 0.15, -0.14);
      ctx.stroke();
      break;
    }
    case 'line-cutlery': {
      // Gabel links
      ctx.beginPath();
      ctx.moveTo(-0.16, 0.38);
      ctx.lineTo(-0.16, -0.06);
      ctx.moveTo(-0.24, -0.36);
      ctx.lineTo(-0.24, -0.12);
      ctx.quadraticCurveTo(-0.16, -0.02, -0.08, -0.12);
      ctx.lineTo(-0.08, -0.36);
      ctx.moveTo(-0.16, -0.36);
      ctx.lineTo(-0.16, -0.06);
      // Messer rechts
      ctx.moveTo(0.16, 0.38);
      ctx.lineTo(0.16, -0.36);
      ctx.quadraticCurveTo(0.3, -0.2, 0.24, 0.06);
      ctx.lineTo(0.16, 0.06);
      ctx.stroke();
      break;
    }
    case 'line-cocktail': {
      ctx.beginPath();
      ctx.moveTo(-0.3, -0.3);
      ctx.lineTo(0.3, -0.3);
      ctx.lineTo(0, 0.04);
      ctx.closePath();
      ctx.moveTo(0, 0.04);
      ctx.lineTo(0, 0.36);
      ctx.moveTo(-0.16, 0.36);
      ctx.lineTo(0.16, 0.36);
      ctx.moveTo(-0.18, -0.18);
      ctx.lineTo(0.18, -0.18);
      // Strohhalm / Olive
      ctx.moveTo(0.06, -0.18);
      ctx.lineTo(0.24, -0.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0.15, -0.29, 0.045, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'line-cake-slice': {
      ctx.beginPath();
      ctx.moveTo(-0.34, 0.28);
      ctx.lineTo(0.34, 0.28);
      ctx.lineTo(0.34, -0.06);
      ctx.lineTo(-0.34, -0.06);
      ctx.closePath();
      ctx.moveTo(-0.34, -0.06);
      ctx.lineTo(0.12, -0.28);
      ctx.lineTo(0.34, -0.06);
      // Creme-Schicht
      ctx.moveTo(-0.34, 0.1);
      ctx.lineTo(0.34, 0.1);
      ctx.stroke();
      // Kirsche oben
      ctx.beginPath();
      ctx.arc(0.06, -0.32, 0.06, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

function paintMotif(ctx: CanvasRenderingContext2D, motif: Motif, size: number, baseColor: string) {
  if (isLineArtSymbol(motif.symbol)) {
    paintLineArtMotif(ctx, motif.symbol, size, motif.color ?? '#B8934A');
    return;
  }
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

function drawPaperTexture(
  ctx: CanvasRenderingContext2D,
  texture: PaperTexture,
  w: number,
  h: number
) {
  if (!texture || texture === 'none') return;
  ctx.save();
  // Deterministischer Pseudo-Zufall, damit Textur nie flackert
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const scaleUnit = Math.min(w, h) / 600;

  if (texture === 'kraft') {
    // Feine Papierfasern & zarte Sprenkel
    for (let i = 0; i < 420; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = (2 + rand() * 8) * scaleUnit;
      const ang = rand() * Math.PI * 2;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,248,235,0.18)' : 'rgba(92,62,32,0.12)';
      ctx.lineWidth = Math.max(0.5, 0.7 * scaleUnit);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(84,54,24,0.12)' : 'rgba(255,245,230,0.15)';
      ctx.fillRect(rand() * w, rand() * h, 1.5 * scaleUnit, 1.5 * scaleUnit);
    }
  } else if (texture === 'linen') {
    const step = Math.max(4, 6 * scaleUnit);
    ctx.strokeStyle = 'rgba(100, 90, 75, 0.055)';
    ctx.lineWidth = Math.max(0.5, 0.65 * scaleUnit);
    ctx.beginPath();
    for (let x = 0; x < w; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = 0; y < h; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
  } else if (texture === 'chalkboard') {
    // Weiche Kreide-Wischspuren für dunkle Menükarten
    for (let i = 0; i < 18; i++) {
      const cx = rand() * w;
      const cy = rand() * h;
      const r = (0.14 + rand() * 0.25) * Math.min(w, h);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, 'rgba(255,255,255,0.045)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    for (let i = 0; i < 300; i++) {
      ctx.fillStyle = 'rgba(255,255,255,0.055)';
      ctx.fillRect(rand() * w, rand() * h, 1.3 * scaleUnit, 1.3 * scaleUnit);
    }
  } else if (texture === 'watercolor') {
    const spots = [
      { x: 0.14, y: 0.12, r: 0.42, c: 'rgba(255,255,255,0.22)' },
      { x: 0.88, y: 0.22, r: 0.36, c: 'rgba(255,244,225,0.22)' },
      { x: 0.2, y: 0.86, r: 0.44, c: 'rgba(255,255,255,0.18)' },
      { x: 0.82, y: 0.84, r: 0.38, c: 'rgba(230,240,255,0.18)' },
    ];
    for (const s of spots) {
      const cx = s.x * w;
      const cy = s.y * h;
      const r = s.r * Math.min(w, h);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, s.c);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
  }
  ctx.restore();
}

function drawBackdropShape(
  ctx: CanvasRenderingContext2D,
  style: BackdropStyle,
  color: string,
  w: number,
  h: number
) {
  if (!style || style === 'none') return;
  ctx.save();
  ctx.fillStyle = color;
  if (style === 'arch') {
    // Großer Rundbogen im Zentrum (wie Coffee Menu)
    const mx = w * 0.08;
    const my = h * 0.06;
    const bw = w - mx * 2;
    const bh = h - my * 2;
    const rx = bw / 2;
    const ry = Math.min(bh * 0.32, rx);
    ctx.beginPath();
    ctx.moveTo(mx, my + bh);
    ctx.lineTo(mx, my + ry);
    ctx.ellipse(mx + rx, my + ry, rx, ry, 0, Math.PI, 0, false);
    ctx.lineTo(mx + bw, my + bh);
    ctx.closePath();
    ctx.fill();
  } else if (style === 'split-left') {
    ctx.fillRect(0, 0, w * 0.34, h);
  } else if (style === 'split-top') {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h * 0.22);
    ctx.quadraticCurveTo(w * 0.5, h * 0.27, 0, h * 0.22);
    ctx.closePath();
    ctx.fill();
  } else if (style === 'waves') {
    // Sanfte organische Welle oben & unten
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h * 0.13);
    ctx.bezierCurveTo(w * 0.72, h * 0.2, w * 0.28, h * 0.06, 0, h * 0.15);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(w, h);
    ctx.lineTo(w, h * 0.86);
    ctx.bezierCurveTo(w * 0.68, h * 0.94, w * 0.32, h * 0.81, 0, h * 0.9);
    ctx.closePath();
    ctx.fill();
  } else if (style === 'diagonal-left') {
    // Zwei überlappende schräge Flächen am linken Rand (wie moderner Corporate-Briefkopf)
    ctx.save();
    ctx.globalAlpha = 0.78;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.36);
    ctx.lineTo(w * 0.44, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.95;
    ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
    ctx.shadowBlur = Math.min(w, h) * 0.03;
    ctx.shadowOffsetX = Math.min(w, h) * 0.01;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.42, 0);
    ctx.lineTo(0, h * 0.56);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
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
  if (design.texture && design.texture !== 'none') {
    drawPaperTexture(ctx, design.texture, w, h);
  }
  if (design.backdropStyle && design.backdropStyle !== 'none') {
    drawBackdropShape(ctx, design.backdropStyle, design.backdropColor ?? '#FBF7F0', w, h);
  }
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
  } else if (design.cardFrame && design.cardFrame !== 'none') {
    const pad = Math.min(w, h) * 0.055;
    drawDecorativeFrame(
      ctx,
      design.cardFrame,
      design.cardFrameColor ?? '#B8934A',
      pad,
      pad,
      w - pad * 2,
      h - pad * 2,
      Math.min(w, h) / 600
    );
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
