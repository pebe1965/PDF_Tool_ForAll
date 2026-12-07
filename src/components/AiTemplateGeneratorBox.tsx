import React, { useState } from 'react';
import {
  Sparkles,
  Wand2,
  Loader2,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { hasKiZugang } from '../config';
import {
  AI_TEMPLATE_EXAMPLES,
  generateAiTemplate,
  refineAiTemplate,
  type AiTemplateBlueprint,
} from '../lib/aiTemplateGenerator';

interface AiTemplateGeneratorBoxProps {
  isCurrentPageLandscape: boolean;
  hasEditableContentOnPage: boolean;
  onCreateNewDocFromBlueprint: (blueprint: AiTemplateBlueprint) => Promise<void>;
  onApplyBlueprintToCurrentPage: (blueprint: AiTemplateBlueprint) => void;
  getCurrentPageBlueprint: () => AiTemplateBlueprint;
}

const REFINE_QUICK_CHIPS = [
  { label: 'Wärmere Farben', text: 'Ändere die Farbpalette in warme, harmonische Natur- und Terrakotta-Töne mit gutem Kontrast.' },
  { label: 'Schrift größer', text: 'Vergrößere die Überschriften und Texte etwas für noch bessere Lesbarkeit, ohne dass sich etwas überlappt.' },
  { label: 'Notiz-Tabelle unten', text: 'Füge unten auf der Seite eine saubere, bearbeitbare Notiz-Tabelle hinzu und rücke die Elemente darüber etwas kompakter zusammen.' },
  { label: 'Luftiger gestalten', text: 'Gib dem Layout mehr Weißraum, klarere Abstände und einen eleganteren, moderneren Look.' },
];

export const AiTemplateGeneratorBox: React.FC<AiTemplateGeneratorBoxProps> = ({
  isCurrentPageLandscape,
  hasEditableContentOnPage,
  onCreateNewDocFromBlueprint,
  onApplyBlueprintToCurrentPage,
  getCurrentPageBlueprint,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [mode, setMode] = useState<'create' | 'refine'>('create');
  const [prompt, setPrompt] = useState('');
  const [refinePrompt, setRefinePrompt] = useState('');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(
    isCurrentPageLandscape ? 'landscape' : 'portrait'
  );
  const [target, setTarget] = useState<'new-doc' | 'current-page'>('new-doc');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<string | null>(null);

  const kiConfigured = hasKiZugang();

  const handleGenerate = async () => {
    const trimmed = prompt.trim();
    if (!trimmed || isLoading) return;
    setError(null);
    setIsLoading(true);
    try {
      const blueprint = await generateAiTemplate({ prompt: trimmed, orientation });
      if (target === 'new-doc') {
        await onCreateNewDocFromBlueprint(blueprint);
      } else {
        onApplyBlueprintToCurrentPage(blueprint);
      }
      const counts = [
        blueprint.shapes.length ? `${blueprint.shapes.length} Formen` : null,
        blueprint.tables.length ? `${blueprint.tables.length} Tabellen` : null,
        blueprint.texts.length ? `${blueprint.texts.length} Texte` : null,
        blueprint.pageDesign.motifs.length ? `${blueprint.pageDesign.motifs.length} Motive` : null,
      ]
        .filter(Boolean)
        .join(', ');
      setLastSummary(`${blueprint.summary}${counts ? ` (${counts})` : ''}`);
      setMode('refine');
    } catch (err: any) {
      setError(err?.message || 'Die KI-Vorlage konnte nicht erstellt werden.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRefine = async (overrideInstruction?: string) => {
    const instruction = (overrideInstruction ?? refinePrompt).trim();
    if (!instruction || isLoading) return;
    setError(null);
    setIsLoading(true);
    try {
      const currentBlueprint = getCurrentPageBlueprint();
      const refined = await refineAiTemplate({ currentBlueprint, instruction });
      onApplyBlueprintToCurrentPage(refined);
      setLastSummary(refined.summary);
      if (!overrideInstruction) setRefinePrompt('');
    } catch (err: any) {
      setError(err?.message || 'Das Nachbessern ist fehlgeschlagen.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-indigo-200/90 bg-gradient-to-br from-indigo-50/80 via-white to-violet-50/70 shadow-xs overflow-hidden text-xs">
      {/* Header */}
      <button
        type="button"
        onClick={() => setIsExpanded((v) => !v)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-indigo-50/60 transition cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Sparkles size={14} />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-indigo-950 leading-tight">KI-Vorlagen-Generator</div>
            <div className="text-[10px] text-indigo-700/80 truncate">
              Erstellt &amp; verfeinert echte, bearbeitbare Layouts
            </div>
          </div>
        </div>
        {isExpanded ? (
          <ChevronUp size={15} className="text-indigo-500 shrink-0" />
        ) : (
          <ChevronDown size={15} className="text-indigo-500 shrink-0" />
        )}
      </button>

      {isExpanded && (
        <div className="px-3 pb-3 pt-1 space-y-2.5 border-t border-indigo-100/80">
          {!kiConfigured ? (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-relaxed">
              Für den KI-Vorlagen-Generator trage bitte deinen NotionaryAtlas-Zugangscode (
              <code className="font-mono">na_…</code>) oben rechts unter{' '}
              <strong>Einstellungen → KI</strong> ein.
            </div>
          ) : (
            <>
              {/* Mode Switch: Neu erstellen vs. Nachbessern */}
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-indigo-100/70">
                <button
                  type="button"
                  onClick={() => setMode('create')}
                  className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                    mode === 'create'
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-indigo-900/70 hover:text-indigo-950'
                  }`}
                >
                  <Sparkles size={12} />
                  <span>Neu erstellen</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('refine')}
                  className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                    mode === 'refine'
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-indigo-900/70 hover:text-indigo-950'
                  }`}
                >
                  <Wand2 size={12} />
                  <span>Nachbessern</span>
                </button>
              </div>

              {mode === 'create' ? (
                <div className="space-y-2">
                  <textarea
                    rows={3}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                        handleGenerate();
                      }
                    }}
                    placeholder="Beschreibe deine Vorlage, z. B. „Getränkekarte in Kaffeebraun mit 2 Spalten“ oder „Wochenplaner quer in Salbei“…"
                    className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-[11px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none"
                  />

                  {/* Example Chips */}
                  <div className="flex flex-wrap gap-1">
                    {AI_TEMPLATE_EXAMPLES.map((ex) => (
                      <button
                        key={ex.label}
                        type="button"
                        onClick={() => {
                          setPrompt(ex.prompt);
                          setOrientation(ex.orientation);
                        }}
                        className="px-2 py-0.5 rounded-full bg-white border border-indigo-200/80 text-[10px] font-medium text-indigo-700 hover:bg-indigo-50 hover:border-indigo-300 transition cursor-pointer"
                      >
                        {ex.label}
                      </button>
                    ))}
                  </div>

                  {/* Orientation + Target */}
                  <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                    <div className="flex rounded-lg border border-slate-200 bg-white overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setOrientation('portrait')}
                        className={`flex-1 py-1 font-semibold transition cursor-pointer ${
                          orientation === 'portrait'
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        Hoch
                      </button>
                      <button
                        type="button"
                        onClick={() => setOrientation('landscape')}
                        className={`flex-1 py-1 font-semibold transition cursor-pointer ${
                          orientation === 'landscape'
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        Quer
                      </button>
                    </div>

                    <div className="flex rounded-lg border border-slate-200 bg-white overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setTarget('new-doc')}
                        className={`flex-1 py-1 font-semibold transition cursor-pointer ${
                          target === 'new-doc'
                            ? 'bg-slate-800 text-white'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                        title="Legt ein neues A4-Dokument mit der KI-Vorlage an"
                      >
                        Neu
                      </button>
                      <button
                        type="button"
                        onClick={() => setTarget('current-page')}
                        className={`flex-1 py-1 font-semibold transition cursor-pointer ${
                          target === 'current-page'
                            ? 'bg-slate-800 text-white'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                        title="Gestaltet direkt die aktuell geöffnete Seite"
                      >
                        Seite
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isLoading || !prompt.trim()}
                    onClick={handleGenerate}
                    className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 disabled:opacity-50 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        <span>KI gestaltet Vorlage…</span>
                      </>
                    ) : (
                      <>
                        <Sparkles size={14} />
                        <span>Vorlage mit KI erstellen</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {!hasEditableContentOnPage && !lastSummary && (
                    <div className="text-[10px] text-slate-500 bg-white/80 border border-slate-200 rounded-lg px-2 py-1.5">
                      Tipp: Du kannst hier jede KI-Vorlage oder bestehende Seite gezielt per Wunsch umgestalten.
                    </div>
                  )}

                  <textarea
                    rows={2}
                    value={refinePrompt}
                    onChange={(e) => setRefinePrompt(e.target.value)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                        handleRefine();
                      }
                    }}
                    placeholder="Was soll angepasst werden? z. B. „wärmere Farben“, „unten noch eine Notiz-Tabelle“, „Titel in Gold“…"
                    className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-[11px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none"
                  />

                  {/* Quick Refine Chips */}
                  <div className="flex flex-wrap gap-1">
                    {REFINE_QUICK_CHIPS.map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        disabled={isLoading}
                        onClick={() => handleRefine(chip.text)}
                        className="px-2 py-0.5 rounded-full bg-white border border-violet-200 text-[10px] font-medium text-violet-700 hover:bg-violet-50 hover:border-violet-300 disabled:opacity-50 transition cursor-pointer"
                      >
                        + {chip.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={isLoading || !refinePrompt.trim()}
                    onClick={() => handleRefine()}
                    className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-700 hover:to-fuchsia-700 disabled:opacity-50 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        <span>KI bessert nach…</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw size={13} />
                        <span>Aktuelle Seite nachbessern</span>
                      </>
                    )}
                  </button>

                  <p className="text-[10px] text-slate-500 leading-snug">
                    Manuelle Änderungen bleiben erhalten. Mit <strong>Rückgängig</strong> kannst du jederzeit zum vorigen Stand zurück.
                  </p>
                </div>
              )}

              {/* Success Feedback */}
              {lastSummary && !error && (
                <div className="flex items-start gap-1.5 p-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] leading-snug">
                  <CheckCircle2 size={13} className="text-emerald-600 shrink-0 mt-0.5" />
                  <span>{lastSummary}</span>
                </div>
              )}

              {/* Error Feedback */}
              {error && (
                <div className="flex items-start gap-1.5 p-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[10px] leading-snug">
                  <AlertCircle size={13} className="text-rose-600 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
