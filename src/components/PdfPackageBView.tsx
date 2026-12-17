import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  FileCode2,
  FileText,
  FileType2,
  Loader2,
  ScanText,
  Square,
  Upload,
} from 'lucide-react';
import { downloadPdf } from '../lib/pdfEngine';
import {
  OcrLanguage,
  OcrProgressInfo,
  OcrResult,
  StructuredPdfPage,
  exportStructuredPagesToDocx,
  extractStructuredPdfPages,
  runLocalOcrOnPdf,
  structuredPagesToMarkdown,
  structuredPagesToPlainText,
} from '../lib/pdfPackageB';

export type PackageBSection = 'ocr' | 'export_office';

interface PdfPackageBViewProps {
  section: PackageBSection;
  sharedPdfBytes: ArrayBuffer | null;
  sharedFileName: string;
  onSyncToEditor: (bytes: ArrayBuffer, fileName: string) => void;
  onSwitchToOcr?: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function downloadBlobFile(bytes: Uint8Array | string, fileName: string, mimeType: string) {
  let blob: Blob;
  if (typeof bytes === 'string') {
    blob = new Blob([bytes], { type: mimeType });
  } else {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    blob = new Blob([copy], { type: mimeType });
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function parsePageSelection(input: string): number[] | undefined {
  const trimmed = input.trim();
  if (!trimmed) return undefined;
  const set = new Set<number>();
  for (const part of trimmed.split(',')) {
    const seg = part.trim();
    if (!seg) continue;
    if (seg.includes('-')) {
      const [aStr, bStr] = seg.split('-').map((s) => s.trim());
      const a = parseInt(aStr, 10);
      const b = parseInt(bStr, 10);
      if (Number.isFinite(a) && Number.isFinite(b) && a >= 1 && b >= a) {
        for (let p = a; p <= Math.min(b, a + 500); p++) set.add(p);
      }
    } else {
      const p = parseInt(seg, 10);
      if (Number.isFinite(p) && p >= 1) set.add(p);
    }
  }
  return set.size > 0 ? Array.from(set).sort((a, b) => a - b) : undefined;
}

export const PdfPackageBView: React.FC<PdfPackageBViewProps> = ({
  section,
  sharedPdfBytes,
  sharedFileName,
  onSyncToEditor,
  onSwitchToOcr,
}) => {
  const [localPdfBytes, setLocalPdfBytes] = useState<ArrayBuffer | null>(null);
  const [localFileName, setLocalFileName] = useState<string>('');
  const workingBytes = localPdfBytes || sharedPdfBytes;
  const workingName = localFileName || sharedFileName || 'Dokument.pdf';
  const baseName = workingName.replace(/\.pdf$/i, '');

  // --- OCR States ---
  const [ocrLang, setOcrLang] = useState<OcrLanguage>('deu');
  const [ocrPageRange, setOcrPageRange] = useState('');
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<OcrProgressInfo | null>(null);
  const [ocrResult, setOcrResult] = useState<OcrResult | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [copiedOcr, setCopiedOcr] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // --- Word / Office Export States ---
  const [structuredPages, setStructuredPages] = useState<StructuredPdfPage[] | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [includePageBreaks, setIncludePageBreaks] = useState(true);
  const [detectHeadings, setDetectHeadings] = useState(true);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [copiedExport, setCopiedExport] = useState(false);

  const handleUploadPdf = async (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      alert('Bitte eine gültige PDF-Datei auswählen.');
      return;
    }
    const buf = await file.arrayBuffer();
    setLocalPdfBytes(buf);
    setLocalFileName(file.name);
    setOcrResult(null);
    setOcrError(null);
    setStructuredPages(null);
    setExtractError(null);
    setExportNotice(null);
  };

  // Struktur-Analyse beim Öffnen von „PDF → Word & Text“
  useEffect(() => {
    if (section !== 'export_office' || !workingBytes) {
      return;
    }
    let cancelled = false;
    setExtracting(true);
    setExtractError(null);
    setExportNotice(null);
    extractStructuredPdfPages(workingBytes)
      .then((pages) => {
        if (!cancelled) setStructuredPages(pages);
      })
      .catch((err) => {
        if (!cancelled) {
          setExtractError(err?.message || 'Text konnte nicht aus dem PDF gelesen werden.');
          setStructuredPages(null);
        }
      })
      .finally(() => {
        if (!cancelled) setExtracting(false);
      });
    return () => {
      cancelled = true;
    };
  }, [section, workingBytes]);

  // --- OCR Handlers ---
  const handleStartOcr = async () => {
    if (!workingBytes) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setOcrRunning(true);
    setOcrError(null);
    setOcrResult(null);
    setOcrProgress({
      phase: 'init',
      currentPage: 0,
      totalPages: 0,
      pageProgress: 0,
      message: 'Starte lokale OCR-Engine…',
    });

    try {
      const pageNumbers = parsePageSelection(ocrPageRange);
      const res = await runLocalOcrOnPdf(
        workingBytes,
        {
          language: ocrLang,
          pageNumbers,
          signal: controller.signal,
        },
        (info) => setOcrProgress(info)
      );
      setOcrResult(res);
    } catch (err: any) {
      setOcrError(err?.message || 'Texterkennung fehlgeschlagen.');
    } finally {
      setOcrRunning(false);
      setOcrProgress(null);
      abortRef.current = null;
    }
  };

  const handleCancelOcr = () => {
    abortRef.current?.abort();
  };

  const handleExportOcrAsDocx = async () => {
    if (!ocrResult) return;
    setExportingDocx(true);
    try {
      const pages: StructuredPdfPage[] = ocrResult.pageTexts.map((txt, idx) => ({
        pageNumber: idx + 1,
        plainText: txt,
        blocks: txt
          .split(/\n{2,}/)
          .map((p) => p.replace(/\n/g, ' ').trim())
          .filter(Boolean)
          .map((text) => ({ kind: 'paragraph' as const, text })),
      }));
      const docxBytes = await exportStructuredPagesToDocx(pages, {
        includePageBreaks: true,
        detectHeadings: false,
        documentTitle: baseName,
      });
      downloadBlobFile(
        docxBytes,
        `${baseName}_OCR.docx`,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
    } finally {
      setExportingDocx(false);
    }
  };

  // --- Word / Office Export Handlers ---
  const totalExtractedChars =
    structuredPages?.reduce((acc, p) => acc + p.plainText.trim().length, 0) ?? 0;

  const handleDownloadDocx = async () => {
    if (!structuredPages) return;
    setExportingDocx(true);
    setExportNotice(null);
    try {
      const docxBytes = await exportStructuredPagesToDocx(structuredPages, {
        includePageBreaks,
        detectHeadings,
        documentTitle: baseName,
      });
      downloadBlobFile(
        docxBytes,
        `${baseName}.docx`,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      setExportNotice(`Word-Dokument „${baseName}.docx“ wurde erstellt und heruntergeladen.`);
    } catch (err: any) {
      setExtractError(err?.message || 'Word-Export fehlgeschlagen.');
    } finally {
      setExportingDocx(false);
    }
  };

  const handleDownloadTxt = () => {
    if (!structuredPages) return;
    const text = structuredPagesToPlainText(structuredPages);
    downloadBlobFile(text, `${baseName}.txt`, 'text/plain;charset=utf-8');
    setExportNotice(`Reintext „${baseName}.txt“ wurde heruntergeladen.`);
  };

  const handleDownloadMd = () => {
    if (!structuredPages) return;
    const md = structuredPagesToMarkdown(structuredPages);
    downloadBlobFile(md, `${baseName}.md`, 'text/markdown;charset=utf-8');
    setExportNotice(`Markdown „${baseName}.md“ wurde heruntergeladen.`);
  };

  const headerMeta =
    section === 'ocr'
      ? {
          title: 'OCR – Scans durchsuchbar machen',
          subtitle: 'Erkennt Text in gescannten PDFs 100 % lokal und bettet eine unsichtbare Textebene ein',
          icon: ScanText,
          badgeCls: 'bg-sky-50 text-sky-700',
        }
      : {
          title: 'PDF → Word (.docx), Text & Markdown',
          subtitle: 'Exportiert Texte, Überschriften und Listen aus dem PDF als bearbeitbares Word-Dokument',
          icon: FileType2,
          badgeCls: 'bg-teal-50 text-teal-700',
        };

  const HeaderIcon = headerMeta.icon;

  const overallOcrPct =
    ocrProgress && ocrProgress.totalPages > 0
      ? Math.min(
          100,
          Math.round(
            (((Math.max(1, ocrProgress.currentPage) - 1) + ocrProgress.pageProgress) /
              ocrProgress.totalPages) *
              100
          )
        )
      : 5;

  return (
    <div className="flex flex-col h-full overflow-hidden aurora-app-bg">
      {/* Kompakte Kopfzeile */}
      <div className="bg-white/95 backdrop-blur border-b border-slate-200/80 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${headerMeta.badgeCls}`}>
            <HeaderIcon size={16} />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 truncate">{headerMeta.title}</h2>
            <p className="text-[11px] text-slate-500 truncate hidden md:block">{headerMeta.subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {workingBytes && (
            <div className="text-xs bg-slate-100 text-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 font-semibold flex items-center gap-1.5">
              <FileText size={13} className="text-sky-600" />
              <span className="truncate max-w-[180px]">{workingName}</span>
              <span className="text-[10px] text-slate-500 font-mono">
                ({formatBytes(workingBytes.byteLength)})
              </span>
            </div>
          )}

          <label className="flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-semibold cursor-pointer transition shadow-sm">
            <Upload size={13} />
            <span>{workingBytes ? 'Andere Datei wählen' : 'PDF auswählen'}</span>
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) void handleUploadPdf(e.target.files[0]);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      {/* Hauptbereich */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-4xl mx-auto">
          {!workingBytes ? (
            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer.files?.[0]) void handleUploadPdf(e.dataTransfer.files[0]);
              }}
              className="block p-12 bg-white rounded-3xl border-2 border-dashed border-sky-300 hover:border-sky-500 text-center cursor-pointer transition shadow-sm hover:shadow-md"
            >
              <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center mb-3">
                <Upload size={26} />
              </div>
              <h3 className="text-base font-bold text-slate-900">PDF-Datei hierher ziehen oder auswählen</h3>
              <p className="text-xs text-slate-500 mt-1">
                100 % lokal auf deinem Gerät – keine Cloud-Uploads, kein Abo.
              </p>
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.[0]) void handleUploadPdf(e.target.files[0]);
                  e.target.value = '';
                }}
              />
            </label>
          ) : section === 'ocr' ? (
            /* ============================================================
             * 1. LOKALE OCR-TEXTERKENNUNG
             * ========================================================== */
            <div className="space-y-5">
              <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm space-y-5">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Macht gescannte PDFs und abfotografierte Dokumente dauerhaft <strong>durchsuchbar und kopierbar</strong>. Das Originalbild jeder Seite bleibt unverändert erhalten – der erkannte Text wird als unsichtbare Ebene exakt darüber gelegt.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Sprache im Dokument
                    </label>
                    <select
                      value={ocrLang}
                      onChange={(e) => setOcrLang(e.target.value as OcrLanguage)}
                      disabled={ocrRunning}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:border-sky-500 focus:outline-none"
                    >
                      <option value="deu">Deutsch</option>
                      <option value="eng">Englisch</option>
                      <option value="deu+eng">Deutsch + Englisch (gemischt)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Seitenbereich <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <input
                      type="text"
                      value={ocrPageRange}
                      onChange={(e) => setOcrPageRange(e.target.value)}
                      disabled={ocrRunning}
                      placeholder="Leer lassen = alle Seiten (z. B. 1-3, 5)"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                </div>

                {ocrRunning && ocrProgress ? (
                  <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-sky-900">
                      <span className="flex items-center gap-2">
                        <Loader2 size={14} className="animate-spin text-sky-600" />
                        <span>{ocrProgress.message}</span>
                      </span>
                      <span className="font-mono text-sky-700">{overallOcrPct} %</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-sky-200/70 overflow-hidden">
                      <div
                        className="h-full bg-sky-600 transition-all duration-200"
                        style={{ width: `${overallOcrPct}%` }}
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleCancelOcr}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-white border border-sky-300 text-sky-800 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 text-[11px] font-semibold cursor-pointer"
                      >
                        <Square size={11} />
                        <span>Abbrechen</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void handleStartOcr()}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                    >
                      <ScanText size={15} />
                      <span>Texterkennung starten</span>
                    </button>
                    <span className="text-[11px] text-slate-400">
                      Beim allerersten Start werden die Sprachdaten einmalig geladen und lokal gespeichert.
                    </span>
                  </div>
                )}
              </div>

              {ocrError && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
                  <AlertCircle size={15} />
                  <span>{ocrError}</span>
                </div>
              )}

              {ocrResult && (
                <div className="bg-white rounded-3xl border border-emerald-200 p-6 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                      <CheckCircle2 size={17} className="text-emerald-600" />
                      <span>
                        OCR abgeschlossen: {ocrResult.wordCount} Wörter erkannt
                        {ocrResult.avgConfidence > 0 ? ` · ca. ${ocrResult.avgConfidence} % Sicherheit` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => downloadPdf(ocrResult.pdfBytes, `${baseName}_durchsuchbar.pdf`)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-semibold cursor-pointer"
                    >
                      <Download size={14} />
                      <span>Durchsuchbares PDF laden</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onSyncToEditor(toArrayBuffer(ocrResult.pdfBytes), `${baseName}_durchsuchbar.pdf`)
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Edit3 size={14} />
                      <span>Ins Dokument übernehmen</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleExportOcrAsDocx()}
                      disabled={exportingDocx}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-semibold cursor-pointer"
                    >
                      <FileType2 size={14} />
                      <span>Als Word (.docx)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(ocrResult.fullText);
                        setCopiedOcr(true);
                        setTimeout(() => setCopiedOcr(false), 2000);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      {copiedOcr ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                      <span>{copiedOcr ? 'Kopiert' : 'Text kopieren'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        downloadBlobFile(ocrResult.fullText, `${baseName}_OCR.txt`, 'text/plain;charset=utf-8')
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      <FileText size={14} />
                      <span>Als .txt</span>
                    </button>
                  </div>

                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Erkannter Text (Vorschau)
                    </div>
                    <textarea
                      readOnly
                      value={ocrResult.fullText || '(Kein Text erkannt)'}
                      rows={10}
                      className="w-full p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-800 leading-relaxed focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* ============================================================
             * 2. PDF → WORD (.docx), REINTEXT (.txt) & MARKDOWN (.md)
             * ========================================================== */
            <div className="space-y-5">
              <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm space-y-5">
                {extracting ? (
                  <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 size={22} className="animate-spin text-teal-600" />
                    <span>Analysiere Textstruktur und Überschriften…</span>
                  </div>
                ) : (
                  <>
                    {structuredPages && totalExtractedChars < 20 && (
                      <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5 text-xs text-amber-900">
                          <AlertCircle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-bold">Dieses PDF scheint ein reiner Bild-Scan zu sein</div>
                            <p className="text-[11px] text-amber-800 mt-0.5">
                              Es wurde kaum direkt auslesbarer Text gefunden. Führe zuerst die lokale OCR-Texterkennung aus – danach kannst du das Ergebnis direkt als Word (.docx) speichern.
                            </p>
                          </div>
                        </div>
                        {onSwitchToOcr && (
                          <button
                            type="button"
                            onClick={onSwitchToOcr}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer shrink-0"
                          >
                            <ScanText size={14} />
                            <span>Jetzt OCR starten →</span>
                          </button>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-5">
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={detectHeadings}
                          onChange={(e) => setDetectHeadings(e.target.checked)}
                          className="w-4 h-4 rounded text-teal-600"
                        />
                        <span>Überschriften automatisch formatieren</span>
                      </label>

                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={includePageBreaks}
                          onChange={(e) => setIncludePageBreaks(e.target.checked)}
                          className="w-4 h-4 rounded text-teal-600"
                        />
                        <span>Seitenumbrüche zwischen PDF-Seiten übernehmen</span>
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => void handleDownloadDocx()}
                        disabled={!structuredPages || exportingDocx}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-45 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                      >
                        {exportingDocx ? <Loader2 size={15} className="animate-spin" /> : <FileType2 size={15} />}
                        <span>Als Word-Dokument (.docx) speichern</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleDownloadTxt}
                        disabled={!structuredPages}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition cursor-pointer"
                      >
                        <FileText size={14} />
                        <span>Reintext (.txt)</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleDownloadMd}
                        disabled={!structuredPages}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition cursor-pointer"
                      >
                        <FileCode2 size={14} />
                        <span>Markdown (.md)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (!structuredPages) return;
                          void navigator.clipboard.writeText(structuredPagesToPlainText(structuredPages));
                          setCopiedExport(true);
                          setTimeout(() => setCopiedExport(false), 2000);
                        }}
                        disabled={!structuredPages}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
                      >
                        {copiedExport ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                        <span>{copiedExport ? 'Kopiert' : 'Kopieren'}</span>
                      </button>
                    </div>
                  </>
                )}
              </div>

              {extractError && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
                  <AlertCircle size={15} />
                  <span>{extractError}</span>
                </div>
              )}

              {exportNotice && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
                  <CheckCircle2 size={15} />
                  <span>{exportNotice}</span>
                </div>
              )}

              {/* Struktur-Vorschau */}
              {structuredPages && structuredPages.length > 0 && (
                <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Vorschau der erkannten Dokumentstruktur ({structuredPages.length}{' '}
                      {structuredPages.length === 1 ? 'Seite' : 'Seiten'})
                    </h3>
                    <span className="text-[11px] text-slate-400">
                      {totalExtractedChars.toLocaleString('de-DE')} Zeichen
                    </span>
                  </div>

                  <div className="max-h-[420px] overflow-y-auto space-y-5 pr-1">
                    {structuredPages.map((page) => (
                      <div key={page.pageNumber} className="space-y-2 pb-4 border-b border-slate-100 last:border-b-0">
                        {structuredPages.length > 1 && (
                          <div className="text-[10px] font-bold uppercase tracking-wider text-teal-600">
                            Seite {page.pageNumber}
                          </div>
                        )}
                        {page.blocks.length === 0 ? (
                          <p className="text-xs italic text-slate-400">(Kein direkt auslesbarer Text auf dieser Seite)</p>
                        ) : (
                          page.blocks.map((block, i) => {
                            if (detectHeadings && block.kind === 'h1') {
                              return (
                                <h4 key={i} className="text-base font-bold text-slate-900 pt-1">
                                  {block.text}
                                </h4>
                              );
                            }
                            if (detectHeadings && block.kind === 'h2') {
                              return (
                                <h5 key={i} className="text-sm font-bold text-slate-800 pt-0.5">
                                  {block.text}
                                </h5>
                              );
                            }
                            if (block.kind === 'bullet') {
                              return (
                                <div key={i} className="flex items-start gap-2 text-xs text-slate-700 pl-2">
                                  <span className="text-teal-600 font-bold">•</span>
                                  <span>{block.text}</span>
                                </div>
                              );
                            }
                            return (
                              <p key={i} className="text-xs text-slate-700 leading-relaxed">
                                {block.text}
                              </p>
                            );
                          })
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
