import React, { useState } from 'react';
import {
  X,
  Lock,
  Unlock,
  Palette,
  Sparkles,
  LayoutTemplate,
  RotateCcw,
  Copy,
  Trash2,
  RotateCw,
  Move,
  Layers,
  Check,
} from 'lucide-react';
import {
  gradients,
  isLineArtSymbol,
  occasions,
  type BackdropStyle,
  type Motif,
  type PageDesign,
  type PaperPattern,
  type PaperTexture,
} from '../lib/pageDesign';
import type { CardFrameStyle } from '../lib/cardTemplates';

export type DesignSidebarTab = 'color' | 'motifs' | 'templates' | 'layers';

const motifNames = new Map(Object.values(occasions).flat());

const PRESET_COLORS = [
  { name: 'Klassisch Weiß', hex: '#FFFFFF' },
  { name: 'Papiercreme', hex: '#F4F3EF' },
  { name: 'Warmes Sandgelb', hex: '#FEF9C3' },
  { name: 'Sanftes Rosé', hex: '#FDF2F8' },
  { name: 'Pastell-Mint', hex: '#F0FDF4' },
  { name: 'Sanftes Hellblau', hex: '#F0F4F8' },
  { name: 'Dunkles Schieferblau', hex: '#1E293B' },
  { name: 'Anthrazit', hex: '#18262A' },
  { name: 'Nachtschwarz', hex: '#10191B' },
];

const PAPER_PATTERNS: { id: PaperPattern; label: string }[] = [
  { id: 'none', label: 'Keine' },
  { id: 'lined-narrow', label: 'Liniert eng' },
  { id: 'lined-wide', label: 'Liniert weit' },
  { id: 'grid-small', label: 'Kariert 5 mm' },
  { id: 'grid-large', label: 'Kariert 10 mm' },
  { id: 'dotted', label: 'Punktraster' },
];

const PAPER_TEXTURES: { id: PaperTexture; label: string }[] = [
  { id: 'none', label: 'Glatt' },
  { id: 'kraft', label: 'Kraftpapier' },
  { id: 'linen', label: 'Leinen' },
  { id: 'chalkboard', label: 'Schiefer' },
  { id: 'watercolor', label: 'Aquarell' },
];

const BACKDROP_STYLES: { id: BackdropStyle; label: string }[] = [
  { id: 'none', label: 'Keine' },
  { id: 'arch', label: 'Rundbogen' },
  { id: 'split-left', label: 'Spalte links' },
  { id: 'split-top', label: 'Kopfbogen' },
  { id: 'waves', label: 'Wellen' },
  { id: 'diagonal-left', label: 'Diagonal' },
];

const PAGE_FRAMES: { id: CardFrameStyle; label: string }[] = [
  { id: 'none', label: 'Ohne' },
  { id: 'thin', label: 'Fein' },
  { id: 'double', label: 'Doppel' },
  { id: 'art-deco', label: 'Art-Déco' },
  { id: 'corner-stars', label: 'Eck-Sterne' },
  { id: 'crossed', label: 'Gekreuzt' },
  { id: 'gala', label: 'Gala' },
  { id: 'color-ribbon', label: 'Farbband' },
  { id: 'rounded', label: 'Rund' },
];

const LINE_ART_QUICK_COLORS = [
  { name: 'Gold', hex: '#C9A45C' },
  { name: 'Schwarz', hex: '#1D1D1F' },
  { name: 'Cremeweiß', hex: '#F8F5EE' },
  { name: 'Tannengrün', hex: '#1B4332' },
  { name: 'Terrakotta', hex: '#9A4B32' },
  { name: 'Rosé', hex: '#B56576' },
];

function motifButtonIcon(symbol: string, label: string): string {
  if (symbol === label) return '🔴';
  if (symbol.startsWith('line-')) {
    if (symbol.includes('eucalyptus') || symbol.includes('vine') || symbol.includes('laurel')) return '🌿';
    if (symbol.includes('floral')) return '✿';
    if (symbol.includes('divider') || symbol.includes('wave')) return '━';
    if (symbol.includes('coffee')) return '☕';
    if (symbol.includes('wine') || symbol.includes('cocktail')) return '🥂';
    if (symbol.includes('cutlery')) return '🍴';
    if (symbol.includes('cake')) return '🍰';
    return '✦';
  }
  return symbol;
}

export interface PageDesignSidebarProps {
  currentPage: number;
  numPages: number;
  design: PageDesign;
  activeTab: DesignSidebarTab;
  onChangeTab: (tab: DesignSidebarTab) => void;
  selectedMotifIndex: number;
  onSelectMotifIndex: (index: number) => void;
  motifEditOnPage: boolean;
  onToggleMotifEditOnPage: (enabled: boolean) => void;
  onChangeDesign: (patch: Partial<PageDesign>) => void;
  onApplyToAllPages: () => void;
  onResetPage: () => void;
  onClose: () => void;
  templatesContent?: React.ReactNode;
  layersContent?: React.ReactNode;
  layersCount?: number;
}

export const PageDesignSidebar: React.FC<PageDesignSidebarProps> = ({
  currentPage,
  numPages,
  design,
  activeTab,
  onChangeTab,
  selectedMotifIndex,
  onSelectMotifIndex,
  motifEditOnPage,
  onToggleMotifEditOnPage,
  onChangeDesign,
  onApplyToAllPages,
  onResetPage,
  onClose,
  templatesContent,
  layersContent,
  layersCount = 0,
}) => {
  const [occasion, setOccasion] = useState('Botanik & Line-Art');
  const [appliedAllFeedback, setAppliedAllFeedback] = useState(false);

  const selectedMotif =
    selectedMotifIndex >= 0 && selectedMotifIndex < design.motifs.length
      ? design.motifs[selectedMotifIndex]
      : undefined;

  const updateSelectedMotif = (patch: Partial<Motif>) => {
    if (!selectedMotif) return;
    onChangeDesign({
      motifs: design.motifs.map((item, idx) =>
        idx === selectedMotifIndex ? { ...item, ...patch } : item
      ),
    });
  };

  const handleAddMotif = (symbol: string) => {
    if (design.locked) return;
    const count = design.motifs.length;
    const offsetX = ((count % 3) - 1) * 0.14;
    const offsetY = (Math.floor(count / 3) % 3 - 1) * 0.12;
    const isLine = isLineArtSymbol(symbol);
    const nextMotif: Motif = {
      symbol,
      x: Math.max(0.15, Math.min(0.85, 0.5 + offsetX)),
      y: Math.max(0.15, Math.min(0.85, 0.35 + offsetY)),
      size: symbol.includes('divider') || symbol.includes('wave') ? 0.34 : 0.2,
      rotation: 0,
      ...(isLine ? { color: '#C9A45C' } : {}),
    };
    onChangeDesign({ motifs: [...design.motifs, nextMotif] });
    onSelectMotifIndex(count);
    onToggleMotifEditOnPage(true);
  };

  const handleDuplicateSelected = () => {
    if (!selectedMotif || design.locked) return;
    const copy: Motif = {
      ...selectedMotif,
      x: Math.min(0.9, selectedMotif.x + 0.05),
      y: Math.min(0.9, selectedMotif.y + 0.05),
    };
    onChangeDesign({ motifs: [...design.motifs, copy] });
    onSelectMotifIndex(design.motifs.length);
  };

  const handleDeleteSelected = () => {
    if (!selectedMotif || design.locked) return;
    onChangeDesign({
      motifs: design.motifs.filter((_, i) => i !== selectedMotifIndex),
    });
    onSelectMotifIndex(-1);
  };

  const handleApplyAll = () => {
    onApplyToAllPages();
    setAppliedAllFeedback(true);
    window.setTimeout(() => setAppliedAllFeedback(false), 1800);
  };

  return (
    <aside
      aria-label="Seite und Design bearbeiten"
      className="w-[310px] sm:w-[328px] shrink-0 bg-white border-l border-slate-200 flex flex-col overflow-hidden z-20 shadow-[-4px_0_20px_rgba(0,0,0,0.06)]"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200/80 bg-[#F8F9FB]">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-[#1D1D1F] truncate">
            Design &amp; Vorlagen
          </h2>
          <p className="text-[11px] text-slate-500">
            Live-Vorschau · Seite {currentPage} von {numPages}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              const nextLocked = !design.locked;
              onChangeDesign({ locked: nextLocked });
              if (nextLocked) onToggleMotifEditOnPage(false);
            }}
            title={
              design.locked
                ? 'Hintergrund entsperren'
                : 'Hintergrund dieser Seite sperren (schützt vor Änderungen & „Auf alle Seiten“)'
            }
            className={`p-1.5 rounded-lg border text-xs transition cursor-pointer ${
              design.locked
                ? 'bg-amber-50 border-amber-300 text-amber-700'
                : 'bg-white border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            {design.locked ? <Lock size={14} /> : <Unlock size={14} />}
          </button>
          <button
            type="button"
            aria-label="Design-Leiste schließen"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 transition cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-4 gap-1 p-2 border-b border-slate-200/80 bg-slate-50/80">
        {(
          [
            { id: 'color', label: 'Farbe', icon: Palette },
            { id: 'motifs', label: 'Motive', icon: Sparkles, count: design.motifs.length },
            { id: 'templates', label: 'Vorlagen', icon: LayoutTemplate },
            { id: 'layers', label: 'Ebenen', icon: Layers, count: layersCount },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                onChangeTab(tab.id);
                if (tab.id === 'motifs' && !design.locked) {
                  onToggleMotifEditOnPage(true);
                } else if (tab.id !== 'motifs') {
                  onToggleMotifEditOnPage(false);
                }
              }}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl text-[11px] font-semibold transition cursor-pointer relative ${
                active
                  ? 'bg-white text-violet-700 shadow-xs border border-violet-200/80'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 border border-transparent'
              }`}
            >
              <div className="flex items-center gap-1">
                <Icon size={13} className="shrink-0" />
                {'count' in tab && tab.count > 0 && (
                  <span className="text-[9px] font-bold px-1 rounded-full bg-violet-100 text-violet-700">
                    {tab.count}
                  </span>
                )}
              </div>
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Lock Banner */}
      {design.locked && (
        <div className="mx-3 mt-3 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] flex items-center justify-between gap-2">
          <span>Hintergrund dieser Seite ist gesperrt.</span>
          <button
            type="button"
            onClick={() => onChangeDesign({ locked: false })}
            className="font-bold underline shrink-0 cursor-pointer"
          >
            Entsperren
          </button>
        </div>
      )}

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
        {activeTab === 'color' && (
          <fieldset disabled={design.locked} className="space-y-4 disabled:opacity-50">
            {/* Einfarbig */}
            <div>
              <h3 className="font-bold text-slate-800 mb-2">Einfarbig</h3>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_COLORS.map((preset) => {
                  const isActive =
                    !design.gradient &&
                    design.start.toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      title={preset.name}
                      aria-label={preset.name}
                      style={{ backgroundColor: preset.hex }}
                      onClick={() => onChangeDesign({ start: preset.hex, gradient: false })}
                      className={`h-7 w-7 rounded-full border transition cursor-pointer ${
                        isActive
                          ? 'ring-2 ring-offset-1 ring-violet-600 border-violet-500 scale-105'
                          : 'border-slate-300 hover:scale-105'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Farbverläufe */}
            <div>
              <h3 className="font-bold text-slate-800 mb-2">Farbverläufe</h3>
              <div className="grid grid-cols-2 gap-1.5">
                {gradients.map(([name, start, end]) => {
                  const isActive =
                    design.gradient &&
                    design.start.toLowerCase() === start.toLowerCase() &&
                    design.end.toLowerCase() === end.toLowerCase();
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => onChangeDesign({ start, end, gradient: true })}
                      className={`border rounded-xl p-1.5 text-left transition cursor-pointer ${
                        isActive
                          ? 'border-violet-500 bg-violet-50/50 ring-1 ring-violet-400'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <span
                        className="block h-3.5 rounded-md mb-1 border border-black/5"
                        style={{ background: `linear-gradient(120deg,${start},${end})` }}
                      />
                      <span className="text-[11px] font-medium text-slate-700">{name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Eigene Farben */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                  <input
                    type="color"
                    value={design.start}
                    onChange={(e) => onChangeDesign({ start: e.target.value })}
                    className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                  />
                  <span>Grundfarbe</span>
                </label>
                {design.gradient ? (
                  <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                    <input
                      type="color"
                      value={design.end}
                      onChange={(e) => onChangeDesign({ end: e.target.value })}
                      className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                    />
                    <span>Endfarbe</span>
                  </label>
                ) : (
                  <button
                    type="button"
                    onClick={() => onChangeDesign({ gradient: true })}
                    className="text-[11px] font-semibold text-violet-700 hover:underline cursor-pointer"
                  >
                    + Verlauf aktivieren
                  </button>
                )}
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between text-slate-600">
                  <span>Deckkraft</span>
                  <span className="font-semibold text-slate-800">{design.opacity} %</span>
                </div>
                <input
                  className="block w-full accent-violet-600"
                  type="range"
                  min="0"
                  max="100"
                  value={design.opacity}
                  onChange={(e) => onChangeDesign({ opacity: Number(e.target.value) })}
                />
              </label>

              {design.gradient && (
                <label className="block space-y-1">
                  <div className="flex justify-between text-slate-600">
                    <span>Verlaufsintensität</span>
                    <span className="font-semibold text-slate-800">{design.intensity} %</span>
                  </div>
                  <input
                    className="block w-full accent-violet-600"
                    type="range"
                    min="0"
                    max="100"
                    value={design.intensity}
                    onChange={(e) => onChangeDesign({ intensity: Number(e.target.value) })}
                  />
                </label>
              )}
            </div>

            {/* Material-Textur */}
            <div className="space-y-2 pt-1 border-t border-slate-100">
              <h3 className="font-bold text-slate-800">Papier- &amp; Material-Textur</h3>
              <div className="grid grid-cols-3 gap-1">
                {PAPER_TEXTURES.map((t) => {
                  const active = (design.texture || 'none') === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onChangeDesign({ texture: t.id })}
                      className={`px-2 py-1.5 rounded-xl border text-[11px] font-medium transition cursor-pointer ${
                        active
                          ? 'border-violet-500 bg-violet-50 text-violet-800 font-semibold'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hintergrund-Fläche (Rundbogen, Spalte, Wellen) */}
            <div className="space-y-2 pt-1 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-800">Hintergrund-Fläche</h3>
                {(design.backdropStyle || 'none') !== 'none' && (
                  <label className="flex items-center gap-1 text-[10px] text-slate-600 cursor-pointer">
                    <span>Farbe</span>
                    <input
                      type="color"
                      value={design.backdropColor || '#FBF7F0'}
                      onChange={(e) => onChangeDesign({ backdropColor: e.target.value })}
                      className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                    />
                  </label>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {BACKDROP_STYLES.map((b) => {
                  const active = (design.backdropStyle || 'none') === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() =>
                        onChangeDesign({
                          backdropStyle: b.id,
                          backdropColor: design.backdropColor || '#FBF7F0',
                        })
                      }
                      className={`px-2 py-1.5 rounded-xl border text-[11px] font-medium transition cursor-pointer ${
                        active
                          ? 'border-violet-500 bg-violet-50 text-violet-800 font-semibold'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {b.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dekorativer Seitenrahmen */}
            <div className="space-y-2 pt-1 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-800">Seitenrahmen</h3>
                {(design.cardFrame || 'none') !== 'none' && (
                  <label className="flex items-center gap-1 text-[10px] text-slate-600 cursor-pointer">
                    <span>Farbe</span>
                    <input
                      type="color"
                      value={design.cardFrameColor || '#C9A45C'}
                      onChange={(e) => onChangeDesign({ cardFrameColor: e.target.value })}
                      className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                    />
                  </label>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {PAGE_FRAMES.map((f) => {
                  const active = (design.cardFrame || 'none') === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() =>
                        onChangeDesign({
                          cardFrame: f.id,
                          cardFrameColor: design.cardFrameColor || '#C9A45C',
                        })
                      }
                      className={`px-2 py-1.5 rounded-xl border text-[11px] font-medium transition cursor-pointer ${
                        active
                          ? 'border-violet-500 bg-violet-50 text-violet-800 font-semibold'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Papier-Lineatur */}
            <div className="space-y-2 pt-1 border-t border-slate-100">
              <h3 className="font-bold text-slate-800">Papier-Lineatur</h3>
              <div className="grid grid-cols-2 gap-1.5">
                {PAPER_PATTERNS.map((p) => {
                  const active = (design.pattern || 'none') === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onChangeDesign({ pattern: p.id })}
                      className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-medium text-left transition cursor-pointer ${
                        active
                          ? 'border-violet-500 bg-violet-50 text-violet-800 font-semibold'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
              {design.pattern && design.pattern !== 'none' && (
                <label className="flex items-center gap-2 text-[11px] text-slate-600 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={design.patternPrint !== false}
                    onChange={(e) => onChangeDesign({ patternPrint: e.target.checked })}
                    className="rounded accent-violet-600"
                  />
                  <span>Lineatur beim Speichern/Drucken übernehmen</span>
                </label>
              )}
            </div>
          </fieldset>
        )}

        {activeTab === 'motifs' && (
          <fieldset disabled={design.locked} className="space-y-4 disabled:opacity-50">
            {/* Direktbearbeitung-Hinweis & Umschalter */}
            <div className="p-2.5 rounded-xl bg-violet-50/80 border border-violet-200/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-violet-900">
                <Move size={14} className="text-violet-600 shrink-0" />
                <span className="text-[11px] font-medium leading-tight">
                  {motifEditOnPage
                    ? 'Motive direkt auf der Seite ziehen, skalieren & drehen.'
                    : 'Seitenklicks bearbeiten Text & Formen.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onToggleMotifEditOnPage(!motifEditOnPage)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 transition cursor-pointer ${
                  motifEditOnPage
                    ? 'bg-violet-600 text-white'
                    : 'bg-white text-violet-700 border border-violet-300 hover:bg-violet-100'
                }`}
              >
                {motifEditOnPage ? 'Aktiv' : 'Aktivieren'}
              </button>
            </div>

            {/* Anlass & Motiv-Palette */}
            <div className="space-y-2">
              <label className="flex items-center justify-between gap-2 font-bold text-slate-800">
                <span>Anlass</span>
                <select
                  className="border border-slate-200 rounded-lg px-2 py-1 text-xs font-medium bg-white text-slate-800"
                  value={occasion}
                  onChange={(e) => setOccasion(e.target.value)}
                >
                  {Object.keys(occasions).map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex flex-wrap gap-1.5">
                {occasions[occasion].map(([symbol, label]) => (
                  <button
                    key={symbol}
                    type="button"
                    onClick={() => handleAddMotif(symbol)}
                    className="rounded-xl border border-slate-200 bg-white hover:border-violet-400 hover:bg-violet-50/60 px-2.5 py-1.5 text-xs font-medium text-slate-800 transition cursor-pointer flex items-center gap-1"
                  >
                    <span>{motifButtonIcon(symbol, label)}</span>
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Platzierte Motive auf dieser Seite */}
            {design.motifs.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-800">
                    Motive auf Seite {currentPage} ({design.motifs.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      onChangeDesign({ motifs: [] });
                      onSelectMotifIndex(-1);
                    }}
                    className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                  >
                    Alle entfernen
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {design.motifs.map((item, i) => {
                    const isSel = i === selectedMotifIndex;
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          onSelectMotifIndex(i);
                          onToggleMotifEditOnPage(true);
                        }}
                        className={`px-2 py-1 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
                          isSel
                            ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {i + 1}. {motifNames.get(item.symbol) ?? item.symbol}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Eigenschaften des ausgewählten Motivs */}
            {selectedMotif && (
              <div className="space-y-3 rounded-xl border border-violet-200 bg-violet-50/30 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">
                    {motifNames.get(selectedMotif.symbol) ?? selectedMotif.symbol}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title="Um 90° drehen"
                      onClick={() =>
                        updateSelectedMotif({
                          rotation: (((selectedMotif.rotation ?? 0) + 90) % 360 + 360) % 360,
                        })
                      }
                      className="p-1 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-violet-700 cursor-pointer"
                    >
                      <RotateCw size={12} />
                    </button>
                    <button
                      type="button"
                      title="Duplizieren"
                      onClick={handleDuplicateSelected}
                      className="p-1 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-violet-700 cursor-pointer"
                    >
                      <Copy size={12} />
                    </button>
                    <button
                      type="button"
                      title="Entfernen"
                      onClick={handleDeleteSelected}
                      className="p-1 rounded-lg bg-white border border-slate-200 text-rose-500 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>

                {!isLineArtSymbol(selectedMotif.symbol) && (
                  <label className="flex items-center justify-between gap-2 text-slate-700">
                    <span>Darstellung</span>
                    <select
                      className="border border-slate-200 rounded-lg px-2 py-1 bg-white text-xs"
                      value={selectedMotif.style ?? 'original'}
                      onChange={(e) =>
                        updateSelectedMotif({ style: e.target.value as Motif['style'] })
                      }
                    >
                      <option value="original">Originalfarben</option>
                      <option value="silhouette">Silhouette</option>
                    </select>
                  </label>
                )}

                {(isLineArtSymbol(selectedMotif.symbol) || selectedMotif.style === 'silhouette') && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-slate-700">
                      <span>Grafikfarbe</span>
                      <input
                        type="color"
                        value={selectedMotif.color ?? '#C9A45C'}
                        onChange={(e) => updateSelectedMotif({ color: e.target.value })}
                        className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {LINE_ART_QUICK_COLORS.map((c) => (
                        <button
                          key={c.hex}
                          type="button"
                          title={c.name}
                          style={{ backgroundColor: c.hex }}
                          onClick={() => updateSelectedMotif({ color: c.hex })}
                          className={`w-5 h-5 rounded-full border cursor-pointer ${
                            (selectedMotif.color ?? '').toLowerCase() === c.hex.toLowerCase()
                              ? 'ring-2 ring-violet-600 ring-offset-1 border-violet-500'
                              : 'border-slate-300'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                )}

                <label className="block space-y-1">
                  <div className="flex justify-between text-slate-600">
                    <span>Größe</span>
                    <span className="font-semibold text-slate-800">
                      {Math.round(selectedMotif.size * 100)} %
                    </span>
                  </div>
                  <input
                    className="block w-full accent-violet-600"
                    type="range"
                    min="4"
                    max="75"
                    value={Math.round(selectedMotif.size * 100)}
                    onChange={(e) =>
                      updateSelectedMotif({ size: Number(e.target.value) / 100 })
                    }
                  />
                </label>

                <div className="block space-y-1">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Drehung</span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={-180}
                        max={360}
                        step={1}
                        aria-label="Motivdrehung in Grad"
                        title="Gradzahl direkt eingeben"
                        value={Math.round(selectedMotif.rotation ?? 0)}
                        onKeyDown={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          const parsed = parseInt(e.target.value, 10);
                          if (!Number.isNaN(parsed)) {
                            const normalized = ((parsed % 360) + 360) % 360;
                            updateSelectedMotif({ rotation: normalized });
                          }
                        }}
                        className="w-14 px-1.5 py-0.5 rounded-md border border-slate-200 bg-white text-right font-mono text-xs font-semibold text-slate-800"
                      />
                      <span className="font-semibold text-slate-700">°</span>
                      {(selectedMotif.rotation ?? 0) !== 0 && (
                        <button
                          type="button"
                          onClick={() => updateSelectedMotif({ rotation: 0 })}
                          className="px-1 py-0.5 rounded hover:bg-slate-100 text-slate-500 hover:text-slate-800 cursor-pointer"
                          title="Auf 0° zurücksetzen"
                        >
                          ↺
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    className="block w-full accent-violet-600"
                    type="range"
                    min="0"
                    max="359"
                    value={Math.round(selectedMotif.rotation ?? 0)}
                    onChange={(e) =>
                      updateSelectedMotif({ rotation: Number(e.target.value) })
                    }
                  />
                </div>

                <label className="block space-y-1">
                  <div className="flex justify-between text-slate-600">
                    <span>Deckkraft</span>
                    <span className="font-semibold text-slate-800">
                      {selectedMotif.opacity ?? 100} %
                    </span>
                  </div>
                  <input
                    className="block w-full accent-violet-600"
                    type="range"
                    min="5"
                    max="100"
                    value={selectedMotif.opacity ?? 100}
                    onChange={(e) =>
                      updateSelectedMotif({ opacity: Number(e.target.value) })
                    }
                  />
                </label>
              </div>
            )}
          </fieldset>
        )}

        {activeTab === 'templates' && (
          <div className="space-y-4">
            {templatesContent ?? (
              <p className="text-slate-500 text-xs">
                Vorlagen werden geladen…
              </p>
            )}
          </div>
        )}

        {activeTab === 'layers' && (
          <div className="space-y-4">
            {layersContent ?? (
              <p className="text-slate-500 text-xs">
                Keine Elemente vorhanden.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="p-3 border-t border-slate-200/80 bg-[#F8F9FB] space-y-2">
        {numPages > 1 && (
          <button
            type="button"
            onClick={handleApplyAll}
            className={`w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              appliedAllFeedback
                ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-violet-50 hover:border-violet-300 hover:text-violet-700'
            }`}
          >
            {appliedAllFeedback ? (
              <>
                <Check size={14} />
                <span>Auf alle Seiten übernommen</span>
              </>
            ) : (
              <>
                <Layers size={14} />
                <span>Auf alle {numPages} Seiten anwenden</span>
              </>
            )}
          </button>
        )}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onResetPage}
            disabled={design.locked}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-40 transition cursor-pointer"
          >
            <RotateCcw size={13} />
            <span>Seite zurücksetzen</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-[#0071E3] hover:bg-[#0077ED] text-white shadow-xs transition cursor-pointer"
          >
            Fertig
          </button>
        </div>
      </div>
    </aside>
  );
};
