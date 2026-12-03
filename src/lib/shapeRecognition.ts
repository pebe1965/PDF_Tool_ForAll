export type RecognizedShape =
  | {
      kind: 'line';
      start: { x: number; y: number };
      end: { x: number; y: number };
    }
  | {
      kind: 'rect' | 'circle' | 'triangle';
      x: number;
      y: number;
      width: number;
      height: number;
    };

interface Pt {
  x: number;
  y: number;
}

export function pointToSegmentDistance(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function rdpSimplify(pts: Pt[], epsilon: number): Pt[] {
  if (pts.length <= 2) return pts;
  let maxDist = 0;
  let maxIdx = 0;
  const first = pts[0];
  const last = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) {
    const d = pointToSegmentDistance(pts[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      maxIdx = i;
    }
  }
  if (maxDist > epsilon) {
    const left = rdpSimplify(pts.slice(0, maxIdx + 1), epsilon);
    const right = rdpSimplify(pts.slice(maxIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

function polygonArea(pts: Pt[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

/**
 * Recognizes a hand-drawn stroke held still at the end as a clean geometric shape:
 * - straight line (snapped to horizontal/vertical if within 4°)
 * - rectangle
 * - triangle
 * - circle / ellipse
 */
export function recognizeDrawnShape(
  normPoints: Pt[],
  pageWidth: number,
  pageHeight: number
): RecognizedShape | null {
  if (!normPoints || normPoints.length < 4 || pageWidth <= 0 || pageHeight <= 0) return null;

  const pts = normPoints.map((p) => ({ x: p.x * pageWidth, y: p.y * pageHeight }));
  const start = pts[0];
  const end = pts[pts.length - 1];

  let pathLen = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    if (i > 0) {
      pathLen += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y);
    }
  }

  if (pathLen < 28) return null;

  const bboxW = maxX - minX;
  const bboxH = maxY - minY;
  const maxDim = Math.max(bboxW, bboxH);
  const endDist = Math.hypot(end.x - start.x, end.y - start.y);

  // 1) Straight line check
  if (endDist > 24 && pathLen <= endDist * 1.28) {
    let maxDev = 0;
    for (const p of pts) {
      const d = pointToSegmentDistance(p, start, end);
      if (d > maxDev) maxDev = d;
    }
    if (maxDev <= Math.max(12, endDist * 0.11)) {
      let sx = start.x;
      let sy = start.y;
      let ex = end.x;
      let ey = end.y;
      const angle = Math.abs(Math.atan2(ey - sy, ex - sx) * (180 / Math.PI));
      // Snap nearly horizontal / vertical lines
      if (angle < 4.5 || angle > 175.5) {
        const avgY = (sy + ey) / 2;
        sy = avgY;
        ey = avgY;
      } else if (Math.abs(angle - 90) < 4.5) {
        const avgX = (sx + ex) / 2;
        sx = avgX;
        ex = avgX;
      }
      return {
        kind: 'line',
        start: { x: sx / pageWidth, y: sy / pageHeight },
        end: { x: ex / pageWidth, y: ey / pageHeight },
      };
    }
  }

  // 2) Closed shape check (circle, triangle, rect)
  if (bboxW < 18 || bboxH < 18) return null;
  const isClosed = endDist <= Math.max(48, maxDim * 0.45);
  if (!isClosed) return null;

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = Math.max(1, bboxW / 2);
  const ry = Math.max(1, bboxH / 2);

  // Mean radial error to fitted ellipse
  let ellipseErrSum = 0;
  let rectErrSum = 0;
  for (const p of pts) {
    const nx = (p.x - cx) / rx;
    const ny = (p.y - cy) / ry;
    ellipseErrSum += Math.abs(nx * nx + ny * ny - 1);

    const edgeDist = Math.min(
      Math.abs(p.x - minX),
      Math.abs(p.x - maxX),
      Math.abs(p.y - minY),
      Math.abs(p.y - maxY)
    );
    rectErrSum += edgeDist / Math.max(1, maxDim);
  }
  const ellipseErr = ellipseErrSum / pts.length;
  const rectErr = rectErrSum / pts.length;

  // Polygon corner count via RDP on closed loop
  const closedPts = [...pts, start];
  const simplified = rdpSimplify(closedPts, Math.max(10, maxDim * 0.085));
  // Remove closing duplicate vertex
  const vertices =
    simplified.length > 1 &&
    Math.hypot(
      simplified[0].x - simplified[simplified.length - 1].x,
      simplified[0].y - simplified[simplified.length - 1].y
    ) < Math.max(18, maxDim * 0.16)
      ? simplified.slice(0, -1)
      : simplified;

  const corners = vertices.length;
  const areaRatio = polygonArea(pts) / Math.max(1, bboxW * bboxH);

  const normBox = {
    x: Math.max(0, minX / pageWidth),
    y: Math.max(0, minY / pageHeight),
    width: Math.min(1, bboxW / pageWidth),
    height: Math.min(1, bboxH / pageHeight),
  };

  // Triangle: 3 corners or clear triangular fill ratio (~0.5)
  if (corners === 3 || (areaRatio < 0.62 && corners <= 4 && ellipseErr > 0.18)) {
    return { kind: 'triangle', ...normBox };
  }

  // Circle / Ellipse: low ellipse error and better fit than rectangle
  if (
    (ellipseErr < 0.25 && ellipseErr < rectErr * 2.2) ||
    (corners >= 5 && ellipseErr < 0.34)
  ) {
    return { kind: 'circle', ...normBox };
  }

  // Rectangle: 4 corners or points hug bounding box edges
  if (corners === 4 || rectErr < 0.13) {
    return { kind: 'rect', ...normBox };
  }

  return { kind: ellipseErr < 0.32 ? 'circle' : 'rect', ...normBox };
}

/** Hit-test whether a pointer position (in px) touches a drawing stroke within tolerancePx */
export function isPointNearStroke(
  px: number,
  py: number,
  normPoints: Pt[],
  pageWidth: number,
  pageHeight: number,
  tolerancePx: number
): boolean {
  if (!normPoints || normPoints.length < 2) return false;
  const p = { x: px, y: py };
  for (let i = 0; i < normPoints.length - 1; i++) {
    const a = { x: normPoints[i].x * pageWidth, y: normPoints[i].y * pageHeight };
    const b = { x: normPoints[i + 1].x * pageWidth, y: normPoints[i + 1].y * pageHeight };
    if (pointToSegmentDistance(p, a, b) <= tolerancePx) return true;
  }
  return false;
}

/**
 * Precision eraser: removes only the parts of a stroke within `radiusPx` of `(px, py)`
 * and splits the remaining stroke into clean sub-strokes (returns null if unchanged).
 */
export function eraseCircleFromStroke(
  px: number,
  py: number,
  normPoints: Pt[],
  pageWidth: number,
  pageHeight: number,
  radiusPx: number
): Pt[][] | null {
  if (!normPoints || normPoints.length < 2 || pageWidth <= 0 || pageHeight <= 0) return null;
  if (!isPointNearStroke(px, py, normPoints, pageWidth, pageHeight, radiusPx)) {
    return null;
  }

  // Densify segments longer than ~3px so straight lines and fast strokes erase cleanly
  const dense: Pt[] = [];
  const stepPx = 3;
  for (let i = 0; i < normPoints.length - 1; i++) {
    const a = { x: normPoints[i].x * pageWidth, y: normPoints[i].y * pageHeight };
    const b = { x: normPoints[i + 1].x * pageWidth, y: normPoints[i + 1].y * pageHeight };
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(dist / stepPx));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      dense.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  const lastRaw = normPoints[normPoints.length - 1];
  dense.push({ x: lastRaw.x * pageWidth, y: lastRaw.y * pageHeight });

  const rSq = radiusPx * radiusPx;
  const pieces: Pt[][] = [];
  let current: Pt[] = [];

  for (const pt of dense) {
    const dx = pt.x - px;
    const dy = pt.y - py;
    if (dx * dx + dy * dy <= rSq) {
      if (current.length >= 2) {
        pieces.push(current.map((p) => ({ x: p.x / pageWidth, y: p.y / pageHeight })));
      }
      current = [];
    } else {
      current.push(pt);
    }
  }
  if (current.length >= 2) {
    pieces.push(current.map((p) => ({ x: p.x / pageWidth, y: p.y / pageHeight })));
  }

  return pieces;
}
