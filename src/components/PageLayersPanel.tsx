import React from 'react';
import {
  Type,
  Sparkles,
  Square,
  Circle,
  Triangle,
  ArrowUpRight,
  Image as ImageIcon,
  PenTool,
  Highlighter,
  ShieldAlert,
  TextCursorInput,
  Pencil,
  ChevronUp,
  ChevronDown,
  Copy,
  Trash2,
  Edit3,
  Layers,
  Table2,
  Minus,
  StickyNote,
  ListOrdered,
  PanelTop,
  PanelBottom,
} from 'lucide-react';
import type { Annotation, TextArtAnnotation } from '../types/pdf';
import { occasions, type Motif } from '../lib/pageDesign';

const motifNames = new Map(Object.values(occasions).flat());

export interface PageLayersPanelProps {
  currentPage: number;
  pageAnnotations: Annotation[];
  selectedAnnotationId: string | null;
  motifs: Motif[];
  selectedMotifIndex: number;
  backgroundLocked: boolean;
  onSelectAnnotation: (id: string) => void;
  onEditTextArt: (art: TextArtAnnotation) => void;
  onReorderAnnotation: (id: string, action: 'bringToFront' | 'sendToBack' | 'moveUp' | 'moveDown') => void;
  onDuplicateAnnotation: (ann: Annotation) => void;
  onDeleteAnnotation: (id: string) => void;
  onSelectMotif: (index: number) => void;
  onDeleteMotif: (index: number) => void;
  onOpenMotifSettings: (index: number) => void;
}

function describeAnnotation(ann: Annotation): {
  title: string;
  subtitle: string;
  swatch?: string;
  icon: React.ReactNode;
} {
  switch (ann.type) {
    case 'text': {
      const clean = ann.text.replace(/\s+/g, ' ').trim();
      return {
        title: clean ? `„${clean.slice(0, 26)}${clean.length > 26 ? '…' : ''}“` : 'Leeres Textfeld',
        subtitle: `Text · ${ann.fontSize || 14} pt`,
        swatch: ann.color,
        icon: <Type size={13} className="text-sky-600" />,
      };
    }
    case 'textart': {
      const clean = ann.text.replace(/\s+/g, ' ').trim();
      return {
        title: clean ? `„${clean.slice(0, 24)}${clean.length > 24 ? '…' : ''}“` : 'WordArt',
        subtitle: 'WordArt / TextArt',
        swatch: ann.color,
        icon: <Sparkles size={13} className="text-amber-500" />,
      };
    }
    case 'shape': {
      const labels: Record<string, string> = {
        rect: 'Rechteck / Balken',
        circle: 'Kreis / Ellipse',
        triangle: 'Dreieck',
        arrow: 'Pfeil',
        check: 'Häkchen',
        cross: 'Kreuz',
        pill: 'Kapsel',
        'pill-right': 'Halb-Kapsel rechts',
        'pill-left': 'Halb-Kapsel links',
        arch: 'Rundbogen',
        callout: 'Hinweis-Box',
        parallelogram: 'Diagonal-Banner',
        diamond: 'Raute',
        hexagon: 'Sechseck',
        star: 'Stern',
        badge: 'Siegel / Badge',
        heart: 'Herz',
        line: 'Trennlinie',
      };
      const icon =
        ann.shapeType === 'circle' ? (
          <Circle size={13} className="text-violet-600" />
        ) : ann.shapeType === 'triangle' ? (
          <Triangle size={13} className="text-violet-600" />
        ) : ann.shapeType === 'arrow' ? (
          <ArrowUpRight size={13} className="text-violet-600" />
        ) : ann.shapeType === 'line' ? (
          <Minus size={13} className="text-violet-600" />
        ) : (
          <Square size={13} className="text-violet-600" />
        );
      return {
        title: labels[ann.shapeType] || 'Form',
        subtitle:
          ann.shapeType === 'line'
            ? 'Linie'
            : ann.isFilled
              ? 'Form (gefüllt)'
              : 'Form (Kontur)',
        swatch: ann.isFilled ? ann.fillColor || ann.color : ann.color,
        icon,
      };
    }
    case 'table':
      return {
        title: `Tabelle (${ann.cols}×${ann.rows})`,
        subtitle: ann.showColHeaders || ann.showRowHeaders ? 'Tabelle / Planer' : 'Raster',
        swatch: ann.headerBgColor,
        icon: <Table2 size={13} className="text-teal-600" />,
      };
    case 'image':
      return {
        title: ann.name || 'Bild',
        subtitle: ann.clipShape && ann.clipShape !== 'rounded' ? `Bild · ${ann.clipShape}` : 'Bild / Foto',
        icon: <ImageIcon size={13} className="text-emerald-600" />,
      };
    case 'form-text': {
      const kindLabel =
        ann.fieldKind === 'checkbox'
          ? 'Checkbox'
          : ann.fieldKind === 'dropdown'
          ? 'Dropdown'
          : ann.fieldKind === 'date'
          ? 'Datumsfeld'
          : ann.multiline
          ? 'Textfeld · mehrzeilig'
          : 'Textfeld';
      return {
        title: ann.name || 'Formularfeld',
        subtitle: `Formular · ${kindLabel}`,
        icon: <TextCursorInput size={13} className="text-rose-600" />,
      };
    }
    case 'note':
      return {
        title: ann.text?.trim() ? ann.text.trim().slice(0, 28) : 'Haftnotiz',
        subtitle: ann.resolved ? 'Kommentar · Erledigt' : 'Kommentar-Notiz',
        swatch: ann.color || '#FEF08A',
        icon: <StickyNote size={13} className="text-amber-600" />,
      };
    case 'workflow-steps':
      return {
        title: ann.heading?.trim() || 'Schritt-Anleitung',
        subtitle: `Workflow · ${ann.steps.length} Schritte (${ann.style})`,
        swatch: ann.accentColor,
        icon: <ListOrdered size={13} className="text-sky-600" />,
      };
    case 'signature':
      return {
        title: 'Unterschrift',
        subtitle: 'Signatur',
        icon: <PenTool size={13} className="text-indigo-600" />,
      };
    case 'highlight':
      return {
        title:
          ann.style === 'underline'
            ? 'Unterstreichen'
            : ann.style === 'strikeout'
            ? 'Durchstreichen'
            : 'Textmarker',
        subtitle: 'Markierung',
        swatch: ann.color,
        icon: <Highlighter size={13} className="text-amber-500" />,
      };
    case 'redaction':
      return {
        title: ann.label || 'Schwärzung / Balken',
        subtitle: ann.method === 'fill' || !ann.method ? 'Farbbalken' : `Unkenntlich (${ann.method})`,
        swatch: ann.color || '#000000',
        icon: <ShieldAlert size={13} className="text-rose-600" />,
      };
    case 'drawing':
      return {
        title: 'Freihand-Zeichnung',
        subtitle: ann.tool === 'highlighter' ? 'Marker-Strich' : 'Stift-Strich',
        swatch: ann.color,
        icon: <Pencil size={13} className="text-indigo-600" />,
      };
    case 'header-footer':
      return {
        title:
          ann.slot === 'header'
            ? `Kopfzeile${ann.templateName ? ` (${ann.templateName})` : ''}`
            : `Fußzeile${ann.templateName ? ` (${ann.templateName})` : ''}`,
        subtitle: ann.slot === 'header' ? 'Kopfzeile · Doppelklick' : 'Fußzeile · Doppelklick',
        swatch: ann.config.accentColor,
        icon:
          ann.slot === 'header' ? (
            <PanelTop size={13} className="text-sky-600" />
          ) : (
            <PanelBottom size={13} className="text-sky-600" />
          ),
      };
  }
}

export const PageLayersPanel: React.FC<PageLayersPanelProps> = ({
  currentPage,
  pageAnnotations,
  selectedAnnotationId,
  motifs,
  selectedMotifIndex,
  backgroundLocked,
  onSelectAnnotation,
  onEditTextArt,
  onReorderAnnotation,
  onDuplicateAnnotation,
  onDeleteAnnotation,
  onSelectMotif,
  onDeleteMotif,
  onOpenMotifSettings,
}) => {
  // Oberste Ebene (zuletzt gezeichnet) steht ganz oben in der Liste!
  const layersTopDown = [...pageAnnotations].reverse();
  const totalCount = pageAnnotations.length + motifs.length;

  return (
    <div className="space-y-4 text-xs">
      <p className="text-[11px] text-slate-500 leading-relaxed">
        Alle Elemente auf <strong>Seite {currentPage}</strong> in ihrer Stapelreihenfolge (oben = im Vordergrund). Klicke ein Element an, um es direkt auszuwählen – auch wenn es hinter einem anderen Objekt liegt.
      </p>

      {totalCount === 0 && (
        <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-slate-500 space-y-1">
          <Layers size={20} className="mx-auto text-slate-300" />
          <p className="font-semibold text-slate-700">Noch keine Elemente auf Seite {currentPage}</p>
          <p className="text-[11px]">Füge Text, WordArt, Formen, Bilder oder Motive hinzu – sie erscheinen alle hier.</p>
        </div>
      )}

      {/* Vordergrund-Elemente (Annotationen) */}
      {layersTopDown.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
            <span>Elemente im Vordergrund ({layersTopDown.length})</span>
            <span className="font-normal text-slate-400">oben = vorne</span>
          </div>

          <div className="space-y-1">
            {layersTopDown.map((ann, displayIdx) => {
              const info = describeAnnotation(ann);
              const isSelected = ann.id === selectedAnnotationId;
              const isTop = displayIdx === 0;
              const isBottom = displayIdx === layersTopDown.length - 1;

              return (
                <div
                  key={ann.id}
                  onClick={() => onSelectAnnotation(ann.id)}
                  className={`group flex items-center gap-2 p-2 rounded-xl border transition cursor-pointer ${
                    isSelected
                      ? 'bg-sky-50 border-[#0071E3] ring-1 ring-[#0071E3]/40 shadow-2xs'
                      : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/70'
                  }`}
                >
                  <div className="w-6 h-6 rounded-lg bg-slate-100 flex items-center justify-center shrink-0 relative">
                    {info.icon}
                    {info.swatch && (
                      <span
                        className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-white shadow-2xs"
                        style={{ backgroundColor: info.swatch }}
                      />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-slate-900 truncate leading-tight">
                      {info.title}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {info.subtitle}
                    </div>
                  </div>

                  {/* Schnellaktionen */}
                  <div
                    className="flex items-center gap-0.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {ann.type === 'textart' && (
                      <button
                        type="button"
                        title="WordArt bearbeiten"
                        onClick={() => {
                          onSelectAnnotation(ann.id);
                          onEditTextArt(ann);
                        }}
                        className="p-1 rounded-md text-amber-600 hover:bg-amber-50 transition cursor-pointer"
                      >
                        <Edit3 size={12} />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isTop}
                      title="Eine Ebene nach vorne"
                      onClick={() => onReorderAnnotation(ann.id, 'moveUp')}
                      className="p-1 rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-25 transition cursor-pointer"
                    >
                      <ChevronUp size={13} />
                    </button>
                    <button
                      type="button"
                      disabled={isBottom}
                      title="Eine Ebene nach hinten"
                      onClick={() => onReorderAnnotation(ann.id, 'moveDown')}
                      className="p-1 rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-25 transition cursor-pointer"
                    >
                      <ChevronDown size={13} />
                    </button>
                    <button
                      type="button"
                      title="Duplizieren"
                      onClick={() => onDuplicateAnnotation(ann)}
                      className="p-1 rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-[#0071E3] transition cursor-pointer"
                    >
                      <Copy size={12} />
                    </button>
                    <button
                      type="button"
                      title="Löschen"
                      onClick={() => onDeleteAnnotation(ann.id)}
                      className="p-1 rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Hintergrund-Motive */}
      {motifs.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
            <span>Hintergrund-Motive ({motifs.length})</span>
            {backgroundLocked && (
              <span className="text-[10px] font-medium text-amber-600">Gesperrt</span>
            )}
          </div>

          <div className="space-y-1">
            {motifs.map((m, idx) => {
              const isSelected = idx === selectedMotifIndex;
              const label = motifNames.get(m.symbol) ?? m.symbol;
              return (
                <div
                  key={idx}
                  onClick={() => {
                    if (!backgroundLocked) onSelectMotif(idx);
                  }}
                  className={`flex items-center gap-2 p-2 rounded-xl border transition ${
                    backgroundLocked
                      ? 'opacity-60 bg-slate-50 border-slate-200 cursor-not-allowed'
                      : isSelected
                      ? 'bg-violet-50 border-violet-500 ring-1 ring-violet-400/50 cursor-pointer'
                      : 'bg-white border-slate-200 hover:border-violet-300 hover:bg-violet-50/30 cursor-pointer'
                  }`}
                >
                  <div className="w-6 h-6 rounded-lg bg-violet-100/70 flex items-center justify-center shrink-0 text-xs">
                    {m.symbol.startsWith('line-') ? '✦' : m.symbol === label ? '🔴' : m.symbol}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-slate-900 truncate leading-tight">
                      {idx + 1}. {label}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Hintergrund-Motiv · {Math.round(m.size * 100)} %
                    </div>
                  </div>
                  {!backgroundLocked && (
                    <div
                      className="flex items-center gap-0.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        title="Farbe, Größe & Drehung bearbeiten"
                        onClick={() => onOpenMotifSettings(idx)}
                        className="p-1 rounded-md text-violet-600 hover:bg-violet-100 transition cursor-pointer"
                      >
                        <Edit3 size={12} />
                      </button>
                      <button
                        type="button"
                        title="Motiv entfernen"
                        onClick={() => onDeleteMotif(idx)}
                        className="p-1 rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
