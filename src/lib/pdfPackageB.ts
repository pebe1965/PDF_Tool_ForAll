import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { pdfjsLib } from './pdfWorker';
import { sanitizeForPdf } from './pdfEngine';

/* ============================================================================
 * 1. LOKALE OCR-TEXTERKENNUNG (Tesseract.js WASM → Unsichtbare Textebene)
 * ========================================================================== */

export type OcrLanguage = 'deu' | 'eng' | 'deu+eng';

export interface OcrProgressInfo {
  phase: 'init' | 'render' | 'recognize' | 'embed';
  currentPage: number;
  totalPages: number;
  pageProgress: number; // 0..1
  message: string;
}

export interface OcrResult {
  pdfBytes: Uint8Array;
  fullText: string;
  pageTexts: string[];
  wordCount: number;
  avgConfidence: number;
}

export interface OcrOptions {
  language: OcrLanguage;
  /** Optionaler 1-basierter Seitenbereich (leer = alle Seiten) */
  pageNumbers?: number[];
  signal?: AbortSignal;
}

export async function runLocalOcrOnPdf(
  pdfBytes: ArrayBuffer | Uint8Array,
  options: OcrOptions,
  onProgress?: (info: OcrProgressInfo) => void
): Promise<OcrResult> {
  const srcCopy = pdfBytes instanceof Uint8Array ? pdfBytes.slice() : new Uint8Array(pdfBytes).slice();

  onProgress?.({
    phase: 'init',
    currentPage: 0,
    totalPages: 0,
    pageProgress: 0,
    message: 'Lade lokale OCR-Engine & Sprachdaten…',
  });

  const pdfjsDoc = await pdfjsLib.getDocument({ data: srcCopy.slice() }).promise;
  const totalDocPages = pdfjsDoc.numPages;

  const targetPages =
    options.pageNumbers && options.pageNumbers.length > 0
      ? options.pageNumbers.filter((p) => p >= 1 && p <= totalDocPages)
      : Array.from({ length: totalDocPages }, (_, i) => i + 1);

  if (targetPages.length === 0) {
    throw new Error('Keine gültigen Seiten für die Texterkennung ausgewählt.');
  }

  const outPdfDoc = await PDFDocument.load(srcCopy, { ignoreEncryption: true });
  const helvetica = await outPdfDoc.embedFont(StandardFonts.Helvetica);
  const outPages = outPdfDoc.getPages();

  const Tesseract = await import('tesseract.js');
  let activePageIdx = 0;

  const worker = await Tesseract.createWorker(options.language, 1, {
    logger: (m: any) => {
      if (m?.status === 'recognizing text' && typeof m.progress === 'number') {
        onProgress?.({
          phase: 'recognize',
          currentPage: activePageIdx + 1,
          totalPages: targetPages.length,
          pageProgress: m.progress,
          message: `Erkenne Text auf Seite ${targetPages[activePageIdx]} (${Math.round(m.progress * 100)} %)…`,
        });
      } else if (m?.status === 'loading language traineddata') {
        onProgress?.({
          phase: 'init',
          currentPage: 0,
          totalPages: targetPages.length,
          pageProgress: typeof m.progress === 'number' ? m.progress : 0.2,
          message: 'Lade Sprachdaten (werden lokal zwischengespeichert)…',
        });
      }
    },
  });

  const pageTexts: string[] = [];
  let totalWords = 0;
  let confidenceSum = 0;
  let confidenceCount = 0;
  const renderScale = 2.0;

  try {
    for (let i = 0; i < targetPages.length; i++) {
      if (options.signal?.aborted) {
        throw new Error('Texterkennung wurde abgebrochen.');
      }

      activePageIdx = i;
      const pageNum = targetPages[i];

      onProgress?.({
        phase: 'render',
        currentPage: i + 1,
        totalPages: targetPages.length,
        pageProgress: 0,
        message: `Bereite Seite ${pageNum} vor…`,
      });

      const pdfjsPage = await pdfjsDoc.getPage(pageNum);
      const viewport = pdfjsPage.getViewport({ scale: renderScale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await pdfjsPage.render({ canvasContext: ctx, viewport }).promise;

      const result = await worker.recognize(canvas, {}, { text: true, blocks: true });
      const data = result.data;
      const cleanedText = (data.text || '').trim();
      pageTexts.push(cleanedText);

      if (typeof data.confidence === 'number' && data.confidence > 0) {
        confidenceSum += data.confidence;
        confidenceCount++;
      }

      // Unsichtbare, exakt positionierte Textebene auf die PDF-Seite legen
      const targetPdfPage = outPages[pageNum - 1];
      if (targetPdfPage && data.blocks) {
        const { width: pdfW, height: pdfH } = targetPdfPage.getSize();
        const scaleX = pdfW / canvas.width;
        const scaleY = pdfH / canvas.height;

        for (const block of data.blocks) {
          for (const para of block.paragraphs || []) {
            for (const line of para.lines || []) {
              for (const word of line.words || []) {
                const rawWord = (word.text || '').trim();
                if (!rawWord) continue;
                const safeWord = sanitizeForPdf(rawWord, helvetica).trim();
                if (!safeWord) continue;

                totalWords++;
                const bbox = word.bbox;
                if (!bbox) continue;

                const boxW = Math.max(1, (bbox.x1 - bbox.x0) * scaleX);
                const boxH = Math.max(4, (bbox.y1 - bbox.y0) * scaleY);
                let fontSize = Math.max(5, Math.min(48, boxH * 0.88));

                // Wortbreite an erkannte Box anpassen, damit Markierungen exakt sitzen
                try {
                  const measured = helvetica.widthOfTextAtSize(safeWord, fontSize);
                  if (measured > boxW * 1.15 && measured > 0) {
                    fontSize = Math.max(4.5, fontSize * (boxW / measured));
                  }
                } catch {
                  // Fallback: Standardgröße beibehalten
                }

                const pdfX = Math.max(0, bbox.x0 * scaleX);
                const pdfY = Math.max(0, pdfH - bbox.y1 * scaleY);

                try {
                  targetPdfPage.drawText(safeWord, {
                    x: pdfX,
                    y: pdfY,
                    size: fontSize,
                    font: helvetica,
                    color: rgb(0, 0, 0),
                    opacity: 0,
                  });
                } catch {
                  // Einzelne nicht darstellbare Zeichen überspringen
                }
              }
            }
          }
        }
      }
    }
  } finally {
    await worker.terminate();
  }

  onProgress?.({
    phase: 'embed',
    currentPage: targetPages.length,
    totalPages: targetPages.length,
    pageProgress: 1,
    message: 'Speichere durchsuchbares PDF…',
  });

  const finalBytes = await outPdfDoc.save();
  const fullText = pageTexts
    .map((t, idx) => (targetPages.length > 1 ? `--- Seite ${targetPages[idx]} ---\n${t}` : t))
    .join('\n\n')
    .trim();

  return {
    pdfBytes: finalBytes,
    fullText,
    pageTexts,
    wordCount: totalWords,
    avgConfidence: confidenceCount > 0 ? Math.round(confidenceSum / confidenceCount) : 0,
  };
}

/* ============================================================================
 * 2. PDF → WORD (.docx), REINTEXT (.txt) & MARKDOWN (.md)
 * ========================================================================== */

export type StructuredBlockKind = 'h1' | 'h2' | 'bullet' | 'paragraph';

export interface StructuredBlock {
  kind: StructuredBlockKind;
  text: string;
}

export interface StructuredPdfPage {
  pageNumber: number;
  blocks: StructuredBlock[];
  plainText: string;
}

interface RawTextLine {
  y: number;
  x: number;
  fontSize: number;
  text: string;
}

function median(values: number[]): number {
  if (values.length === 0) return 11;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export async function extractStructuredPdfPages(
  pdfBytes: ArrayBuffer | Uint8Array,
  onProgress?: (cur: number, total: number) => void
): Promise<StructuredPdfPage[]> {
  const data = pdfBytes instanceof Uint8Array ? pdfBytes.slice() : new Uint8Array(pdfBytes).slice();
  const doc = await pdfjsLib.getDocument({ data }).promise;
  const numPages = doc.numPages;
  const rawPageLines: { pageNumber: number; lines: RawTextLine[] }[] = [];
  const allFontSizes: number[] = [];

  for (let p = 1; p <= numPages; p++) {
    onProgress?.(p, numPages);
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const items = (content.items as any[]).filter(
      (it) => typeof it?.str === 'string' && it.str.trim().length > 0
    );

    // Nach Y-Position (oben nach unten) in Zeilen gruppieren
    const lineBuckets: { y: number; items: { x: number; w: number; size: number; str: string }[] }[] = [];

    for (const item of items) {
      const tx = item.transform || [12, 0, 0, 12, 0, 0];
      const x = Number(tx[4]) || 0;
      const y = Number(tx[5]) || 0;
      const size = Math.max(6, Math.hypot(Number(tx[0]) || 0, Number(tx[1]) || 0) || Math.abs(Number(tx[3]) || 11));
      const w = Number(item.width) || 0;
      allFontSizes.push(Math.round(size * 2) / 2);

      const tol = Math.max(3, size * 0.45);
      let bucket = lineBuckets.find((b) => Math.abs(b.y - y) <= tol);
      if (!bucket) {
        bucket = { y, items: [] };
        lineBuckets.push(bucket);
      }
      bucket.items.push({ x, w, size, str: item.str });
    }

    lineBuckets.sort((a, b) => b.y - a.y);

    const lines: RawTextLine[] = lineBuckets
      .map((bucket) => {
        bucket.items.sort((a, b) => a.x - b.x);
        let lineText = '';
        let prevEnd = -1;
        let maxSize = 0;

        for (const it of bucket.items) {
          if (it.size > maxSize) maxSize = it.size;
          if (prevEnd >= 0) {
            const gap = it.x - prevEnd;
            if (gap > it.size * 0.18 && !lineText.endsWith(' ') && !it.str.startsWith(' ')) {
              lineText += ' ';
            }
          }
          lineText += it.str;
          prevEnd = it.x + it.w;
        }

        return {
          y: bucket.y,
          x: bucket.items[0]?.x ?? 0,
          fontSize: maxSize || 11,
          text: lineText.replace(/\s+/g, ' ').trim(),
        };
      })
      .filter((l) => l.text.length > 0);

    rawPageLines.push({ pageNumber: p, lines });
  }

  const bodySize = median(allFontSizes);
  const h1Threshold = bodySize * 1.42;
  const h2Threshold = bodySize * 1.18;

  const pages: StructuredPdfPage[] = rawPageLines.map(({ pageNumber, lines }) => {
    const blocks: StructuredBlock[] = [];
    let currentPara = '';
    let prevLine: RawTextLine | null = null;

    const flushPara = () => {
      if (currentPara.trim()) {
        blocks.push({ kind: 'paragraph', text: currentPara.trim() });
        currentPara = '';
      }
    };

    for (const line of lines) {
      const isBullet = /^([•●◦▪–—\-*]|\d+[.)])\s+/.test(line.text);
      const isH1 = line.fontSize >= h1Threshold && line.text.length <= 140;
      const isH2 = !isH1 && line.fontSize >= h2Threshold && line.text.length <= 140;

      if (isH1) {
        flushPara();
        blocks.push({ kind: 'h1', text: line.text });
        prevLine = line;
        continue;
      }

      if (isH2) {
        flushPara();
        blocks.push({ kind: 'h2', text: line.text });
        prevLine = line;
        continue;
      }

      if (isBullet) {
        flushPara();
        blocks.push({ kind: 'bullet', text: line.text.replace(/^[•●◦▪–—\-*]\s+/, '') });
        prevLine = line;
        continue;
      }

      // Absatzwechsel erkennen über größeren Zeilenabstand oder Satzende
      const verticalGap = prevLine ? Math.abs(prevLine.y - line.y) : 0;
      const isLargeGap = prevLine !== null && verticalGap > Math.max(line.fontSize * 1.75, 20);

      if (isLargeGap) {
        flushPara();
      }

      if (!currentPara) {
        currentPara = line.text;
      } else if (currentPara.endsWith('-') && !currentPara.endsWith(' -')) {
        // Silbentrennung am Zeilenende sauber zusammenfügen
        currentPara = currentPara.slice(0, -1) + line.text;
      } else {
        currentPara += ' ' + line.text;
      }
      prevLine = line;
    }

    flushPara();

    const plainText = blocks
      .map((b) => (b.kind === 'bullet' ? `• ${b.text}` : b.text))
      .join('\n\n');

    return { pageNumber, blocks, plainText };
  });

  return pages;
}

export interface DocxExportOptions {
  includePageBreaks: boolean;
  detectHeadings: boolean;
  documentTitle?: string;
}

export async function exportStructuredPagesToDocx(
  pages: StructuredPdfPage[],
  options: DocxExportOptions
): Promise<Uint8Array> {
  const { Document, HeadingLevel, Packer, PageBreak, Paragraph, TextRun } = await import('docx');

  const children: any[] = [];

  pages.forEach((page, pageIdx) => {
    if (pageIdx > 0 && options.includePageBreaks) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }

    if (page.blocks.length === 0) {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: `(Seite ${page.pageNumber}: Kein auslesbarer Text – ggf. zuerst OCR ausführen)`, italics: true, color: '888888', size: 20 })],
          spacing: { after: 160 },
        })
      );
      return;
    }

    for (const block of page.blocks) {
      if (options.detectHeadings && block.kind === 'h1') {
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 240, after: 120 },
            children: [new TextRun({ text: block.text, bold: true, size: 30, font: 'Calibri' })],
          })
        );
      } else if (options.detectHeadings && block.kind === 'h2') {
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 200, after: 100 },
            children: [new TextRun({ text: block.text, bold: true, size: 25, font: 'Calibri' })],
          })
        );
      } else if (block.kind === 'bullet') {
        children.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { after: 80 },
            children: [new TextRun({ text: block.text, size: 22, font: 'Calibri' })],
          })
        );
      } else {
        children.push(
          new Paragraph({
            spacing: { after: 140, line: 276 },
            children: [new TextRun({ text: block.text, size: 22, font: 'Calibri' })],
          })
        );
      }
    }
  });

  const doc = new Document({
    title: options.documentTitle || 'Exportiertes Dokument',
    creator: 'Toolbox – PDF, Bilder & mehr',
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const buf = await blob.arrayBuffer();
  return new Uint8Array(buf);
}

export function structuredPagesToPlainText(pages: StructuredPdfPage[]): string {
  return pages
    .map((p) =>
      pages.length > 1 ? `=== Seite ${p.pageNumber} ===\n\n${p.plainText}` : p.plainText
    )
    .join('\n\n\n')
    .trim();
}

export function structuredPagesToMarkdown(pages: StructuredPdfPage[]): string {
  return pages
    .map((p) => {
      const body = p.blocks
        .map((b) => {
          if (b.kind === 'h1') return `# ${b.text}`;
          if (b.kind === 'h2') return `## ${b.text}`;
          if (b.kind === 'bullet') return `- ${b.text}`;
          return b.text;
        })
        .join('\n\n');
      return pages.length > 1 ? `<!-- Seite ${p.pageNumber} -->\n\n${body}` : body;
    })
    .join('\n\n---\n\n')
    .trim();
}
