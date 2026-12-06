import type { ShapeAnnotation, ShapePoint, ShapeType } from '../types/pdf';

export const EXTENDED_DESIGN_SHAPES: {
  id: ShapeType;
  label: string;
  defaultColor: string;
  defaultFill: string;
  width: number;
  height: number;
}[] = [
  { id: 'pill', label: 'Kapsel', defaultColor: '#4F46E5', defaultFill: '#E0E7FF', width: 0.34, height: 0.09 },
  { id: 'pill-right', label: 'Halb-Kapsel rechts', defaultColor: '#0284C7', defaultFill: '#DBEAFE', width: 0.38, height: 0.14 },
  { id: 'pill-left', label: 'Halb-Kapsel links', defaultColor: '#0284C7', defaultFill: '#DBEAFE', width: 0.38, height: 0.14 },
  { id: 'arch', label: 'Rundbogen', defaultColor: '#9A4B32', defaultFill: '#FEF3C7', width: 0.28, height: 0.3 },
  { id: 'callout', label: 'Hinweis-Box', defaultColor: '#7C3AED', defaultFill: '#F3E8FF', width: 0.34, height: 0.16 },
  { id: 'parallelogram', label: 'Diagonal-Banner', defaultColor: '#B45309', defaultFill: '#FDE68A', width: 0.36, height: 0.11 },
  { id: 'diamond', label: 'Raute', defaultColor: '#0D9488', defaultFill: '#CCFBF1', width: 0.18, height: 0.14 },
  { id: 'hexagon', label: 'Sechseck', defaultColor: '#4F46E5', defaultFill: '#E0E7FF', width: 0.18, height: 0.14 },
  { id: 'star', label: 'Stern', defaultColor: '#D97706', defaultFill: '#FEF08A', width: 0.16, height: 0.13 },
  { id: 'badge', label: 'Siegel / Badge', defaultColor: '#DB2777', defaultFill: '#FCE7F3', width: 0.17, height: 0.14 },
  { id: 'heart', label: 'Herz', defaultColor: '#E11D48', defaultFill: '#FFE4E6', width: 0.16, height: 0.13 },
];

export function isExtendedDesignShape(shapeType: ShapeType): boolean {
  return EXTENDED_DESIGN_SHAPES.some((s) => s.id === shapeType);
}

/**
 * Erzeugt einen präzisen SVG-Path-String (auch direkt nutzbar für Canvas Path2D)
 * für alle 11 erweiterten Design-Formen.
 */
export function buildExtendedShapeSvgPath(
  shapeType: ShapeType,
  w: number,
  h: number,
  pad: number = 2
): string {
  const x = pad;
  const y = pad;
  const rw = Math.max(4, w - pad * 2);
  const rh = Math.max(4, h - pad * 2);
  const cx = x + rw / 2;
  const cy = y + rh / 2;
  const f = (n: number) => n.toFixed(2);

  switch (shapeType) {
    case 'pill': {
      const r = Math.min(rw, rh) / 2;
      return `M ${f(x + r)} ${f(y)} H ${f(x + rw - r)} A ${f(r)} ${f(r)} 0 0 1 ${f(x + rw - r)} ${f(y + rh)} H ${f(x + r)} A ${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(y)} Z`;
    }
    case 'pill-right': {
      const r = Math.min(rw * 0.48, rh / 2);
      return `M ${f(x)} ${f(y)} H ${f(x + rw - r)} A ${f(r)} ${f(r)} 0 0 1 ${f(x + rw - r)} ${f(y + rh)} H ${f(x)} Z`;
    }
    case 'pill-left': {
      const r = Math.min(rw * 0.48, rh / 2);
      return `M ${f(x + r)} ${f(y)} H ${f(x + rw)} V ${f(y + rh)} H ${f(x + r)} A ${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(y)} Z`;
    }
    case 'arch': {
      const rx = rw / 2;
      const ry = Math.min(rh * 0.46, rw / 2);
      return `M ${f(x)} ${f(y + rh)} V ${f(y + ry)} A ${f(rx)} ${f(ry)} 0 0 1 ${f(x + rw)} ${f(y + ry)} V ${f(y + rh)} Z`;
    }
    case 'callout': {
      const tailH = Math.min(rh * 0.22, 18);
      const tailW = Math.min(rw * 0.16, 20);
      const boxH = Math.max(8, rh - tailH);
      const r = Math.min(10, boxH / 3, rw / 6);
      return [
        `M ${f(x + r)} ${f(y)}`,
        `H ${f(x + rw - r)}`,
        `Q ${f(x + rw)} ${f(y)} ${f(x + rw)} ${f(y + r)}`,
        `V ${f(y + boxH - r)}`,
        `Q ${f(x + rw)} ${f(y + boxH)} ${f(x + rw - r)} ${f(y + boxH)}`,
        `H ${f(cx + tailW / 2)}`,
        `L ${f(cx)} ${f(y + rh)}`,
        `L ${f(cx - tailW / 2)} ${f(y + boxH)}`,
        `H ${f(x + r)}`,
        `Q ${f(x)} ${f(y + boxH)} ${f(x)} ${f(y + boxH - r)}`,
        `V ${f(y + r)}`,
        `Q ${f(x)} ${f(y)} ${f(x + r)} ${f(y)} Z`,
      ].join(' ');
    }
    case 'parallelogram': {
      const skew = Math.min(rw * 0.16, rh * 0.55);
      return `M ${f(x + skew)} ${f(y)} L ${f(x + rw)} ${f(y)} L ${f(x + rw - skew)} ${f(y + rh)} L ${f(x)} ${f(y + rh)} Z`;
    }
    case 'diamond': {
      return `M ${f(cx)} ${f(y)} L ${f(x + rw)} ${f(cy)} L ${f(cx)} ${f(y + rh)} L ${f(x)} ${f(cy)} Z`;
    }
    case 'hexagon': {
      const dx = rw * 0.24;
      return `M ${f(x + dx)} ${f(y)} L ${f(x + rw - dx)} ${f(y)} L ${f(x + rw)} ${f(cy)} L ${f(x + rw - dx)} ${f(y + rh)} L ${f(x + dx)} ${f(y + rh)} L ${f(x)} ${f(cy)} Z`;
    }
    case 'star': {
      const pts: string[] = [];
      const rx = rw / 2;
      const ry = rh / 2;
      for (let i = 0; i < 10; i++) {
        const ratio = i % 2 === 0 ? 1 : 0.42;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        pts.push(`${i === 0 ? 'M' : 'L'} ${f(cx + Math.cos(a) * rx * ratio)} ${f(cy + Math.sin(a) * ry * ratio)}`);
      }
      return pts.join(' ') + ' Z';
    }
    case 'badge': {
      const pts: string[] = [];
      const spikes = 14;
      const rx = rw / 2;
      const ry = rh / 2;
      for (let i = 0; i < spikes * 2; i++) {
        const ratio = i % 2 === 0 ? 1 : 0.84;
        const a = -Math.PI / 2 + (i * Math.PI) / spikes;
        pts.push(`${i === 0 ? 'M' : 'L'} ${f(cx + Math.cos(a) * rx * ratio)} ${f(cy + Math.sin(a) * ry * ratio)}`);
      }
      return pts.join(' ') + ' Z';
    }
    case 'heart': {
      const topY = y + rh * 0.28;
      return [
        `M ${f(cx)} ${f(y + rh * 0.96)}`,
        `C ${f(x + rw * 0.08)} ${f(y + rh * 0.66)}, ${f(x)} ${f(y + rh * 0.36)}, ${f(x + rw * 0.04)} ${f(topY)}`,
        `C ${f(x + rw * 0.08)} ${f(y + rh * 0.04)}, ${f(x + rw * 0.42)} ${f(y + rh * 0.02)}, ${f(cx)} ${f(y + rh * 0.28)}`,
        `C ${f(x + rw * 0.58)} ${f(y + rh * 0.02)}, ${f(x + rw * 0.92)} ${f(y + rh * 0.04)}, ${f(x + rw * 0.96)} ${f(topY)}`,
        `C ${f(x + rw)} ${f(y + rh * 0.36)}, ${f(x + rw * 0.92)} ${f(y + rh * 0.66)}, ${f(cx)} ${f(y + rh * 0.96)} Z`,
      ].join(' ');
    }
    default:
      return `M ${f(x)} ${f(y)} H ${f(x + rw)} V ${f(y + rh)} H ${f(x)} Z`;
  }
}

export const STANDARD_SHAPE_COLORS = [
  '#000000',
  '#374151',
  '#6B7280',
  '#FFFFFF',
  '#0071E3',
  '#4F46E5',
  '#7C3AED',
  '#DB2777',
  '#E02020',
  '#EA580C',
  '#D97706',
  '#107C41',
  '#0D9488',
  '#0284C7',
];

export const PASTEL_SHAPE_COLORS = [
  '#F8FAFC',
  '#FEF3C7',
  '#FDE68A',
  '#FFEDD5',
  '#FECACA',
  '#FCE7F3',
  '#F3E8FF',
  '#E0E7FF',
  '#DBEAFE',
  '#CFFAFE',
  '#D1FAE5',
  '#DCFCE7',
  '#ECFCCB',
  '#F5F5F4',
];

export interface ShapeGradientPreset {
  id: string;
  name: string;
  start: string;
  end: string;
  angle: number;
}

export const SHAPE_GRADIENT_PRESETS: ShapeGradientPreset[] = [
  { id: 'ocean', name: 'Ozean', start: '#0071E3', end: '#38BDF8', angle: 135 },
  { id: 'sunset', name: 'Sonnenuntergang', start: '#F97316', end: '#EC4899', angle: 135 },
  { id: 'spring', name: 'Frühling', start: '#86EFAC', end: '#FEF08A', angle: 135 },
  { id: 'lavender', name: 'Lavendel', start: '#C4B5FD', end: '#FBCFE8', angle: 135 },
  { id: 'peach', name: 'Pfirsich', start: '#FDBA74', end: '#FECDD3', angle: 135 },
  { id: 'sky', name: 'Himmel', start: '#BAE6FD', end: '#E0E7FF', angle: 135 },
  { id: 'gold', name: 'Goldschimmer', start: '#FDE68A', end: '#D97706', angle: 135 },
  { id: 'aurora', name: 'Nordlicht', start: '#2DD4BF', end: '#6366F1', angle: 135 },
  { id: 'rosegold', name: 'Roségold', start: '#F5D0FE', end: '#FDA4AF', angle: 135 },
  { id: 'forest', name: 'Tannenwald', start: '#14532D', end: '#34D399', angle: 135 },
  { id: 'midnight', name: 'Mitternacht', start: '#1E1B4B', end: '#4338CA', angle: 135 },
  { id: 'paper', name: 'Warmes Papier', start: '#FFFBEB', end: '#F3E8D2', angle: 180 },
];

export function hexToRgbObj(hex: string): { r: number; g: number; b: number } {
  const clean = (hex || '#000000').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 0, g: 0, b: 0 };
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/** Mixes two hex colors with ratio 0..1 (0 = hexA, 1 = hexB) */
export function mixHexColors(hexA: string, hexB: string, ratio: number): string {
  const t = Math.max(0, Math.min(1, ratio));
  const a = hexToRgbObj(hexA);
  const b = hexToRgbObj(hexB);
  return rgbToHex(
    a.r + (b.r - a.r) * t,
    a.g + (b.g - a.g) * t,
    a.b + (b.b - a.b) * t
  );
}

export function hexToRgbaCss(hex: string, opacityPercent: number): string {
  const { r, g, b } = hexToRgbObj(hex);
  const a = Math.max(0, Math.min(100, opacityPercent)) / 100;
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/** Returns CSS background value for a shape's fill (solid or gradient) with opacity */
export function getShapeFillCss(sh: ShapeAnnotation): string {
  if (!sh.isFilled) return 'transparent';
  const opacity = sh.fillOpacity !== undefined ? sh.fillOpacity : 100;
  const start = sh.fillColor || sh.color || '#0071E3';
  if (sh.fillType === 'gradient') {
    const end = sh.fillColorEnd || '#FFFFFF';
    const angle = sh.fillGradientAngle !== undefined ? sh.fillGradientAngle : 135;
    return `linear-gradient(${angle}deg, ${hexToRgbaCss(start, opacity)}, ${hexToRgbaCss(end, opacity)})`;
  }
  return hexToRgbaCss(start, opacity);
}

/** Returns CSS background value for a Farbbalken (RedactionAnnotation with method === 'fill') */
export function getFillBarCss(bar: {
  color?: string;
  fillType?: 'solid' | 'gradient';
  fillColorEnd?: string;
  fillGradientAngle?: number;
  fillOpacity?: number;
}): string {
  const opacity = bar.fillOpacity !== undefined ? bar.fillOpacity : 100;
  const start = bar.color || '#000000';
  if (bar.fillType === 'gradient') {
    const end = bar.fillColorEnd || '#374151';
    const angle = bar.fillGradientAngle !== undefined ? bar.fillGradientAngle : 135;
    return `linear-gradient(${angle}deg, ${hexToRgbaCss(start, opacity)}, ${hexToRgbaCss(end, opacity)})`;
  }
  return hexToRgbaCss(start, opacity);
}

export const DEFAULT_ARROW_POINTS: ShapePoint[] = [
  { x: 0.06, y: 0.5 },
  { x: 0.94, y: 0.5 },
];

export function getArrowPoints(sh: ShapeAnnotation): ShapePoint[] {
  if (sh.arrowPoints && sh.arrowPoints.length >= 2) {
    return sh.arrowPoints;
  }
  return DEFAULT_ARROW_POINTS;
}

/** Inserts a new control point at the midpoint of the longest segment */
export function addArrowControlPoint(points: ShapePoint[]): ShapePoint[] {
  if (points.length < 2) return [...DEFAULT_ARROW_POINTS];
  let bestIdx = 0;
  let bestLen = -1;
  for (let i = 0; i < points.length - 1; i++) {
    const dx = points[i + 1].x - points[i].x;
    const dy = points[i + 1].y - points[i].y;
    const len = dx * dx + dy * dy;
    if (len > bestLen) {
      bestLen = len;
      bestIdx = i;
    }
  }
  const a = points[bestIdx];
  const b = points[bestIdx + 1];
  const mid: ShapePoint = {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  };
  return [...points.slice(0, bestIdx + 1), mid, ...points.slice(bestIdx + 1)];
}

/** Removes the last interior control point (keeps at least 2 endpoints) */
export function removeArrowControlPoint(points: ShapePoint[]): ShapePoint[] {
  if (points.length <= 2) return points;
  const removeIdx = points.length - 2;
  return [...points.slice(0, removeIdx), ...points.slice(removeIdx + 1)];
}

interface CubicSegment {
  cp1: { x: number; y: number };
  cp2: { x: number; y: number };
  end: { x: number; y: number };
}

/**
 * Computes smooth Catmull-Rom cubic Bezier segments passing directly through all points.
 */
function computeSmoothSegments(pts: { x: number; y: number }[]): CubicSegment[] {
  const segs: CubicSegment[] = [];
  const n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(n - 1, i + 2)];
    segs.push({
      cp1: {
        x: p1.x + (p2.x - p0.x) / 6,
        y: p1.y + (p2.y - p0.y) / 6,
      },
      cp2: {
        x: p2.x - (p3.x - p1.x) / 6,
        y: p2.y - (p3.y - p1.y) / 6,
      },
      end: p2,
    });
  }
  return segs;
}

/** Builds SVG path data for the arrow shaft and arrowheads in pixel coordinates (w x h) */
export function buildArrowSvgPaths(
  points: ShapePoint[],
  w: number,
  h: number,
  strokeWidthPx: number,
  direction: 'end' | 'start' | 'both' = 'end',
  curved: boolean = true
): { shaftPath: string; headPaths: string[] } {
  const pts = points.map((p) => ({ x: p.x * w, y: p.y * h }));
  if (pts.length < 2) return { shaftPath: '', headPaths: [] };

  const useSmooth = curved && pts.length >= 3;
  let shaftPath = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  let startTangentAngle: number;
  let endTangentAngle: number;

  if (useSmooth) {
    const segs = computeSmoothSegments(pts);
    for (const seg of segs) {
      shaftPath += ` C ${seg.cp1.x.toFixed(2)} ${seg.cp1.y.toFixed(2)}, ${seg.cp2.x.toFixed(2)} ${seg.cp2.y.toFixed(2)}, ${seg.end.x.toFixed(2)} ${seg.end.y.toFixed(2)}`;
    }
    const firstSeg = segs[0];
    const lastSeg = segs[segs.length - 1];
    startTangentAngle = Math.atan2(pts[0].y - firstSeg.cp1.y, pts[0].x - firstSeg.cp1.x);
    endTangentAngle = Math.atan2(lastSeg.end.y - lastSeg.cp2.y, lastSeg.end.x - lastSeg.cp2.x);
  } else {
    for (let i = 1; i < pts.length; i++) {
      shaftPath += ` L ${pts[i].x.toFixed(2)} ${pts[i].y.toFixed(2)}`;
    }
    startTangentAngle = Math.atan2(pts[0].y - pts[1].y, pts[0].x - pts[1].x);
    const last = pts[pts.length - 1];
    const prev = pts[pts.length - 2];
    endTangentAngle = Math.atan2(last.y - prev.y, last.x - prev.x);
  }

  const headLen = Math.max(10, Math.min(Math.min(w, h) * 0.45, strokeWidthPx * 3.6 + 8));
  const headSpread = Math.PI / 6; // 30°

  const makeHead = (tip: { x: number; y: number }, angle: number) => {
    const x1 = tip.x - headLen * Math.cos(angle - headSpread);
    const y1 = tip.y - headLen * Math.sin(angle - headSpread);
    const x2 = tip.x - headLen * Math.cos(angle + headSpread);
    const y2 = tip.y - headLen * Math.sin(angle + headSpread);
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} L ${tip.x.toFixed(2)} ${tip.y.toFixed(2)} L ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  };

  const headPaths: string[] = [];
  if (direction === 'end' || direction === 'both') {
    headPaths.push(makeHead(pts[pts.length - 1], endTangentAngle));
  }
  if (direction === 'start' || direction === 'both') {
    headPaths.push(makeHead(pts[0], startTangentAngle));
  }

  return { shaftPath, headPaths };
}

/** Creates a CanvasRenderingContext2D linear gradient matching CSS linear-gradient(angleDeg, start, end) */
export function createAngleLinearGradient(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  angleDeg: number,
  startColor: string,
  endColor: string
): CanvasGradient {
  // CSS angle: 0deg = bottom-to-top, 90deg = left-to-right, 135deg = top-left to bottom-right
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const cx = w / 2;
  const cy = h / 2;
  const halfLen = (Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad))) / 2;
  const dx = Math.cos(rad) * halfLen;
  const dy = Math.sin(rad) * halfLen;
  const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  grad.addColorStop(0, startColor);
  grad.addColorStop(1, endColor);
  return grad;
}

/** Draws a rounded rectangle path compatible with all browsers */
export function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
) {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** Draws a multi-point (curved or straight) arrow onto a 2D canvas context */
export function drawArrowOnCanvas(
  ctx: CanvasRenderingContext2D,
  sh: ShapeAnnotation,
  w: number,
  h: number,
  scale: number
) {
  const points = getArrowPoints(sh);
  const pts = points.map((p) => ({ x: p.x * w, y: p.y * h }));
  if (pts.length < 2) return;

  const strokeW = sh.strokeWidth !== undefined ? sh.strokeWidth : 2.5;
  const effectiveStroke = Math.max(1, strokeW * scale);
  const direction = sh.arrowDirection || 'end';
  const useSmooth = (sh.arrowCurved !== false) && pts.length >= 3;

  ctx.save();
  ctx.strokeStyle = sh.color || '#0071E3';
  ctx.lineWidth = effectiveStroke;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  let startTangentAngle: number;
  let endTangentAngle: number;

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  if (useSmooth) {
    const segs = computeSmoothSegments(pts);
    for (const seg of segs) {
      ctx.bezierCurveTo(seg.cp1.x, seg.cp1.y, seg.cp2.x, seg.cp2.y, seg.end.x, seg.end.y);
    }
    const firstSeg = segs[0];
    const lastSeg = segs[segs.length - 1];
    startTangentAngle = Math.atan2(pts[0].y - firstSeg.cp1.y, pts[0].x - firstSeg.cp1.x);
    endTangentAngle = Math.atan2(lastSeg.end.y - lastSeg.cp2.y, lastSeg.end.x - lastSeg.cp2.x);
  } else {
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    startTangentAngle = Math.atan2(pts[0].y - pts[1].y, pts[0].x - pts[1].x);
    const last = pts[pts.length - 1];
    const prev = pts[pts.length - 2];
    endTangentAngle = Math.atan2(last.y - prev.y, last.x - prev.x);
  }
  ctx.stroke();

  const headLen = Math.max(10 * scale, Math.min(Math.min(w, h) * 0.45, effectiveStroke * 3.6 + 8 * scale));
  const headSpread = Math.PI / 6;

  const drawHead = (tip: { x: number; y: number }, angle: number) => {
    ctx.beginPath();
    ctx.moveTo(tip.x - headLen * Math.cos(angle - headSpread), tip.y - headLen * Math.sin(angle - headSpread));
    ctx.lineTo(tip.x, tip.y);
    ctx.lineTo(tip.x - headLen * Math.cos(angle + headSpread), tip.y - headLen * Math.sin(angle + headSpread));
    ctx.stroke();
  };

  if (direction === 'end' || direction === 'both') {
    drawHead(pts[pts.length - 1], endTangentAngle);
  }
  if (direction === 'start' || direction === 'both') {
    drawHead(pts[0], startTangentAngle);
  }
  ctx.restore();
}

/**
 * Builds a silky-smooth SVG path for freehand strokes using quadratic midpoint interpolation.
 */
export function buildSmoothStrokeSvgPath(
  points: { x: number; y: number }[],
  w: number,
  h: number
): string {
  if (!points || points.length === 0) return '';
  if (points.length === 1) {
    const x = points[0].x * w;
    const y = points[0].y * h;
    return `M ${x.toFixed(2)} ${y.toFixed(2)} L ${(x + 0.1).toFixed(2)} ${y.toFixed(2)}`;
  }
  const pts = points.map((p) => ({ x: p.x * w, y: p.y * h }));
  if (pts.length === 2) {
    return `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)} L ${pts[1].x.toFixed(2)} ${pts[1].y.toFixed(2)}`;
  }
  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = (pts[i].x + pts[i + 1].x) / 2;
    const midY = (pts[i].y + pts[i + 1].y) / 2;
    d += ` Q ${pts[i].x.toFixed(2)} ${pts[i].y.toFixed(2)}, ${midX.toFixed(2)} ${midY.toFixed(2)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last.x.toFixed(2)} ${last.y.toFixed(2)}`;
  return d;
}

/**
 * Draws a silky-smooth freehand stroke (or straight line) onto a 2D canvas context.
 */
export function drawSmoothStrokeOnCanvas(
  ctx: CanvasRenderingContext2D,
  pts: { x: number; y: number }[],
  color: string,
  strokeWidthPx: number,
  options?: { opacity?: number; lineCap?: CanvasLineCap; straight?: boolean }
) {
  if (!pts || pts.length === 0) return;
  ctx.save();
  ctx.globalAlpha = options?.opacity !== undefined ? options.opacity : 1;
  ctx.strokeStyle = color || '#0071E3';
  ctx.lineWidth = Math.max(1, strokeWidthPx);
  ctx.lineCap = options?.lineCap || 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (pts.length === 1) {
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[0].x + 0.1, pts[0].y);
  } else if (pts.length === 2 || options?.straight) {
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
  } else {
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const midX = (pts[i].x + pts[i + 1].x) / 2;
      const midY = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
  }
  ctx.stroke();
  ctx.restore();
}
