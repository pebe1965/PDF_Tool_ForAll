import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, FileDown, KeyRound, LoaderCircle } from 'lucide-react';
import { APP_MARKETPLACE_URL } from '../config';
import { anmelden, startPruefung } from '../lib/lizenz';

const App = React.lazy(() => import('../App'));

const Laden = () => (
  <div className="min-h-screen flex items-center justify-center bg-[#F5F5F7] text-slate-500" role="status">
    <LoaderCircle className="animate-spin" size={22} /><span className="sr-only">Toolbox wird geladen</span>
  </div>
);

/** Vor dem Programm: ohne gültige Lizenz nur die Freischaltseite. */
export function LizenzTor() {
  const [frei, setFrei] = useState<boolean | null>(null);
  const [code, setCode] = useState('');
  const [meldung, setMeldung] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const [rettung, setRettung] = useState('');
  const datei = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let aktiv = true;
    startPruefung().then((e) => {
      if (!aktiv) return;
      setFrei(e.ok);
      if (!e.ok) setMeldung(e.nachricht);
    }).catch(() => { if (aktiv) { setFrei(false); setMeldung('Die Lizenz konnte nicht geprüft werden.'); } });
    return () => { aktiv = false; };
  }, []);

  const freischalten = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setLaeuft(true);
    setMeldung('');
    try {
      const e = await anmelden(code);
      if (e.ok) setFrei(true);
      else setMeldung(e.nachricht);
    } finally { setLaeuft(false); }
  };

  const erneut = async () => {
    setLaeuft(true);
    const e = await startPruefung();
    setLaeuft(false);
    if (e.ok) setFrei(true); else setMeldung(e.nachricht);
  };

  // Eigene Arbeit bleibt erreichbar, auch wenn das Abo zu Ende ist.
  const retten = async (f: File | undefined) => {
    if (!f) return;
    setRettung('Wird gesichert …');
    try {
      const [{ importProjectFile }, { applyAnnotationsToPdf, downloadPdf }] = await Promise.all([import('../lib/projectStorage'), import('../lib/pdfEngine')]);
      const p = await importProjectFile(f);
      await downloadPdf(await applyAnnotationsToPdf(p.pdfBytes, p.annotations, p.pageBackgrounds), `${p.documentTitle}.pdf`);
      setRettung('Als PDF gesichert.');
    } catch (err) {
      setRettung(err instanceof Error ? err.message : 'Das Projekt konnte nicht gesichert werden.');
    }
    if (datei.current) datei.current.value = '';
  };

  if (frei === null) return <Laden />;
  if (frei) return <React.Suspense fallback={<Laden />}><App /></React.Suspense>;

  return (
    <main className="min-h-screen bg-[#F5F5F7] text-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-5">
        <div>
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-sky-500 via-indigo-500 to-violet-500 text-white flex items-center justify-center mb-4"><KeyRound size={22} /></div>
          <h1 className="text-xl font-bold">Toolbox freischalten</h1>
          <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
            Die Toolbox gehört zu NotionaryAtlas: ab dem Basic-Tarif ohne Aufpreis, in der 14-tägigen Testphase kostenlos.
          </p>
        </div>

        <ol className="text-sm text-slate-700 space-y-1.5 list-decimal pl-5">
          <li>Im Marketplace von NotionaryAtlas die Toolbox öffnen.</li>
          <li>„Zugangscode erstellen“ wählen und den Code kopieren.</li>
          <li>Den Code hier einfügen.</li>
        </ol>
        <a href={APP_MARKETPLACE_URL} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 min-h-11 rounded-xl border border-slate-300 text-sm font-semibold hover:bg-slate-50">
          Marketplace öffnen <ExternalLink size={15} />
        </a>

        <form onSubmit={freischalten} className="space-y-2">
          <label htmlFor="lizenz-code" className="block text-sm font-semibold">Zugangscode</label>
          <input id="lizenz-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="na_…" autoComplete="off" autoCapitalize="off" spellCheck={false}
            className="w-full min-h-11 rounded-xl border border-slate-300 px-3 text-base font-mono focus:outline-none focus:ring-2 focus:ring-sky-500" />
          <div aria-live="polite">{meldung && <p className="text-sm text-red-700 py-1">{meldung}</p>}</div>
          <button type="submit" disabled={laeuft || !code.trim()} className="w-full min-h-11 rounded-xl bg-[#0071E3] text-white text-sm font-semibold disabled:opacity-50">
            {laeuft ? 'Wird geprüft …' : 'Freischalten'}
          </button>
          {meldung && <button type="button" onClick={erneut} disabled={laeuft} className="w-full min-h-11 text-sm text-slate-600">Bisherigen Code erneut prüfen</button>}
        </form>

        <div className="border-t border-slate-200 pt-3">
          <input ref={datei} type="file" accept=".pdftool" className="hidden" onChange={(e) => void retten(e.target.files?.[0])} />
          <button type="button" onClick={() => datei.current?.click()} className="flex items-center gap-2 min-h-11 text-sm text-slate-600 hover:text-slate-900">
            <FileDown size={15} /> Eigenes Projekt (.pdftool) als PDF sichern
          </button>
          <p aria-live="polite" className="text-sm text-slate-600">{rettung}</p>
        </div>
      </div>
    </main>
  );
}
