import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRef,
  PDFString,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import { pdfjsLib } from './pdfWorker';
import {
  applyPageDecorationsToPdf,
  compressPdfBuffer,
  sanitizeForPdf,
} from './pdfEngine';
import {
  A4OrientationMode,
  encryptPdfWithPassword,
  normalizePdfToA4,
  sanitizePdfDocument,
} from './pdfPackageA';

/* ============================================================================
 * 1. LESEZEICHEN / INHALTSVERZEICHNIS (PDF Outlines)
 * ========================================================================== */

export interface PdfBookmarkItem {
  id: string;
  title: string;
  pageNumber: number; // 1-indexed
}

export async function readPdfBookmarks(
  pdfBytes: ArrayBuffer | Uint8Array
): Promise<{ bookmarks: PdfBookmarkItem[]; numPages: number }> {
  const data = pdfBytes instanceof Uint8Array ? pdfBytes.slice() : new Uint8Array(pdfBytes).slice();
  const doc = await pdfjsLib.getDocument({ data }).promise;
  const numPages = doc.numPages;
  const outline = await doc.getOutline();
  const result: PdfBookmarkItem[] = [];

  if (!outline || outline.length === 0) {
    return { bookmarks: [], numPages };
  }

  const walk = async (items: any[]) => {
    for (const item of items) {
      let pageNumber = 1;
      try {
        let dest = item.dest;
        if (typeof dest === 'string') {
          dest = await doc.getDestination(dest);
        }
        if (Array.isArray(dest) && dest[0]) {
          const idx = await doc.getPageIndex(dest[0]);
          if (typeof idx === 'number' && idx >= 0) pageNumber = idx + 1;
        }
      } catch {
        pageNumber = 1;
      }

      if (item.title && String(item.title).trim()) {
        result.push({
          id: `bm_${result.length}_${Date.now()}`,
          title: String(item.title).trim(),
          pageNumber,
        });
      }

      if (Array.isArray(item.items) && item.items.length > 0) {
        await walk(item.items);
      }
    }
  };

  await walk(outline);
  return { bookmarks: result, numPages };
}

export async function writePdfBookmarks(
  pdfBytes: ArrayBuffer | Uint8Array,
  bookmarks: PdfBookmarkItem[]
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  const clean = bookmarks
    .map((b) => ({
      title: b.title.trim(),
      pageIndex: Math.max(0, Math.min(pages.length - 1, Math.round(b.pageNumber) - 1)),
    }))
    .filter((b) => b.title.length > 0);

  if (clean.length === 0) {
    doc.catalog.delete(PDFName.of('Outlines'));
    return doc.save();
  }

  const context = doc.context;
  const outlinesRef = context.nextRef();
  const itemRefs: PDFRef[] = clean.map(() => context.nextRef());

  clean.forEach((bm, idx) => {
    const pageRef = pages[bm.pageIndex].ref;
    const destArr = PDFArray.withContext(context);
    destArr.push(pageRef);
    destArr.push(PDFName.of('Fit'));

    const itemDict = PDFDict.withContext(context);
    itemDict.set(PDFName.of('Title'), PDFString.of(bm.title));
    itemDict.set(PDFName.of('Parent'), outlinesRef);
    itemDict.set(PDFName.of('Dest'), destArr);
    if (idx > 0) itemDict.set(PDFName.of('Prev'), itemRefs[idx - 1]);
    if (idx < clean.length - 1) itemDict.set(PDFName.of('Next'), itemRefs[idx + 1]);

    context.assign(itemRefs[idx], itemDict);
  });

  const outlinesDict = PDFDict.withContext(context);
  outlinesDict.set(PDFName.of('Type'), PDFName.of('Outlines'));
  outlinesDict.set(PDFName.of('First'), itemRefs[0]);
  outlinesDict.set(PDFName.of('Last'), itemRefs[itemRefs.length - 1]);
  outlinesDict.set(PDFName.of('Count'), PDFNumber.of(clean.length));

  context.assign(outlinesRef, outlinesDict);
  doc.catalog.set(PDFName.of('Outlines'), outlinesRef);
  doc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));

  return doc.save();
}

/* ============================================================================
 * 2. KLICKBARE LINKS (Web-URL oder interner Seitensprung)
 * ========================================================================== */

export interface ClickableLinkSpec {
  pageNumber: number; // 1-indexed
  kind: 'url' | 'page';
  url?: string;
  targetPage?: number; // 1-indexed
  /** Normalisierte Box 0..1 (Ursprung oben-links wie im Editor) */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Optionaler sichtbarer blauer Link-Text */
  label?: string;
  showUnderline?: boolean;
}

export async function addClickableLinkToPdf(
  pdfBytes: ArrayBuffer | Uint8Array,
  spec: ClickableLinkSpec
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  const pageIdx = Math.max(0, Math.min(pages.length - 1, spec.pageNumber - 1));
  const page = pages[pageIdx];
  const { width: pageW, height: pageH } = page.getSize();

  const x1 = Math.max(0, Math.min(pageW - 10, spec.x * pageW));
  const w = Math.max(20, Math.min(pageW - x1, spec.width * pageW));
  const h = Math.max(14, spec.height * pageH);
  const y1 = Math.max(0, Math.min(pageH - h, pageH - (spec.y + spec.height) * pageH));
  const x2 = x1 + w;
  const y2 = y1 + h;

  if (spec.label && spec.label.trim()) {
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const safeLabel = sanitizeForPdf(spec.label.trim(), font);
    const fontSize = Math.max(9, Math.min(14, h * 0.62));
    page.drawText(safeLabel, {
      x: x1 + 2,
      y: y1 + Math.max(2, (h - fontSize) / 2),
      size: fontSize,
      font,
      color: rgb(0, 0.44, 0.89),
    });
  }

  if (spec.showUnderline !== false) {
    page.drawLine({
      start: { x: x1, y: y1 + 1 },
      end: { x: x2, y: y1 + 1 },
      thickness: 0.9,
      color: rgb(0, 0.44, 0.89),
    });
  }

  const context = doc.context;
  const annotObj: Record<string, any> = {
    Type: PDFName.of('Annot'),
    Subtype: PDFName.of('Link'),
    Rect: [x1, y1, x2, y2],
    Border: [0, 0, 0],
  };

  if (spec.kind === 'url') {
    const rawUrl = (spec.url || '').trim();
    if (!rawUrl) throw new Error('Bitte eine gültige Web-Adresse (URL) eingeben.');
    const normalizedUrl = /^https?:\/\/|^mailto:/i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    annotObj.A = context.obj({
      Type: PDFName.of('Action'),
      S: PDFName.of('URI'),
      URI: PDFString.of(normalizedUrl),
    });
  } else {
    const targetIdx = Math.max(0, Math.min(pages.length - 1, (spec.targetPage || 1) - 1));
    const destArr = PDFArray.withContext(context);
    destArr.push(pages[targetIdx].ref);
    destArr.push(PDFName.of('Fit'));
    annotObj.Dest = destArr;
  }

  const annotRef = context.register(context.obj(annotObj));
  page.node.addAnnot(annotRef);

  return doc.save();
}

/* ============================================================================
 * 3. PDF-STAPELVERARBEITUNG (BATCH)
 * ========================================================================== */

export type BatchOperationConfig =
  | { kind: 'compress'; level: 'compact' | 'balanced' | 'high' }
  | { kind: 'normalize_a4'; orientation: A4OrientationMode; marginMm: number }
  | { kind: 'sanitize'; clearMetadata: boolean; removeAttachments: boolean; flattenForms: boolean }
  | { kind: 'watermark'; text: string; color: string; opacity: number }
  | { kind: 'protect'; userPassword: string; allowPrinting: boolean; allowCopying: boolean };

export interface BatchPdfResultItem {
  originalName: string;
  outputName: string;
  originalSize: number;
  newSize: number;
  bytes?: Uint8Array;
  error?: string;
}

export async function runBatchPdfOperation(
  files: File[],
  operation: BatchOperationConfig,
  onProgress?: (done: number, total: number, currentName: string) => void
): Promise<BatchPdfResultItem[]> {
  const results: BatchPdfResultItem[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    onProgress?.(i, files.length, file.name);
    const base = file.name.replace(/\.pdf$/i, '');

    try {
      const buf = await file.arrayBuffer();
      let outBytes: Uint8Array;
      let suffix = '_bearbeitet';

      if (operation.kind === 'compress') {
        outBytes = await compressPdfBuffer(buf, operation.level);
        suffix = '_komprimiert';
      } else if (operation.kind === 'normalize_a4') {
        outBytes = await normalizePdfToA4(buf, operation.orientation, operation.marginMm);
        suffix = '_DIN_A4';
      } else if (operation.kind === 'sanitize') {
        const res = await sanitizePdfDocument(buf, {
          clearMetadata: operation.clearMetadata,
          removeAttachments: operation.removeAttachments,
          flattenForms: operation.flattenForms,
        });
        outBytes = res.bytes;
        suffix = '_bereinigt';
      } else if (operation.kind === 'watermark') {
        outBytes = await applyPageDecorationsToPdf(buf, {
          enablePageNumbers: false,
          pageNumberFormat: 'page_x_of_y',
          batesPrefix: 'DOK-',
          batesStartNumber: 1,
          pageNumberPosition: 'bottom-right',
          headerLeft: '',
          headerCenter: '',
          headerRight: '',
          footerLeft: '',
          enableWatermark: true,
          watermarkText: operation.text.trim() || 'VERTRAULICH',
          watermarkColor: operation.color || '#DC2626',
          watermarkOpacity: operation.opacity,
        });
        suffix = '_wasserzeichen';
      } else {
        outBytes = await encryptPdfWithPassword(buf, {
          userPassword: operation.userPassword,
          allowPrinting: operation.allowPrinting,
          allowCopying: operation.allowCopying,
          allowModifying: false,
          allowFillingForms: true,
        });
        suffix = '_geschuetzt';
      }

      results.push({
        originalName: file.name,
        outputName: `${base}${suffix}.pdf`,
        originalSize: file.size,
        newSize: outBytes.byteLength,
        bytes: outBytes,
      });
    } catch (err: any) {
      results.push({
        originalName: file.name,
        outputName: file.name,
        originalSize: file.size,
        newSize: 0,
        error: err?.message || 'Verarbeitung fehlgeschlagen',
      });
    }
  }

  onProgress?.(files.length, files.length, '');
  return results;
}
