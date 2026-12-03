import React, { useState } from 'react';
import {
  Undo2,
  Redo2,
  Pencil,
  Highlighter,
  Brush,
  Minus,
  Eraser,
  MousePointer2,
  Grid3x3,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Check,
  X,
} from 'lucide-react';
import type { PaperPattern } from '../lib/pageDesign';
import type { PenToolKind } from '../types/pdf';

export type SketchSubTool = PenToolKind | 'eraser' | 'select';

interface SketchToolbarProps {
  subTool: SketchSubTool;
  onSelectSubTool: (tool: SketchSubTool) => void;
  color: string;
  onChangeColor: (color: string) => void;
  strokeWidth: number;
  onChangeStrokeWidth: (w: number) => void;
  pencilOnlyMode: boolean;
  onTogglePencilOnly: () => void;
  paperPattern: PaperPattern;
  patternPrint: boolean;
  onChangePaperPattern: (pattern: PaperPattern, patternPrint: boolean) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  currentPage: number;
  numPages: number;
  onPageChange: (page: number) => void;
  scale: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitToScreen: () => void;
  onFinish: () => void;
}

const PAPER_OPTIONS: { id: PaperPattern; label: string; desc: string }[] = [
  { id: 'none', label: 'Blanko', desc: 'Leeres Blatt' },
  { id: 'lined-narrow', label: 'Liniert eng', desc: '7 mm Zeilen' },
  { id: 'lined-wide', label: 'Liniert weit', desc: '10,5 mm Zeilen' },
  { id: 'grid-small', label: 'Kariert klein', desc: '5 mm Kästchen' },
  { id: 'grid-large', label: 'Kariert groß', desc: '10 mm Kästchen' },
  { id: 'dotted', label: 'Punktraster', desc: '6 mm Punkte' },
];

const QUICK_COLORS = [
  '#000000',
  '#1D4ED8',
  '#0071E3',
  '#E02020',
  '#107C41',
  '#D97706',
  '#7C3AED',
];

export const SketchToolbar: React.FC<SketchToolbarProps> = ({
  subTool,
  onSelectSubTool,
  color,
  onChangeColor,
  strokeWidth,
  onChangeStrokeWidth,
  pencilOnlyMode,
  onTogglePencilOnly,
  paperPattern,
  patternPrint,
  onChangePaperPattern,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  currentPage,
  numPages,
  onPageChange,
  scale,
  onZoomIn,
  onZoomOut,
  onFitToScreen,
  onFinish,
}) => {
  const [showPaperMenu, setShowPaperMenu] = useState(false);

  const isDrawingSubTool =
    subTool === 'pen' ||
    subTool === 'highlighter' ||
    subTool === 'brush' ||
    subTool === 'line';

  const currentPaperLabel =
    PAPER_OPTIONS.find((p) => p.id === paperPattern)?.label || 'Blanko';

  return (
    <div className="bg-white/95 backdrop-blur-md border-b border-[#D2D2D7] px-3 py-2 flex flex-wrap items-center justify-between gap-2 shadow-sm z-40 select-none">
      {/* Left: Undo/Redo + Pen Tools */}
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="flex items-center bg-[#F5F5F7] border border-[#E8E8ED] rounded-xl p-0.5 h-9">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-white disabled:opacity-30 text-gray-700 transition cursor-pointer"
            title="Rückgängig"
          >
            <Undo2 size={16} />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-white disabled:opacity-30 text-gray-700 transition cursor-pointer"
            title="Wiederholen"
          >
            <Redo2 size={16} />
          </button>
        </div>

        {/* Drawing Sub-Tools */}
        <div className="flex flex-wrap items-center gap-0.5 bg-[#F5F5F7] border border-[#E8E8ED] p-0.5 rounded-xl">
          {(
            [
              { id: 'pen' as SketchSubTool, label: 'Stift', icon: Pencil, title: 'Kugelschreiber / Feinliner (kurz stillhalten formt Linie, Rechteck, Dreieck oder Kreis)' },
              { id: 'highlighter' as SketchSubTool, label: 'Marker', icon: Highlighter, title: 'Halbtransparenter Textmarker' },
              { id: 'brush' as SketchSubTool, label: 'Pinsel', icon: Brush, title: 'Weicher Füller / Pinsel' },
              { id: 'line' as SketchSubTool, label: 'Lineal', icon: Minus, title: 'Gerade Linien ziehen' },
              { id: 'eraser' as SketchSubTool, label: 'Radierer', icon: Eraser, title: 'Über gezeichnete Striche wischen zum Radieren' },
              { id: 'select' as SketchSubTool, label: 'Auswählen', icon: MousePointer2, title: 'Erkannte Formen & Linien antippen, verschieben oder umfärben' },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectSubTool(t.id)}
                title={t.title}
                className={`flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                  active
                    ? t.id === 'highlighter'
                      ? 'bg-amber-400 text-amber-950 shadow-sm'
                      : t.id === 'eraser'
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'bg-[#0071E3] text-white shadow-sm'
                    : 'text-[#1D1D1F] hover:bg-white hover:text-[#0071E3]'
                }`}
              >
                <Icon size={15} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Center: Colors, Stroke Width, Paper Pattern, Palm Rejection */}
      <div className="flex flex-wrap items-center gap-2">
        {isDrawingSubTool && (
          <div className="flex items-center gap-2 bg-[#F5F5F7] border border-[#E8E8ED] px-2.5 h-9 rounded-xl">
            <div className="flex items-center gap-1.5">
              {QUICK_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onChangeColor(c)}
                  style={{ backgroundColor: c }}
                  className={`w-4 h-4 rounded-full border border-white shadow-xs transition cursor-pointer ${
                    color.toLowerCase() === c.toLowerCase()
                      ? 'scale-120 ring-2 ring-[#0071E3]'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                  title={`Farbe ${c}`}
                />
              ))}
              <input
                type="color"
                value={color}
                onChange={(e) => onChangeColor(e.target.value)}
                className="w-5 h-5 rounded cursor-pointer border border-gray-200"
                title="Beliebige Farbe wählen"
              />
            </div>

            <div className="w-[1px] h-4 bg-gray-300" />

            <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 select-none">
              <span>Stärke</span>
              <input
                type="range"
                min={1}
                max={28}
                step={0.5}
                value={strokeWidth}
                onChange={(e) => onChangeStrokeWidth(parseFloat(e.target.value))}
                className="w-16 accent-[#0071E3] cursor-pointer"
              />
              <span className="font-mono text-[11px] w-8 text-right">{strokeWidth}px</span>
            </label>
          </div>
        )}

        {/* Paper Ruling / Grid Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowPaperMenu((s) => !s)}
            className={`flex items-center gap-1.5 h-9 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              paperPattern !== 'none' || showPaperMenu
                ? 'bg-blue-50 text-[#0071E3] border-blue-300'
                : 'bg-[#F5F5F7] hover:bg-gray-200 text-[#1D1D1F] border-[#E8E8ED]'
            }`}
            title="Papier-Lineatur wählen: Liniert, Kariert oder Punktraster"
          >
            <Grid3x3 size={15} />
            <span>Papier: {currentPaperLabel}</span>
          </button>

          {showPaperMenu && (
            <div className="absolute left-0 top-11 w-72 bg-white rounded-2xl shadow-2xl border border-gray-200 p-3 z-50 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-800">Papier-Lineatur</span>
                <button
                  type="button"
                  onClick={() => setShowPaperMenu(false)}
                  className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {PAPER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangePaperPattern(opt.id, patternPrint)}
                    className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                      paperPattern === opt.id
                        ? 'bg-blue-50 border-[#0071E3] text-[#0071E3]'
                        : 'bg-[#F8F9FB] border-gray-200 text-gray-800 hover:bg-gray-100'
                    }`}
                  >
                    <div className="text-xs font-bold">{opt.label}</div>
                    <div className="text-[10px] text-gray-500">{opt.desc}</div>
                  </button>
                ))}
              </div>

              {paperPattern !== 'none' && (
                <div className="pt-2 border-t border-gray-100 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    Beim Speichern & Drucken
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onChangePaperPattern(paperPattern, true)}
                      className={`py-1.5 px-2 rounded-xl text-[11px] font-semibold border transition cursor-pointer ${
                        patternPrint
                          ? 'bg-[#0071E3] text-white border-[#0071E3]'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      Linien mitdrucken
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangePaperPattern(paperPattern, false)}
                      className={`py-1.5 px-2 rounded-xl text-[11px] font-semibold border transition cursor-pointer ${
                        !patternPrint
                          ? 'bg-[#0071E3] text-white border-[#0071E3]'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      Nur Schreibhilfe
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Palm Rejection Toggle */}
        <button
          type="button"
          aria-pressed={pencilOnlyMode}
          onClick={onTogglePencilOnly}
          className={`h-9 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
            pencilOnlyMode
              ? 'bg-blue-50 text-[#0071E3] border-blue-300'
              : 'bg-[#F5F5F7] hover:bg-gray-200 text-gray-700 border-[#E8E8ED]'
          }`}
          title="Handballen-Schutz fürs iPad: Nur Apple Pencil zeichnet, Finger & Handballen scrollen die Seite"
        >
          Nur Pencil: {pencilOnlyMode ? 'An' : 'Aus'}
        </button>
      </div>

      {/* Right: Page Switcher + Zoom/Fit + Fertig Button */}
      <div className="flex items-center gap-1.5">
        {numPages > 1 && (
          <div className="flex items-center gap-0.5 bg-[#F5F5F7] border border-[#E8E8ED] px-1.5 h-9 rounded-xl">
            <button
              type="button"
              onClick={() => onPageChange(currentPage - 1)}
              disabled={currentPage <= 1}
              className="p-1 rounded-lg hover:bg-white disabled:opacity-30 cursor-pointer"
              title="Vorherige Seite"
            >
              <ChevronLeft size={15} />
            </button>
            <span className="text-xs font-semibold px-1 whitespace-nowrap">
              {currentPage}/{numPages}
            </span>
            <button
              type="button"
              onClick={() => onPageChange(currentPage + 1)}
              disabled={currentPage >= numPages}
              className="p-1 rounded-lg hover:bg-white disabled:opacity-30 cursor-pointer"
              title="Nächste Seite"
            >
              <ChevronRight size={15} />
            </button>
          </div>
        )}

        <div className="flex items-center gap-0.5 bg-[#F5F5F7] border border-[#E8E8ED] px-1.5 h-9 rounded-xl">
          <button
            type="button"
            onClick={onZoomOut}
            className="p-1 rounded-lg hover:bg-white cursor-pointer"
            title="Verkleinern"
          >
            <ZoomOut size={15} />
          </button>
          <span className="text-[11px] font-mono w-9 text-center">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={onZoomIn}
            className="p-1 rounded-lg hover:bg-white cursor-pointer"
            title="Vergrößern"
          >
            <ZoomIn size={15} />
          </button>
          <button
            type="button"
            onClick={onFitToScreen}
            className="p-1 rounded-lg hover:bg-white text-[#0071E3] cursor-pointer"
            title="Blatt optimal an Bildschirmbreite anpassen"
          >
            <Maximize2 size={14} />
          </button>
        </div>

        <button
          type="button"
          onClick={onFinish}
          className="flex items-center gap-1.5 h-9 px-4 bg-[#0071E3] hover:bg-[#0077ED] text-white rounded-xl text-xs font-bold shadow-md transition cursor-pointer"
          title="Zeichenmodus beenden und zur normalen Ansicht zurückkehren"
        >
          <Check size={16} />
          <span>Fertig</span>
        </button>
      </div>
    </div>
  );
};
