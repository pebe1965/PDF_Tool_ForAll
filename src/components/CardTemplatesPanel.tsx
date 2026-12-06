import React, { useState } from 'react';
import {
  Scissors,
  BookOpen,
  Grid2x2,
  Sparkles,
  RotateCw,
  FilePlus2,
  Paintbrush,
  XCircle,
} from 'lucide-react';
import {
  CARD_LAYOUTS,
  CARD_LAYOUT_MAP,
  DESIGN_TEMPLATE_PRESETS,
  type CardFrameStyle,
  type CardGuidesPrintMode,
  type CardLayoutDefinition,
  type CardLayoutId,
  type DesignTemplatePreset,
} from '../lib/cardTemplates';
import type { PageDesign } from '../lib/pageDesign';

interface CardTemplatesPanelProps {
  design: PageDesign;
  isCurrentPageLandscape: boolean;
  onChangeDesign: (patch: Partial<PageDesign>) => void;
  onRotateCurrentPage: () => void;
  onStartPresetAsNewDoc: (preset: DesignTemplatePreset) => void;
  onApplyPresetDesignToPage: (preset: DesignTemplatePreset) => void;
}

const LayoutMiniDiagram: React.FC<{ layout: CardLayoutDefinition; active: boolean }> = ({
  layout,
  active,
}) => {
  const isLand = layout.orientation === 'landscape';
  const w = isLand ? 38 : 28;
  const h = isLand ? 28 : 38;
  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className="shrink-0 rounded-[3px] shadow-2xs"
      aria-hidden="true"
    >
      <rect
        x="0.5"
        y="0.5"
        width={w - 1}
        height={h - 1}
        rx="2"
        fill={active ? '#F5F3FF' : '#FFFFFF'}
        stroke={active ? '#7C3AED' : '#CBD5E1'}
        strokeWidth="1"
      />
      {layout.lines.map((line, i) => {
        const from = line.from ?? 0;
        const to = line.to ?? 1;
        const color = line.kind === 'fold' ? '#7C3AED' : '#E11D48';
        const dash = line.kind === 'fold' ? '3 2' : '2 1.5';
        return line.orientation === 'v' ? (
          <line
            key={i}
            x1={line.pos * w}
            y1={from * h + 1}
            x2={line.pos * w}
            y2={to * h - 1}
            stroke={color}
            strokeWidth="1"
            strokeDasharray={dash}
          />
        ) : (
          <line
            key={i}
            x1={from * w + 1}
            y1={line.pos * h}
            x2={to * w - 1}
            y2={line.pos * h}
            stroke={color}
            strokeWidth="1"
            strokeDasharray={dash}
          />
        );
      })}
    </svg>
  );
};

const OCCASION_FILTERS = [
  'Alle',
  'Weihnachten',
  'Geburtstag',
  'Hochzeit',
  'Gutschein',
  'Einladung',
  'Dankeskarte',
  'Geburt',
];

export const CardTemplatesPanel: React.FC<CardTemplatesPanelProps> = ({
  design,
  isCurrentPageLandscape,
  onChangeDesign,
  onRotateCurrentPage,
  onStartPresetAsNewDoc,
  onApplyPresetDesignToPage,
}) => {
  const [section, setSection] = useState<'presets' | 'fold' | 'grid'>('presets');
  const [occasionFilter, setOccasionFilter] = useState('Alle');
  const [expandedPresetId, setExpandedPresetId] = useState<string | null>(null);

  const activeLayoutId: CardLayoutId = design.cardLayout ?? 'none';
  const activeLayout = activeLayoutId !== 'none' ? CARD_LAYOUT_MAP.get(activeLayoutId) : undefined;
  const orientationMismatch =
    activeLayout &&
    ((activeLayout.orientation === 'landscape' && !isCurrentPageLandscape) ||
      (activeLayout.orientation === 'portrait' && isCurrentPageLandscape));

  const foldLayouts = CARD_LAYOUTS.filter((l) => l.category === 'fold');
  const gridLayouts = CARD_LAYOUTS.filter((l) => l.category === 'grid');
  const filteredPresets =
    occasionFilter === 'Alle'
      ? DESIGN_TEMPLATE_PRESETS
      : DESIGN_TEMPLATE_PRESETS.filter((p) => p.occasion === occasionFilter);

  const selectLayout = (layout: CardLayoutDefinition) => {
    onChangeDesign({
      cardLayout: layout.id,
      cardGuidesPrint: design.cardGuidesPrint ?? layout.defaultGuidesPrint,
    });
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Aktives Layout: Optionen für Linien & Rahmen */}
      {activeLayout && (
        <div className="p-3 rounded-xl bg-violet-50/70 border border-violet-200 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-bold text-violet-950">{activeLayout.name}</div>
              <div className="text-[11px] text-violet-700/90">{activeLayout.shortDesc}</div>
            </div>
            <button
              type="button"
              title="Layout-Linien entfernen"
              onClick={() => onChangeDesign({ cardLayout: 'none', cardFrame: 'none' })}
              className="text-slate-400 hover:text-rose-600 transition cursor-pointer shrink-0"
            >
              <XCircle size={16} />
            </button>
          </div>

          {orientationMismatch && (
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
              <span>
                Empfohlen: <strong>{activeLayout.orientation === 'landscape' ? 'Querformat' : 'Hochformat'}</strong>
              </span>
              <button
                type="button"
                onClick={onRotateCurrentPage}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold shrink-0 cursor-pointer"
              >
                <RotateCw size={11} />
                <span>Drehen</span>
              </button>
            </div>
          )}

          {/* Linien beim Drucken/Speichern */}
          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-slate-700 flex items-center justify-between">
              <span>Falt- &amp; Schneidelinien beim Druck</span>
              <span className="text-[10px] font-normal text-slate-500">
                <span className="text-violet-600">■</span> Falz · <span className="text-rose-600">■</span> Schnitt
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'screen-only', label: 'Nur Bildschirm' },
                  { id: 'edge-marks', label: 'Randmarken' },
                  { id: 'full-lines', label: 'Komplett' },
                ] as { id: CardGuidesPrintMode; label: string }[]
              ).map((opt) => {
                const active =
                  (design.cardGuidesPrint ?? activeLayout.defaultGuidesPrint) === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeDesign({ cardGuidesPrint: opt.id })}
                    className={`py-1 px-1.5 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
                      active
                        ? 'bg-violet-600 text-white border-violet-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Kartenrahmen pro Feld */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-700">Rahmen je Karte</span>
              {(design.cardFrame ?? 'none') !== 'none' && (
                <label className="flex items-center gap-1 text-[10px] text-slate-600 cursor-pointer">
                  <span>Farbe</span>
                  <input
                    type="color"
                    value={design.cardFrameColor ?? '#B8934A'}
                    onChange={(e) => onChangeDesign({ cardFrameColor: e.target.value })}
                    className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                  />
                </label>
              )}
            </div>
            <div className="grid grid-cols-5 gap-1">
              {(
                [
                  { id: 'none', label: 'Ohne' },
                  { id: 'thin', label: 'Fein' },
                  { id: 'double', label: 'Doppel' },
                  { id: 'rounded', label: 'Rund' },
                  { id: 'dashed', label: 'Strich' },
                ] as { id: CardFrameStyle; label: string }[]
              ).map((f) => {
                const active = (design.cardFrame ?? 'none') === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onChangeDesign({ cardFrame: f.id })}
                    className={`py-1 rounded-lg border text-[10px] font-medium transition cursor-pointer ${
                      active
                        ? 'bg-violet-600 text-white border-violet-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Bereichs-Auswahl: Fertige Designs / Faltkarten / A4-Mehrfachnutzen */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100">
        {(
          [
            { id: 'presets', label: 'Designs', icon: Sparkles },
            { id: 'fold', label: 'Faltkarten', icon: BookOpen },
            { id: 'grid', label: 'A4-Raster', icon: Grid2x2 },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                active
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon size={12} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. Fertige Anlass-Designvorlagen */}
      {section === 'presets' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1">
            {OCCASION_FILTERS.map((occ) => (
              <button
                key={occ}
                type="button"
                onClick={() => setOccasionFilter(occ)}
                className={`px-2 py-0.5 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                  occasionFilter === occ
                    ? 'bg-violet-600 text-white border-violet-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {occ}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            {filteredPresets.map((preset) => {
              const isExpanded = expandedPresetId === preset.id;
              return (
                <div
                  key={preset.id}
                  className="rounded-xl border border-slate-200 bg-white overflow-hidden hover:border-violet-300 transition"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedPresetId(isExpanded ? null : preset.id)
                    }
                    className="w-full text-left p-2.5 flex items-center gap-2.5 cursor-pointer"
                  >
                    <div
                      className="w-11 h-11 rounded-lg shrink-0 border border-black/10 shadow-2xs flex items-center justify-center text-lg"
                      style={{ background: preset.previewGradient }}
                    >
                      {preset.pages[1]?.motifs[0]?.symbol &&
                      preset.pages[1].motifs[0].symbol !== 'Christbaumkugel'
                        ? preset.pages[1].motifs[0].symbol
                        : '✨'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-slate-900 truncate">
                          {preset.name}
                        </span>
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 shrink-0">
                          {preset.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {preset.subtitle}
                      </p>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-2.5 pb-2.5 pt-1 border-t border-slate-100 bg-slate-50/70 flex flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onStartPresetAsNewDoc(preset);
                          setExpandedPresetId(null);
                        }}
                        className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-[#0071E3] hover:bg-[#0077ED] text-white text-[11px] font-semibold transition cursor-pointer"
                      >
                        <FilePlus2 size={13} />
                        <span>
                          Neu starten ({preset.orientation === 'landscape' ? 'A4 quer' : 'A4 hoch'}
                          {preset.pageCount > 1 ? `, ${preset.pageCount} Seiten` : ''}, inkl. Text)
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onApplyPresetDesignToPage(preset);
                          setExpandedPresetId(null);
                        }}
                        className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-white hover:bg-violet-50 border border-slate-200 text-slate-700 hover:text-violet-700 text-[11px] font-semibold transition cursor-pointer"
                      >
                        <Paintbrush size={13} />
                        <span>Nur Design auf aktuelle Seite anwenden</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Falt- & Klappkarten */}
      {section === 'fold' && (
        <div className="space-y-2">
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Falt- und Schneidelinien helfen beim Gestalten und Ausdrucken zu Hause. Feld-Hinweise wie „Titelseite“ erscheinen nur am Bildschirm.
          </p>
          {foldLayouts.map((layout) => {
            const active = activeLayoutId === layout.id;
            return (
              <button
                key={layout.id}
                type="button"
                onClick={() => selectLayout(layout)}
                className={`w-full flex items-center gap-3 p-2.5 rounded-xl border text-left transition cursor-pointer ${
                  active
                    ? 'border-violet-500 bg-violet-50/60 ring-1 ring-violet-400'
                    : 'border-slate-200 bg-white hover:border-violet-300 hover:bg-slate-50/70'
                }`}
              >
                <LayoutMiniDiagram layout={layout} active={active} />
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-slate-900">{layout.name}</div>
                  <div className="text-[11px] text-slate-500 leading-snug mt-0.5">
                    {layout.shortDesc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* 3. Einfache A4-Mehrfachnutzen */}
      {section === 'grid' && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
            <Scissors size={12} className="text-rose-500 shrink-0" />
            <span>Mehrere Karten auf einer A4-Seite drucken &amp; zuschneiden.</span>
          </div>
          {gridLayouts.map((layout) => {
            const active = activeLayoutId === layout.id;
            return (
              <button
                key={layout.id}
                type="button"
                onClick={() => selectLayout(layout)}
                className={`w-full flex items-center gap-3 p-2.5 rounded-xl border text-left transition cursor-pointer ${
                  active
                    ? 'border-violet-500 bg-violet-50/60 ring-1 ring-violet-400'
                    : 'border-slate-200 bg-white hover:border-violet-300 hover:bg-slate-50/70'
                }`}
              >
                <LayoutMiniDiagram layout={layout} active={active} />
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-slate-900">{layout.name}</div>
                  <div className="text-[11px] text-slate-500 leading-snug mt-0.5">
                    {layout.shortDesc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
