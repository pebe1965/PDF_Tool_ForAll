import { HeaderFooterAnnotation } from '../types/pdf';
import {
  formatHeaderFooterPageNum,
  resolveHeaderFooterPlaceholders,
} from './headerFooterStorage';

function loadImage(dataUrl: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!dataUrl) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

function drawRoundedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
) {
  if (radius <= 0) {
    ctx.drawImage(img, x, y, w, h);
    return;
  }
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(img, x, y, w, h);
  ctx.restore();
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(0,113,227,${alpha})`;
  const n = parseInt(clean, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/**
 * Rendert eine Kopf- oder Fußzeile (HeaderFooterAnnotation) in 3x-DPI als scharfes PNG
 * für den PDF-Export – exakt passend zur Live-Vorschau im Editor.
 */
export async function renderHeaderFooterToPngBytes(
  ann: HeaderFooterAnnotation,
  widthPt: number,
  heightPt: number
): Promise<{ bytes: ArrayBuffer; drawWidthPt: number; drawHeightPt: number }> {
  const DPI = 3;
  const w = Math.max(120, widthPt);
  const h = Math.max(24, heightPt);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * DPI);
  canvas.height = Math.round(h * DPI);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas-Kontext nicht verfügbar');
  ctx.scale(DPI, DPI);

  const cfg = ann.config;
  const isBannerHeader = ann.slot === 'header' && cfg.style === 'banner';
  const isDark = cfg.theme === 'dark';
  const isEditorial = cfg.style === 'editorial';
  const accent = cfg.accentColor || '#0071E3';
  const baseFont = Math.max(7, Math.min(13, cfg.fontSize || 9));
  const padX = isBannerHeader ? Math.round(w * 0.05) : 0;

  const primaryText = isBannerHeader ? '#FFFFFF' : isDark ? '#F8FAFC' : '#0F172A';
  const mutedText = isBannerHeader
    ? 'rgba(255,255,255,0.82)'
    : isDark
      ? '#94A3B8'
      : '#64748B';
  const dividerColor =
    cfg.dividerStyle === 'accent'
      ? accent
      : isDark
        ? 'rgba(148,163,184,0.32)'
        : 'rgba(15,23,42,0.16)';

  const r = (t: string | undefined) =>
    resolveHeaderFooterPlaceholders(t, ann.pageNumber, ann.totalPages, ann.documentTitle);

  const logoImg = cfg.logoDataUrl ? await loadImage(cfg.logoDataUrl) : null;

  if (ann.slot === 'header') {
    if (isBannerHeader) {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, w, h);
    }

    const contentBottom = cfg.dividerStyle !== 'none' && !isBannerHeader ? h - 6 : h - 2;
    const centerY = isBannerHeader ? h / 2 : contentBottom / 2 + 1;

    const showLogo = Boolean(logoImg && cfg.logoPosition !== 'none');
    const logoH = Math.min(contentBottom - 6, Math.max(12, (cfg.logoHeightPx || 24) * 0.78));
    const logoW =
      logoImg && logoImg.naturalHeight > 0
        ? Math.min(w * 0.34, (logoImg.naturalWidth / logoImg.naturalHeight) * logoH)
        : logoH;
    const logoRadius = cfg.logoRounded ? Math.min(6, logoH * 0.25) : 0;

    let leftTextX = padX;
    let rightTextX = w - padX;

    if (showLogo && logoImg) {
      if (cfg.logoPosition === 'left') {
        drawRoundedImage(ctx, logoImg, padX, centerY - logoH / 2, logoW, logoH, logoRadius);
        leftTextX = padX + logoW + 10;
      } else if (cfg.logoPosition === 'right') {
        drawRoundedImage(
          ctx,
          logoImg,
          w - padX - logoW,
          centerY - logoH / 2,
          logoW,
          logoH,
          logoRadius
        );
        rightTextX = w - padX - logoW - 10;
      } else if (cfg.logoPosition === 'center') {
        drawRoundedImage(ctx, logoImg, (w - logoW) / 2, centerY - logoH / 2, logoW, logoH, logoRadius);
      }
    }

    const leftStr = r(cfg.headerLeft);
    const subStr = r(cfg.headerSubtitle);
    const centerStr = r(cfg.headerCenter);
    const rightStr = r(cfg.headerRight);

    // Left text (optional subtitle)
    if (leftStr || subStr) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      if (leftStr && subStr) {
        ctx.font = `${isEditorial ? '700' : '700'} ${baseFont + 0.8}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif`;
        ctx.fillStyle = isEditorial ? accent : primaryText;
        ctx.fillText(isEditorial ? leftStr.toUpperCase() : leftStr, leftTextX, centerY - baseFont * 0.55);

        ctx.font = `400 ${Math.max(6.5, baseFont - 1.2)}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif`;
        ctx.fillStyle = mutedText;
        ctx.fillText(subStr, leftTextX, centerY + baseFont * 0.65);
      } else {
        ctx.font = `${cfg.style === 'business' || isBannerHeader ? '700' : '600'} ${baseFont + (cfg.style === 'business' ? 0.5 : 0)}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif`;
        ctx.fillStyle = isEditorial ? accent : primaryText;
        ctx.fillText(isEditorial ? (leftStr || subStr).toUpperCase() : leftStr || subStr, leftTextX, centerY);
      }
    }

    // Center text (skip if logo is centered and text would collide)
    if (centerStr && !(showLogo && cfg.logoPosition === 'center')) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `500 ${baseFont}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif`;
      ctx.fillStyle = mutedText;
      ctx.fillText(isEditorial ? centerStr.toUpperCase() : centerStr, w / 2, centerY);
    }

    // Right text
    if (rightStr) {
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.font = `500 ${baseFont}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif`;
      ctx.fillStyle = mutedText;
      ctx.fillText(isEditorial ? rightStr.toUpperCase() : rightStr, rightTextX, centerY);
    }

    // Divider at bottom of header
    if (cfg.dividerStyle !== 'none' && !isBannerHeader) {
      const lineY = h - 2;
      ctx.strokeStyle = dividerColor;
      ctx.lineWidth = cfg.dividerStyle === 'accent' ? 1.6 : 0.8;
      ctx.beginPath();
      ctx.moveTo(0, lineY);
      ctx.lineTo(w, lineY);
      ctx.stroke();

      if (cfg.dividerStyle === 'double') {
        ctx.strokeStyle = hexToRgba(accent, 0.5);
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(0, lineY - 2.6);
        ctx.lineTo(w, lineY - 2.6);
        ctx.stroke();
      }
    }
  } else {
    // Footer slot
    const lineY = 2;
    if (cfg.dividerStyle !== 'none') {
      ctx.strokeStyle = dividerColor;
      ctx.lineWidth = cfg.dividerStyle === 'accent' ? 1.4 : 0.75;
      ctx.beginPath();
      ctx.moveTo(0, lineY);
      ctx.lineTo(w, lineY);
      ctx.stroke();
      if (cfg.dividerStyle === 'double') {
        ctx.strokeStyle = hexToRgba(accent, 0.5);
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        ctx.moveTo(0, lineY + 2.4);
        ctx.lineTo(w, lineY + 2.4);
        ctx.stroke();
      }
    }

    const centerY = h / 2 + 2;
    const pageNumStr = formatHeaderFooterPageNum(cfg.pageNumFormat, ann.pageNumber, ann.totalPages);

    let leftX = 0;
    if (cfg.showFooterLogo && logoImg) {
      const fLogoH = Math.min(h - 10, 14);
      const fLogoW =
        logoImg.naturalHeight > 0
          ? Math.min(w * 0.16, (logoImg.naturalWidth / logoImg.naturalHeight) * fLogoH)
          : fLogoH;
      drawRoundedImage(ctx, logoImg, 0, centerY - fLogoH / 2, fLogoW, fLogoH, cfg.logoRounded ? 3 : 0);
      leftX = fLogoW + 7;
    }

    const leftStr = r(cfg.footerLeft);
    const centerStr = r(cfg.footerCenter);
    const rightStr = r(cfg.footerRight);

    const drawFooterZone = (
      text: string,
      align: 'left' | 'center' | 'right',
      x: number,
      appendPageNum: boolean
    ) => {
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      const font = `400 ${Math.max(7, baseFont - 0.5)}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif`;
      const numFont = `700 ${Math.max(7, baseFont - 0.2)}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif`;

      if (appendPageNum && pageNumStr) {
        if (align === 'right') {
          ctx.font = numFont;
          ctx.fillStyle = isEditorial || cfg.style === 'business' ? accent : primaryText;
          ctx.fillText(pageNumStr, x, centerY);
          if (text) {
            const numW = ctx.measureText(pageNumStr).width;
            ctx.font = font;
            ctx.fillStyle = mutedText;
            ctx.fillText(text, x - numW - 10, centerY);
          }
        } else if (align === 'left') {
          ctx.font = numFont;
          ctx.fillStyle = isEditorial || cfg.style === 'business' ? accent : primaryText;
          ctx.fillText(pageNumStr, x, centerY);
          if (text) {
            const numW = ctx.measureText(pageNumStr).width;
            ctx.font = font;
            ctx.fillStyle = mutedText;
            ctx.fillText(text, x + numW + 10, centerY);
          }
        } else {
          const combined = text ? `${text}  ·  ${pageNumStr}` : pageNumStr;
          ctx.font = text ? font : numFont;
          ctx.fillStyle = text ? mutedText : accent;
          ctx.fillText(combined, x, centerY);
        }
      } else if (text) {
        ctx.font = font;
        ctx.fillStyle = mutedText;
        ctx.fillText(text, x, centerY);
      }
    };

    drawFooterZone(leftStr, 'left', leftX, cfg.pageNumPosition === 'left');
    drawFooterZone(centerStr, 'center', w / 2, cfg.pageNumPosition === 'center');
    drawFooterZone(rightStr, 'right', w, cfg.pageNumPosition === 'right');
  }

  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG-Export fehlgeschlagen'))), 'image/png');
  });
  const bytes = await blob.arrayBuffer();
  return { bytes, drawWidthPt: w, drawHeightPt: h };
}
