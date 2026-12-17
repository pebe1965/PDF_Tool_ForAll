import { designCanvas, type PageBackgrounds } from './pageDesign';
import { burnRedactionsIntoPdf } from './pdfRedact';
import {
  PDFArray,
  type PDFImage,
  type PDFFont,
  pushGraphicsState, popGraphicsState, concatTransformationMatrix,
  moveTo, lineTo, appendBezierCurve, closePath, clip, endPath,
  PDFDocument,
  PDFName,
  PDFPage,
  PDFString,
  rgb,
  StandardFonts,
  degrees,
  PDFTextField,
  PDFCheckBox,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
} from 'pdf-lib';
import {
  IMAGE_CORNER_RADIUS,
  Annotation,
  ImageAnnotation,
  TextAnnotation,
  ShapeAnnotation,
  MergePageItem,
  PdfFormFieldItem,
  PdfDocumentMetadata,
  PageDecorationsConfig,
  RedactionAnnotation,
  TableAnnotation,
} from '../types/pdf';
import { classifyLine } from './a4Pagination';
import { pdfjsLib } from './pdfWorker';
import { getFontFamilyCss, renderTextArtToPngBytes } from './textArtHelper';
import { renderWorkflowStepsToPngBytes } from './workflowRenderer';
import { renderHeaderFooterToPngBytes } from './headerFooterRenderer';
import {
  hexToRgbaCss,
  createAngleLinearGradient,
  traceRoundedRect,
  getArrowPoints,
  drawArrowOnCanvas,
  drawSmoothStrokeOnCanvas,
  buildExtendedShapeSvgPath,
  isExtendedDesignShape,
} from './shapeEngine';

// Helper to convert hex color (#0071E3) to pdf-lib rgb(r, g, b)
export function hexToRgb(hex: string) {
  const cleanHex = (hex || '#000000').replace('#', '');
  const bigint = parseInt(cleanHex, 16);
  if (isNaN(bigint)) return rgb(0, 0, 0);
  const r = ((bigint >> 16) & 255) / 255;
  const g = ((bigint >> 8) & 255) / 255;
  const b = (bigint & 255) / 255;
  return rgb(r, g, b);
}

// Clean text to avoid pdf-lib WinAnsi encoding crashes while preserving Euro and common symbols where supported
export function sanitizeForPdf(text: string, font?: any): string {
  const normalized = text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '-')
    .replace(/[\u2192\u2794\u27A1]/g, '->')
    .replace(/[\u2713\u2714\u2611]/g, '[x]')
    .replace(/[\u2717\u2718\u2612]/g, '[ ]');

  if (!font) {
    return normalized.replace(/\u20AC/g, 'EUR').replace(/[^\x00-\xFF]/g, '');
  }

  // Test character-by-character against the embedded font's encoding so € or WinAnsi chars work if supported
  let out = '';
  for (const ch of normalized) {
    if (ch === '\n' || ch === '\r' || ch === '\t') {
      out += ch;
      continue;
    }
    try {
      font.encodeText(ch);
      out += ch;
    } catch (_) {
      if (ch === '€') out += 'EUR';
    }
  }
  return out;
}

// Helper to wrap text into multiple lines if a max width is defined
function wrapText(text: string, maxWidth: number, measure: (text: string) => number): string[] {
  const resultLines: string[] = [];
  const paragraphs = text.split('\n');

  for (const para of paragraphs) {
    if (!para.trim()) {
      resultLines.push('');
      continue;
    }
    const words = para.split(' ');
    let currentLine = '';

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      try {
        const textWidth = measure(testLine);
        if (textWidth > maxWidth && currentLine) {
          resultLines.push(currentLine);
          currentLine = word;
        } else {
          currentLine = testLine;
        }
      } catch (_) {
        currentLine = testLine;
      }
    }
    if (currentLine) {
      resultLines.push(currentLine);
    }
  }

  return resultLines;
}

async function getEmbeddedFont(
  pdfDoc: PDFDocument,
  fontCache: Map<string, any>,
  family: string = 'Helvetica',
  isBold: boolean = false,
  isItalic: boolean = false
) {
  let fontName: StandardFonts = StandardFonts.Helvetica;

  if (family === 'Times') {
    if (isBold && isItalic) fontName = StandardFonts.TimesRomanBoldItalic;
    else if (isBold) fontName = StandardFonts.TimesRomanBold;
    else if (isItalic) fontName = StandardFonts.TimesRomanItalic;
    else fontName = StandardFonts.TimesRoman;
  } else if (family === 'Courier') {
    if (isBold && isItalic) fontName = StandardFonts.CourierBoldOblique;
    else if (isBold) fontName = StandardFonts.CourierBold;
    else if (isItalic) fontName = StandardFonts.CourierOblique;
    else fontName = StandardFonts.Courier;
  } else {
    if (isBold && isItalic) fontName = StandardFonts.HelveticaBoldOblique;
    else if (isBold) fontName = StandardFonts.HelveticaBold;
    else if (isItalic) fontName = StandardFonts.HelveticaOblique;
    else fontName = StandardFonts.Helvetica;
  }

  if (fontCache.has(fontName)) {
    return fontCache.get(fontName);
  }

  const embedded = await pdfDoc.embedFont(fontName);
  fontCache.set(fontName, embedded);
  return embedded;
}

/**
 * Renders a ShapeAnnotation ('check' | 'cross' | 'rect' | 'circle' | 'arrow') into a crisp high-DPI PNG.
 * Returns the PNG bytes plus the actual bounding box in PDF points (which may be expanded for rotated/curved arrows).
 */
async function renderShapeToPngBytes(
  ann: ShapeAnnotation,
  widthPt: number,
  heightPt: number
): Promise<{ bytes: ArrayBuffer; drawWidthPt: number; drawHeightPt: number }> {
  const scale = 3;
  const strokeW = ann.strokeWidth !== undefined ? ann.strokeWidth : ann.shapeType === 'arrow' ? 2.5 : 2;
  const isFilled = !!ann.isFilled;
  const strokeColor = ann.color || '#0071E3';
  const fillColor = ann.fillColor || strokeColor;
  const fillOpacity = ann.fillOpacity !== undefined ? ann.fillOpacity : 100;

  if (ann.shapeType === 'arrow') {
    const pts = getArrowPoints(ann);
    const rotRad = ((ann.rotation || 0) * Math.PI) / 180;
    const cosR = Math.cos(rotRad);
    const sinR = Math.sin(rotRad);
    const headMargin = Math.max(24, strokeW * 5);

    let maxHalfW = widthPt / 2;
    let maxHalfH = heightPt / 2;
    for (const p of pts) {
      const lx = p.x * widthPt - widthPt / 2;
      const ly = p.y * heightPt - heightPt / 2;
      const rx = lx * cosR - ly * sinR;
      const ry = lx * sinR + ly * cosR;
      maxHalfW = Math.max(maxHalfW, Math.abs(rx) + headMargin);
      maxHalfH = Math.max(maxHalfH, Math.abs(ry) + headMargin);
    }

    const drawWidthPt = Math.max(widthPt, maxHalfW * 2);
    const drawHeightPt = Math.max(heightPt, maxHalfH * 2);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(48, Math.round(drawWidthPt * scale));
    canvas.height = Math.max(48, Math.round(drawHeightPt * scale));
    const ctx = canvas.getContext('2d')!;

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    if (rotRad) ctx.rotate(rotRad);
    ctx.translate(-(widthPt * scale) / 2, -(heightPt * scale) / 2);
    drawArrowOnCanvas(ctx, ann, widthPt * scale, heightPt * scale, scale);
    ctx.restore();

    const dataUrl = canvas.toDataURL('image/png');
    const bytes = await fetch(dataUrl).then((r) => r.arrayBuffer());
    return { bytes, drawWidthPt, drawHeightPt };
  }

  const rotRad = ((ann.rotation || 0) * Math.PI) / 180;
  const cosR = Math.abs(Math.cos(rotRad));
  const sinR = Math.abs(Math.sin(rotRad));
  const shadowPadPt = ann.hasShadow ? 8 : 0;
  const drawWidthPt = Math.max(widthPt, widthPt * cosR + heightPt * sinR) + shadowPadPt * 2;
  const drawHeightPt = Math.max(heightPt, widthPt * sinR + heightPt * cosR) + shadowPadPt * 2;

  const w = Math.max(24, Math.round(widthPt * scale));
  const h = Math.max(24, Math.round(heightPt * scale));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(48, Math.round(drawWidthPt * scale));
  canvas.height = Math.max(48, Math.round(drawHeightPt * scale));
  const ctx = canvas.getContext('2d')!;

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  if (rotRad) ctx.rotate(rotRad);
  ctx.translate(-w / 2, -h / 2);

  ctx.strokeStyle = strokeColor;
  const effectiveStroke = strokeW > 0 ? Math.max(1, strokeW * scale) : 0;
  ctx.lineWidth = effectiveStroke;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const makeFillStyle = (): string | CanvasGradient => {
    if (ann.fillType === 'gradient') {
      const startRgba = hexToRgbaCss(fillColor, fillOpacity);
      const endRgba = hexToRgbaCss(ann.fillColorEnd || '#FFFFFF', fillOpacity);
      return createAngleLinearGradient(
        ctx,
        w,
        h,
        ann.fillGradientAngle ?? 135,
        startRgba,
        endRgba
      );
    }
    return hexToRgbaCss(fillColor, fillOpacity);
  };

  const pad = effectiveStroke > 0 ? effectiveStroke / 2 : 0;
  if (ann.hasShadow && ann.shapeType !== 'line') {
    ctx.shadowColor = effectiveStroke > 0 ? strokeColor : 'rgba(15, 23, 42, 0.25)';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 4 * scale;
    ctx.shadowOffsetY = 5 * scale;
  }

  if (ann.shapeType === 'line') {
    const lineStroke = Math.max(1, (strokeW || 2) * scale);
    ctx.lineWidth = lineStroke;
    if (ann.lineStyle === 'dashed') {
      ctx.setLineDash([lineStroke * 4, lineStroke * 2.5]);
    } else if (ann.lineStyle === 'dotted') {
      ctx.setLineDash([lineStroke * 0.5, lineStroke * 2.5]);
    } else {
      ctx.setLineDash([]);
    }
    ctx.beginPath();
    ctx.moveTo(lineStroke / 2, h / 2);
    ctx.lineTo(Math.max(lineStroke / 2, w - lineStroke / 2), h / 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (ann.shapeType === 'check') {
    ctx.lineWidth = Math.max(2, (strokeW || 3) * scale * 1.2);
    ctx.beginPath();
    ctx.moveTo(w * 0.16, h * 0.54);
    ctx.lineTo(w * 0.42, h * 0.8);
    ctx.lineTo(w * 0.85, h * 0.2);
    ctx.stroke();
  } else if (ann.shapeType === 'cross') {
    ctx.lineWidth = Math.max(2, (strokeW || 3) * scale * 1.2);
    ctx.beginPath();
    ctx.moveTo(w * 0.2, h * 0.2);
    ctx.lineTo(w * 0.8, h * 0.8);
    ctx.moveTo(w * 0.8, h * 0.2);
    ctx.lineTo(w * 0.2, h * 0.8);
    ctx.stroke();
  } else if (ann.shapeType === 'rect') {
    const radiusPx = Math.max(0, (ann.borderRadius || 0) * scale);
    traceRoundedRect(ctx, pad, pad, Math.max(1, w - pad * 2), Math.max(1, h - pad * 2), radiusPx);
    if (isFilled) {
      ctx.fillStyle = makeFillStyle();
      ctx.fill();
    }
    if (effectiveStroke > 0) {
      ctx.stroke();
    }
  } else if (ann.shapeType === 'circle') {
    ctx.beginPath();
    ctx.ellipse(
      w / 2,
      h / 2,
      Math.max(1, (w - pad * 2) / 2),
      Math.max(1, (h - pad * 2) / 2),
      0,
      0,
      Math.PI * 2
    );
    if (isFilled) {
      ctx.fillStyle = makeFillStyle();
      ctx.fill();
    }
    if (effectiveStroke > 0) {
      ctx.stroke();
    }
  } else if (ann.shapeType === 'triangle') {
    ctx.beginPath();
    ctx.moveTo(w / 2, pad + 1);
    ctx.lineTo(w - pad - 1, h - pad - 1);
    ctx.lineTo(pad + 1, h - pad - 1);
    ctx.closePath();
    if (isFilled) {
      ctx.fillStyle = makeFillStyle();
      ctx.fill();
    }
    if (effectiveStroke > 0) {
      ctx.stroke();
    }
  } else if (isExtendedDesignShape(ann.shapeType)) {
    const path = new Path2D(buildExtendedShapeSvgPath(ann.shapeType, w, h, pad + 1));
    if (isFilled) {
      ctx.fillStyle = makeFillStyle();
      ctx.fill(path);
    }
    if (effectiveStroke > 0) {
      ctx.stroke(path);
    }
  }

  ctx.restore();

  const dataUrl = canvas.toDataURL('image/png');
  const bytes = await fetch(dataUrl).then((r) => r.arrayBuffer());
  return { bytes, drawWidthPt, drawHeightPt };
}

async function renderTableToPngBytes(
  ann: TableAnnotation,
  widthPt: number,
  heightPt: number
): Promise<ArrayBuffer> {
  const scale = 3;
  const w = Math.max(60, Math.round(widthPt * scale));
  const h = Math.max(40, Math.round(heightPt * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const cols = Math.max(1, Math.min(12, ann.cols || 1));
  const rows = Math.max(1, Math.min(14, ann.rows || 1));
  const fontSizePx = Math.max(6, (ann.fontSize || 11) * scale);
  const borderW = Math.max(0.5, (ann.borderWidth ?? 1) * scale);

  const rowHeaderW = ann.showRowHeaders
    ? ann.rotateRowHeaders
      ? Math.min(w * 0.14, Math.max(22 * scale, w * 0.08))
      : Math.min(w * 0.24, Math.max(44 * scale, w / (cols + 1)))
    : 0;
  const colHeaderH = ann.showColHeaders
    ? Math.min(h * 0.22, Math.max(22 * scale, fontSizePx * 2.1))
    : 0;

  const gridX = rowHeaderW;
  const gridY = colHeaderH;
  const gridW = Math.max(10, w - rowHeaderW);
  const gridH = Math.max(10, h - colHeaderH);
  const cellW = gridW / cols;
  const cellH = gridH / rows;

  // 1. Cell background
  if (ann.cellBgColor && ann.cellBgColor !== 'transparent') {
    ctx.fillStyle = ann.cellBgColor;
    ctx.fillRect(gridX, gridY, gridW, gridH);
  }

  // 2. Header backgrounds
  if (ann.showColHeaders) {
    ctx.fillStyle = ann.headerBgColor || '#F1F5F9';
    ctx.fillRect(gridX, 0, gridW, colHeaderH);
  }
  if (ann.showRowHeaders) {
    ctx.fillStyle = ann.headerBgColor || '#F1F5F9';
    ctx.fillRect(0, gridY, rowHeaderW, gridH);
  }
  if (ann.showColHeaders && ann.showRowHeaders && !ann.rotateRowHeaders) {
    ctx.fillStyle = ann.headerBgColor || '#F1F5F9';
    ctx.fillRect(0, 0, rowHeaderW, colHeaderH);
  }

  // 3. Grid lines
  ctx.strokeStyle = ann.borderColor || '#CBD5E1';
  ctx.lineWidth = borderW;
  const halfB = borderW / 2;

  // Vertical lines for columns
  for (let c = 0; c <= cols; c++) {
    const x = gridX + c * cellW;
    const clampedX = Math.min(w - halfB, Math.max(halfB, x));
    ctx.beginPath();
    ctx.moveTo(clampedX, ann.showColHeaders ? 0 : gridY);
    ctx.lineTo(clampedX, h);
    ctx.stroke();
  }
  if (ann.showRowHeaders) {
    ctx.beginPath();
    ctx.moveTo(halfB, ann.showColHeaders && !ann.rotateRowHeaders ? 0 : gridY);
    ctx.lineTo(halfB, h);
    ctx.stroke();
  }

  // Horizontal lines for rows
  for (let r = 0; r <= rows; r++) {
    const y = gridY + r * cellH;
    const clampedY = Math.min(h - halfB, Math.max(halfB, y));
    ctx.beginPath();
    ctx.moveTo(ann.showRowHeaders ? 0 : gridX, clampedY);
    ctx.lineTo(w, clampedY);
    ctx.stroke();
  }
  if (ann.showColHeaders) {
    ctx.beginPath();
    ctx.moveTo(ann.showRowHeaders && !ann.rotateRowHeaders ? 0 : gridX, halfB);
    ctx.lineTo(w, halfB);
    ctx.stroke();
  }

  // 4. Column header labels
  const fontStack = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  if (ann.showColHeaders) {
    ctx.fillStyle = ann.headerTextColor || '#1E293B';
    ctx.font = `600 ${fontSizePx}px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let c = 0; c < cols; c++) {
      const label = ann.colHeaders?.[c] ?? '';
      if (!label) continue;
      ctx.save();
      ctx.beginPath();
      ctx.rect(gridX + c * cellW + 2 * scale, 0, Math.max(4, cellW - 4 * scale), colHeaderH);
      ctx.clip();
      ctx.fillText(label, gridX + (c + 0.5) * cellW, colHeaderH / 2);
      ctx.restore();
    }
  }

  // 5. Row header labels
  if (ann.showRowHeaders) {
    ctx.fillStyle = ann.headerTextColor || '#1E293B';
    ctx.font = `600 ${Math.max(6, fontSizePx * (ann.rotateRowHeaders ? 0.9 : 1))}px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let r = 0; r < rows; r++) {
      const label = ann.rowHeaders?.[r] ?? '';
      if (!label) continue;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, gridY + r * cellH, rowHeaderW, cellH);
      ctx.clip();
      const cx = rowHeaderW / 2;
      const cy = gridY + (r + 0.5) * cellH;
      if (ann.rotateRowHeaders) {
        ctx.translate(cx, cy);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(label, 0, 0);
      } else {
        ctx.fillText(label, cx, cy);
      }
      ctx.restore();
    }
  }

  // 6. Cell text with word-wrap
  if (ann.cells) {
    ctx.fillStyle = '#1E293B';
    ctx.font = `400 ${fontSizePx}px ${fontStack}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const padX = 5 * scale;
    const padY = 4 * scale;
    const lineH = fontSizePx * 1.3;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const text = ann.cells[`${r}-${c}`];
        if (!text) continue;
        const cx = gridX + c * cellW;
        const cy = gridY + r * cellH;
        const maxW = Math.max(8, cellW - padX * 2);

        ctx.save();
        ctx.beginPath();
        ctx.rect(cx + 1, cy + 1, Math.max(1, cellW - 2), Math.max(1, cellH - 2));
        ctx.clip();

        let cursorY = cy + padY;
        const paragraphs = text.split('\n');
        for (const para of paragraphs) {
          const words = para.split(' ');
          let line = '';
          for (let i = 0; i < words.length; i++) {
            const test = line ? `${line} ${words[i]}` : words[i];
            if (ctx.measureText(test).width > maxW && line) {
              ctx.fillText(line, cx + padX, cursorY);
              line = words[i];
              cursorY += lineH;
            } else {
              line = test;
            }
          }
          ctx.fillText(line, cx + padX, cursorY);
          cursorY += lineH;
        }
        ctx.restore();
      }
    }
  }

  const dataUrl = canvas.toDataURL('image/png');
  return fetch(dataUrl).then((r) => r.arrayBuffer());
}

/**
 * Prepends a solid background color rectangle to a PDF page at the lowest layer (stream index 0)
 * so it sits behind all existing PDF vectors, text and graphics.
 */
export function applyPageBackground(doc: PDFDocument, page: PDFPage, hexColor: string): void {
  const cleanHex = (hexColor || '#FFFFFF').replace('#', '');
  if (!cleanHex || cleanHex.toUpperCase() === 'FFFFFF') return;

  const bigint = parseInt(cleanHex, 16);
  if (isNaN(bigint)) return;

  const r = ((bigint >> 16) & 255) / 255;
  const g = ((bigint >> 8) & 255) / 255;
  const b = (bigint & 255) / 255;
  const { x, y, width, height } = page.getCropBox();

  // q = push state, r g b rg = fill color, 0 0 w h re = rect, f = fill, Q = pop state
  const bgContent = `q ${r.toFixed(4)} ${g.toFixed(4)} ${b.toFixed(4)} rg ${x} ${y} ${width.toFixed(2)} ${height.toFixed(2)} re f Q`;
  prependPageContent(doc, page, bgContent);
}

function prependPageContent(doc: PDFDocument, page: PDFPage, commands: string) {
  const ref = doc.context.register(doc.context.stream(commands));
  page.node.normalize();
  const contents = page.node.Contents();
  if (contents instanceof PDFArray) contents.insert(0, ref);
  else page.node.set(PDFName.of('Contents'), doc.context.obj([ref]));
}

// Map coordinates from the displayed crop box into PDF user space.
function displayedPage(page: PDFPage) {
  const { x, y, width, height } = page.getCropBox();
  const angle = (page.getRotation().angle % 360 + 360) % 360;
  const [a, b, c, d, tx, ty] = angle === 90 ? [0, 1, -1, 0, width, 0]
    : angle === 180 ? [-1, 0, 0, -1, width, height]
    : angle === 270 ? [0, -1, 1, 0, 0, height] : [1, 0, 0, 1, 0, 0];
  return { angle, width: angle % 180 ? height : width, height: angle % 180 ? width : height,
    a, b, c, d, x: x + tx, y: y + ty };
}

function clipImageFrame(page: PDFPage, x: number, y: number, width: number, height: number) {
  const r = Math.min(IMAGE_CORNER_RADIUS, width / 2, height / 2);
  const k = r * 0.55228475;
  const right = x + width, top = y + height;
  page.pushOperators(moveTo(x + r, y), lineTo(right - r, y),
    appendBezierCurve(right - r + k, y, right, y + r - k, right, y + r),
    lineTo(right, top - r), appendBezierCurve(right, top - r + k, right - r + k, top, right - r, top),
    lineTo(x + r, top), appendBezierCurve(x + r - k, top, x, top - r + k, x, top - r),
    lineTo(x, y + r), appendBezierCurve(x, y + r - k, x + r - k, y, x + r, y),
    closePath(), clip(), endPath());
}

// Only the shadow is a bitmap. The foreground remains searchable PDF text.
async function drawTextShadow(doc: PDFDocument, page: PDFPage, text: string, font: PDFFont,
  size: number, x: number, baseline: number, color: string) {
  const width = font.widthOfTextAtSize(text, size);
  if (!width) return;
  const padding = Math.ceil(size / 2);
  const canvas = document.createElement('canvas');
  const resolution = 3;
  canvas.width = Math.ceil((width + 2 * padding) * resolution);
  canvas.height = Math.ceil((size * 2 + padding) * resolution);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(resolution, resolution);
  const family = font.name.startsWith('Times') ? 'Times New Roman' :
    font.name.startsWith('Courier') ? 'Courier New' : 'Arial';
  const italic = /Italic|Oblique/.test(font.name) ? 'italic' : 'normal';
  const weight = font.name.includes('Bold') ? 'bold' : 'normal';
  ctx.font = `${italic} ${weight} ${size}px "${family}"`;
  ctx.fillStyle = color;
  ctx.translate(padding, size + padding);
  ctx.scale(width / (ctx.measureText(text).width || width), 1);
  ctx.fillText(text, 0, 0);
  const image = await doc.embedPng(canvas.toDataURL('image/png'));
  const height = canvas.height / resolution;
  page.drawImage(image, { x: x + 2 - padding, y: baseline - 2 + size + padding - height,
    width: canvas.width / resolution, height, opacity: 0.6 });
}

// PDF standard fonts cannot reproduce browser or system display fonts. Paint
// their actual glyphs and retain one searchable text run below the artwork.
function browserLettering(ann: TextAnnotation) {
  const ctx = document.createElement('canvas').getContext('2d')!;
  const ls = ann.letterSpacing || 0;
  const font = (size: number, bold: boolean) =>
    `${ann.isItalic ? 'italic' : 'normal'} ${bold ? 'bold' : 'normal'} ${size}px ${getFontFamilyCss(ann.fontFamily)}`;
  const measureWidth = (text: string) => {
    if (!ls || text.length <= 1) return ctx.measureText(text).width;
    let total = 0;
    const chars = Array.from(text);
    for (let i = 0; i < chars.length; i++) {
      total += ctx.measureText(chars[i]).width + (i < chars.length - 1 ? ls : 0);
    }
    return total;
  };
  const drawTextWithSpacing = (paint: CanvasRenderingContext2D, text: string, x: number, y: number) => {
    if (!ls || text.length <= 1) {
      paint.fillText(text, x, y);
      return;
    }
    let cursorX = x;
    for (const ch of Array.from(text)) {
      paint.fillText(ch, cursorX, y);
      cursorX += paint.measureText(ch).width + ls;
    }
  };
  return {
    measure(text: string, size: number, bold: boolean) {
      ctx.font = font(size, bold);
      return measureWidth(text);
    },
    baseline(text: string, size: number, bold: boolean, lineHeight: number) {
      ctx.font = font(size, bold);
      const m = ctx.measureText(text);
      const ascent = m.fontBoundingBoxAscent ?? size * .8;
      const descent = m.fontBoundingBoxDescent ?? size * .2;
      return ascent + (lineHeight - ascent - descent) / 2;
    },
    async draw(doc: PDFDocument, page: PDFPage, text: string, size: number, bold: boolean, x: number, y: number) {
      ctx.font = font(size, bold);
      const metrics = ctx.measureText(text);
      const left = Math.ceil(Math.max(0, metrics.actualBoundingBoxLeft)) + 2;
      const top = Math.ceil(metrics.actualBoundingBoxAscent) + 2;
      const rightExtent = ls ? measureWidth(text) + 4 : Math.ceil(metrics.actualBoundingBoxRight) + 4;
      const width = Math.max(1, left + Math.ceil(rightExtent));
      const height = Math.max(1, top + Math.ceil(metrics.actualBoundingBoxDescent) + 4);
      const scale = Math.min(4, 8192 / Math.max(width, height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(width * scale);
      canvas.height = Math.ceil(height * scale);
      const paint = canvas.getContext('2d')!;
      paint.scale(scale, scale);
      paint.font = ctx.font;
      if (ann.textShadow) {
        paint.fillStyle = ann.shadowColor || '#000000';
        paint.globalAlpha = .6;
        drawTextWithSpacing(paint, text, left + 2, top + 2);
        paint.globalAlpha = 1;
      }
      paint.fillStyle = ann.color || '#000000';
      drawTextWithSpacing(paint, text, left, top);
      const image = await doc.embedPng(canvas.toDataURL('image/png'));
      page.drawImage(image, { x: x - left, y: y + top - canvas.height / scale,
        width: canvas.width / scale, height: canvas.height / scale });
    },
  };
}

/**
 * Rendert eine ImageAnnotation mit Bild-Maske (Kreis, Rundbogen, Kapsel, Eckig, Abgerundet),
 * optionalem Rahmen und weichem Schatten hochauflösend in ein PNG für 1:1-PDF-Export.
 */
async function renderStyledImageToPng(
  ann: ImageAnnotation,
  targetW: number,
  targetH: number
): Promise<{ pngDataUrl: string; padX: number; padY: number }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = ann.dataUrl;
  });

  const clipShape = ann.clipShape || 'rounded';
  const borderW = ann.borderWidth || 0;
  const borderColor = ann.borderColor || '#FFFFFF';
  const shadowPad = ann.shadow ? 16 : 0;
  const padX = shadowPad;
  const padY = shadowPad;
  const totalW = targetW + padX * 2;
  const totalH = targetH + padY * 2;
  const scale = Math.min(3, 2400 / Math.max(totalW, totalH, 1));

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(totalW * scale));
  canvas.height = Math.max(1, Math.round(totalH * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  const traceShape = (x: number, y: number, w: number, h: number) => {
    ctx.beginPath();
    if (clipShape === 'circle') {
      ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    } else if (clipShape === 'arch') {
      const rx = w / 2;
      const ry = Math.min(h * 0.38, w / 2);
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + ry);
      ctx.ellipse(x + rx, y + ry, rx, ry, 0, Math.PI, 0, false);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
    } else if (clipShape === 'pill') {
      const r = Math.min(w, h) / 2;
      ctx.roundRect(x, y, w, h, r);
    } else if (clipShape === 'rect') {
      ctx.rect(x, y, w, h);
    } else {
      ctx.roundRect(x, y, w, h, Math.min(IMAGE_CORNER_RADIUS, w / 2, h / 2));
    }
  };

  // Optionaler Schatten hinter der Maske
  if (ann.shadow) {
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 5;
    traceShape(padX, padY, targetW, targetH);
    ctx.fillStyle = borderW > 0 ? borderColor : '#FFFFFF';
    ctx.fill();
    ctx.restore();
  }

  // Bild innerhalb der Maske zeichnen (object-cover für Kreis/Bogen/Kapsel, sonst object-contain)
  ctx.save();
  traceShape(padX, padY, targetW, targetH);
  ctx.clip();
  const usesCover = clipShape === 'circle' || clipShape === 'arch' || clipShape === 'pill';
  const fit = usesCover
    ? Math.max(targetW / img.naturalWidth, targetH / img.naturalHeight)
    : Math.min(targetW / img.naturalWidth, targetH / img.naturalHeight);
  const drawW = img.naturalWidth * fit;
  const drawH = img.naturalHeight * fit;
  ctx.drawImage(
    img,
    padX + (targetW - drawW) / 2,
    padY + (targetH - drawH) / 2,
    drawW,
    drawH
  );
  ctx.restore();

  // Optionaler Rahmen
  if (borderW > 0) {
    ctx.save();
    const inset = borderW / 2;
    traceShape(padX + inset, padY + inset, Math.max(1, targetW - borderW), Math.max(1, targetH - borderW));
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = borderW;
    ctx.stroke();
    ctx.restore();
  }

  return { pngDataUrl: canvas.toDataURL('image/png'), padX, padY };
}

/**
 * Applies text, signature, image, highlight, shape, freehand drawing, true DSGVO redaction annotations,
 * and optional page backgrounds onto a PDF
 */
export async function applyAnnotationsToPdf(
  originalPdfBytes: ArrayBuffer,
  annotations: Annotation[],
  pageBackgrounds?: PageBackgrounds
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(originalPdfBytes);
  const fontCache = new Map<string, any>();

  // Normalize rotated pages that contain interactive form-text fields to 0° rotation.
  // Apple PDFKit (macOS Preview / Safari) mis-rotates AcroForm text input & caret on /Rotate 90/270 pages.
  const pagesWithFormFields = new Set(
    annotations.filter((a) => a.type === 'form-text').map((a) => a.pageNumber)
  );
  if (pagesWithFormFields.size > 0) {
    let sourceDocForEmbed: PDFDocument | null = null;
    for (const pageNum of pagesWithFormFields) {
      const idx = pageNum - 1;
      if (idx < 0 || idx >= pdfDoc.getPageCount()) continue;
      const oldPage = pdfDoc.getPage(idx);
      const view = displayedPage(oldPage);
      if (view.angle === 0) continue;

      const crop = oldPage.getCropBox();
      const freshPage = pdfDoc.insertPage(idx, [view.width, view.height]);
      if (oldPage.node.Contents()) {
        if (!sourceDocForEmbed) {
          sourceDocForEmbed = await PDFDocument.load(originalPdfBytes);
        }
        const srcPage = sourceDocForEmbed.getPage(idx);
        const embedded = await pdfDoc.embedPage(srcPage, {
          left: crop.x,
          bottom: crop.y,
          right: crop.x + crop.width,
          top: crop.y + crop.height,
        });
        if (view.angle === 90) {
          freshPage.drawPage(embedded, { x: 0, y: crop.width, rotate: degrees(-90) });
        } else if (view.angle === 180) {
          freshPage.drawPage(embedded, { x: crop.width, y: crop.height, rotate: degrees(180) });
        } else if (view.angle === 270) {
          freshPage.drawPage(embedded, { x: crop.height, y: 0, rotate: degrees(90) });
        }
      }
      pdfDoc.removePage(idx + 1);
    }
  }

  const pages = pdfDoc.getPages();

  // Apply page backgrounds at the very bottom (layer 0)
  if (pageBackgrounds) {
    const images = new Map<string, PDFImage>();
    for (let idx = 0; idx < pages.length; idx++) {
      const pageNum = idx + 1;
      const bg = pageBackgrounds[pageNum] || pageBackgrounds[-1];
      if (typeof bg === 'string') {
        applyPageBackground(pdfDoc, pages[idx], bg);
      } else if (bg) {
        const page = pages[idx];
        const view = displayedPage(page);
        const cacheKey = JSON.stringify([view.width, view.height, bg]);
        let image = images.get(cacheKey);
        if (!image) {
          const scale = Math.min(2.5, 2400 / Math.max(view.width, view.height));
          const canvas = designCanvas(bg, view.width * scale, view.height * scale);
          image = await pdfDoc.embedPng(canvas.toDataURL('image/png'));
          images.set(cacheKey, image);
        }
        page.node.normalize();
        const key = page.node.newXObject('Background', image.ref);
        const matrix = [view.a * view.width, view.b * view.width, view.c * view.height,
          view.d * view.height, view.x, view.y];
        prependPageContent(pdfDoc, page, `q ${matrix.join(' ')} cm ${key} Do Q`);
      }
    }
  }

  // 1. Check if any pages have DSGVO Redaction annotations.
  // True redaction rasterizes the page with blacked-out areas burned into the bitmap
  // so underlying text cannot be copied or extracted from the PDF stream!
  const redactionsByPage = new Map<number, RedactionAnnotation[]>();
  for (const ann of annotations) {
    if (ann.type === 'redaction') {
      const isTranslucentFill =
        (!ann.method || ann.method === 'fill') &&
        ann.fillOpacity !== undefined &&
        ann.fillOpacity < 100;
      if (isTranslucentFill) continue; // drawn once in exact layer order below so opacity never doubles
      const list = redactionsByPage.get(ann.pageNumber) || [];
      list.push(ann);
      redactionsByPage.set(ann.pageNumber, list);
    }
  }

  if (redactionsByPage.size > 0) {
    try {
      await burnRedactionsIntoPdf(pdfDoc, pageBackgrounds && Object.keys(pageBackgrounds).length
        ? (await pdfDoc.save()).buffer as ArrayBuffer : originalPdfBytes, [...redactionsByPage.values()].flat());
    } catch (err) {
      // Nie ein ungeschwärztes PDF ausgeben
      console.error('Fehler beim DSGVO-Schwärzen:', err);
      throw new Error('Die Schwärzung konnte nicht eingebrannt werden. Das PDF wurde nicht gespeichert.');
    }
  }

  const updatedPages = pdfDoc.getPages();

  // 2. Apply all annotations in their EXACT user-defined layer order (so Vordergrund/Hintergrund matches screen & print 1:1).
  // For redactions: Step 1 already burned all redactions into the underlying PDF raster for DSGVO security.
  // If a 'fill' Farbbalken sits ABOVE another added annotation on the same page, we also draw it at its layer position.
  const seenNonRedactionOnPage = new Set<number>();

  for (const ann of annotations) {
    const pageIndex = ann.pageNumber - 1;
    if (pageIndex < 0 || pageIndex >= updatedPages.length) continue;

    if (ann.type === 'redaction') {
      const isFill = !ann.method || ann.method === 'fill';
      const isTranslucentFill = isFill && ann.fillOpacity !== undefined && ann.fillOpacity < 100;
      if (!isFill || (!isTranslucentFill && !seenNonRedactionOnPage.has(ann.pageNumber))) {
        continue;
      }
      const page = updatedPages[pageIndex];
      const view = displayedPage(page);
      const { width: pageWidth, height: pageHeight } = view;
      const transformPage = !!(view.angle || view.x || view.y);
      if (transformPage) {
        page.pushOperators(
          pushGraphicsState(),
          concatTransformationMatrix(view.a, view.b, view.c, view.d, view.x, view.y)
        );
      }
      const rx = ann.x * pageWidth;
      const rw = ann.width * pageWidth;
      const rh = ann.height * pageHeight;
      const ry = pageHeight - ((ann.y + ann.height) * pageHeight);
      const opacity = ann.fillOpacity !== undefined ? ann.fillOpacity : 100;
      if (ann.fillType === 'gradient') {
        const fakeShape: ShapeAnnotation = {
          id: ann.id,
          type: 'shape',
          pageNumber: ann.pageNumber,
          shapeType: 'rect',
          x: ann.x,
          y: ann.y,
          width: ann.width,
          height: ann.height,
          color: ann.color || '#000000',
          strokeWidth: 0,
          isFilled: true,
          fillType: 'gradient',
          fillColor: ann.color || '#000000',
          fillColorEnd: ann.fillColorEnd || '#374151',
          fillGradientAngle: ann.fillGradientAngle ?? 135,
          fillOpacity: opacity,
        };
        const { bytes } = await renderShapeToPngBytes(fakeShape, rw, rh);
        const embedded = await pdfDoc.embedPng(bytes);
        page.drawImage(embedded, { x: Math.max(0, rx), y: Math.max(0, ry), width: rw, height: rh });
      } else {
        page.drawRectangle({
          x: Math.max(0, rx),
          y: Math.max(0, ry),
          width: rw,
          height: rh,
          color: hexToRgb(ann.color || '#000000'),
          opacity: Math.max(0, Math.min(1, opacity / 100)),
        });
      }
      if (transformPage) page.pushOperators(popGraphicsState());
      continue;
    }

    seenNonRedactionOnPage.add(ann.pageNumber);

    const page = updatedPages[pageIndex];
    const view = displayedPage(page);
    const { width: pageWidth, height: pageHeight } = view;
    const transformPage = ann.type !== 'form-text' && (view.angle || view.x || view.y);
    if (transformPage) page.pushOperators(pushGraphicsState(),
      concatTransformationMatrix(view.a, view.b, view.c, view.d, view.x, view.y));

    if (ann.type === 'form-text') {
      const form = pdfDoc.getForm();
      const fieldKind = ann.fieldKind || 'text';
      const defaultBase =
        fieldKind === 'checkbox'
          ? 'Kontrollkaestchen'
          : fieldKind === 'dropdown'
          ? 'Auswahlfeld'
          : fieldKind === 'date'
          ? 'Datum'
          : 'Textfeld';
      const base = ann.name.trim().replace(/\./g, '·') || defaultBase;
      let name = base;
      let suffix = 2;
      // Imported PDFs can also have non-terminal fields with the same prefix.
      const taken = form.getFields().map(f => f.getName());
      while (taken.some(existing => existing === name || existing.startsWith(name + '.'))) name = `${base} (${suffix++})`;
      const fieldWidth = ann.width * view.width;
      const fieldHeight = ann.height * view.height;
      const formFont = fontCache.get('__form_helvetica__') || await pdfDoc.embedFont(StandardFonts.Helvetica);
      fontCache.set('__form_helvetica__', formFont);
      const left = ann.x * view.width;
      const bottom = (1 - ann.y - ann.height) * view.height;
      const showBorder = ann.showBorder !== false;
      const commonRect = {
        x: view.x + view.a * left + view.c * bottom,
        y: view.y + view.b * left + view.d * bottom,
        width: fieldWidth,
        height: fieldHeight,
        rotate: degrees(view.angle),
        backgroundColor: showBorder ? rgb(1, 1, 1) : undefined,
        borderWidth: showBorder ? 0.75 : 0,
        borderColor: showBorder ? rgb(.4, .45, .5) : undefined,
      };

      if (fieldKind === 'checkbox') {
        const cb = form.createCheckBox(name);
        const side = Math.min(fieldWidth, fieldHeight);
        cb.addToPage(page, {
          ...commonRect,
          width: Math.max(12, side),
          height: Math.max(12, side),
          textColor: rgb(0.06, 0.09, 0.16),
          borderWidth: 1,
          borderColor: rgb(0.3, 0.35, 0.42),
          backgroundColor: rgb(1, 1, 1),
        });
        if (ann.defaultChecked) cb.check();
      } else if (fieldKind === 'dropdown') {
        const dd = form.createDropdown(name);
        const opts = (ann.options && ann.options.length > 0 ? ann.options : ['Option 1', 'Option 2', 'Option 3'])
          .map((o) => sanitizeForPdf(o, formFont))
          .filter(Boolean);
        if (opts.length > 0) dd.addOptions(opts);
        dd.addToPage(page, {
          ...commonRect,
          font: formFont,
          textColor: rgb(0.06, 0.09, 0.16),
        });
        dd.setFontSize(Math.min(12, Math.max(9, Math.round(fieldHeight * 0.55))));
        dd.updateAppearances(formFont);
      } else {
        const field = form.createTextField(name);
        const isMultiline = fieldKind !== 'date' && (ann.multiline || fieldHeight >= 42);
        if (isMultiline) field.enableMultiline();
        const fontSize = isMultiline ? 11 : Math.min(12, Math.max(9, Math.round(fieldHeight * 0.58)));
        field.addToPage(page, {
          ...commonRect,
          font: formFont,
          textColor: rgb(0.06, 0.09, 0.16),
        });
        if (fieldKind === 'date') {
          field.setText('TT.MM.JJJJ');
        }
        field.setFontSize(fontSize);
        field.updateAppearances(formFont);
      }
    } else if (ann.type === 'note') {
      try {
        const noteX = Math.max(4, Math.min(pageWidth - 24, ann.x * pageWidth));
        const noteY = Math.max(4, Math.min(pageHeight - 24, pageHeight - ann.y * pageHeight - 20));
        const colorHex = (ann.color || '#FACC15').replace('#', '');
        const colInt = parseInt(colorHex, 16);
        const r = Number.isNaN(colInt) ? 0.98 : ((colInt >> 16) & 255) / 255;
        const g = Number.isNaN(colInt) ? 0.8 : ((colInt >> 8) & 255) / 255;
        const b = Number.isNaN(colInt) ? 0.08 : (colInt & 255) / 255;

        const annotDict = pdfDoc.context.obj({
          Type: PDFName.of('Annot'),
          Subtype: PDFName.of('Text'),
          Rect: [noteX, noteY, noteX + 20, noteY + 20],
          Contents: PDFString.of(ann.text || 'Notiz'),
          T: PDFString.of(ann.author || 'Toolbox'),
          Name: PDFName.of('Comment'),
          C: [r, g, b],
          Open: false,
        });
        const annotRef = pdfDoc.context.register(annotDict);
        page.node.addAnnot(annotRef);
      } catch (err) {
        console.error('Fehler beim Schreiben der Haftnotiz:', err);
      }
    } else if (ann.type === 'highlight') {
      try {
        const hlX = ann.x * pageWidth;
        const hlW = ann.width * pageWidth;
        const hlH = ann.height * pageHeight;
        const hlY = pageHeight - ((ann.y + ann.height) * pageHeight);
        const hlColor = hexToRgb(ann.color || '#FACC15');
        const style = ann.style || 'highlight';

        if (style === 'underline') {
          page.drawLine({
            start: { x: Math.max(0, hlX), y: Math.max(1, hlY + 1.5) },
            end: { x: Math.max(0, hlX + hlW), y: Math.max(1, hlY + 1.5) },
            thickness: Math.max(1.5, Math.min(4, hlH * 0.14)),
            color: hlColor,
            opacity: 0.95,
          });
        } else if (style === 'strikeout') {
          const midY = Math.max(1, hlY + hlH * 0.5);
          page.drawLine({
            start: { x: Math.max(0, hlX), y: midY },
            end: { x: Math.max(0, hlX + hlW), y: midY },
            thickness: Math.max(1.5, Math.min(4, hlH * 0.14)),
            color: hlColor,
            opacity: 0.95,
          });
        } else {
          page.drawRectangle({
            x: Math.max(0, hlX),
            y: Math.max(0, hlY),
            width: hlW,
            height: hlH,
            color: hlColor,
            opacity: 0.38,
          });
        }
      } catch (err) {
        console.error('Fehler beim Zeichnen des Textmarkers:', err);
        throw err;
      }
    } else if (ann.type === 'shape') {
      try {
        const shW = ann.width * pageWidth;
        const shH = ann.height * pageHeight;
        const shX = ann.x * pageWidth;
        const shY = pageHeight - ((ann.y + ann.height) * pageHeight);
        const strokeW = ann.strokeWidth !== undefined ? ann.strokeWidth : ann.shapeType === 'arrow' ? 2.5 : 2;
        const isFilled = !!ann.isFilled;
        const mainColor = ann.color || '#0071E3';
        const fillColorHex = ann.fillColor || mainColor;
        const hasFancyRectStyle =
          (ann.borderRadius || 0) > 0 ||
          ann.fillType === 'gradient' ||
          Boolean(ann.hasShadow) ||
          Boolean(ann.rotation) ||
          (ann.fillOpacity !== undefined && ann.fillOpacity < 100);

        if (ann.shapeType === 'rect' && !hasFancyRectStyle) {
          // Native vector rectangle: crisp edges, perfect bleed, zero raster pixelation
          page.drawRectangle({
            x: Math.max(0, shX),
            y: Math.max(0, shY),
            width: shW,
            height: shH,
            color: isFilled ? hexToRgb(fillColorHex) : undefined,
            borderColor: strokeW > 0 ? hexToRgb(mainColor) : undefined,
            borderWidth: strokeW > 0 ? strokeW : 0,
          });
        } else {
          const { bytes, drawWidthPt, drawHeightPt } = await renderShapeToPngBytes(
            ann,
            shW,
            shH
          );
          const embeddedShape = await pdfDoc.embedPng(bytes);
          const centerX = shX + shW / 2;
          const centerY = shY + shH / 2;
          page.drawImage(embeddedShape, {
            x: centerX - drawWidthPt / 2,
            y: centerY - drawHeightPt / 2,
            width: drawWidthPt,
            height: drawHeightPt,
          });
        }
      } catch (err) {
        console.error('Fehler beim Zeichnen des Symbols:', err);
        throw err;
      }
    } else if (ann.type === 'workflow-steps') {
      try {
        const wfW = Math.max(120, ann.width * pageWidth);
        const { bytes, drawWidthPt, drawHeightPt } = await renderWorkflowStepsToPngBytes(ann, wfW);
        const wfImg = await pdfDoc.embedPng(bytes);
        const wfX = ann.x * pageWidth;
        const wfY = pageHeight - ann.y * pageHeight - drawHeightPt;
        page.drawImage(wfImg, {
          x: Math.max(0, wfX),
          y: wfY,
          width: drawWidthPt,
          height: drawHeightPt,
        });
      } catch (err) {
        console.error('Fehler beim Zeichnen der Schritt-für-Schritt-Anleitung:', err);
        throw err;
      }
    } else if (ann.type === 'header-footer') {
      try {
        const hfW = Math.max(120, ann.width * pageWidth);
        const hfH = Math.max(24, ann.height * pageHeight);
        const { bytes, drawWidthPt, drawHeightPt } = await renderHeaderFooterToPngBytes(ann, hfW, hfH);
        const hfImg = await pdfDoc.embedPng(bytes);
        const hfX = ann.x * pageWidth;
        const hfY = pageHeight - ann.y * pageHeight - drawHeightPt;
        page.drawImage(hfImg, {
          x: Math.max(0, hfX),
          y: hfY,
          width: drawWidthPt,
          height: drawHeightPt,
        });
      } catch (err) {
        console.error('Fehler beim Zeichnen der Kopf-/Fußzeile:', err);
        throw err;
      }
    } else if (ann.type === 'table') {
      try {
        const tblW = ann.width * pageWidth;
        const tblH = ann.height * pageHeight;
        const tblX = ann.x * pageWidth;
        const tblY = pageHeight - ((ann.y + ann.height) * pageHeight);

        const pngBytes = await renderTableToPngBytes(ann, tblW, tblH);
        const embeddedTable = await pdfDoc.embedPng(pngBytes);
        page.drawImage(embeddedTable, {
          x: Math.max(0, tblX),
          y: Math.max(0, tblY),
          width: tblW,
          height: tblH,
        });
      } catch (err) {
        console.error('Fehler beim Zeichnen der Tabelle:', err);
        throw err;
      }
    } else if (ann.type === 'textart') {
      try {
        const artW = ann.width * pageWidth;
        const artH = ann.height * pageHeight;
        const artX = ann.x * pageWidth;
        const artY = pageHeight - ((ann.y + ann.height) * pageHeight);

        const pngBytes = await renderTextArtToPngBytes(ann, artW, artH);
        const embeddedArt = await pdfDoc.embedPng(pngBytes);
        page.drawImage(embeddedArt, {
          x: Math.max(0, artX),
          y: Math.max(0, artY),
          width: artW,
          height: artH,
        });
      } catch (err) {
        console.error('Fehler beim Zeichnen von TextArt:', err);
        throw err;
      }
    } else if (ann.type === 'drawing') {
      try {
        if (ann.points && ann.points.length > 1) {
          const thickness = ann.strokeWidth || 2.5;
          const padPt = Math.max(8, thickness * 1.6);
          const ptsPt = ann.points.map((p) => ({
            x: p.x * pageWidth,
            y: p.y * pageHeight,
          }));
          const minX = Math.max(0, Math.min(...ptsPt.map((p) => p.x)) - padPt);
          const maxX = Math.min(pageWidth, Math.max(...ptsPt.map((p) => p.x)) + padPt);
          const minY = Math.max(0, Math.min(...ptsPt.map((p) => p.y)) - padPt);
          const maxY = Math.min(pageHeight, Math.max(...ptsPt.map((p) => p.y)) + padPt);
          const boxW = Math.max(4, maxX - minX);
          const boxH = Math.max(4, maxY - minY);

          const scale = 3;
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(16, Math.round(boxW * scale));
          canvas.height = Math.max(16, Math.round(boxH * scale));
          const ctx = canvas.getContext('2d')!;
          const localPts = ptsPt.map((p) => ({
            x: (p.x - minX) * scale,
            y: (p.y - minY) * scale,
          }));
          const drawOpacity =
            ann.opacity !== undefined
              ? ann.opacity
              : ann.tool === 'highlighter'
              ? 0.38
              : ann.tool === 'brush'
              ? 0.85
              : 1;
          drawSmoothStrokeOnCanvas(ctx, localPts, ann.color || '#0071E3', thickness * scale, {
            opacity: drawOpacity,
            lineCap: ann.tool === 'highlighter' ? 'butt' : 'round',
            straight: ann.tool === 'line' && ann.points.length === 2,
          });

          const dataUrl = canvas.toDataURL('image/png');
          const pngBytes = await fetch(dataUrl).then((r) => r.arrayBuffer());
          const embeddedStroke = await pdfDoc.embedPng(pngBytes);
          page.drawImage(embeddedStroke, {
            x: minX,
            y: pageHeight - maxY,
            width: boxW,
            height: boxH,
          });
        }
      } catch (err) {
        console.error('Fehler beim Freihand-Zeichnen:', err);
        throw err;
      }
    } else if (ann.type === 'text') {
      let transformed = false;
      try {
        const lettering =
          (ann.fontFamily && !['Helvetica', 'Times', 'Courier'].includes(ann.fontFamily)) ||
          (ann.letterSpacing && ann.letterSpacing !== 0)
            ? browserLettering(ann)
            : null;
        if (lettering) {
          const family = getFontFamilyCss(ann.fontFamily);
          const style = ann.isItalic ? 'italic' : 'normal';
          // Includes annotations on pages that have never been shown in the editor.
          await Promise.all(['normal', 'bold'].map(weight =>
            document.fonts.load(`${style} ${weight} ${ann.fontSize || 14}px ${family}`, ann.text)));
        }
        const textColor = hexToRgb(ann.color || '#000000');
        const baseSize = ann.fontSize || 14;

        const regularFont = await getEmbeddedFont(
          pdfDoc,
          fontCache,
          ann.fontFamily || 'Helvetica',
          false,
          ann.isItalic || false
        );
        const boldFont = await getEmbeddedFont(
          pdfDoc,
          fontCache,
          ann.fontFamily || 'Helvetica',
          true,
          ann.isItalic || false
        );

        // Convert normalized top-left coordinates to PDF bottom-left coordinates
        const pdfX = ann.x * pageWidth;
        const effectiveWidth = ann.width || 0.35;
        const boxWidth = ann.rotation ? effectiveWidth * pageWidth : Math.min(pageWidth - pdfX, effectiveWidth * pageWidth);

        // Process lines and segment by typography (H1, H2, bullet, numbered, checklist, divider, body)
        const rawLines = ann.text.split('\n');
        interface RenderSegment {
          text: string;
          size: number;
          font: any;
          lineHeight: number;
          topGap: number;
          indentX: number;
          kind: 'h1' | 'h2' | 'bullet' | 'numbered' | 'checklist' | 'divider' | 'body' | 'empty';
          isFirstSubline: boolean;
          checked?: boolean;
          marker?: string;
        }
        const segments: RenderSegment[] = [];

        for (const rawLine of rawLines) {
          const classified = classifyLine(rawLine, baseSize);
          if (classified.type === 'empty') {
            segments.push({
              text: '',
              size: baseSize,
              font: regularFont,
              lineHeight: baseSize * 0.7,
              topGap: 4,
              indentX: 0,
              kind: 'empty',
              isFirstSubline: true,
            });
            continue;
          }

          if (classified.type === 'divider') {
            segments.push({
              text: '',
              size: baseSize,
              font: regularFont,
              lineHeight: baseSize * 0.8,
              topGap: 6,
              indentX: 0,
              kind: 'divider',
              isFirstSubline: true,
            });
            continue;
          }

          let lineFont = classified.isBold ? boldFont : regularFont;
          const lineSize = classified.fontSize;
          const lineH = ann.lineHeight ? lineSize * ann.lineHeight : classified.lineHeight;

          if (ann.isBold) lineFont = boldFont;

          const checkSize = Math.max(8, Math.round(lineSize * 0.70));
          const indentX =
            classified.type === 'bullet'
              ? 14
              : classified.type === 'checklist'
              ? checkSize + 5
              : classified.type === 'numbered'
              ? 20
              : 0;

          const availWidth = Math.max(40, boxWidth - indentX);
          const wrappedSublines = wrapText(lettering ? classified.text : sanitizeForPdf(classified.text, lineFont),
            availWidth, value => lettering ? lettering.measure(value, lineSize, lineFont === boldFont)
              : lineFont.widthOfTextAtSize(value, lineSize));
          for (let i = 0; i < wrappedSublines.length; i++) {
            segments.push({
              text: wrappedSublines[i],
              size: lineSize,
              font: lineFont,
              lineHeight: lineH,
              topGap: i === 0 ? classified.topGap : 0,
              indentX,
              kind: classified.type,
              isFirstSubline: i === 0,
              checked: classified.checked,
              marker: classified.marker,
            });
          }
        }

        const totalHeight = segments.reduce((sum, s) => sum + s.topGap + s.lineHeight, 0);
        const boxTop = pageHeight - (ann.y * pageHeight);
        const hasBg = !!ann.backgroundColor && ann.backgroundColor !== 'transparent';
        const bgPad = hasBg ? 6 : 0;

        if (ann.rotation) {
          const radians = -(ann.rotation || 0) * Math.PI / 180;
          const cos = Math.cos(radians);
          const sin = Math.sin(radians);
          page.pushOperators(pushGraphicsState(),
            concatTransformationMatrix(cos, sin, -sin, cos,
              pdfX * (1 - cos) + boxTop * sin, boxTop * (1 - cos) - pdfX * sin));
          transformed = true;
        }

        // Draw background rectangle if configured
        if (hasBg) {
          const isFullPageCover = !ann.rotation && ann.x <= 0.12 && (ann.width || 0.84) >= 0.8 && ann.y <= 0.12;
          const rectBottom = isFullPageCover ? 35 : Math.max(0, boxTop - totalHeight - bgPad * 2);
          const rectHeight = isFullPageCover
            ? Math.max(totalHeight + bgPad * 2, boxTop + bgPad - 35)
            : totalHeight + bgPad * 2;

          page.drawRectangle({
            x: Math.max(0, pdfX - bgPad),
            y: rectBottom,
            width: boxWidth + bgPad * 2,
            height: rectHeight,
            color: hexToRgb(ann.backgroundColor!),
          });
        }

        const firstLineSize = segments[0]?.size || baseSize;
        // In PDF coordinates, page.drawText y is the font baseline.
        // The ascent of standard fonts (Helvetica/Times/Courier) is ~0.78 * font size.
        // To place the top edge of the first line exactly at boxTop - bgPad:
        const first = segments[0];
        const baseline = lettering && first
          ? lettering.baseline(first.text, first.size, first.font === boldFont, first.lineHeight) +
            (first.kind === 'body' ? 2 : 0)
          : firstLineSize * .78;
        let currentY = boxTop - bgPad - baseline;
        const align = ann.textAlign || 'left';

        for (let segIdx = 0; segIdx < segments.length; segIdx++) {
          const seg = segments[segIdx];
          if (segIdx > 0) {
            currentY -= seg.topGap;
          }
          if (ann.rotation || currentY > 30) {
            if (seg.kind === 'divider') {
              const lineY = currentY + seg.size * 0.3;
              page.drawLine({
                start: { x: Math.max(0, pdfX), y: lineY },
                end: { x: Math.max(0, pdfX + boxWidth), y: lineY },
                thickness: 0.9,
                color: rgb(0.75, 0.75, 0.78),
              });
            } else if (seg.kind !== 'empty') {
              // Draw list marker on the first subline
              if (seg.isFirstSubline) {
                if (seg.kind === 'bullet') {
                  page.drawCircle({
                    x: Math.max(0, pdfX + 4.5),
                    y: currentY + seg.size * 0.3,
                    size: Math.max(2, seg.size * 0.16),
                    color: textColor,
                  });
                } else if (seg.kind === 'numbered' && seg.marker) {
                  const safeMarker = sanitizeForPdf(seg.marker, boldFont);
                  if (lettering) await lettering.draw(pdfDoc, page, safeMarker, seg.size, true, pdfX, currentY);
                  else if (ann.textShadow) await drawTextShadow(pdfDoc, page, safeMarker, boldFont, seg.size,
                    pdfX, currentY, ann.shadowColor || '#000000');
                  page.drawText(safeMarker, {
                    opacity: lettering ? 0 : 1,
                    x: Math.max(0, pdfX),
                    y: Math.max(0, currentY),
                    size: seg.size,
                    font: boldFont,
                    color: textColor,
                  });
                } else if (seg.kind === 'checklist') {
                  const boxSize = Math.max(8, Math.round(seg.size * 0.70));
                  const boxX = Math.max(0, pdfX);
                  const capHeight = seg.size * 0.70;
                  const boxY = currentY + (capHeight - boxSize) / 2 + (seg.size * 0.02);
                  if (seg.checked) {
                    page.drawRectangle({
                      x: boxX,
                      y: boxY,
                      width: boxSize,
                      height: boxSize,
                      color: rgb(0.06, 0.49, 0.25),
                      borderColor: rgb(0.06, 0.49, 0.25),
                      borderWidth: 1,
                    });
                    // Draw crisp white checkmark inside box
                    page.drawLine({
                      start: { x: boxX + boxSize * 0.2, y: boxY + boxSize * 0.48 },
                      end: { x: boxX + boxSize * 0.44, y: boxY + boxSize * 0.22 },
                      thickness: 1.5,
                      color: rgb(1, 1, 1),
                    });
                    page.drawLine({
                      start: { x: boxX + boxSize * 0.44, y: boxY + boxSize * 0.22 },
                      end: { x: boxX + boxSize * 0.82, y: boxY + boxSize * 0.76 },
                      thickness: 1.5,
                      color: rgb(1, 1, 1),
                    });
                  } else {
                    page.drawRectangle({
                      x: boxX,
                      y: boxY,
                      width: boxSize,
                      height: boxSize,
                      borderColor: textColor,
                      borderWidth: 1.1,
                    });
                  }
                }
              }

              // Draw the text itself with alignment and hanging indent
              if (seg.text) {
                let drawX = pdfX + seg.indentX;
                if (seg.indentX === 0 && (align === 'center' || align === 'right')) {
                  try {
                    const tw = lettering ? lettering.measure(seg.text, seg.size, seg.font === boldFont)
                      : seg.font.widthOfTextAtSize(seg.text, seg.size);
                    if (align === 'center') {
                      drawX = pdfX + Math.max(0, (boxWidth - tw) / 2);
                    } else if (align === 'right') {
                      drawX = pdfX + Math.max(0, boxWidth - tw);
                    }
                  } catch (_) {}
                }

                const x = ann.rotation ? drawX : Math.max(0, drawX);
                const y = ann.rotation ? currentY : Math.max(0, currentY);
                if (lettering) await lettering.draw(pdfDoc, page, seg.text, seg.size, seg.font === boldFont, x, y);
                else if (ann.textShadow) await drawTextShadow(pdfDoc, page, seg.text, seg.font, seg.size,
                  x, y, ann.shadowColor || '#000000');
                page.drawText(lettering ? sanitizeForPdf(seg.text, seg.font) : seg.text, {
                  opacity: lettering ? 0 : 1, x, y,
                  size: seg.size,
                  font: seg.font,
                  color: textColor,
                });
              }
            }
          }
          currentY -= seg.lineHeight;
        }
      } catch (err) {
        console.error('Fehler beim Zeichnen des Texts:', err);
        throw err;
      } finally {
        if (transformed) page.pushOperators(popGraphicsState());
      }
    } else if (ann.type === 'signature' || ann.type === 'image') {
      try {
        const imgWidth = ann.width * pageWidth;
        const imgHeight = ann.height * pageHeight;
        const pdfX = ann.x * pageWidth;
        const pdfY = pageHeight - ((ann.y + ann.height) * pageHeight);

        const needsStyledMask =
          ann.type === 'image' &&
          ((ann.clipShape && ann.clipShape !== 'rounded') ||
            (ann.borderWidth ?? 0) > 0 ||
            Boolean(ann.shadow));

        if (needsStyledMask && ann.type === 'image') {
          const { pngDataUrl, padX, padY } = await renderStyledImageToPng(ann, imgWidth, imgHeight);
          const styledBytes = await fetch(pngDataUrl).then((res) => res.arrayBuffer());
          const styledImage = await pdfDoc.embedPng(styledBytes);
          page.drawImage(styledImage, {
            x: pdfX - padX,
            y: pdfY - padY,
            width: imgWidth + padX * 2,
            height: imgHeight + padY * 2,
          });
        } else {
          const imageBytes = await fetch(ann.dataUrl).then((res) => res.arrayBuffer());
          let embeddedImage;
          if (ann.dataUrl.startsWith('data:image/jpeg') || ann.dataUrl.startsWith('data:image/jpg')) {
            embeddedImage = await pdfDoc.embedJpg(imageBytes);
          } else {
            embeddedImage = await pdfDoc.embedPng(imageBytes);
          }

          const fit = Math.min(imgWidth / embeddedImage.width, imgHeight / embeddedImage.height);
          const width = embeddedImage.width * fit;
          const height = embeddedImage.height * fit;
          page.pushOperators(pushGraphicsState());
          if (ann.type === 'image') clipImageFrame(page, pdfX, pdfY, imgWidth, imgHeight);
          page.drawImage(embeddedImage, {
            x: pdfX + (imgWidth - width) / 2, y: pdfY + (imgHeight - height) / 2, width, height,
          });
          page.pushOperators(popGraphicsState());
        }
      } catch (err) {
        console.error('Fehler beim Einbetten des Bildes/der Signatur:', err);
        throw err;
      }
    }
    if (transformPage) page.pushOperators(popGraphicsState());
  }

  return await pdfDoc.save();
}

/**
 * Converts any image file or blob (PNG, JPG, WebP, Screenshot) to a clean PNG data URL
 * and calculates natural dimensions and aspect ratio.
 */
export async function processImageFile(
  fileOrBlob: Blob
): Promise<{ dataUrl: string; naturalWidth: number; naturalHeight: number; aspectRatio: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas-Kontext konnte nicht erstellt werden'));
            return;
          }
          ctx.drawImage(img, 0, 0);
          const dataUrl = canvas.toDataURL('image/png');
          const aspectRatio = img.naturalWidth / img.naturalHeight;
          resolve({
            dataUrl,
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight,
            aspectRatio,
          });
        } catch (_) {
          resolve({
            dataUrl: e.target?.result as string,
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight,
            aspectRatio: img.naturalWidth / img.naturalHeight,
          });
        }
      };
      img.onerror = () => reject(new Error('Bild konnte nicht dekodiert werden'));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden'));
    reader.readAsDataURL(fileOrBlob);
  });
}

/**
 * Converts an image File/Blob into a 1-page A4 PDF ArrayBuffer so images can be merged directly with PDFs
 */
export async function convertImageFileToA4PdfBytes(fileOrBlob: Blob): Promise<ArrayBuffer> {
  const { dataUrl, naturalWidth, naturalHeight } = await processImageFile(fileOrBlob);
  const pdfDoc = await PDFDocument.create();
  const isLandscape = naturalWidth > naturalHeight * 1.15;
  const pageW = isLandscape ? 841.89 : 595.28;
  const pageH = isLandscape ? 595.28 : 841.89;
  const page = pdfDoc.addPage([pageW, pageH]);

  const imgBytes = await fetch(dataUrl).then((r) => r.arrayBuffer());
  const embedded = await pdfDoc.embedPng(imgBytes);

  const margin = 28;
  const availW = pageW - margin * 2;
  const availH = pageH - margin * 2;
  const scale = Math.min(availW / naturalWidth, availH / naturalHeight);
  const drawW = naturalWidth * scale;
  const drawH = naturalHeight * scale;
  const drawX = (pageW - drawW) / 2;
  const drawY = (pageH - drawH) / 2;

  page.drawImage(embedded, {
    x: drawX,
    y: drawY,
    width: drawW,
    height: drawH,
  });

  const saved = await pdfDoc.save();
  return saved.buffer as ArrayBuffer;
}

/**
 * Merges and reorders individual pages from one or multiple PDF documents
 */
export async function mergeAndExportPages(pagesToMerge: MergePageItem[]): Promise<Uint8Array> {
  const newPdfDoc = await PDFDocument.create();
  const loadedDocsCache = new Map<string, PDFDocument>();

  for (const item of pagesToMerge) {
    let srcDoc = loadedDocsCache.get(item.fileId);
    if (!srcDoc) {
      srcDoc = await PDFDocument.load(item.fileBytes);
      loadedDocsCache.set(item.fileId, srcDoc);
    }

    const [copiedPage] = await newPdfDoc.copyPages(srcDoc, [item.pageIndex]);
    if (item.rotation) {
      const currentRotation = copiedPage.getRotation().angle;
      copiedPage.setRotation(degrees((currentRotation + item.rotation) % 360));
    }
    newPdfDoc.addPage(copiedPage);
  }

  return await newPdfDoc.save();
}

/**
 * Triggers a browser download of a PDF binary (or native OS "Save As" dialog if useFilePicker is true and supported)
 */
export async function downloadPdf(
  bytes: Uint8Array,
  filename: string,
  useFilePicker: boolean = false
): Promise<boolean> {
  const finalName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  const blob = new Blob([bytes as any], { type: 'application/pdf' });

  if (useFilePicker && typeof (window as any).showSaveFilePicker === 'function') {
    try {
      const handle = await (window as any).showSaveFilePicker({
        suggestedName: finalName,
        types: [
          {
            description: 'PDF-Dokument',
            accept: { 'application/pdf': ['.pdf'] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return true;
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return false; // User cancelled the OS file picker
      }
      // Fall through to standard download if showSaveFilePicker failed for other reasons
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = finalName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

/**
 * Prints a PDF document across environments:
 * 1. macOS Native App (WebKit/Cocoa via window.webkit.messageHandlers.printPdf with PDFKit)
 * 2. Modern desktop and mobile browsers (Chrome, Edge, Firefox, Safari) using an invisible iframe or blob window
 */
export async function printPdf(bytes: Uint8Array | ArrayBuffer): Promise<boolean> {
  const uint8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);

  // 1. Check if running inside the native macOS App with WKScriptMessageHandler
  try {
    const webkit = (window as any).webkit;
    if (webkit?.messageHandlers?.printPdf) {
      let binary = '';
      const len = uint8.byteLength;
      const chunkSize = 0x8000;
      for (let i = 0; i < len; i += chunkSize) {
        binary += String.fromCharCode.apply(
          null,
          Array.from(uint8.subarray(i, Math.min(i + chunkSize, len))) as any
        );
      }
      const base64 = btoa(binary);
      webkit.messageHandlers.printPdf.postMessage(base64);
      return true;
    }
  } catch (err) {
    console.warn('Native macOS print handler failed, falling back to browser print:', err);
  }

  // 2. Web browser: Create Blob URL and trigger print dialog
  const blob = new Blob([uint8 as any], { type: 'application/pdf' });
  const blobUrl = URL.createObjectURL(blob);

  return new Promise<boolean>((resolve) => {
    let resolved = false;
    const safeResolve = (success: boolean) => {
      if (!resolved) {
        resolved = true;
        resolve(success);
      }
    };

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    iframe.src = blobUrl;

    const cleanup = () => {
      setTimeout(() => {
        try {
          if (iframe.parentNode) {
            document.body.removeChild(iframe);
          }
          URL.revokeObjectURL(blobUrl);
        } catch (_) {}
      }, 60000);
    };

    iframe.onload = () => {
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          safeResolve(true);
          cleanup();
        } catch (e) {
          console.warn('iframe.print failed, trying window.open fallback:', e);
          try {
            const printWin = window.open(blobUrl, '_blank');
            if (printWin) {
              printWin.focus();
              safeResolve(true);
            } else {
              safeResolve(false);
            }
          } catch (_) {
            safeResolve(false);
          }
          cleanup();
        }
      }, 300);
    };

    iframe.onerror = () => {
      try {
        const printWin = window.open(blobUrl, '_blank');
        if (printWin) {
          printWin.focus();
          safeResolve(true);
        } else {
          safeResolve(false);
        }
      } catch (_) {
        safeResolve(false);
      }
      cleanup();
    };

    document.body.appendChild(iframe);

    // Safety timeout in case onload doesn't fire for certain PDF viewer plugins
    setTimeout(() => {
      safeResolve(true);
    }, 4000);
  });
}

/**
 * Creates a brand new blank A4 PDF document (portrait or landscape, 1 or more pages)
 */
export async function createBlankPdfDocument(options?: {
  landscape?: boolean;
  pageCount?: number;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const size: [number, number] = options?.landscape ? [841.89, 595.28] : [595.28, 841.89];
  const count = Math.max(1, options?.pageCount ?? 1);
  for (let i = 0; i < count; i++) {
    doc.addPage(size);
  }
  return await doc.save();
}

/**
 * Adds a new blank page to an existing PDF (after a specific page or at the end)
 */
export async function addBlankPageToPdf(
  pdfBytes: ArrayBuffer,
  afterIndex?: number
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes);
  const pages = doc.getPages();
  const samplePage = pages[0];
  const { width, height } = samplePage ? samplePage.getSize() : { width: 595.28, height: 841.89 };

  if (afterIndex !== undefined && afterIndex >= 0 && afterIndex < doc.getPageCount()) {
    doc.insertPage(afterIndex + 1, [width, height]);
  } else {
    doc.addPage([width, height]);
  }

  return await doc.save();
}

/**
 * Adds multiple blank pages to an existing PDF (after a specific page or at the end)
 */
export async function addMultipleBlankPagesToPdf(
  pdfBytes: ArrayBuffer,
  count: number = 1,
  afterIndex?: number
): Promise<Uint8Array> {
  if (count <= 0) return new Uint8Array(pdfBytes);
  const doc = await PDFDocument.load(pdfBytes);
  const pages = doc.getPages();
  const samplePage = pages[0];
  const { width, height } = samplePage ? samplePage.getSize() : { width: 595.28, height: 841.89 };

  for (let i = 0; i < count; i++) {
    if (afterIndex !== undefined && afterIndex >= 0 && afterIndex < doc.getPageCount()) {
      doc.insertPage(afterIndex + 1 + i, [width, height]);
    } else {
      doc.addPage([width, height]);
    }
  }

  return await doc.save();
}

/**
 * Appends another PDF's pages to the end of the base PDF
 */
export async function appendPdfToPdf(
  baseBytes: ArrayBuffer,
  secondBytes: ArrayBuffer
): Promise<Uint8Array> {
  const baseDoc = await PDFDocument.load(baseBytes);
  const secondDoc = await PDFDocument.load(secondBytes);
  const secondPageIndices = secondDoc.getPageIndices();

  const copiedPages = await baseDoc.copyPages(secondDoc, secondPageIndices);
  for (const page of copiedPages) {
    baseDoc.addPage(page);
  }

  return await baseDoc.save();
}

/**
 * Removes a page from an existing PDF
 */
export async function deletePageFromPdf(
  pdfBytes: ArrayBuffer,
  pageIndex: number
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes);
  if (doc.getPageCount() <= 1) {
    throw new Error('Ein Dokument muss mindestens eine Seite enthalten.');
  }
  doc.removePage(pageIndex);
  return await doc.save();
}

/**
 * Extracts a single page from a PDF document into a standalone 1-page PDF buffer
 */
export async function extractSinglePageAsPdf(
  pdfBytes: ArrayBuffer,
  pageNumber: number // 1-indexed
): Promise<Uint8Array> {
  const srcDoc = await PDFDocument.load(pdfBytes);
  const newDoc = await PDFDocument.create();
  const pageIndex = Math.max(0, Math.min(srcDoc.getPageCount() - 1, pageNumber - 1));
  const [copiedPage] = await newDoc.copyPages(srcDoc, [pageIndex]);
  newDoc.addPage(copiedPage);
  return await newDoc.save();
}

/**
 * Replaces an existing page with a fresh blank page, and optionally inserts continuation blank pages directly after it.
 */
export async function replacePageWithBlank(
  pdfBytes: ArrayBuffer,
  pageIndex: number,
  additionalPages: number = 0
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes);
  if (pageIndex < 0 || pageIndex >= doc.getPageCount()) {
    return new Uint8Array(pdfBytes);
  }
  const origPage = doc.getPage(pageIndex);
  const { width, height } = origPage.getSize();

  doc.insertPage(pageIndex, [width, height]);
  doc.removePage(pageIndex + 1);

  for (let i = 0; i < additionalPages; i++) {
    doc.insertPage(pageIndex + 1 + i, [width, height]);
  }

  return await doc.save();
}

/**
 * Rotates a specific page in a PDF by deltaDegrees (90, 180, 270)
 */
export async function rotatePageInPdf(
  pdfBytes: ArrayBuffer,
  pageIndex: number,
  deltaDegrees: number = 90
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes);
  const page = doc.getPage(pageIndex);
  const currentAngle = page.getRotation().angle;
  page.setRotation(degrees((currentAngle + deltaDegrees) % 360));
  return await doc.save();
}

/**
 * Inspects a PDF for interactive AcroForm fields (Text, Checkbox, Dropdown, Radio)
 */
export async function inspectPdfFormFields(pdfBytes: ArrayBuffer): Promise<PdfFormFieldItem[]> {
  try {
    const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
    const form = pdfDoc.getForm();
    const fields = form.getFields();
    const items: PdfFormFieldItem[] = [];

    for (const field of fields) {
      const name = field.getName();
      const readOnly = field.isReadOnly();

      if (field instanceof PDFTextField) {
        items.push({
          name,
          type: 'text',
          value: field.getText() || '',
          readOnly,
        });
      } else if (field instanceof PDFCheckBox) {
        items.push({
          name,
          type: 'checkbox',
          value: field.isChecked(),
          readOnly,
        });
      } else if (field instanceof PDFDropdown) {
        const selected = field.getSelected();
        items.push({
          name,
          type: 'dropdown',
          value: selected[0] || '',
          options: field.getOptions(),
          readOnly,
        });
      } else if (field instanceof PDFOptionList) {
        const selected = field.getSelected();
        items.push({
          name,
          type: 'optionlist',
          value: selected[0] || '',
          options: field.getOptions(),
          readOnly,
        });
      } else if (field instanceof PDFRadioGroup) {
        items.push({
          name,
          type: 'radio',
          value: field.getSelected() || '',
          options: field.getOptions(),
          readOnly,
        });
      }
    }

    return items;
  } catch (err) {
    console.warn('Konnte Formularfelder nicht auslesen:', err);
    return [];
  }
}

/**
 * Fills interactive AcroForm fields and optionally flattens (locks) them into static PDF graphics
 */
export async function fillAndSavePdfForm(
  pdfBytes: ArrayBuffer,
  updatedFields: PdfFormFieldItem[],
  flattenForm: boolean = false
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(pdfBytes);
  const form = pdfDoc.getForm();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

  for (const item of updatedFields) {
    try {
      const field = form.getFieldMaybe(item.name);
      if (!field) continue;

      if (field instanceof PDFTextField && typeof item.value === 'string') {
        field.setText(sanitizeForPdf(item.value, font));
        field.updateAppearances(font);
      } else if (field instanceof PDFCheckBox && typeof item.value === 'boolean') {
        if (item.value) field.check();
        else field.uncheck();
      } else if (field instanceof PDFDropdown && typeof item.value === 'string') {
        if (item.value) field.select(item.value);
      } else if (field instanceof PDFOptionList && typeof item.value === 'string') {
        if (item.value) field.select(item.value);
      } else if (field instanceof PDFRadioGroup && typeof item.value === 'string') {
        if (item.value) field.select(item.value);
      }
    } catch (err) {
      console.warn(`Feld "${item.name}" konnte nicht gesetzt werden:`, err);
    }
  }

  if (flattenForm) {
    try {
      form.flatten();
    } catch (err) {
      console.warn('Formular konnte nicht vollständig geglättet werden:', err);
    }
  }

  return await pdfDoc.save();
}

/**
 * Applies page numbers, Bates numbering, headers/footers, and diagonal watermarks across all pages
 */
export async function applyPageDecorationsToPdf(
  pdfBytes: ArrayBuffer,
  config: PageDecorationsConfig
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(pdfBytes);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const pages = pdfDoc.getPages();
  const totalPages = pages.length;

  for (let idx = 0; idx < totalPages; idx++) {
    const page = pages[idx];
    const { width, height } = page.getSize();
    const pageNum = idx + 1;

    // 1. Diagonal Watermark
    if (config.enableWatermark && config.watermarkText.trim()) {
      const wmText = sanitizeForPdf(config.watermarkText.trim(), boldFont);
      const wmSize = Math.min(width, height) * 0.095;
      const textWidth = boldFont.widthOfTextAtSize(wmText, wmSize);
      const wmColor = hexToRgb(config.watermarkColor || '#DC2626');
      const opacity = Math.max(0.04, Math.min(0.6, config.watermarkOpacity || 0.16));

      page.drawText(wmText, {
        x: width / 2 - (textWidth * Math.cos(Math.PI / 4)) / 2,
        y: height / 2 - (textWidth * Math.sin(Math.PI / 4)) / 2,
        size: wmSize,
        font: boldFont,
        color: wmColor,
        opacity,
        rotate: degrees(45),
      });
    }

    // 2. Header Texts
    const headerY = height - 24;
    const metaSize = 9.5;
    const metaColor = rgb(0.35, 0.35, 0.38);

    if (config.headerLeft?.trim()) {
      page.drawText(sanitizeForPdf(config.headerLeft.trim(), font), {
        x: 36,
        y: headerY,
        size: metaSize,
        font,
        color: metaColor,
      });
    }
    if (config.headerCenter?.trim()) {
      const t = sanitizeForPdf(config.headerCenter.trim(), font);
      const tw = font.widthOfTextAtSize(t, metaSize);
      page.drawText(t, {
        x: (width - tw) / 2,
        y: headerY,
        size: metaSize,
        font,
        color: metaColor,
      });
    }
    if (config.headerRight?.trim()) {
      const t = sanitizeForPdf(config.headerRight.trim(), font);
      const tw = font.widthOfTextAtSize(t, metaSize);
      page.drawText(t, {
        x: Math.max(36, width - 36 - tw),
        y: headerY,
        size: metaSize,
        font,
        color: metaColor,
      });
    }

    // 3. Footer Left
    const footerY = 20;
    if (config.footerLeft?.trim()) {
      page.drawText(sanitizeForPdf(config.footerLeft.trim(), font), {
        x: 36,
        y: footerY,
        size: metaSize,
        font,
        color: metaColor,
      });
    }

    // 4. Page Number / Bates Numbering
    if (config.enablePageNumbers) {
      let label = '';
      if (config.pageNumberFormat === 'page_x_of_y') {
        label = `Seite ${pageNum} von ${totalPages}`;
      } else if (config.pageNumberFormat === 'x_slash_y') {
        label = `${pageNum} / ${totalPages}`;
      } else if (config.pageNumberFormat === 'only_x') {
        label = `${pageNum}`;
      } else if (config.pageNumberFormat === 'bates') {
        const prefix = config.batesPrefix || 'DOK-';
        const start = config.batesStartNumber || 1;
        const numStr = String(start + idx).padStart(6, '0');
        label = `${prefix}${numStr}`;
      }

      const safeLabel = sanitizeForPdf(label, font);
      const labelW = font.widthOfTextAtSize(safeLabel, metaSize);
      let numX = width - 36 - labelW;
      let numY = footerY;

      if (config.pageNumberPosition === 'bottom-center') {
        numX = (width - labelW) / 2;
      } else if (config.pageNumberPosition === 'bottom-left') {
        numX = 36;
      } else if (config.pageNumberPosition === 'top-right') {
        numX = width - 36 - labelW;
        numY = headerY;
      }

      page.drawText(safeLabel, {
        x: Math.max(20, numX),
        y: numY,
        size: metaSize,
        font,
        color: metaColor,
      });
    }
  }

  return await pdfDoc.save();
}

/**
 * Splits a PDF by custom range expressions (e.g., "1-3, 4-5, 6") into separate PDF files
 */
export async function splitPdfByRanges(
  pdfBytes: ArrayBuffer,
  rangeExpression: string,
  baseFileName: string = 'Dokument'
): Promise<{ fileName: string; pageSummary: string; bytes: Uint8Array }[]> {
  const srcDoc = await PDFDocument.load(pdfBytes);
  const totalPages = srcDoc.getPageCount();
  const cleanBase = baseFileName.replace(/\.pdf$/i, '') || 'Dokument';

  const parts = rangeExpression
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    throw new Error('Bitte mindestens einen Seitenbereich angeben (z. B. 1-3, 4-6).');
  }

  const results: { fileName: string; pageSummary: string; bytes: Uint8Array }[] = [];

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const pageIndices: number[] = [];

    if (part.includes('-')) {
      const [startStr, endStr] = part.split('-').map((s) => s.trim());
      const start = Math.max(1, parseInt(startStr, 10));
      const end = endStr.toLowerCase() === 'ende' || endStr === '' ? totalPages : Math.min(totalPages, parseInt(endStr, 10));

      if (isNaN(start) || isNaN(end) || start > end || start > totalPages) {
        throw new Error(`Ungültiger Seitenbereich: "${part}" (Dokument hat ${totalPages} Seiten).`);
      }
      for (let p = start; p <= end; p++) {
        pageIndices.push(p - 1);
      }
    } else {
      const single = parseInt(part, 10);
      if (isNaN(single) || single < 1 || single > totalPages) {
        throw new Error(`Ungültige Seitenzahl: "${part}" (Dokument hat ${totalPages} Seiten).`);
      }
      pageIndices.push(single - 1);
    }

    if (pageIndices.length > 0) {
      const subDoc = await PDFDocument.create();
      const copied = await subDoc.copyPages(srcDoc, pageIndices);
      for (const cp of copied) subDoc.addPage(cp);
      const saved = await subDoc.save();
      const label = part.replace(/\s+/g, '');
      results.push({
        fileName: `${cleanBase}_Seiten_${label}.pdf`,
        pageSummary: `Seite ${part} (${pageIndices.length} S.)`,
        bytes: saved,
      });
    }
  }

  return results;
}

/**
 * Splits a PDF automatically every N pages (e.g. N=1 for individual pages, N=2 for 2-page invoices)
 */
export async function splitPdfEveryNPages(
  pdfBytes: ArrayBuffer,
  pagesPerChunk: number = 1,
  baseFileName: string = 'Dokument'
): Promise<{ fileName: string; pageSummary: string; bytes: Uint8Array }[]> {
  const srcDoc = await PDFDocument.load(pdfBytes);
  const totalPages = srcDoc.getPageCount();
  const step = Math.max(1, pagesPerChunk);
  const cleanBase = baseFileName.replace(/\.pdf$/i, '') || 'Dokument';
  const results: { fileName: string; pageSummary: string; bytes: Uint8Array }[] = [];

  for (let start = 0; start < totalPages; start += step) {
    const end = Math.min(totalPages, start + step);
    const indices: number[] = [];
    for (let i = start; i < end; i++) indices.push(i);

    const subDoc = await PDFDocument.create();
    const copied = await subDoc.copyPages(srcDoc, indices);
    for (const cp of copied) subDoc.addPage(cp);
    const saved = await subDoc.save();

    const startNum = start + 1;
    const endNum = end;
    const suffix = startNum === endNum ? `Seite_${startNum}` : `Seiten_${startNum}-${endNum}`;
    results.push({
      fileName: `${cleanBase}_${suffix}.pdf`,
      pageSummary: startNum === endNum ? `Seite ${startNum}` : `Seite ${startNum}–${endNum}`,
      bytes: saved,
    });
  }

  return results;
}

/**
 * Compresses a PDF by rendering pages at a chosen resolution/quality and rebuilding a streamlined PDF
 */
export async function compressPdfBuffer(
  pdfBytes: ArrayBuffer,
  level: 'compact' | 'balanced' | 'high' = 'balanced',
  onProgress?: (current: number, total: number) => void
): Promise<Uint8Array> {
  const settings = {
    compact: { scale: 1.15, quality: 0.6 }, // Ideal for email & <2.8MB AI limit
    balanced: { scale: 1.5, quality: 0.75 }, // Ideal office balance
    high: { scale: 2.0, quality: 0.85 }, // Print quality
  }[level];

  const loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice(0) });
  const pdfJsDoc = await loadingTask.promise;
  const outDoc = await PDFDocument.create();

  for (let p = 1; p <= pdfJsDoc.numPages; p++) {
    if (onProgress) onProgress(p, pdfJsDoc.numPages);
    const page = await pdfJsDoc.getPage(p);
    const baseViewport = page.getViewport({ scale: 1.0 });
    const renderViewport = page.getViewport({ scale: settings.scale });

    const canvas = document.createElement('canvas');
    canvas.width = renderViewport.width;
    canvas.height = renderViewport.height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport: renderViewport }).promise;
    const jpgDataUrl = canvas.toDataURL('image/jpeg', settings.quality);
    const jpgBytes = await fetch(jpgDataUrl).then((r) => r.arrayBuffer());
    const embeddedJpg = await outDoc.embedJpg(jpgBytes);

    const newPage = outDoc.addPage([baseViewport.width, baseViewport.height]);
    newPage.drawImage(embeddedJpg, {
      x: 0,
      y: 0,
      width: baseViewport.width,
      height: baseViewport.height,
    });
  }

  return await outDoc.save({ useObjectStreams: true });
}

/**
 * Exports all pages of a PDF as high-resolution PNG or JPEG images
 */
export async function exportPdfPagesAsImages(
  pdfBytes: ArrayBuffer,
  format: 'png' | 'jpeg' = 'png',
  scale: number = 2.0,
  baseFileName: string = 'Seite'
): Promise<{ pageNumber: number; fileName: string; dataUrl: string }[]> {
  const loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice(0) });
  const pdfJsDoc = await loadingTask.promise;
  const cleanBase = baseFileName.replace(/\.pdf$/i, '') || 'Seite';
  const results: { pageNumber: number; fileName: string; dataUrl: string }[] = [];

  for (let p = 1; p <= pdfJsDoc.numPages; p++) {
    const page = await pdfJsDoc.getPage(p);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport }).promise;
    const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
    const ext = format === 'jpeg' ? 'jpg' : 'png';
    const dataUrl = canvas.toDataURL(mime, format === 'jpeg' ? 0.92 : undefined);

    results.push({
      pageNumber: p,
      fileName: `${cleanBase}_Seite_${p}.${ext}`,
      dataUrl,
    });
  }

  return results;
}

/**
 * Reads PDF document metadata (Title, Author, Subject, Keywords, Creator, Producer)
 */
export async function getPdfMetadata(pdfBytes: ArrayBuffer): Promise<PdfDocumentMetadata> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  return {
    title: doc.getTitle() || '',
    author: doc.getAuthor() || '',
    subject: doc.getSubject() || '',
    keywords: doc.getKeywords() || '',
    creator: doc.getCreator() || '',
    producer: doc.getProducer() || '',
  };
}

/**
 * Updates or completely clears PDF metadata for privacy compliance
 */
export async function updatePdfMetadata(
  pdfBytes: ArrayBuffer,
  meta: PdfDocumentMetadata
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes);
  doc.setTitle(meta.title || '');
  doc.setAuthor(meta.author || '');
  doc.setSubject(meta.subject || '');
  doc.setKeywords(meta.keywords ? meta.keywords.split(',').map((k) => k.trim()).filter(Boolean) : []);
  doc.setCreator(meta.creator || '');
  doc.setProducer(meta.producer || '');
  return await doc.save();
}

/**
 * Inspects a PDF for embedded E-Rechnung XML (ZUGFeRD / Factur-X / XRechnung) and parses key fields
 */
export interface EInvoiceParsedData {
  found: boolean;
  standard?: string; // 'ZUGFeRD / Factur-X (CII)' | 'XRechnung (UBL)'
  invoiceNumber?: string;
  issueDate?: string;
  sellerName?: string;
  sellerVatId?: string;
  buyerName?: string;
  currency?: string;
  netTotal?: string;
  taxTotal?: string;
  grandTotal?: string;
  dueDate?: string;
  iban?: string;
  lineItems: { name: string; quantity: string; netPrice: string; total: string }[];
  rawXml?: string;
}

export function extractEInvoiceFromPdfBytes(pdfBytes: ArrayBuffer): EInvoiceParsedData {
  try {
    const uint8 = new Uint8Array(pdfBytes);
    // Decode latin1/utf8 slices to locate XML blocks inside uncompressed PDF streams
    const decoder = new TextDecoder('utf-8', { fatal: false });
    const rawStr = decoder.decode(uint8);

    // Search for CrossIndustryInvoice (ZUGFeRD / Factur-X) or UBL Invoice
    const ciiMatch = rawStr.match(/<([a-zA-Z0-9_]+:)?CrossIndustryInvoice[\s\S]*?<\/([a-zA-Z0-9_]+:)?CrossIndustryInvoice>/);
    const ublMatch = rawStr.match(/<([a-zA-Z0-9_]+:)?Invoice[\s\S]*?<\/([a-zA-Z0-9_]+:)?Invoice>/);

    const xmlString = ciiMatch ? ciiMatch[0] : ublMatch ? ublMatch[0] : null;
    if (!xmlString) {
      return { found: false, lineItems: [] };
    }

    return parseEInvoiceXmlString(xmlString);
  } catch (err) {
    console.warn('Fehler beim Suchen nach E-Rechnungs-XML:', err);
    return { found: false, lineItems: [] };
  }
}

export function parseEInvoiceXmlString(xmlString: string): EInvoiceParsedData {
  try {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlString, 'text/xml');

    const getTagText = (parent: Element | Document, localName: string): string => {
      const els = parent.getElementsByTagName('*');
      for (let i = 0; i < els.length; i++) {
        if (els[i].localName === localName && els[i].textContent?.trim()) {
          return els[i].textContent!.trim();
        }
      }
      return '';
    };

    const findElement = (parent: Element | Document, localName: string): Element | null => {
      const els = parent.getElementsByTagName('*');
      for (let i = 0; i < els.length; i++) {
        if (els[i].localName === localName) return els[i];
      }
      return null;
    };

    const isCII = xmlString.includes('CrossIndustryInvoice');
    const standard = isCII ? 'ZUGFeRD / Factur-X (CrossIndustryInvoice)' : 'XRechnung / UBL Invoice';

    let invoiceNumber = '';
    let issueDate = '';
    let sellerName = '';
    let sellerVatId = '';
    let buyerName = '';
    let currency = 'EUR';
    let netTotal = '';
    let taxTotal = '';
    let grandTotal = '';
    let iban = '';
    const lineItems: { name: string; quantity: string; netPrice: string; total: string }[] = [];

    if (isCII) {
      const docHeader = findElement(xmlDoc, 'ExchangedDocument');
      if (docHeader) {
        invoiceNumber = getTagText(docHeader, 'ID');
        const dtStr = getTagText(docHeader, 'DateTimeString');
        if (dtStr && dtStr.length === 8) {
          issueDate = `${dtStr.slice(6, 8)}.${dtStr.slice(4, 6)}.${dtStr.slice(0, 4)}`;
        } else {
          issueDate = dtStr;
        }
      }

      const sellerParty = findElement(xmlDoc, 'SellerTradeParty');
      if (sellerParty) {
        sellerName = getTagText(sellerParty, 'Name');
        sellerVatId = getTagText(sellerParty, 'ID');
      }

      const buyerParty = findElement(xmlDoc, 'BuyerTradeParty');
      if (buyerParty) {
        buyerName = getTagText(buyerParty, 'Name');
      }

      const settlement = findElement(xmlDoc, 'ApplicableHeaderTradeSettlement');
      if (settlement) {
        currency = getTagText(settlement, 'InvoiceCurrencyCode') || 'EUR';
        iban = getTagText(settlement, 'IBANID');
        const summation = findElement(settlement, 'SpecifiedTradeSettlementHeaderMonetarySummation');
        if (summation) {
          netTotal = getTagText(summation, 'TaxBasisTotalAmount') || getTagText(summation, 'LineTotalAmount');
          taxTotal = getTagText(summation, 'TaxTotalAmount');
          grandTotal = getTagText(summation, 'GrandTotalAmount') || getTagText(summation, 'DuePayableAmount');
        }
      }

      const allEls = xmlDoc.getElementsByTagName('*');
      for (let i = 0; i < allEls.length; i++) {
        if (allEls[i].localName === 'IncludedSupplyChainTradeLineItem') {
          const itemEl = allEls[i];
          const prod = findElement(itemEl, 'SpecifiedTradeProduct');
          const deliv = findElement(itemEl, 'SpecifiedLineTradeDelivery');
          const agree = findElement(itemEl, 'SpecifiedLineTradeAgreement');
          const settle = findElement(itemEl, 'SpecifiedLineTradeSettlement');
          lineItems.push({
            name: prod ? getTagText(prod, 'Name') : 'Position',
            quantity: deliv ? getTagText(deliv, 'BilledQuantity') : '1',
            netPrice: agree ? getTagText(agree, 'ChargeAmount') : '',
            total: settle ? getTagText(settle, 'LineTotalAmount') : '',
          });
        }
      }
    } else {
      // UBL XRechnung
      invoiceNumber = getTagText(xmlDoc, 'ID');
      issueDate = getTagText(xmlDoc, 'IssueDate');
      currency = getTagText(xmlDoc, 'DocumentCurrencyCode') || 'EUR';

      const supplier = findElement(xmlDoc, 'AccountingSupplierParty');
      if (supplier) {
        sellerName = getTagText(supplier, 'RegistrationName') || getTagText(supplier, 'Name');
        sellerVatId = getTagText(supplier, 'CompanyID');
      }
      const customer = findElement(xmlDoc, 'AccountingCustomerParty');
      if (customer) {
        buyerName = getTagText(customer, 'RegistrationName') || getTagText(customer, 'Name');
      }
      const monetary = findElement(xmlDoc, 'LegalMonetaryTotal');
      if (monetary) {
        netTotal = getTagText(monetary, 'TaxExclusiveAmount') || getTagText(monetary, 'LineExtensionAmount');
        grandTotal = getTagText(monetary, 'PayableAmount') || getTagText(monetary, 'TaxInclusiveAmount');
      }
      const taxTotalEl = findElement(xmlDoc, 'TaxTotal');
      if (taxTotalEl) {
        taxTotal = getTagText(taxTotalEl, 'TaxAmount');
      }

      const allEls = xmlDoc.getElementsByTagName('*');
      for (let i = 0; i < allEls.length; i++) {
        if (allEls[i].localName === 'InvoiceLine') {
          const lineEl = allEls[i];
          lineItems.push({
            name: getTagText(lineEl, 'Name') || getTagText(lineEl, 'Description') || 'Position',
            quantity: getTagText(lineEl, 'InvoicedQuantity') || '1',
            netPrice: getTagText(lineEl, 'PriceAmount'),
            total: getTagText(lineEl, 'LineExtensionAmount'),
          });
        }
      }
    }

    return {
      found: true,
      standard,
      invoiceNumber,
      issueDate,
      sellerName,
      sellerVatId,
      buyerName,
      currency,
      netTotal,
      taxTotal,
      grandTotal,
      iban,
      lineItems,
      rawXml: xmlString,
    };
  } catch (err) {
    return { found: false, lineItems: [] };
  }
}
