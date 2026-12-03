import type { PDFDocument } from 'pdf-lib';
import { applyRegionToCanvas, pdfRedactionRegion, type RedactMethod } from './imageEngine';
import { createAngleLinearGradient, hexToRgbaCss } from './shapeEngine';
import { pdfjsLib } from './pdfWorker';

/** Eine Schwärzung auf einer PDF-Seite (Werte 0..1 der Seite, Ursprung oben links). */
export interface PdfRedaction {
  id: string;
  pageNumber: number; // 1-basiert
  x: number;
  y: number;
  width: number;
  height: number;
  method?: RedactMethod;
  strength?: number;
  color?: string;
  fillType?: 'solid' | 'gradient';
  fillColorEnd?: string;
  fillGradientAngle?: number;
  fillOpacity?: number;
}

/**
 * Brennt Schwärzungen dauerhaft in die betroffenen Seiten ein: Die Seite wird gerastert,
 * Balken/Verpixelung/Weichzeichner/Milchglas werden in die Pixel gezeichnet und die Seite
 * wird durch dieses Bild ersetzt. Der Text darunter ist danach nicht mehr im PDF enthalten.
 * Seiten ohne Schwärzung bleiben unverändert (Text bleibt auswählbar).
 */
export async function burnRedactionsIntoPdf(
  pdfDoc: PDFDocument,
  originalPdfBytes: ArrayBuffer,
  redactions: PdfRedaction[],
  renderScale = 2.2,
): Promise<void> {
  const byPage = new Map<number, PdfRedaction[]>();
  for (const red of redactions) {
    const list = byPage.get(red.pageNumber) || [];
    list.push(red);
    byPage.set(red.pageNumber, list);
  }
  if (byPage.size === 0) return;

  const pdfJsDoc = await pdfjsLib.getDocument({ data: originalPdfBytes.slice(0) }).promise;
  const pageCount = pdfDoc.getPageCount();
  try {
    for (const [pageNumber, list] of byPage.entries()) {
      const pageIndex = pageNumber - 1;
      if (pageIndex < 0 || pageIndex >= pageCount) continue;

      const pdfJsPage = await pdfJsDoc.getPage(pageNumber);
      const viewport = pdfJsPage.getViewport({ scale: renderScale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await pdfJsPage.render({ canvasContext: ctx, viewport }).promise;

      for (const red of list) {
        const isFill = !red.method || red.method === 'fill';
        const hasFancyFill =
          isFill &&
          (red.fillType === 'gradient' ||
            (red.fillOpacity !== undefined && red.fillOpacity < 100));
        if (hasFancyFill) {
          const rx = red.x * canvas.width;
          const ry = red.y * canvas.height;
          const rw = Math.max(1, red.width * canvas.width);
          const rh = Math.max(1, red.height * canvas.height);
          const opacity = red.fillOpacity !== undefined ? red.fillOpacity : 100;
          const startHex = red.color || '#000000';
          ctx.save();
          ctx.translate(rx, ry);
          if (red.fillType === 'gradient') {
            ctx.fillStyle = createAngleLinearGradient(
              ctx,
              rw,
              rh,
              red.fillGradientAngle ?? 135,
              hexToRgbaCss(startHex, opacity),
              hexToRgbaCss(red.fillColorEnd || '#374151', opacity)
            );
          } else {
            ctx.fillStyle = hexToRgbaCss(startHex, opacity);
          }
          ctx.fillRect(0, 0, rw, rh);
          ctx.restore();
        } else {
          applyRegionToCanvas(canvas, pdfRedactionRegion(red, canvas.width, canvas.height));
        }
      }

      const jpgBytes = await new Promise<ArrayBuffer>((resolve, reject) =>
        canvas.toBlob(
          (b) => (b ? b.arrayBuffer().then(resolve, reject) : reject(new Error('Seite konnte nicht erzeugt werden.'))),
          'image/jpeg',
          0.92,
        ),
      );
      // Speicher sofort freigeben (wichtig auf dem iPhone)
      canvas.width = 0;
      canvas.height = 0;
      const image = await pdfDoc.embedJpg(jpgBytes);

      const { width, height } = pdfJsPage.getViewport({ scale: 1 });
      const newPage = pdfDoc.insertPage(pageIndex, [width, height]);
      pdfDoc.removePage(pageIndex + 1);
      newPage.drawImage(image, { x: 0, y: 0, width, height });
    }
  } finally {
    pdfJsDoc.destroy();
  }
}
