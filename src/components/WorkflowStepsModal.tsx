import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ListOrdered,
  Moon,
  Plus,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import {
  WorkflowStepItem,
  WorkflowStepsAnnotation,
  WorkflowStepsStyle,
} from '../types/pdf';

const ACCENT_PRESETS = [
  { label: 'Blau', hex: '#0071E3' },
  { label: 'Amber', hex: '#F59E0B' },
  { label: 'Smaragd', hex: '#10B981' },
  { label: 'Violett', hex: '#7C3AED' },
  { label: 'Rose', hex: '#E11D48' },
  { label: 'Schiefer', hex: '#334155' },
];

interface WorkflowStepsModalProps {
  isOpen: boolean;
  annotation: WorkflowStepsAnnotation | null;
  onClose: () => void;
  onSave: (updated: WorkflowStepsAnnotation) => void;
}

export const WorkflowStepsModal: React.FC<WorkflowStepsModalProps> = ({
  isOpen,
  annotation,
  onClose,
  onSave,
}) => {
  const [heading, setHeading] = useState('');
  const [subheading, setSubheading] = useState('');
  const [steps, setSteps] = useState<WorkflowStepItem[]>([]);
  const [style, setStyle] = useState<WorkflowStepsStyle>('timeline');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [accentColor, setAccentColor] = useState('#0071E3');

  useEffect(() => {
    if (!isOpen || !annotation) return;
    setHeading(annotation.heading || '');
    setSubheading(annotation.subheading || '');
    setSteps(annotation.steps.map((s) => ({ ...s })));
    setStyle(annotation.style || 'timeline');
    setTheme(annotation.theme || 'light');
    setAccentColor(annotation.accentColor || '#0071E3');
  }, [isOpen, annotation]);

  if (!isOpen || !annotation) return null;

  const updateStep = (id: string, patch: Partial<WorkflowStepItem>) => {
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const addStep = () => {
    setSteps((prev) => [
      ...prev,
      {
        id: `step_${Date.now()}_${prev.length}`,
        title: `Schritt ${prev.length + 1}`,
        description: '',
        tip: '',
        badge: '',
      },
    ]);
  };

  const moveStep = (idx: number, dir: -1 | 1) => {
    const next = idx + dir;
    if (next < 0 || next >= steps.length) return;
    setSteps((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(next, 0, item);
      return copy;
    });
  };

  const removeStep = (id: string) => {
    if (steps.length <= 1) return;
    setSteps((prev) => prev.filter((s) => s.id !== id));
  };

  const handleConfirm = () => {
    onSave({
      ...annotation,
      heading: heading.trim(),
      subheading: subheading.trim(),
      steps: steps.map((s, idx) => ({
        ...s,
        title: s.title.trim() || `Schritt ${idx + 1}`,
        description: s.description.trim(),
        tip: s.tip?.trim() || undefined,
        badge: s.badge?.trim() || undefined,
      })),
      style,
      theme,
      accentColor,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-4"
      onMouseDown={onClose}
    >
      <div
        className="bg-white rounded-3xl shadow-2xl max-w-3xl w-full overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/90 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center">
              <ListOrdered size={19} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Schritt-für-Schritt-Anleitung bearbeiten
              </h2>
              <p className="text-xs text-slate-500">
                Wächst automatisch mit – auf der Seite jederzeit proportional am Eck-Griff skalierbar
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-200 text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* Design-Einstellungen kompakt */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500 mr-1">Stil:</span>
              {(
                [
                  { id: 'timeline', label: 'Timeline' },
                  { id: 'cards', label: 'Karten' },
                  { id: 'compact', label: 'Kompakt' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStyle(st.id)}
                  className={`px-3 py-1 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    style === st.id
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1">
                {ACCENT_PRESETS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setAccentColor(c.hex)}
                    style={{ backgroundColor: c.hex }}
                    title={c.label}
                    className={`w-5 h-5 rounded-full border border-black/15 transition cursor-pointer ${
                      accentColor === c.hex ? 'ring-2 ring-slate-900 ring-offset-1 scale-110' : ''
                    }`}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                title="Zwischen hellem und dunklem Design umschalten"
              >
                {theme === 'dark' ? <Moon size={13} className="text-amber-500" /> : <Sun size={13} className="text-sky-600" />}
                <span>{theme === 'dark' ? 'Dunkel' : 'Hell'}</span>
              </button>
            </div>
          </div>

          {/* Kopfzeile der Anleitung */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Überschrift <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                type="text"
                value={heading}
                onChange={(e) => setHeading(e.target.value)}
                placeholder="z. B. So richtest du den Workflow ein"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Untertitel <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                type="text"
                value={subheading}
                onChange={(e) => setSubheading(e.target.value)}
                placeholder="z. B. In wenigen Minuten startklar – Schritt für Schritt"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Schritte-Liste */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Schritte ({steps.length})
              </span>
              <button
                type="button"
                onClick={addStep}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
              >
                <Plus size={14} />
                <span>Schritt hinzufügen</span>
              </button>
            </div>

            {steps.map((step, idx) => (
              <div
                key={step.id}
                className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span
                      style={{ backgroundColor: accentColor }}
                      className="w-6 h-6 rounded-lg text-white text-[11px] font-bold flex items-center justify-center shrink-0"
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <input
                      type="text"
                      value={step.title}
                      onChange={(e) => updateStep(step.id, { title: e.target.value })}
                      placeholder="Schritt-Titel…"
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={step.badge || ''}
                      onChange={(e) => updateStep(step.id, { badge: e.target.value })}
                      placeholder="Badge (z. B. 2 Min.)"
                      className="w-32 hidden sm:block px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-700 focus:border-sky-500 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveStep(idx, -1)}
                      disabled={idx === 0}
                      className="p-1.5 rounded-lg hover:bg-white text-slate-500 disabled:opacity-25 cursor-pointer"
                      title="Nach oben"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveStep(idx, 1)}
                      disabled={idx === steps.length - 1}
                      className="p-1.5 rounded-lg hover:bg-white text-slate-500 disabled:opacity-25 cursor-pointer"
                      title="Nach unten"
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeStep(step.id)}
                      disabled={steps.length <= 1}
                      className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 disabled:opacity-25 cursor-pointer"
                      title="Schritt entfernen"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <textarea
                  value={step.description}
                  onChange={(e) => updateStep(step.id, { description: e.target.value })}
                  placeholder="Kurze Erklärung, was der Nutzer in diesem Schritt tun soll…"
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 focus:border-sky-500 focus:outline-none resize-y"
                />

                <input
                  type="text"
                  value={step.tip || ''}
                  onChange={(e) => updateStep(step.id, { tip: e.target.value })}
                  placeholder="Optionaler Hinweis, Prompt, Befehl oder Link (z. B. https://…)"
                  className="w-full px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-[11px] font-mono text-slate-700 focus:border-sky-500 focus:outline-none"
                />
              </div>
            ))}

            <button
              type="button"
              onClick={addStep}
              className="w-full py-2.5 rounded-2xl border-2 border-dashed border-slate-300 hover:border-sky-400 hover:bg-sky-50/50 text-xs font-semibold text-slate-600 hover:text-sky-700 flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Plus size={14} />
              <span>Weiteren Schritt hinzufügen</span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
          >
            Abbrechen
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0071E3] hover:bg-[#0077ED] text-white text-xs font-bold shadow-sm cursor-pointer"
          >
            <Check size={15} />
            <span>Übernehmen</span>
          </button>
        </div>
      </div>
    </div>
  );
};
