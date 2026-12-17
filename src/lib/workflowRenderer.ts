import { WorkflowStepsAnnotation } from '../types/pdf';

const SANS_FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const MONO_FONT = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '#0071E3').replace('#', '');
  if (clean.length !== 6) return `rgba(0, 113, 227, ${alpha})`;
  const n = parseInt(clean, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function isLightColor(hex: string): boolean {
  const clean = (hex || '#0071E3').replace('#', '');
  if (clean.length !== 6) return false;
  const n = parseInt(clean, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 > 165;
}

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const result: string[] = [];
  const paragraphs = (text || '').split('\n');
  for (const para of paragraphs) {
    if (!para.trim()) {
      result.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        result.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    if (line) result.push(line);
  }
  return result;
}

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Rendert eine WorkflowStepsAnnotation mit 3× DPI in ein gestochen scharfes PNG
 * und berechnet die exakt mitwachsende Höhe in PDF-Punkten.
 */
export async function renderWorkflowStepsToPngBytes(
  ann: WorkflowStepsAnnotation,
  widthPt: number
): Promise<{ bytes: ArrayBuffer; drawWidthPt: number; drawHeightPt: number }> {
  const dpr = 3;
  const safeW = Math.max(140, widthPt);
  const k = Math.max(0.6, Math.min(1.8, (ann.fontScale ?? 1) * (safeW / 460)));

  const isDark = ann.theme === 'dark';
  const accent = ann.accentColor || (isDark ? '#F59E0B' : '#0071E3');
  const accentText = isLightColor(accent) ? '#0F172A' : '#FFFFFF';
  const titleColor = isDark ? '#FFFFFF' : '#0F172A';
  const bodyColor = isDark ? '#CBD5E1' : '#475569';
  const mutedColor = isDark ? '#94A3B8' : '#64748B';
  const borderColor = isDark ? 'rgba(148, 163, 184, 0.25)' : 'rgba(15, 23, 42, 0.12)';
  const cardBg = isDark ? 'rgba(15, 23, 42, 0.78)' : '#FFFFFF';
  const tipBg = isDark ? 'rgba(2, 6, 23, 0.65)' : '#F8FAFC';

  const padX = 12 * k;
  const padY = 12 * k;
  const headingSize = 18 * k;
  const subSize = 10.5 * k;
  const stepTitleSize = 12.5 * k;
  const stepBodySize = 10.2 * k;
  const tipSize = 9.5 * k;
  const badgeSize = 8.5 * k;

  // Mess-Canvas
  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = 10;
  measureCanvas.height = 10;
  const mctx = measureCanvas.getContext('2d')!;

  const innerW = safeW - padX * 2;
  const style = ann.style || 'timeline';

  // Layout-Berechnung (Pass 1)
  let cursorY = padY;
  const headingLines: string[] = [];
  const subLines: string[] = [];

  if (ann.heading?.trim()) {
    mctx.font = `700 ${headingSize}px ${SANS_FONT}`;
    headingLines.push(...wrapCanvasText(mctx, ann.heading.trim(), innerW));
    cursorY += headingLines.length * (headingSize * 1.25) + 4 * k;
  }
  if (ann.subheading?.trim()) {
    mctx.font = `400 ${subSize}px ${SANS_FONT}`;
    subLines.push(...wrapCanvasText(mctx, ann.subheading.trim(), innerW));
    cursorY += subLines.length * (subSize * 1.4) + 10 * k;
  } else if (headingLines.length > 0) {
    cursorY += 8 * k;
  }

  interface MeasuredStep {
    numLabel: string;
    titleLines: string[];
    bodyLines: string[];
    tipLines: string[];
    badge?: string;
    topY: number;
    height: number;
    contentX: number;
    contentW: number;
    tipH: number;
  }

  const measuredSteps: MeasuredStep[] = [];
  const steps = ann.steps || [];

  const badgeColW = style === 'timeline' ? 36 * k : style === 'compact' ? 28 * k : 0;
  const cardPadX = style === 'cards' ? 14 * k : 0;
  const cardPadY = style === 'cards' ? 12 * k : 0;
  const stepGap = style === 'cards' ? 10 * k : style === 'compact' ? 8 * k : 14 * k;

  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    const numLabel = String(i + 1).padStart(2, '0');
    const contentX = padX + (style === 'cards' ? cardPadX : badgeColW);
    const contentW = Math.max(80, innerW - (style === 'cards' ? cardPadX * 2 : badgeColW));

    mctx.font = `700 ${stepTitleSize}px ${SANS_FONT}`;
    const titleMaxW = s.badge?.trim() ? Math.max(60, contentW - 76 * k) : contentW;
    const titleLines = wrapCanvasText(mctx, s.title || `Schritt ${i + 1}`, titleMaxW);

    mctx.font = `400 ${stepBodySize}px ${SANS_FONT}`;
    const bodyLines = s.description?.trim() ? wrapCanvasText(mctx, s.description.trim(), contentW) : [];

    mctx.font = `500 ${tipSize}px ${MONO_FONT}`;
    const tipLines = s.tip?.trim() ? wrapCanvasText(mctx, s.tip.trim(), Math.max(60, contentW - 18 * k)) : [];
    const tipH = tipLines.length > 0 ? tipLines.length * (tipSize * 1.45) + 12 * k : 0;

    let h = 0;
    if (style === 'cards') {
      h += cardPadY;
      h += 16 * k; // SCHRITT 01 Badge-Zeile
    }
    h += Math.max(1, titleLines.length) * (stepTitleSize * 1.3);
    if (bodyLines.length > 0) {
      h += 4 * k + bodyLines.length * (stepBodySize * 1.42);
    }
    if (tipH > 0) {
      h += 7 * k + tipH;
    }
    if (style === 'cards') {
      h += cardPadY;
    } else if (style === 'timeline') {
      h = Math.max(h, 28 * k);
    }

    measuredSteps.push({
      numLabel,
      titleLines,
      bodyLines,
      tipLines,
      badge: s.badge?.trim() || undefined,
      topY: cursorY,
      height: h,
      contentX,
      contentW,
      tipH,
    });

    cursorY += h + (i < steps.length - 1 ? stepGap : 0);
  }

  const totalHeightPt = Math.max(48, cursorY + padY);

  // Zeichen-Canvas (3× DPI)
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(64, Math.round(safeW * dpr));
  canvas.height = Math.max(64, Math.round(totalHeightPt * dpr));
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  ctx.textBaseline = 'top';

  // Kopfbereich zeichnen
  let drawY = padY;
  if (headingLines.length > 0) {
    ctx.font = `700 ${headingSize}px ${SANS_FONT}`;
    ctx.fillStyle = titleColor;
    for (const line of headingLines) {
      ctx.fillText(line, padX, drawY);
      drawY += headingSize * 1.25;
    }
    drawY += 4 * k;
  }
  if (subLines.length > 0) {
    ctx.font = `400 ${subSize}px ${SANS_FONT}`;
    ctx.fillStyle = mutedColor;
    for (const line of subLines) {
      ctx.fillText(line, padX, drawY);
      drawY += subSize * 1.4;
    }
  }

  // Vertikale Timeline-Verbindungslinie
  if (style === 'timeline' && measuredSteps.length > 1) {
    const lineX = padX + 12 * k;
    const firstY = measuredSteps[0].topY + 12 * k;
    const lastY = measuredSteps[measuredSteps.length - 1].topY + 12 * k;
    ctx.strokeStyle = hexToRgba(accent, isDark ? 0.35 : 0.25);
    ctx.lineWidth = 2 * k;
    ctx.beginPath();
    ctx.moveTo(lineX, firstY);
    ctx.lineTo(lineX, lastY);
    ctx.stroke();
  }

  // Schritte zeichnen
  for (let i = 0; i < measuredSteps.length; i++) {
    const ms = measuredSteps[i];
    let y = ms.topY;

    if (style === 'cards') {
      fillRoundedRect(ctx, padX, ms.topY, innerW, ms.height, 8 * k);
      ctx.fillStyle = cardBg;
      ctx.fill();
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 1 * k;
      ctx.stroke();

      y += cardPadY;
      // „SCHRITT 01“ Pill
      const pillTxt = `SCHRITT ${ms.numLabel}`;
      ctx.font = `700 ${badgeSize}px ${SANS_FONT}`;
      const pillW = ctx.measureText(pillTxt).width + 12 * k;
      const pillH = 14 * k;
      fillRoundedRect(ctx, ms.contentX, y, pillW, pillH, 4 * k);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.fillStyle = accentText;
      ctx.fillText(pillTxt, ms.contentX + 6 * k, y + 2.5 * k);

      if (ms.badge) {
        const bW = ctx.measureText(ms.badge).width + 10 * k;
        fillRoundedRect(ctx, ms.contentX + pillW + 6 * k, y, bW, pillH, 4 * k);
        ctx.fillStyle = hexToRgba(accent, isDark ? 0.2 : 0.12);
        ctx.fill();
        ctx.fillStyle = accent;
        ctx.fillText(ms.badge, ms.contentX + pillW + 11 * k, y + 2.5 * k);
      }
      y += 18 * k;
    } else if (style === 'timeline') {
      const badgeSizeBox = 24 * k;
      fillRoundedRect(ctx, padX, y, badgeSizeBox, badgeSizeBox, 7 * k);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.font = `700 ${10 * k}px ${SANS_FONT}`;
      ctx.fillStyle = accentText;
      const numW = ctx.measureText(ms.numLabel).width;
      ctx.fillText(ms.numLabel, padX + (badgeSizeBox - numW) / 2, y + 6.5 * k);
    } else {
      // Compact: feine Trennlinie über Schritt 2..N + Akzent-Nummer links
      if (i > 0) {
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = 0.8 * k;
        ctx.beginPath();
        ctx.moveTo(padX, y - stepGap / 2);
        ctx.lineTo(padX + innerW, y - stepGap / 2);
        ctx.stroke();
      }
      ctx.font = `700 ${11 * k}px ${SANS_FONT}`;
      ctx.fillStyle = accent;
      ctx.fillText(ms.numLabel, padX, y + 1 * k);
    }

    // Schritt-Titel (+ optionales Badge rechts bei Timeline/Compact)
    ctx.font = `700 ${stepTitleSize}px ${SANS_FONT}`;
    ctx.fillStyle = titleColor;
    for (let li = 0; li < ms.titleLines.length; li++) {
      ctx.fillText(ms.titleLines[li], ms.contentX, y);
      if (li === 0 && ms.badge && style !== 'cards') {
        ctx.font = `700 ${badgeSize}px ${SANS_FONT}`;
        const bW = ctx.measureText(ms.badge).width + 10 * k;
        const bH = 14 * k;
        const bX = ms.contentX + ms.contentW - bW;
        fillRoundedRect(ctx, bX, y, bW, bH, 4 * k);
        ctx.fillStyle = hexToRgba(accent, isDark ? 0.22 : 0.12);
        ctx.fill();
        ctx.fillStyle = accent;
        ctx.fillText(ms.badge, bX + 5 * k, y + 2.5 * k);
        ctx.font = `700 ${stepTitleSize}px ${SANS_FONT}`;
        ctx.fillStyle = titleColor;
      }
      y += stepTitleSize * 1.3;
    }

    // Beschreibung
    if (ms.bodyLines.length > 0) {
      y += 4 * k;
      ctx.font = `400 ${stepBodySize}px ${SANS_FONT}`;
      ctx.fillStyle = bodyColor;
      for (const line of ms.bodyLines) {
        ctx.fillText(line, ms.contentX, y);
        y += stepBodySize * 1.42;
      }
    }

    // Optionaler Tipp-/Befehls-Streifen mit Akzentbalken links
    if (ms.tipLines.length > 0) {
      y += 7 * k;
      fillRoundedRect(ctx, ms.contentX, y, ms.contentW, ms.tipH, 4 * k);
      ctx.fillStyle = tipBg;
      ctx.fill();
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 0.8 * k;
      ctx.stroke();

      fillRoundedRect(ctx, ms.contentX, y, 3 * k, ms.tipH, 2 * k);
      ctx.fillStyle = accent;
      ctx.fill();

      ctx.font = `500 ${tipSize}px ${MONO_FONT}`;
      ctx.fillStyle = titleColor;
      let ty = y + 6 * k;
      for (const line of ms.tipLines) {
        ctx.fillText(line, ms.contentX + 10 * k, ty);
        ty += tipSize * 1.45;
      }
    }
  }

  const dataUrl = canvas.toDataURL('image/png');
  const bytes = await fetch(dataUrl).then((r) => r.arrayBuffer());
  return { bytes, drawWidthPt: safeW, drawHeightPt: totalHeightPt };
}
