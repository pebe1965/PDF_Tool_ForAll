import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Crop,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FilePlus2,
  FileText,
  Grid2X2,
  KeyRound,
  LayoutGrid,
  Loader2,
  Lock,
  Maximize2,
  Paperclip,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import { pdfjsLib } from '../lib/pdfWorker';
import { downloadPdf } from '../lib/pdfEngine';
import {
  A4OrientationMode,
  CropMarginsPct,
  PdfAttachmentItem,
  PdfPrivacyReport,
  addPdfAttachment,
  cropPdfPages,
  decryptPdfWithPassword,
  encryptPdfWithPassword,
  inspectPdfPrivacyAndAttachments,
  layoutPdfNUp,
  normalizePdfToA4,
  removePdfAttachment,
  sanitizePdfDocument,
} from '../lib/pdfPackageA';

export type PackageASection = 'protect' | 'page_layout' | 'sanitize';

interface PdfPackageAViewProps {
  section: PackageASection;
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

function downloadAttachment(att: PdfAttachmentItem) {
  const copy = new Uint8Array(att.bytes.byteLength);
  copy.set(att.bytes);
  const blob = new Blob([copy], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = att.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const PdfPackageAView: React.FC<PdfPackageAViewProps> = ({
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

  // --- 1. Passwortschutz States ---
  const [protectTab, setProtectTab] = useState<'encrypt' | 'decrypt'>('encrypt');
  const [userPassword, setUserPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [allowPrinting, setAllowPrinting] = useState(true);
  const [allowCopying, setAllowCopying] = useState(false);
  const [allowModifying, setAllowModifying] = useState(false);
  const [allowFillingForms, setAllowFillingForms] = useState(true);
  const [decryptPassword, setDecryptPassword] = useState('');
  const [protectBusy, setProtectBusy] = useState(false);
  const [protectError, setProtectError] = useState<string | null>(null);
  const [protectSuccess, setProtectSuccess] = useState<string | null>(null);
  const [decryptedResult, setDecryptedResult] = useState<Uint8Array | null>(null);

  // --- 2. Seiten-Profi States ---
  const [layoutTab, setLayoutTab] = useState<'crop' | 'a4' | 'nup'>('crop');
  const [cropMargins, setCropMargins] = useState<CropMarginsPct>({
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  });
  const [cropScope, setCropScope] = useState<'all' | 'single'>('all');
  const [previewPageNum, setPreviewPageNum] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [a4Orientation, setA4Orientation] = useState<A4OrientationMode>('auto');
  const [a4MarginMm, setA4MarginMm] = useState(0);
  const [nupCount, setNupCount] = useState<2 | 4>(2);
  const [nupBorders, setNupBorders] = useState(true);
  const [nupMarginMm, setNupMarginMm] = useState(8);
  const [layoutBusy, setLayoutBusy] = useState(false);
  const [layoutError, setLayoutError] = useState<string | null>(null);
  const [layoutResult, setLayoutResult] = useState<{ bytes: Uint8Array; label: string; suffix: string } | null>(null);

  // --- 3. Bereinigen & Anhänge States ---
  const [privacyReport, setPrivacyReport] = useState<PdfPrivacyReport | null>(null);
  const [clearMetadata, setClearMetadata] = useState(true);
  const [removeAttachments, setRemoveAttachments] = useState(false);
  const [flattenForms, setFlattenForms] = useState(false);
  const [sanitizeBusy, setSanitizeBusy] = useState(false);
  const [sanitizeMsg, setSanitizeMsg] = useState<string | null>(null);
  const [sanitizeError, setSanitizeError] = useState<string | null>(null);
  const [sanitizedBytes, setSanitizedBytes] = useState<Uint8Array | null>(null);
  const [attachmentBusy, setAttachmentBusy] = useState(false);

  const handleUploadPdf = async (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      alert('Bitte eine gültige PDF-Datei auswählen.');
      return;
    }
    const buf = await file.arrayBuffer();
    setLocalPdfBytes(buf);
    setLocalFileName(file.name);
    setProtectError(null);
    setProtectSuccess(null);
    setDecryptedResult(null);
    setLayoutResult(null);
    setSanitizedBytes(null);
    setSanitizeMsg(null);
  };

  // Seitenvorschau für Zuschneiden laden
  useEffect(() => {
    if (section !== 'page_layout' || !workingBytes) {
      setPreviewDataUrl(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const doc = await pdfjsLib.getDocument({ data: workingBytes.slice(0) }).promise;
        if (cancelled) return;
        setTotalPages(doc.numPages);
        const safePage = Math.max(1, Math.min(previewPageNum, doc.numPages));
        if (safePage !== previewPageNum) setPreviewPageNum(safePage);
        const page = await doc.getPage(safePage);
        const vp = page.getViewport({ scale: 0.75 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vp.width));
        canvas.height = Math.max(1, Math.round(vp.height));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          if (!cancelled) setPreviewDataUrl(canvas.toDataURL('image/jpeg', 0.85));
        }
      } catch {
        if (!cancelled) setPreviewDataUrl(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [section, workingBytes, previewPageNum]);

  // Datenschutz-Analyse & Anhänge laden
  const refreshPrivacyReport = async (bytes: ArrayBuffer | Uint8Array) => {
    try {
      const report = await inspectPdfPrivacyAndAttachments(bytes);
      setPrivacyReport(report);
    } catch {
      setPrivacyReport(null);
    }
  };

  useEffect(() => {
    if (section !== 'sanitize' || !workingBytes) return;
    void refreshPrivacyReport(workingBytes);
  }, [section, workingBytes]);

  // --- Handlers: Passwortschutz ---
  const handleRunEncrypt = async () => {
    if (!workingBytes) return;
    setProtectBusy(true);
    setProtectError(null);
    setProtectSuccess(null);
    try {
      const encrypted = await encryptPdfWithPassword(workingBytes, {
        userPassword,
        ownerPassword,
        allowPrinting,
        allowCopying,
        allowModifying,
        allowFillingForms,
      });
      downloadPdf(encrypted, `${baseName}_geschuetzt.pdf`);
      setProtectSuccess(`Verschlüsseltes PDF „${baseName}_geschuetzt.pdf“ wurde erstellt und heruntergeladen.`);
    } catch (err: any) {
      setProtectError(err?.message || 'Verschlüsselung fehlgeschlagen.');
    } finally {
      setProtectBusy(false);
    }
  };

  const handleRunDecrypt = async () => {
    if (!workingBytes) return;
    setProtectBusy(true);
    setProtectError(null);
    setProtectSuccess(null);
    setDecryptedResult(null);
    try {
      const plain = await decryptPdfWithPassword(workingBytes, decryptPassword);
      setDecryptedResult(plain);
      setProtectSuccess('Passwortschutz erfolgreich entfernt! Du kannst das PDF jetzt herunterladen oder direkt im Editor öffnen.');
    } catch (err: any) {
      setProtectError(err?.message || 'Entsperren fehlgeschlagen.');
    } finally {
      setProtectBusy(false);
    }
  };

  // --- Handlers: Seiten-Profi ---
  const handleRunCrop = async () => {
    if (!workingBytes) return;
    setLayoutBusy(true);
    setLayoutError(null);
    try {
      const out = await cropPdfPages(
        workingBytes,
        cropMargins,
        cropScope === 'all' ? 'all' : previewPageNum
      );
      setLayoutResult({
        bytes: out,
        label: cropScope === 'all' ? 'Alle Seiten zugeschnitten' : `Seite ${previewPageNum} zugeschnitten`,
        suffix: '_zugeschnitten',
      });
    } catch (err: any) {
      setLayoutError(err?.message || 'Zuschneiden fehlgeschlagen.');
    } finally {
      setLayoutBusy(false);
    }
  };

  const handleRunNormalizeA4 = async () => {
    if (!workingBytes) return;
    setLayoutBusy(true);
    setLayoutError(null);
    try {
      const out = await normalizePdfToA4(workingBytes, a4Orientation, a4MarginMm);
      setLayoutResult({
        bytes: out,
        label: 'Alle Seiten auf DIN A4 vereinheitlicht',
        suffix: '_DIN_A4',
      });
    } catch (err: any) {
      setLayoutError(err?.message || 'Vereinheitlichung fehlgeschlagen.');
    } finally {
      setLayoutBusy(false);
    }
  };

  const handleRunNUp = async () => {
    if (!workingBytes) return;
    setLayoutBusy(true);
    setLayoutError(null);
    try {
      const out = await layoutPdfNUp(workingBytes, nupCount, nupBorders, nupMarginMm);
      setLayoutResult({
        bytes: out,
        label: `${nupCount}-auf-1 Layout erstellt`,
        suffix: `_${nupCount}auf1`,
      });
    } catch (err: any) {
      setLayoutError(err?.message || 'Seiten-Layout fehlgeschlagen.');
    } finally {
      setLayoutBusy(false);
    }
  };

  // --- Handlers: Bereinigen & Anhänge ---
  const handleRunSanitize = async () => {
    if (!workingBytes) return;
    setSanitizeBusy(true);
    setSanitizeError(null);
    setSanitizeMsg(null);
    try {
      const res = await sanitizePdfDocument(workingBytes, {
        clearMetadata,
        removeAttachments,
        flattenForms,
      });
      setSanitizedBytes(res.bytes);
      const parts: string[] = [];
      if (res.removedMetadata) parts.push('Metadaten & XMP gelöscht');
      if (res.removedAttachments > 0) parts.push(`${res.removedAttachments} Anhang/Anhänge entfernt`);
      if (res.flattenedForms > 0) parts.push(`${res.flattenedForms} Formularfeld(er) flachgerechnet`);
      setSanitizeMsg(parts.length > 0 ? `Bereinigung fertig: ${parts.join(' · ')}.` : 'PDF geprüft und neu gespeichert.');
      const nextBuf = toArrayBuffer(res.bytes);
      setLocalPdfBytes(nextBuf);
      await refreshPrivacyReport(nextBuf);
    } catch (err: any) {
      setSanitizeError(err?.message || 'Bereinigung fehlgeschlagen.');
    } finally {
      setSanitizeBusy(false);
    }
  };

  const handleAddAttachmentFile = async (file: File) => {
    if (!workingBytes) return;
    setAttachmentBusy(true);
    setSanitizeError(null);
    try {
      const fileBytes = await file.arrayBuffer();
      const updated = await addPdfAttachment(
        workingBytes,
        file.name,
        fileBytes,
        file.type || 'application/octet-stream'
      );
      const nextBuf = toArrayBuffer(updated);
      setLocalPdfBytes(nextBuf);
      setSanitizedBytes(updated);
      setSanitizeMsg(`Anhang „${file.name}“ wurde ins PDF eingebettet.`);
      await refreshPrivacyReport(nextBuf);
    } catch (err: any) {
      setSanitizeError(err?.message || 'Anhang konnte nicht eingebettet werden.');
    } finally {
      setAttachmentBusy(false);
    }
  };

  const handleRemoveAttachment = async (name: string) => {
    if (!workingBytes) return;
    setAttachmentBusy(true);
    setSanitizeError(null);
    try {
      const updated = await removePdfAttachment(workingBytes, name);
      const nextBuf = toArrayBuffer(updated);
      setLocalPdfBytes(nextBuf);
      setSanitizedBytes(updated);
      setSanitizeMsg(`Anhang „${name}“ wurde entfernt.`);
      await refreshPrivacyReport(nextBuf);
    } catch (err: any) {
      setSanitizeError(err?.message || 'Anhang konnte nicht entfernt werden.');
    } finally {
      setAttachmentBusy(false);
    }
  };

  const sectionHeader = {
    protect: {
      title: 'Passwortschutz & Berechtigungen',
      subtitle: 'PDF lokal verschlüsseln, Drucken/Kopieren sperren oder passwortgeschützte PDFs entsperren',
      icon: Lock,
      badgeCls: 'bg-rose-50 text-rose-700',
    },
    page_layout: {
      title: 'Seiten zuschneiden, A4 & 2-auf-1',
      subtitle: 'Ränder wegschneiden, gemischte Seitengrößen auf DIN A4 bringen oder mehrere Seiten auf ein Blatt legen',
      icon: Crop,
      badgeCls: 'bg-indigo-50 text-indigo-700',
    },
    sanitize: {
      title: '1-Klick-Bereinigen & PDF-Anhänge',
      subtitle: 'Metadaten, XMP-Daten & versteckte Infos entfernen sowie eingebettete Datei-Anhänge verwalten',
      icon: ShieldCheck,
      badgeCls: 'bg-emerald-50 text-emerald-700',
    },
  }[section];

  const HeaderIcon = sectionHeader.icon;

  return (
    <div className="flex flex-col h-full overflow-hidden aurora-app-bg">
      {/* Kompakte Kopfzeile */}
      <div className="bg-white/95 backdrop-blur border-b border-slate-200/80 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${sectionHeader.badgeCls}`}>
            <HeaderIcon size={16} />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 truncate">{sectionHeader.title}</h2>
            <p className="text-[11px] text-slate-500 truncate hidden md:block">{sectionHeader.subtitle}</p>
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
                Alles wird 100 % lokal auf deinem Gerät verarbeitet – nichts verlässt deinen Computer.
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
          ) : section === 'protect' ? (
            /* ============================================================
             * 1. PASSWORTSCHUTZ & BERECHTIGUNGEN
             * ========================================================== */
            <div className="space-y-5">
              <div className="inline-flex bg-white p-1 rounded-2xl border border-slate-200 shadow-xs">
                <button
                  type="button"
                  onClick={() => {
                    setProtectTab('encrypt');
                    setProtectError(null);
                    setProtectSuccess(null);
                  }}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    protectTab === 'encrypt'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Lock size={14} />
                  <span>Passwort setzen &amp; schützen</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProtectTab('decrypt');
                    setProtectError(null);
                    setProtectSuccess(null);
                  }}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    protectTab === 'decrypt'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Unlock size={14} />
                  <span>Passwort entfernen (Entsperren)</span>
                </button>
              </div>

              {protectTab === 'encrypt' ? (
                <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Passwort zum Öffnen
                      </label>
                      <div className="relative">
                        <input
                          type={showPwd ? 'text' : 'password'}
                          value={userPassword}
                          onChange={(e) => setUserPassword(e.target.value)}
                          placeholder="z. B. GeheimesPasswort2026"
                          className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-300 focus:border-rose-500 focus:outline-none text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPwd((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                          title={showPwd ? 'Verbergen' : 'Anzeigen'}
                        >
                          {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Ohne dieses Passwort lässt sich die PDF-Datei nicht öffnen.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Eigentümer-Passwort <span className="font-normal text-slate-400">(optional)</span>
                      </label>
                      <input
                        type={showPwd ? 'text' : 'password'}
                        value={ownerPassword}
                        onChange={(e) => setOwnerPassword(e.target.value)}
                        placeholder="Leer lassen = gleich wie Öffnen-Passwort"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-rose-500 focus:outline-none text-xs"
                      />
                      <p className="text-[11px] text-slate-400 mt-1">
                        Nur nötig, wenn du Drucken/Kopieren sperren willst, ohne Öffnen-Passwort.
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100">
                    <h3 className="text-xs font-bold text-slate-800 mb-3">Berechtigungen festlegen</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {[
                        { label: 'Drucken erlauben', checked: allowPrinting, set: setAllowPrinting },
                        { label: 'Text & Bilder kopieren erlauben', checked: allowCopying, set: setAllowCopying },
                        { label: 'Bearbeiten & Kommentieren erlauben', checked: allowModifying, set: setAllowModifying },
                        { label: 'Formularfelder ausfüllen erlauben', checked: allowFillingForms, set: setAllowFillingForms },
                      ].map((perm) => (
                        <label
                          key={perm.label}
                          className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-slate-50 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={perm.checked}
                            onChange={(e) => perm.set(e.target.checked)}
                            className="w-4 h-4 rounded text-rose-600"
                          />
                          <span className="text-xs font-medium text-slate-800">{perm.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={handleRunEncrypt}
                      disabled={protectBusy || (!userPassword.trim() && !ownerPassword.trim())}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-45 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                    >
                      {protectBusy ? <Loader2 size={15} className="animate-spin" /> : <Lock size={15} />}
                      <span>Geschütztes PDF erstellen &amp; herunterladen</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm space-y-4">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Wenn du das Passwort eines geschützten PDFs kennst, kannst du den Schutz hier dauerhaft entfernen – alle Texte und Vektoren bleiben verlustfrei erhalten.
                  </p>
                  <div className="max-w-md">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Aktuelles PDF-Passwort
                    </label>
                    <div className="flex gap-2">
                      <input
                        type={showPwd ? 'text' : 'password'}
                        value={decryptPassword}
                        onChange={(e) => setDecryptPassword(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && void handleRunDecrypt()}
                        placeholder="Passwort eingeben…"
                        className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-500 focus:outline-none text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleRunDecrypt}
                        disabled={protectBusy || !decryptPassword}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-xs font-bold transition cursor-pointer"
                      >
                        {protectBusy ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />}
                        <span>Entsperren</span>
                      </button>
                    </div>
                  </div>

                  {decryptedResult && (
                    <div className="flex flex-wrap items-center gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => downloadPdf(decryptedResult, `${baseName}_entsperrt.pdf`)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-semibold cursor-pointer"
                      >
                        <Download size={14} />
                        <span>Entsperrtes PDF herunterladen</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSyncToEditor(toArrayBuffer(decryptedResult), `${baseName}_entsperrt.pdf`)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Edit3 size={14} />
                        <span>Im PDF-Editor öffnen</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {protectError && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{protectError}</span>
                </div>
              )}
              {protectSuccess && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
                  <CheckCircle2 size={15} className="shrink-0" />
                  <span>{protectSuccess}</span>
                </div>
              )}
            </div>
          ) : section === 'page_layout' ? (
            /* ============================================================
             * 2. SEITEN-PROFI: ZUSCHNEIDEN, DIN A4 & N-UP (2-auf-1 / 4-auf-1)
             * ========================================================== */
            <div className="space-y-5">
              <div className="inline-flex flex-wrap bg-white p-1 rounded-2xl border border-slate-200 shadow-xs gap-1">
                {[
                  { id: 'crop' as const, label: 'Seiten zuschneiden (Crop)', icon: Crop },
                  { id: 'a4' as const, label: 'Auf DIN A4 vereinheitlichen', icon: Maximize2 },
                  { id: 'nup' as const, label: '2-auf-1 / 4-auf-1 (N-up)', icon: Grid2X2 },
                ].map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setLayoutTab(tab.id);
                        setLayoutError(null);
                        setLayoutResult(null);
                      }}
                      className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                        layoutTab === tab.id
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon size={14} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {layoutTab === 'crop' && (
                <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Live-Vorschau mit Zuschnitt-Rahmen */}
                  <div className="flex flex-col items-center gap-3">
                    <div className="relative bg-slate-100 rounded-2xl p-4 border border-slate-200 w-full flex items-center justify-center min-h-[300px]">
                      {previewDataUrl ? (
                        <div className="relative inline-block shadow-lg overflow-hidden bg-white">
                          <img
                            src={previewDataUrl}
                            alt={`Vorschau Seite ${previewPageNum}`}
                            className="max-h-[360px] w-auto block select-none"
                          />
                          {/* Abgedunkelte Beschnitt-Zonen */}
                          <div
                            className="absolute inset-x-0 top-0 bg-slate-900/45 pointer-events-none"
                            style={{ height: `${cropMargins.top}%` }}
                          />
                          <div
                            className="absolute inset-x-0 bottom-0 bg-slate-900/45 pointer-events-none"
                            style={{ height: `${cropMargins.bottom}%` }}
                          />
                          <div
                            className="absolute left-0 bg-slate-900/45 pointer-events-none"
                            style={{
                              top: `${cropMargins.top}%`,
                              bottom: `${cropMargins.bottom}%`,
                              width: `${cropMargins.left}%`,
                            }}
                          />
                          <div
                            className="absolute right-0 bg-slate-900/45 pointer-events-none"
                            style={{
                              top: `${cropMargins.top}%`,
                              bottom: `${cropMargins.bottom}%`,
                              width: `${cropMargins.right}%`,
                            }}
                          />
                          {/* Blauer Zuschnitt-Rahmen */}
                          <div
                            className="absolute border-2 border-sky-500 pointer-events-none"
                            style={{
                              top: `${cropMargins.top}%`,
                              right: `${cropMargins.right}%`,
                              bottom: `${cropMargins.bottom}%`,
                              left: `${cropMargins.left}%`,
                            }}
                          />
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Vorschau wird geladen…</span>
                      )}
                    </div>

                    {totalPages > 1 && (
                      <div className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          disabled={previewPageNum <= 1}
                          onClick={() => setPreviewPageNum((p) => Math.max(1, p - 1))}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                        >
                          ←
                        </button>
                        <span className="font-semibold text-slate-700">
                          Vorschau Seite {previewPageNum} von {totalPages}
                        </span>
                        <button
                          type="button"
                          disabled={previewPageNum >= totalPages}
                          onClick={() => setPreviewPageNum((p) => Math.min(totalPages, p + 1))}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                        >
                          →
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Zuschnitt-Steuerung */}
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setCropMargins({ top: 5, right: 5, bottom: 5, left: 5 })}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-[11px] font-semibold transition cursor-pointer"
                      >
                        Schmaler Rand (5 %)
                      </button>
                      <button
                        type="button"
                        onClick={() => setCropMargins({ top: 10, right: 10, bottom: 10, left: 10 })}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-[11px] font-semibold transition cursor-pointer"
                      >
                        Breiter Rand (10 %)
                      </button>
                      <button
                        type="button"
                        onClick={() => setCropMargins({ top: 10, right: 0, bottom: 10, left: 0 })}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-[11px] font-semibold transition cursor-pointer"
                      >
                        Kopf-/Fußzeile weg
                      </button>
                      <button
                        type="button"
                        onClick={() => setCropMargins({ top: 0, right: 0, bottom: 0, left: 0 })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-[11px] font-semibold transition cursor-pointer"
                      >
                        <RotateCcw size={11} />
                        <span>Zurücksetzen</span>
                      </button>
                    </div>

                    <div className="space-y-3">
                      {(
                        [
                          { key: 'top', label: 'Oben abschneiden' },
                          { key: 'bottom', label: 'Unten abschneiden' },
                          { key: 'left', label: 'Links abschneiden' },
                          { key: 'right', label: 'Rechts abschneiden' },
                        ] as const
                      ).map((side) => (
                        <div key={side.key}>
                          <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                            <span>{side.label}</span>
                            <span className="font-mono text-indigo-700">{cropMargins[side.key]} %</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={40}
                            step={1}
                            value={cropMargins[side.key]}
                            onChange={(e) =>
                              setCropMargins((prev) => ({ ...prev, [side.key]: Number(e.target.value) }))
                            }
                            className="w-full accent-indigo-600"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center gap-3 pt-1">
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="radio"
                          name="cropScope"
                          checked={cropScope === 'all'}
                          onChange={() => setCropScope('all')}
                        />
                        <span>Alle Seiten ({totalPages || 1})</span>
                      </label>
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="radio"
                          name="cropScope"
                          checked={cropScope === 'single'}
                          onChange={() => setCropScope('single')}
                        />
                        <span>Nur Seite {previewPageNum}</span>
                      </label>
                    </div>

                    <button
                      type="button"
                      onClick={handleRunCrop}
                      disabled={layoutBusy}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                    >
                      {layoutBusy ? <Loader2 size={15} className="animate-spin" /> : <Crop size={15} />}
                      <span>Zuschnitt anwenden</span>
                    </button>
                  </div>
                </div>
              )}

              {layoutTab === 'a4' && (
                <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm space-y-5">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Ideal für Dokumente mit gemischten Seitengrößen (z. B. Handy-Scans, US-Letter, Kassenbons &amp; A4). Jede Seite wird proportional und verlustfrei auf einheitliches <strong>DIN A4</strong> skaliert.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {(
                      [
                        { id: 'auto', title: 'Automatisch', desc: 'Hochformat bleibt Hochformat, Querformat bleibt Querformat' },
                        { id: 'portrait', title: 'Alles A4 Hochformat', desc: 'Alle Seiten einheitlich im Hochformat (210 × 297 mm)' },
                        { id: 'landscape', title: 'Alles A4 Querformat', desc: 'Alle Seiten einheitlich im Querformat (297 × 210 mm)' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setA4Orientation(opt.id)}
                        className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer ${
                          a4Orientation === opt.id
                            ? 'border-indigo-600 bg-indigo-50/70'
                            : 'border-slate-200 hover:border-indigo-300'
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-900">{opt.title}</div>
                        <p className="text-[11px] text-slate-500 mt-1">{opt.desc}</p>
                      </button>
                    ))}
                  </div>

                  <div className="max-w-xs">
                    <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                      <span>Zusätzlicher Seitenrand</span>
                      <span className="font-mono text-indigo-700">{a4MarginMm} mm</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={20}
                      step={2}
                      value={a4MarginMm}
                      onChange={(e) => setA4MarginMm(Number(e.target.value))}
                      className="w-full accent-indigo-600"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleRunNormalizeA4}
                    disabled={layoutBusy}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                  >
                    {layoutBusy ? <Loader2 size={15} className="animate-spin" /> : <Maximize2 size={15} />}
                    <span>Auf DIN A4 vereinheitlichen</span>
                  </button>
                </div>
              )}

              {layoutTab === 'nup' && (
                <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm space-y-5">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Spare Papier und erstelle kompakte Handouts oder Beleg-Übersichten, indem du <strong>2 oder 4 Seiten</strong> gestochen scharf auf ein DIN-A4-Blatt legst.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <button
                      type="button"
                      onClick={() => setNupCount(2)}
                      className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer flex items-center gap-3.5 ${
                        nupCount === 2 ? 'border-indigo-600 bg-indigo-50/70' : 'border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      <div className="w-14 h-10 rounded-lg border-2 border-indigo-400 bg-white grid grid-cols-2 gap-1 p-1 shrink-0">
                        <div className="bg-indigo-100 rounded-xs" />
                        <div className="bg-indigo-100 rounded-xs" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900">2 Seiten pro Blatt</div>
                        <p className="text-[11px] text-slate-500 mt-0.5">DIN A4 Querformat, nebeneinander</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setNupCount(4)}
                      className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer flex items-center gap-3.5 ${
                        nupCount === 4 ? 'border-indigo-600 bg-indigo-50/70' : 'border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      <div className="w-10 h-14 rounded-lg border-2 border-indigo-400 bg-white grid grid-cols-2 grid-rows-2 gap-1 p-1 shrink-0">
                        <div className="bg-indigo-100 rounded-xs" />
                        <div className="bg-indigo-100 rounded-xs" />
                        <div className="bg-indigo-100 rounded-xs" />
                        <div className="bg-indigo-100 rounded-xs" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900">4 Seiten pro Blatt</div>
                        <p className="text-[11px] text-slate-500 mt-0.5">DIN A4 Hochformat, 2×2 Raster</p>
                      </div>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-6">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={nupBorders}
                        onChange={(e) => setNupBorders(e.target.checked)}
                        className="w-4 h-4 rounded text-indigo-600"
                      />
                      <span>Feinen Rahmen um jede Seite zeichnen</span>
                    </label>

                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-700">Rand:</span>
                      <input
                        type="range"
                        min={4}
                        max={20}
                        step={2}
                        value={nupMarginMm}
                        onChange={(e) => setNupMarginMm(Number(e.target.value))}
                        className="w-28 accent-indigo-600"
                      />
                      <span className="font-mono text-indigo-700 w-10">{nupMarginMm} mm</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleRunNUp}
                    disabled={layoutBusy}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                  >
                    {layoutBusy ? <Loader2 size={15} className="animate-spin" /> : <LayoutGrid size={15} />}
                    <span>{nupCount}-auf-1 PDF erstellen</span>
                  </button>
                </div>
              )}

              {layoutError && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
                  <AlertCircle size={15} />
                  <span>{layoutError}</span>
                </div>
              )}

              {layoutResult && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                    <CheckCircle2 size={16} className="text-emerald-600" />
                    <span>{layoutResult.label} ({formatBytes(layoutResult.bytes.byteLength)})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => downloadPdf(layoutResult.bytes, `${baseName}${layoutResult.suffix}.pdf`)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-semibold cursor-pointer"
                    >
                      <Download size={14} />
                      <span>Herunterladen</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSyncToEditor(toArrayBuffer(layoutResult.bytes), `${baseName}${layoutResult.suffix}.pdf`)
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
          ) : (
            /* ============================================================
             * 3. 1-KLICK-BEREINIGEN (SANITIZE) & PDF-ANHÄNGE
             * ========================================================== */
            <div className="space-y-5">
              {/* Datenschutz-Scan & 1-Klick-Bereinigen */}
              <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Datenschutz-Prüfung &amp; 1-Klick-Bereinigen</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Entfernt vor dem Versand versteckte Autor-, Programm-, XMP- und Formulardaten.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                    <Sparkles size={12} />
                    <span>DSGVO-Check</span>
                  </span>
                </div>

                {/* Live-Statuskarten */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                    <div className="text-[11px] font-semibold text-slate-500">Metadaten &amp; XMP</div>
                    <div className="text-base font-bold text-slate-900 mt-0.5">
                      {privacyReport
                        ? `${privacyReport.filledMetadataCount} Felder${privacyReport.hasXmpMetadata ? ' + XMP' : ''}`
                        : '–'}
                    </div>
                    {privacyReport?.metadata.author && (
                      <div className="text-[10px] text-slate-500 truncate mt-0.5">
                        Autor: {privacyReport.metadata.author}
                      </div>
                    )}
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                    <div className="text-[11px] font-semibold text-slate-500">Eingebettete Anhänge</div>
                    <div className="text-base font-bold text-slate-900 mt-0.5">
                      {privacyReport ? `${privacyReport.attachments.length} Datei(en)` : '–'}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                    <div className="text-[11px] font-semibold text-slate-500">Formularfelder</div>
                    <div className="text-base font-bold text-slate-900 mt-0.5">
                      {privacyReport ? `${privacyReport.formFieldCount} Feld(er)` : '–'}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={clearMetadata}
                      onChange={(e) => setClearMetadata(e.target.checked)}
                      className="w-4 h-4 rounded text-emerald-600"
                    />
                    <span className="text-xs font-medium text-slate-800">
                      Alle Metadaten (Autor, Titel, Programm, Stichwörter) &amp; XMP-Daten löschen
                    </span>
                  </label>

                  <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={removeAttachments}
                      onChange={(e) => setRemoveAttachments(e.target.checked)}
                      className="w-4 h-4 rounded text-emerald-600"
                    />
                    <span className="text-xs font-medium text-slate-800">
                      Alle eingebetteten Datei-Anhänge entfernen
                    </span>
                  </label>

                  <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={flattenForms}
                      onChange={(e) => setFlattenForms(e.target.checked)}
                      className="w-4 h-4 rounded text-emerald-600"
                    />
                    <span className="text-xs font-medium text-slate-800">
                      Interaktive Formularfelder dauerhaft flachrechnen (nicht mehr änderbar)
                    </span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleRunSanitize}
                    disabled={sanitizeBusy || (!clearMetadata && !removeAttachments && !flattenForms)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                  >
                    {sanitizeBusy ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />}
                    <span>Jetzt bereinigen</span>
                  </button>

                  {sanitizedBytes && (
                    <>
                      <button
                        type="button"
                        onClick={() => downloadPdf(sanitizedBytes, `${baseName}_bereinigt.pdf`)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-semibold cursor-pointer"
                      >
                        <Download size={14} />
                        <span>Herunterladen</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSyncToEditor(toArrayBuffer(sanitizedBytes), `${baseName}_bereinigt.pdf`)
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Edit3 size={14} />
                        <span>Ins Dokument übernehmen</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* PDF-Anhänge verwalten */}
              <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Paperclip size={16} className="text-sky-600" />
                    <h3 className="text-sm font-bold text-slate-900">
                      Eingebettete PDF-Anhänge ({privacyReport?.attachments.length || 0})
                    </h3>
                  </div>

                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer transition shadow-xs">
                    {attachmentBusy ? <Loader2 size={14} className="animate-spin" /> : <FilePlus2 size={14} />}
                    <span>Datei an PDF anhängen</span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.[0]) void handleAddAttachmentFile(e.target.files[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {!privacyReport || privacyReport.attachments.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                    Dieses PDF enthält aktuell keine eingebetteten Datei-Anhänge.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                    {privacyReport.attachments.map((att) => (
                      <div
                        key={att.name}
                        className="px-4 py-3 flex items-center justify-between gap-3 bg-white hover:bg-slate-50/70 transition"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">{att.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {formatBytes(att.size)}
                            {att.description ? ` · ${att.description}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => downloadAttachment(att)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-sky-50 hover:text-sky-700 text-slate-700 text-xs font-semibold transition cursor-pointer"
                          >
                            <Download size={13} />
                            <span>Speichern</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRemoveAttachment(att.name)}
                            disabled={attachmentBusy}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            title="Anhang aus PDF entfernen"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {sanitizeError && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
                  <AlertCircle size={15} />
                  <span>{sanitizeError}</span>
                </div>
              )}
              {sanitizeMsg && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
                  <CheckCircle2 size={15} />
                  <span>{sanitizeMsg}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
