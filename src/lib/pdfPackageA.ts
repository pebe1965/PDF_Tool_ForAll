import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFRawStream,
  PDFStream,
  PDFString,
  decodePDFRawStream,
  rgb,
} from 'pdf-lib';
import { PdfDocumentMetadata } from '../types/pdf';

const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;
const MM_TO_PT = 72 / 25.4;

/* ============================================================================
 * 1. PASSWORTSCHUTZ & BERECHTIGUNGEN (AES/RC4 über @cantoo/pdf-lib)
 * ========================================================================== */

export interface PdfPasswordOptions {
  /** Passwort zum Öffnen des Dokuments (optional, wenn nur Berechtigungen gesperrt werden sollen) */
  userPassword: string;
  /** Eigentümer-Passwort zum Ändern der Berechtigungen (fällt auf userPassword zurück) */
  ownerPassword?: string;
  allowPrinting: boolean;
  allowCopying: boolean;
  allowModifying: boolean;
  allowFillingForms: boolean;
}

export async function encryptPdfWithPassword(
  pdfBytes: ArrayBuffer | Uint8Array,
  options: PdfPasswordOptions
): Promise<Uint8Array> {
  const userPwd = options.userPassword.trim();
  const ownerPwd = (options.ownerPassword || '').trim() || userPwd;
  if (!userPwd && !ownerPwd) {
    throw new Error('Bitte gib mindestens ein Passwort ein.');
  }

  const { PDFDocument: CantooPDFDocument } = await import('@cantoo/pdf-lib');
  const doc = await CantooPDFDocument.load(pdfBytes, { ignoreEncryption: true });

  await doc.encrypt({
    userPassword: userPwd,
    ownerPassword: ownerPwd,
    permissions: {
      printing: options.allowPrinting ? 'highResolution' : false,
      copying: options.allowCopying,
      modifying: options.allowModifying,
      annotating: options.allowModifying,
      fillingForms: options.allowFillingForms,
      contentAccessibility: true,
      documentAssembly: options.allowModifying,
    },
  });

  return doc.save();
}

export async function decryptPdfWithPassword(
  pdfBytes: ArrayBuffer | Uint8Array,
  password: string
): Promise<Uint8Array> {
  const { PDFDocument: CantooPDFDocument } = await import('@cantoo/pdf-lib');
  try {
    const doc = await CantooPDFDocument.load(pdfBytes, { password });
    return await doc.save();
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (/password|encrypt|decrypt|auth/i.test(msg)) {
      throw new Error('Das eingegebene Passwort ist nicht korrekt oder die Verschlüsselung wird nicht unterstützt.');
    }
    throw new Error('Das PDF konnte nicht entsperrt werden.');
  }
}

export async function isPdfEncrypted(pdfBytes: ArrayBuffer | Uint8Array): Promise<boolean> {
  try {
    await PDFDocument.load(pdfBytes, { ignoreEncryption: false });
    return false;
  } catch (err: any) {
    return /encrypt/i.test(String(err?.message || ''));
  }
}

/* ============================================================================
 * 2. SEITEN-PROFI: ZUSCHNEIDEN (CROP), DIN A4 VEREINHEITLICHEN & N-UP
 * ========================================================================== */

export interface CropMarginsPct {
  /** 0..45 (% von der jeweiligen Kante abschneiden) */
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export async function cropPdfPages(
  pdfBytes: ArrayBuffer | Uint8Array,
  margins: CropMarginsPct,
  scope: 'all' | number = 'all'
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const pages = doc.getPages();

  const clampPct = (v: number) => Math.max(0, Math.min(45, Number.isFinite(v) ? v : 0));
  const top = clampPct(margins.top) / 100;
  const right = clampPct(margins.right) / 100;
  const bottom = clampPct(margins.bottom) / 100;
  const left = clampPct(margins.left) / 100;

  if (left + right >= 0.92 || top + bottom >= 0.92) {
    throw new Error('Der Zuschnitt ist zu groß – bitte lasse mindestens 8 % der Seite stehen.');
  }

  pages.forEach((page, idx) => {
    if (scope !== 'all' && idx + 1 !== scope) return;
    const box = page.getCropBox();
    const newX = box.x + box.width * left;
    const newY = box.y + box.height * bottom;
    const newW = box.width * (1 - left - right);
    const newH = box.height * (1 - top - bottom);
    page.setCropBox(newX, newY, newW, newH);
    page.setMediaBox(newX, newY, newW, newH);
  });

  return doc.save();
}

export type A4OrientationMode = 'auto' | 'portrait' | 'landscape';

export async function normalizePdfToA4(
  pdfBytes: ArrayBuffer | Uint8Array,
  orientationMode: A4OrientationMode = 'auto',
  marginMm: number = 0
): Promise<Uint8Array> {
  const srcDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();
  const srcPages = srcDoc.getPages();
  const marginPt = Math.max(0, Math.min(30, marginMm)) * MM_TO_PT;

  for (const srcPage of srcPages) {
    const { width: srcW, height: srcH } = srcPage.getSize();
    const isSrcLandscape = srcW > srcH;
    const targetLandscape =
      orientationMode === 'landscape'
        ? true
        : orientationMode === 'portrait'
        ? false
        : isSrcLandscape;

    const targetW = targetLandscape ? A4_HEIGHT_PT : A4_WIDTH_PT;
    const targetH = targetLandscape ? A4_WIDTH_PT : A4_HEIGHT_PT;
    const outPage = outDoc.addPage([targetW, targetH]);

    const embedded = await outDoc.embedPage(srcPage);
    const availW = Math.max(10, targetW - marginPt * 2);
    const availH = Math.max(10, targetH - marginPt * 2);
    const scale = Math.min(availW / srcW, availH / srcH);
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const x = (targetW - drawW) / 2;
    const y = (targetH - drawH) / 2;

    outPage.drawPage(embedded, { x, y, width: drawW, height: drawH });
  }

  return outDoc.save();
}

export async function layoutPdfNUp(
  pdfBytes: ArrayBuffer | Uint8Array,
  pagesPerSheet: 2 | 4,
  drawBorders: boolean = true,
  marginMm: number = 8
): Promise<Uint8Array> {
  const srcDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();
  const srcPages = srcDoc.getPages();
  const marginPt = Math.max(2, Math.min(25, marginMm)) * MM_TO_PT;
  const gapPt = 10;

  // 2-auf-1 → A4 Querformat (2 Spalten × 1 Zeile); 4-auf-1 → A4 Hochformat (2 × 2)
  const cols = 2;
  const rows = pagesPerSheet === 4 ? 2 : 1;
  const sheetW = pagesPerSheet === 2 ? A4_HEIGHT_PT : A4_WIDTH_PT;
  const sheetH = pagesPerSheet === 2 ? A4_WIDTH_PT : A4_HEIGHT_PT;

  const cellW = (sheetW - marginPt * 2 - gapPt * (cols - 1)) / cols;
  const cellH = (sheetH - marginPt * 2 - gapPt * (rows - 1)) / rows;

  for (let i = 0; i < srcPages.length; i += pagesPerSheet) {
    const outPage = outDoc.addPage([sheetW, sheetH]);
    const chunk = srcPages.slice(i, i + pagesPerSheet);

    for (let slot = 0; slot < chunk.length; slot++) {
      const srcPage = chunk[slot];
      const col = slot % cols;
      const row = Math.floor(slot / cols);

      const cellX = marginPt + col * (cellW + gapPt);
      // PDF y-Achse startet unten → Zeile 0 ist oben
      const cellY = sheetH - marginPt - (row + 1) * cellH - row * gapPt;

      const { width: srcW, height: srcH } = srcPage.getSize();
      const embedded = await outDoc.embedPage(srcPage);
      const scale = Math.min(cellW / srcW, cellH / srcH);
      const drawW = srcW * scale;
      const drawH = srcH * scale;
      const x = cellX + (cellW - drawW) / 2;
      const y = cellY + (cellH - drawH) / 2;

      outPage.drawPage(embedded, { x, y, width: drawW, height: drawH });

      if (drawBorders) {
        outPage.drawRectangle({
          x,
          y,
          width: drawW,
          height: drawH,
          borderColor: rgb(0.78, 0.8, 0.84),
          borderWidth: 0.75,
        });
      }
    }
  }

  return outDoc.save();
}

/* ============================================================================
 * 3. 1-KLICK-BEREINIGEN (SANITIZE) & PDF-ANHÄNGE (ATTACHMENTS)
 * ========================================================================== */

export interface PdfAttachmentItem {
  name: string;
  size: number;
  description: string;
  bytes: Uint8Array;
}

export interface PdfPrivacyReport {
  metadata: PdfDocumentMetadata;
  filledMetadataCount: number;
  hasXmpMetadata: boolean;
  attachments: PdfAttachmentItem[];
  formFieldCount: number;
}

function decodePdfTextValue(obj: unknown): string {
  if (obj instanceof PDFHexString) return obj.decodeText();
  if (obj instanceof PDFString) return obj.decodeText();
  return '';
}

function extractStreamBytes(streamObj: unknown): Uint8Array | null {
  if (streamObj instanceof PDFRawStream) {
    try {
      return decodePDFRawStream(streamObj).decode();
    } catch {
      return streamObj.contents;
    }
  }
  if (streamObj instanceof PDFStream) {
    try {
      return streamObj.getContents();
    } catch {
      return null;
    }
  }
  return null;
}

function collectEmbeddedFilesFromDoc(doc: PDFDocument): PdfAttachmentItem[] {
  const results: PdfAttachmentItem[] = [];
  const seen = new Set<string>();
  const context = doc.context;
  const catalog = doc.catalog;

  const pushFileSpec = (fileSpecObj: unknown, fallbackName?: string) => {
    const fileSpec = context.lookup(fileSpecObj as any);
    if (!(fileSpec instanceof PDFDict)) return;

    const uf = decodePdfTextValue(fileSpec.lookup(PDFName.of('UF')));
    const f = decodePdfTextValue(fileSpec.lookup(PDFName.of('F')));
    const name = uf || f || fallbackName || `Anhang_${results.length + 1}`;
    if (seen.has(name)) return;

    const desc = decodePdfTextValue(fileSpec.lookup(PDFName.of('Desc')));
    const efDict = fileSpec.lookup(PDFName.of('EF'));
    if (!(efDict instanceof PDFDict)) return;

    const streamRef = efDict.lookup(PDFName.of('UF')) || efDict.lookup(PDFName.of('F'));
    const bytes = extractStreamBytes(streamRef);
    if (!bytes) return;

    seen.add(name);
    results.push({
      name,
      size: bytes.byteLength,
      description: desc,
      bytes,
    });
  };

  // 1. /Names -> /EmbeddedFiles (Name Tree)
  const namesDict = catalog.lookup(PDFName.of('Names'));
  if (namesDict instanceof PDFDict) {
    const efTree = namesDict.lookup(PDFName.of('EmbeddedFiles'));
    const walkNameTree = (nodeObj: unknown) => {
      const node = context.lookup(nodeObj as any);
      if (!(node instanceof PDFDict)) return;
      const namesArr = node.lookup(PDFName.of('Names'));
      if (namesArr instanceof PDFArray) {
        for (let i = 0; i + 1 < namesArr.size(); i += 2) {
          const keyName = decodePdfTextValue(namesArr.lookup(i));
          pushFileSpec(namesArr.get(i + 1), keyName);
        }
      }
      const kidsArr = node.lookup(PDFName.of('Kids'));
      if (kidsArr instanceof PDFArray) {
        for (let i = 0; i < kidsArr.size(); i++) {
          walkNameTree(kidsArr.get(i));
        }
      }
    };
    if (efTree) walkNameTree(efTree);
  }

  // 2. /AF (Associated Files, z. B. ZUGFeRD)
  const afArr = catalog.lookup(PDFName.of('AF'));
  if (afArr instanceof PDFArray) {
    for (let i = 0; i < afArr.size(); i++) {
      pushFileSpec(afArr.get(i));
    }
  }

  return results;
}

export async function inspectPdfPrivacyAndAttachments(
  pdfBytes: ArrayBuffer | Uint8Array
): Promise<PdfPrivacyReport> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const metadata: PdfDocumentMetadata = {
    title: doc.getTitle() || '',
    author: doc.getAuthor() || '',
    subject: doc.getSubject() || '',
    keywords: doc.getKeywords() || '',
    creator: doc.getCreator() || '',
    producer: doc.getProducer() || '',
  };

  const filledMetadataCount = Object.values(metadata).filter((v) => v.trim().length > 0).length;
  const hasXmpMetadata = Boolean(doc.catalog.get(PDFName.of('Metadata')));
  const attachments = collectEmbeddedFilesFromDoc(doc);

  let formFieldCount = 0;
  try {
    formFieldCount = doc.getForm().getFields().length;
  } catch {
    formFieldCount = 0;
  }

  return {
    metadata,
    filledMetadataCount,
    hasXmpMetadata,
    attachments,
    formFieldCount,
  };
}

export interface SanitizePdfOptions {
  clearMetadata: boolean;
  removeAttachments: boolean;
  flattenForms: boolean;
}

export interface SanitizePdfResult {
  bytes: Uint8Array;
  removedMetadata: boolean;
  removedAttachments: number;
  flattenedForms: number;
}

export async function sanitizePdfDocument(
  pdfBytes: ArrayBuffer | Uint8Array,
  options: SanitizePdfOptions
): Promise<SanitizePdfResult> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  let removedAttachments = 0;
  let flattenedForms = 0;

  if (options.clearMetadata) {
    doc.setTitle('');
    doc.setAuthor('');
    doc.setSubject('');
    doc.setKeywords([]);
    doc.setCreator('');
    doc.setProducer('');
    doc.catalog.delete(PDFName.of('Metadata'));
  }

  if (options.removeAttachments) {
    removedAttachments = collectEmbeddedFilesFromDoc(doc).length;
    const namesDict = doc.catalog.lookup(PDFName.of('Names'));
    if (namesDict instanceof PDFDict) {
      namesDict.delete(PDFName.of('EmbeddedFiles'));
    }
    doc.catalog.delete(PDFName.of('AF'));
  }

  if (options.flattenForms) {
    try {
      const form = doc.getForm();
      flattenedForms = form.getFields().length;
      if (flattenedForms > 0) {
        form.flatten();
      }
    } catch {
      flattenedForms = 0;
    }
  }

  const bytes = await doc.save();
  return {
    bytes,
    removedMetadata: options.clearMetadata,
    removedAttachments,
    flattenedForms,
  };
}

export async function addPdfAttachment(
  pdfBytes: ArrayBuffer | Uint8Array,
  fileName: string,
  fileBytes: ArrayBuffer | Uint8Array,
  mimeType?: string,
  description?: string
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  await doc.attach(fileBytes, fileName, {
    mimeType: mimeType || 'application/octet-stream',
    description: description || '',
    creationDate: new Date(),
    modificationDate: new Date(),
  });
  return doc.save();
}

export async function removePdfAttachment(
  pdfBytes: ArrayBuffer | Uint8Array,
  targetName: string
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const remaining = collectEmbeddedFilesFromDoc(doc).filter((a) => a.name !== targetName);

  // Bestehende EmbeddedFiles / AF leeren und verbleibende sauber neu einbetten
  const namesDict = doc.catalog.lookup(PDFName.of('Names'));
  if (namesDict instanceof PDFDict) {
    namesDict.delete(PDFName.of('EmbeddedFiles'));
  }
  doc.catalog.delete(PDFName.of('AF'));

  for (const att of remaining) {
    await doc.attach(att.bytes, att.name, {
      description: att.description || '',
    });
  }

  return doc.save();
}
