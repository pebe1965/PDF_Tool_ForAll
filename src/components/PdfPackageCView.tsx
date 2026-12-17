import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Bookmark,
  CheckCircle2,
  Download,
  Edit3,
  FileStack,
  FileText,
  Layers,
  Link2,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Plus,
  ShieldCheck,
  Stamp,
  Trash2,
  Upload,
} from 'lucide-react';
import { pdfjsLib } from '../lib/pdfWorker';
import { downloadPdf } from '../lib/pdfEngine';
import { A4OrientationMode } from '../lib/pdfPackageA';
import {
  BatchOperationConfig,
  BatchPdfResultItem,
  PdfBookmarkItem,
  addClickableLinkToPdf,
  readPdfBookmarks,
  runBatchPdfOperation,
  writePdfBookmarks,
} from '../lib/pdfPackageC';

export type PackageCSection = 'bookmarks_links' | 'batch';

interface PdfPackageCViewProps {
  section: PackageCSection;
  sharedPdfBytes: ArrayBuffer | null;
  sharedFileName: string;
  onSyncToEditor: (bytes: ArrayBuffer, fileName: string) => void;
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

export const PdfPackageCView: React.FC<PdfPackageCViewProps> = ({
  section,
  sharedPdfBytes,
  sharedFileName,
  onSyncToEditor,
}) => {
  const [localPdfBytes, setLocalPdfBytes] = useState<ArrayBuffer | null>(null);
  const [localFileName, setLocalFileName] = useState<string>('');
  const workingBytes = localPdfBytes || sharedPdfBytes;
  const workingName = localFileName || sharedFileName || 'Dokument.pdf';
  const baseName = workingName.replace(/\.pdf$/i, '');

  // --- 1. Lesezeichen & Links States ---
  const [bmTab, setBmTab] = useState<'bookmarks' | 'links'>('bookmarks');
  const [bookmarks, setBookmarks] = useState<PdfBookmarkItem[]>([]);
  const [numPages, setNumPages] = useState<number>(1);
  const [newBmTitle, setNewBmTitle] = useState('');
  const [newBmPage, setNewBmPage] = useState(1);
  const [bmBusy, setBmBusy] = useState(false);
  const [bmMsg, setBmMsg] = useState<string | null>(null);
  const [bmError, setBmError] = useState<string | null>(null);
  const [bmResultBytes, setBmResultBytes] = useState<Uint8Array | null>(null);

  // Link States
  const [linkPage, setLinkPage] = useState(1);
  const [linkKind, setLinkKind] = useState<'url' | 'page'>('url');
  const [linkUrl, setLinkUrl] = useState('https://');
  const [linkTargetPage, setLinkTargetPage] = useState(1);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUnderline, setLinkUnderline] = useState(true);
  const [linkBox, setLinkBox] = useState({ x: 0.12, y: 0.15, width: 0.36, height: 0.045 });
  const [linkPreviewUrl, setLinkPreviewUrl] = useState<string | null>(null);

  // --- 2. Batch States ---
  const [batchFiles, setBatchFiles] = useState<File[]>([]);
  const [batchKind, setBatchKind] = useState<BatchOperationConfig['kind']>('compress');
  const [batchCompressLevel, setBatchCompressLevel] = useState<'compact' | 'balanced' | 'high'>('balanced');
  const [batchA4Orientation, setBatchA4Orientation] = useState<A4OrientationMode>('auto');
  const [batchWatermarkText, setBatchWatermarkText] = useState('VERTRAULICH');
  const [batchWatermarkColor, setBatchWatermarkColor] = useState('#DC2626');
  const [batchPassword, setBatchPassword] = useState('');
  const [batchAllowPrinting, setBatchAllowPrinting] = useState(true);
  const [batchAllowCopying, setBatchAllowCopying] = useState(false);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number; name: string } | null>(null);
  const [batchResults, setBatchResults] = useState<BatchPdfResultItem[]>([]);

  const handleUploadSinglePdf = async (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      alert('Bitte eine gültige PDF-Datei auswählen.');
      return;
    }
    const buf = await file.arrayBuffer();
    setLocalPdfBytes(buf);
    setLocalFileName(file.name);
    setBmResultBytes(null);
    setBmMsg(null);
    setBmError(null);
  };

  // Lesezeichen laden
  useEffect(() => {
    if (section !== 'bookmarks_links' || !workingBytes) return;
    let cancelled = false;
    readPdfBookmarks(workingBytes)
      .then(({ bookmarks: list, numPages: total }) => {
        if (!cancelled) {
          setBookmarks(list);
          setNumPages(total);
          setNewBmPage(1);
          setLinkPage(1);
          setLinkTargetPage(Math.min(2, total));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [section, workingBytes]);

  // Link-Seitenvorschau rendern
  useEffect(() => {
    if (section !== 'bookmarks_links' || bmTab !== 'links' || !workingBytes) {
      setLinkPreviewUrl(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const doc = await pdfjsLib.getDocument({ data: workingBytes.slice(0) }).promise;
        if (cancelled) return;
        const p = Math.max(1, Math.min(linkPage, doc.numPages));
        const page = await doc.getPage(p);
        const vp = page.getViewport({ scale: 0.72 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vp.width));
        canvas.height = Math.max(1, Math.round(vp.height));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          if (!cancelled) setLinkPreviewUrl(canvas.toDataURL('image/jpeg', 0.85));
        }
      } catch {
        if (!cancelled) setLinkPreviewUrl(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [section, bmTab, workingBytes, linkPage]);

  // --- Lesezeichen Handlers ---
  const handleAddBookmark = () => {
    const title = newBmTitle.trim();
    if (!title) return;
    const p = Math.max(1, Math.min(numPages, Number(newBmPage) || 1));
    setBookmarks((prev) => [...prev, { id: `bm_${Date.now()}_${prev.length}`, title, pageNumber: p }]);
    setNewBmTitle('');
  };

  const handleMoveBookmark = (idx: number, dir: -1 | 1) => {
    const next = idx + dir;
    if (next < 0 || next >= bookmarks.length) return;
    setBookmarks((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(next, 0, item);
      return copy;
    });
  };

  const handleSaveBookmarks = async () => {
    if (!workingBytes) return;
    setBmBusy(true);
    setBmError(null);
    setBmMsg(null);
    try {
      const out = await writePdfBookmarks(workingBytes, bookmarks);
      setBmResultBytes(out);
      setLocalPdfBytes(toArrayBuffer(out));
      setBmMsg(`${bookmarks.length} Lesezeichen wurden ins PDF geschrieben.`);
    } catch (err: any) {
      setBmError(err?.message || 'Lesezeichen konnten nicht gespeichert werden.');
    } finally {
      setBmBusy(false);
    }
  };

  // --- Link Handler ---
  const handleAddLink = async () => {
    if (!workingBytes) return;
    setBmBusy(true);
    setBmError(null);
    setBmMsg(null);
    try {
      const out = await addClickableLinkToPdf(workingBytes, {
        pageNumber: linkPage,
        kind: linkKind,
        url: linkUrl,
        targetPage: linkTargetPage,
        x: linkBox.x,
        y: linkBox.y,
        width: linkBox.width,
        height: linkBox.height,
        label: linkLabel,
        showUnderline: linkUnderline,
      });
      setBmResultBytes(out);
      setLocalPdfBytes(toArrayBuffer(out));
      setBmMsg(
        linkKind === 'url'
          ? `Klickbarer Web-Link auf Seite ${linkPage} eingebettet.`
          : `Klickbarer Sprung zu Seite ${linkTargetPage} auf Seite ${linkPage} eingebettet.`
      );
    } catch (err: any) {
      setBmError(err?.message || 'Link konnte nicht eingefügt werden.');
    } finally {
      setBmBusy(false);
    }
  };

  // --- Batch Handlers ---
  const handleAddBatchFiles = (fileList: FileList | File[]) => {
    const pdfs = Array.from(fileList).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (pdfs.length === 0) return;
    setBatchFiles((prev) => [...prev, ...pdfs]);
    setBatchResults([]);
  };

  const handleRunBatch = async () => {
    if (batchFiles.length === 0) return;
    let op: BatchOperationConfig;
    if (batchKind === 'compress') {
      op = { kind: 'compress', level: batchCompressLevel };
    } else if (batchKind === 'normalize_a4') {
      op = { kind: 'normalize_a4', orientation: batchA4Orientation, marginMm: 0 };
    } else if (batchKind === 'sanitize') {
      op = { kind: 'sanitize', clearMetadata: true, removeAttachments: false, flattenForms: false };
    } else if (batchKind === 'watermark') {
      op = { kind: 'watermark', text: batchWatermarkText, color: batchWatermarkColor, opacity: 0.16 };
    } else {
      if (!batchPassword.trim()) {
        alert('Bitte ein Passwort für den Stapel-Passwortschutz eingeben.');
        return;
      }
      op = {
        kind: 'protect',
        userPassword: batchPassword.trim(),
        allowPrinting: batchAllowPrinting,
        allowCopying: batchAllowCopying,
      };
    }

    setBatchRunning(true);
    setBatchResults([]);
    setBatchProgress({ done: 0, total: batchFiles.length, name: batchFiles[0]?.name || '' });
    try {
      const res = await runBatchPdfOperation(batchFiles, op, (done, total, name) => {
        setBatchProgress({ done, total, name });
      });
      setBatchResults(res);
    } finally {
      setBatchRunning(false);
      setBatchProgress(null);
    }
  };

  const handleDownloadAllBatch = () => {
    const okItems = batchResults.filter((r) => r.bytes);
    okItems.forEach((item, idx) => {
      setTimeout(() => {
        if (item.bytes) downloadPdf(item.bytes, item.outputName);
      }, idx * 260);
    });
  };

  const headerMeta =
    section === 'bookmarks_links'
      ? {
          title: 'Lesezeichen (Inhaltsverzeichnis) & klickbare Links',
          subtitle: 'Kapitel-Lesezeichen verwalten und klickbare Web- oder Seiten-Links direkt ins PDF einbetten',
          icon: Bookmark,
          badgeCls: 'bg-indigo-50 text-indigo-700',
        }
      : {
          title: 'PDF-Stapelverarbeitung (Batch)',
          subtitle: 'Viele PDFs gleichzeitig komprimieren, auf DIN A4 bringen, bereinigen, mit Wasserzeichen versehen oder schützen',
          icon: Layers,
          badgeCls: 'bg-violet-50 text-violet-700',
        };

  const HeaderIcon = headerMeta.icon;

  return (
    <div className="flex flex-col h-full overflow-hidden aurora-app-bg">
      {/* Kopfzeile */}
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

        {section === 'bookmarks_links' && (
          <div className="flex items-center gap-2">
            {workingBytes && (
              <div className="text-xs bg-slate-100 text-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 font-semibold flex items-center gap-1.5">
                <FileText size={13} className="text-sky-600" />
                <span className="truncate max-w-[180px]">{workingName}</span>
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
                  if (e.target.files?.[0]) void handleUploadSinglePdf(e.target.files[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        )}
      </div>

      {/* Hauptbereich */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-4xl mx-auto">
          {section === 'bookmarks_links' ? (
            !workingBytes ? (
              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files?.[0]) void handleUploadSinglePdf(e.dataTransfer.files[0]);
                }}
                className="block p-12 bg-white rounded-3xl border-2 border-dashed border-sky-300 hover:border-sky-500 text-center cursor-pointer transition shadow-sm"
              >
                <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center mb-3">
                  <Upload size={26} />
                </div>
                <h3 className="text-base font-bold text-slate-900">PDF-Datei hierher ziehen oder auswählen</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Lesezeichen und klickbare Links werden standardkonform direkt ins PDF eingebettet.
                </p>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) void handleUploadSinglePdf(e.target.files[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            ) : (
              <div className="space-y-5">
                <div className="inline-flex bg-white p-1 rounded-2xl border border-slate-200 shadow-xs gap-1">
                  <button
                    type="button"
                    onClick={() => setBmTab('bookmarks')}
                    className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      bmTab === 'bookmarks'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Bookmark size={14} />
                    <span>Lesezeichen ({bookmarks.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBmTab('links')}
                    className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      bmTab === 'links'
                        ? 'bg-sky-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Link2 size={14} />
                    <span>Klickbare Links setzen</span>
                  </button>
                </div>

                {bmTab === 'bookmarks' ? (
                  <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm space-y-5">
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={newBmTitle}
                        onChange={(e) => setNewBmTitle(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleAddBookmark()}
                        placeholder="Kapitel-Titel (z. B. 1. Einleitung, Anhang A…)"
                        className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border border-slate-300 text-xs focus:border-indigo-500 focus:outline-none"
                      />
                      <div className="flex items-center gap-1.5 px-3 rounded-xl border border-slate-300 bg-slate-50 text-xs">
                        <span className="text-slate-500 font-semibold">Seite</span>
                        <input
                          type="number"
                          min={1}
                          max={numPages}
                          value={newBmPage}
                          onChange={(e) => setNewBmPage(Number(e.target.value))}
                          className="w-12 bg-transparent font-bold text-slate-900 focus:outline-none text-center"
                        />
                        <span className="text-slate-400">/ {numPages}</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddBookmark}
                        disabled={!newBmTitle.trim()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white text-xs font-bold cursor-pointer"
                      >
                        <Plus size={14} />
                        <span>Hinzufügen</span>
                      </button>
                    </div>

                    {bookmarks.length === 0 ? (
                      <p className="text-xs text-slate-400 py-6 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                        Noch keine Lesezeichen vorhanden. Füge oben Kapitel mit ihrer Zielseite hinzu.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                        {bookmarks.map((bm, idx) => (
                          <div
                            key={bm.id}
                            className="px-4 py-2.5 flex items-center justify-between gap-3 bg-white hover:bg-slate-50/70"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Bookmark size={14} className="text-indigo-500 shrink-0" />
                              <span className="text-xs font-semibold text-slate-900 truncate">{bm.title}</span>
                              <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 shrink-0">
                                Seite {bm.pageNumber}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleMoveBookmark(idx, -1)}
                                disabled={idx === 0}
                                className="p-1 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-25 cursor-pointer"
                              >
                                <ArrowUp size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveBookmark(idx, 1)}
                                disabled={idx === bookmarks.length - 1}
                                className="p-1 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-25 cursor-pointer"
                              >
                                <ArrowDown size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setBookmarks((prev) => prev.filter((x) => x.id !== bm.id))}
                                className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleSaveBookmarks()}
                      disabled={bmBusy}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white text-xs font-bold shadow-sm cursor-pointer"
                    >
                      {bmBusy ? <Loader2 size={15} className="animate-spin" /> : <Bookmark size={15} />}
                      <span>Lesezeichen ins PDF schreiben</span>
                    </button>
                  </div>
                ) : (
                  <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Vorschau mit Klick-Positionierung */}
                    <div className="flex flex-col items-center gap-3">
                      <div className="text-[11px] text-slate-500">
                        Klicke in die Vorschau, um den Link-Bereich zu positionieren
                      </div>
                      <div className="relative bg-slate-100 rounded-2xl p-3 border border-slate-200 w-full flex items-center justify-center min-h-[300px]">
                        {linkPreviewUrl ? (
                          <div
                            className="relative inline-block shadow-md cursor-crosshair bg-white"
                            onClick={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              const rx = (e.clientX - rect.left) / rect.width;
                              const ry = (e.clientY - rect.top) / rect.height;
                              setLinkBox((prev) => ({
                                ...prev,
                                x: Math.max(0, Math.min(1 - prev.width, rx - prev.width / 2)),
                                y: Math.max(0, Math.min(1 - prev.height, ry - prev.height / 2)),
                              }));
                            }}
                          >
                            <img
                              src={linkPreviewUrl}
                              alt={`Vorschau Seite ${linkPage}`}
                              className="max-h-[340px] w-auto block select-none"
                            />
                            <div
                              className="absolute border-2 border-sky-600 bg-sky-500/20 rounded-xs pointer-events-none flex items-center px-1 overflow-hidden"
                              style={{
                                left: `${linkBox.x * 100}%`,
                                top: `${linkBox.y * 100}%`,
                                width: `${linkBox.width * 100}%`,
                                height: `${linkBox.height * 100}%`,
                              }}
                            >
                              <span className="text-[9px] font-bold text-sky-900 truncate">
                                {linkLabel || (linkKind === 'url' ? linkUrl : `→ Seite ${linkTargetPage}`)}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Vorschau wird geladen…</span>
                        )}
                      </div>
                    </div>

                    {/* Link-Einstellungen */}
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Auf Seite</label>
                          <input
                            type="number"
                            min={1}
                            max={numPages}
                            value={linkPage}
                            onChange={(e) => setLinkPage(Math.max(1, Math.min(numPages, Number(e.target.value) || 1)))}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Link-Art</label>
                          <select
                            value={linkKind}
                            onChange={(e) => setLinkKind(e.target.value as 'url' | 'page')}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                          >
                            <option value="url">Web-Adresse (URL)</option>
                            <option value="page">Seitensprung im PDF</option>
                          </select>
                        </div>
                      </div>

                      {linkKind === 'url' ? (
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Ziel-URL</label>
                          <input
                            type="text"
                            value={linkUrl}
                            onChange={(e) => setLinkUrl(e.target.value)}
                            placeholder="https://beispiel.de"
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:border-sky-500 focus:outline-none"
                          />
                        </div>
                      ) : (
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Ziel-Seite</label>
                          <input
                            type="number"
                            min={1}
                            max={numPages}
                            value={linkTargetPage}
                            onChange={(e) =>
                              setLinkTargetPage(Math.max(1, Math.min(numPages, Number(e.target.value) || 1)))
                            }
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Sichtbarer Link-Text <span className="font-normal text-slate-400">(optional – leer = unsichtbare Klickfläche)</span>
                        </label>
                        <input
                          type="text"
                          value={linkLabel}
                          onChange={(e) => setLinkLabel(e.target.value)}
                          placeholder="z. B. Mehr Infos auf unserer Website"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:border-sky-500 focus:outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-0.5">
                            <span>Breite</span>
                            <span>{Math.round(linkBox.width * 100)} %</span>
                          </div>
                          <input
                            type="range"
                            min={8}
                            max={90}
                            value={Math.round(linkBox.width * 100)}
                            onChange={(e) =>
                              setLinkBox((prev) => ({ ...prev, width: Number(e.target.value) / 100 }))
                            }
                            className="w-full accent-sky-600"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-0.5">
                            <span>Höhe</span>
                            <span>{Math.round(linkBox.height * 100)} %</span>
                          </div>
                          <input
                            type="range"
                            min={2}
                            max={20}
                            value={Math.round(linkBox.height * 100)}
                            onChange={(e) =>
                              setLinkBox((prev) => ({ ...prev, height: Number(e.target.value) / 100 }))
                            }
                            className="w-full accent-sky-600"
                          />
                        </div>
                      </div>

                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={linkUnderline}
                          onChange={(e) => setLinkUnderline(e.target.checked)}
                          className="w-4 h-4 rounded text-sky-600"
                        />
                        <span>Blauen Unterstrich zeichnen</span>
                      </label>

                      <button
                        type="button"
                        onClick={() => void handleAddLink()}
                        disabled={bmBusy}
                        className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-45 text-white text-xs font-bold shadow-sm cursor-pointer"
                      >
                        {bmBusy ? <Loader2 size={15} className="animate-spin" /> : <Link2 size={15} />}
                        <span>Klickbaren Link einbetten</span>
                      </button>
                    </div>
                  </div>
                )}

                {bmError && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
                    <AlertCircle size={15} />
                    <span>{bmError}</span>
                  </div>
                )}

                {bmMsg && bmResultBytes && (
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                      <CheckCircle2 size={16} className="text-emerald-600" />
                      <span>{bmMsg}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => downloadPdf(bmResultBytes, `${baseName}_aktualisiert.pdf`)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-semibold cursor-pointer"
                      >
                        <Download size={14} />
                        <span>Herunterladen</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSyncToEditor(toArrayBuffer(bmResultBytes), `${baseName}_aktualisiert.pdf`)
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Edit3 size={14} />
                        <span>Ins Dokument übernehmen</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          ) : (
            /* ============================================================
             * 2. PDF-STAPELVERARBEITUNG (BATCH)
             * ========================================================== */
            <div className="space-y-5">
              {/* Dateien hinzufügen */}
              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files?.length) handleAddBatchFiles(e.dataTransfer.files);
                }}
                className="block p-7 bg-white rounded-3xl border-2 border-dashed border-violet-300 hover:border-violet-500 text-center cursor-pointer transition shadow-sm"
              >
                <div className="w-12 h-12 mx-auto rounded-2xl bg-violet-50 text-violet-600 flex items-center justify-center mb-2.5">
                  <FileStack size={22} />
                </div>
                <div className="text-sm font-bold text-slate-900">
                  Mehrere PDF-Dateien hierher ziehen oder auswählen
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {batchFiles.length > 0
                    ? `${batchFiles.length} PDF-Datei(en) im Stapel – weitere hinzufügen oder Aktion wählen`
                    : 'Ideal für Rechnungsstapel, Verträge oder Scans (100 % lokal)'}
                </p>
                <input
                  type="file"
                  multiple
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) handleAddBatchFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>

              {batchFiles.length > 0 && (
                <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">
                      Ausgewählte PDFs ({batchFiles.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setBatchFiles([]);
                        setBatchResults([]);
                      }}
                      className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                    >
                      Liste leeren
                    </button>
                  </div>
                  <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-2xl">
                    {batchFiles.map((f, idx) => (
                      <div key={`${f.name}-${idx}`} className="px-3.5 py-2 flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-800 truncate">{f.name}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] font-mono text-slate-400">{formatBytes(f.size)}</span>
                          <button
                            type="button"
                            onClick={() => setBatchFiles((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Stapel-Aktion wählen */}
              <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm space-y-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Aktion für alle PDFs im Stapel
                </h3>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {[
                    { id: 'compress' as const, label: 'Komprimieren', icon: Minimize2 },
                    { id: 'normalize_a4' as const, label: 'DIN A4', icon: Maximize2 },
                    { id: 'sanitize' as const, label: 'Bereinigen', icon: ShieldCheck },
                    { id: 'watermark' as const, label: 'Wasserzeichen', icon: Stamp },
                    { id: 'protect' as const, label: 'Passwort', icon: Lock },
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = batchKind === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setBatchKind(item.id)}
                        className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl border-2 text-xs font-semibold transition cursor-pointer ${
                          active
                            ? 'border-violet-600 bg-violet-50 text-violet-900'
                            : 'border-slate-200 text-slate-700 hover:border-violet-300'
                        }`}
                      >
                        <Icon size={17} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Optionen je nach Aktion */}
                {batchKind === 'compress' && (
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: 'compact', label: 'Kompakt (kleinste Datei)' },
                        { id: 'balanced', label: 'Ausgewogen (empfohlen)' },
                        { id: 'high', label: 'Hohe Qualität' },
                      ] as const
                    ).map((lvl) => (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => setBatchCompressLevel(lvl.id)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                          batchCompressLevel === lvl.id
                            ? 'bg-violet-600 text-white border-violet-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {lvl.label}
                      </button>
                    ))}
                  </div>
                )}

                {batchKind === 'normalize_a4' && (
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: 'auto', label: 'Automatisch (Hoch-/Querformat beibehalten)' },
                        { id: 'portrait', label: 'Alles A4 Hochformat' },
                        { id: 'landscape', label: 'Alles A4 Querformat' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setBatchA4Orientation(opt.id)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                          batchA4Orientation === opt.id
                            ? 'bg-violet-600 text-white border-violet-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                {batchKind === 'sanitize' && (
                  <p className="text-xs text-slate-600">
                    Löscht bei allen ausgewählten PDFs sämtliche Metadaten (Autor, Titel, Programm, Stichwörter) sowie versteckte XMP-Daten.
                  </p>
                )}

                {batchKind === 'watermark' && (
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      type="text"
                      value={batchWatermarkText}
                      onChange={(e) => setBatchWatermarkText(e.target.value)}
                      placeholder="Wasserzeichen-Text…"
                      className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                    />
                    <input
                      type="color"
                      value={batchWatermarkColor}
                      onChange={(e) => setBatchWatermarkColor(e.target.value)}
                      className="w-10 h-9 rounded-lg border border-slate-300 cursor-pointer"
                    />
                  </div>
                )}

                {batchKind === 'protect' && (
                  <div className="space-y-3">
                    <input
                      type="password"
                      value={batchPassword}
                      onChange={(e) => setBatchPassword(e.target.value)}
                      placeholder="Gemeinsames Öffnen-Passwort für alle PDFs…"
                      className="w-full max-w-md px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                    <div className="flex flex-wrap gap-4 text-xs font-semibold text-slate-700">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={batchAllowPrinting}
                          onChange={(e) => setBatchAllowPrinting(e.target.checked)}
                        />
                        <span>Drucken erlauben</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={batchAllowCopying}
                          onChange={(e) => setBatchAllowCopying(e.target.checked)}
                        />
                        <span>Kopieren erlauben</span>
                      </label>
                    </div>
                  </div>
                )}

                {batchRunning && batchProgress ? (
                  <div className="p-4 rounded-2xl bg-violet-50 border border-violet-200 space-y-2">
                    <div className="flex justify-between text-xs font-semibold text-violet-900">
                      <span className="flex items-center gap-2 truncate">
                        <Loader2 size={14} className="animate-spin text-violet-600 shrink-0" />
                        <span className="truncate">Verarbeite: {batchProgress.name}</span>
                      </span>
                      <span className="font-mono">
                        {batchProgress.done} / {batchProgress.total}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-violet-200 overflow-hidden">
                      <div
                        className="h-full bg-violet-600 transition-all"
                        style={{
                          width: `${Math.round((batchProgress.done / Math.max(1, batchProgress.total)) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleRunBatch()}
                    disabled={batchFiles.length === 0}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-45 text-white text-xs font-bold shadow-sm cursor-pointer"
                  >
                    <Layers size={15} />
                    <span>Stapel für {batchFiles.length} PDF(s) starten</span>
                  </button>
                )}
              </div>

              {/* Ergebnisse */}
              {batchResults.length > 0 && (
                <div className="bg-white rounded-3xl border border-emerald-200 p-6 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                      <CheckCircle2 size={16} className="text-emerald-600" />
                      <span>
                        {batchResults.filter((r) => r.bytes).length} von {batchResults.length} PDFs erfolgreich verarbeitet
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadAllBatch}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-semibold cursor-pointer"
                    >
                      <Download size={14} />
                      <span>Alle herunterladen</span>
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                    {batchResults.map((item, idx) => (
                      <div key={idx} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{item.outputName}</div>
                          {item.error ? (
                            <div className="text-[11px] text-rose-600">{item.error}</div>
                          ) : (
                            <div className="text-[11px] text-slate-500 font-mono">
                              {formatBytes(item.originalSize)} → {formatBytes(item.newSize)}
                            </div>
                          )}
                        </div>
                        {item.bytes && (
                          <button
                            type="button"
                            onClick={() => downloadPdf(item.bytes!, item.outputName)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-sky-50 hover:text-sky-700 text-slate-700 font-semibold cursor-pointer shrink-0"
                          >
                            <Download size={13} />
                            <span>Laden</span>
                          </button>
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
