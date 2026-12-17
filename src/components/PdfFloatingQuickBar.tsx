import React from 'react';
import {
  Highlighter,
  MousePointer2,
  Pencil,
  PenTool,
  ShieldAlert,
  Type,
} from 'lucide-react';

export type QuickBarActiveTool =
  | 'select'
  | 'add-text'
  | 'add-highlight'
  | 'add-note'
  | 'add-redaction'
  | 'add-form'
  | 'draw-freehand';

interface PdfFloatingQuickBarProps {
  activeTool: QuickBarActiveTool;
  onSelectCursor: () => void;
  onSelectText: () => void;
  onSelectHighlight: () => void;
  onSelectRedaction: () => void;
  onOpenSignature: () => void;
  onEnterSketchMode: () => void;
}

export const PdfFloatingQuickBar: React.FC<PdfFloatingQuickBarProps> = ({
  activeTool,
  onSelectCursor,
  onSelectText,
  onSelectHighlight,
  onSelectRedaction,
  onOpenSignature,
  onEnterSketchMode,
}) => {
  const items = [
    {
      id: 'select',
      label: 'Auswählen (Esc)',
      icon: MousePointer2,
      active: activeTool === 'select',
      activeCls: 'bg-slate-900 text-white shadow-sm',
      onClick: onSelectCursor,
    },
    {
      id: 'text',
      label: 'Textfeld einfügen',
      icon: Type,
      active: activeTool === 'add-text',
      activeCls: 'bg-sky-600 text-white shadow-sm',
      onClick: onSelectText,
    },
    {
      id: 'highlight',
      label: 'Textmarker',
      icon: Highlighter,
      active: activeTool === 'add-highlight',
      activeCls: 'bg-amber-500 text-white shadow-sm',
      onClick: onSelectHighlight,
    },
    {
      id: 'sign',
      label: 'Unterschreiben',
      icon: PenTool,
      active: false,
      activeCls: 'bg-emerald-600 text-white shadow-sm',
      onClick: onOpenSignature,
    },
    {
      id: 'redact',
      label: 'Schwärzen / Verpixeln',
      icon: ShieldAlert,
      active: activeTool === 'add-redaction',
      activeCls: 'bg-rose-600 text-white shadow-sm',
      onClick: onSelectRedaction,
    },
    {
      id: 'sketch',
      label: 'Stift-Modus (Apple Pencil)',
      icon: Pencil,
      active: false,
      activeCls: 'bg-indigo-600 text-white shadow-sm',
      onClick: onEnterSketchMode,
    },
  ];

  return (
    <div
      role="toolbar"
      aria-label="Schnellwerkzeuge"
      className="hidden sm:flex flex-col items-center gap-1 p-1.5 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-lg shadow-slate-900/10 select-none"
    >
      {items.map((item, idx) => {
        const Icon = item.icon;
        return (
          <React.Fragment key={item.id}>
            {idx === 1 && <div className="w-5 h-[1px] bg-slate-200 my-0.5" />}
            <button
              type="button"
              onClick={item.onClick}
              aria-pressed={item.active}
              title={item.label}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition cursor-pointer ${
                item.active
                  ? item.activeCls
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon size={16} />
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
};
