import React, { useState } from 'react';
import {
  Copy,
  ArrowDown,
  ArrowUp,
  Trash2,
  Palette,
  RotateCw,
  ArrowRight,
  ArrowLeft,
  ArrowLeftRight,
  Plus,
  Minus,
  Spline,
  X,
} from 'lucide-react';
import type { ShapeAnnotation } from '../types/pdf';
import {
  STANDARD_SHAPE_COLORS,
  PASTEL_SHAPE_COLORS,
  SHAPE_GRADIENT_PRESETS,
  mixHexColors,
  getShapeFillCss,
  getArrowPoints,
  addArrowControlPoint,
  removeArrowControlPoint,
} from '../lib/shapeEngine';

interface ShapeStylePanelProps {
  shape: ShapeAnnotation;
  onUpdate: (updated: ShapeAnnotation) => void;
  onDelete: (id: string) => void;
  onDuplicate?: (shape: ShapeAnnotation) => void;
  onReorder?: (id: string, dir: 'bringToFront' | 'sendToBack') => void;
}

type StyleTab = 'solid' | 'mix' | 'gradient' | 'stroke';

export const ShapeStylePanel: React.FC<ShapeStylePanelProps> = ({
  shape,
  onUpdate,
  onDelete,
  onDuplicate,
  onReorder,
}) => {
  const isCheckCross = shape.shapeType === 'check' || shape.shapeType === 'cross';
  const isArrow = shape.shapeType === 'arrow';
  const isLine = shape.shapeType === 'line';
  const isBoxShape = !isCheckCross && !isArrow && !isLine;
  const canRotate = !isCheckCross;

  const [showStyleCard, setShowStyleCard] = useState(false);
  const [activeTab, setActiveTab] = useState<StyleTab>(isBoxShape ? 'solid' : 'stroke');
  const [mixColorA, setMixColorA] = useState<string>(shape.fillColor || shape.color || '#0071E3');
  const [mixColorB, setMixColorB] = useState<string>(shape.fillColorEnd || '#FDE68A');
  const [mixRatio, setMixRatio] = useState<number>(50);

  const strokeW = shape.strokeWidth !== undefined ? shape.strokeWidth : isArrow ? 2.5 : 2;
  const isFilled = !!shape.isFilled;
  const fillOpacity = shape.fillOpacity !== undefined ? shape.fillOpacity : 100;
  const borderRadius = shape.borderRadius || 0;
  const rotation = shape.rotation || 0;
  const arrowDir = shape.arrowDirection || 'end';
  const arrowPoints = isArrow ? getArrowPoints(shape) : [];
  const arrowCurved = shape.arrowCurved !== false;

  const mixedHex = mixHexColors(mixColorA, mixColorB, mixRatio / 100);
  const fillPreviewBg = isBoxShape
    ? isFilled
      ? getShapeFillCss(shape)
      : 'transparent'
    : shape.color || '#0071E3';

  const applySolidFill = (hex: string) => {
    onUpdate({
      ...shape,
      isFilled: true,
      fillType: 'solid',
      fillColor: hex,
    });
  };

  const applyGradientFill = (start: string, end: string, angle?: number) => {
    onUpdate({
      ...shape,
      isFilled: true,
      fillType: 'gradient',
      fillColor: start,
      fillColorEnd: end,
      fillGradientAngle: angle !== undefined ? angle : shape.fillGradientAngle ?? 135,
    });
  };

  const applyStrokeColor = (hex: string) => {
    onUpdate({
      ...shape,
      color: hex,
    });
  };

  const placeBelow = shape.y < 0.12;

  return (
    <div
      className={`absolute ${placeBelow ? 'top-full mt-2' : '-top-12'} left-0 z-50`}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Compact Floating Quick Bar */}
      <div className="flex items-center gap-1.5 bg-[#1D1D1F] text-white px-2.5 py-1.5 rounded-xl shadow-xl text-xs whitespace-nowrap">
        {/* Colors & Background Trigger */}
        <button
          type="button"
          onClick={() => setShowStyleCard((s) => !s)}
          className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
            showStyleCard
              ? 'bg-[#0071E3] text-white'
              : 'bg-white/10 hover:bg-white/20 text-white'
          }`}
          title={
            isBoxShape
              ? 'Farbpalette, Pastellfarben, Farben mischen, Hintergründe & Deckkraft'
              : 'Farbpalette, Pastellfarben & Farben mischen'
          }
        >
          <span
            className="w-3.5 h-3.5 rounded-full border border-white/80 shrink-0"
            style={{
              background: fillPreviewBg === 'transparent' ? shape.color || '#0071E3' : fillPreviewBg,
            }}
          />
          <Palette size={12} />
          <span>{isBoxShape ? 'Farben & Hintergrund' : 'Farbe'}</span>
        </button>

        {/* Fill Toggle for Rect & Circle */}
        {isBoxShape && (
          <button
            type="button"
            onClick={() => {
              const nextFilled = !isFilled;
              const nextStroke = !nextFilled && strokeW === 0 ? 2 : strokeW;
              onUpdate({
                ...shape,
                isFilled: nextFilled,
                fillColor: shape.fillColor || shape.color || '#DBEAFE',
                strokeWidth: nextStroke,
              });
            }}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
              isFilled
                ? 'bg-[#0071E3] text-white'
                : 'bg-white/10 hover:bg-white/20 text-gray-200'
            }`}
            title={isFilled ? 'Hintergrund gefüllt (Klicken für nur Rahmen)' : 'Nur Rahmen (Klicken für Hintergrund füllen)'}
          >
            {isFilled ? 'Gefüllt' : 'Rahmen'}
          </button>
        )}

        <div className="w-[1px] h-4 bg-white/20 mx-0.5" />

        {/* Continuous Stroke Width Slider */}
        <label className="flex items-center gap-1.5 text-[11px] text-gray-300 select-none">
          <span>{isBoxShape ? 'Rahmen' : 'Stärke'}</span>
          <input
            type="range"
            min={isBoxShape ? 0 : 1}
            max={20}
            step={0.5}
            value={strokeW}
            onChange={(e) => {
              const nextW = parseFloat(e.target.value);
              const nextFilled = isBoxShape && nextW === 0 && !isFilled ? true : isFilled;
              onUpdate({ ...shape, strokeWidth: nextW, isFilled: nextFilled });
            }}
            className="w-16 accent-[#0071E3] cursor-pointer"
            title="Stufenlose Strich- bzw. Rahmenstärke"
          />
          <span className="font-mono text-[10px] w-7 text-right text-white">
            {strokeW === 0 ? '0' : `${strokeW}`}px
          </span>
        </label>

        {/* Continuous Corner Radius Slider for Rect */}
        {shape.shapeType === 'rect' && (
          <>
            <div className="w-[1px] h-4 bg-white/20 mx-0.5" />
            <label className="flex items-center gap-1.5 text-[11px] text-gray-300 select-none">
              <span>Ecken</span>
              <input
                type="range"
                min={0}
                max={60}
                step={1}
                value={borderRadius}
                onChange={(e) =>
                  onUpdate({ ...shape, borderRadius: parseInt(e.target.value, 10) })
                }
                className="w-14 accent-[#0071E3] cursor-pointer"
                title="Ecken stufenlos abrunden"
              />
              <span className="font-mono text-[10px] w-6 text-right text-white">
                {borderRadius}
              </span>
            </label>
          </>
        )}

        {/* Shadow toggle for all box/design shapes */}
        {isBoxShape && (
          <>
            <div className="w-[1px] h-4 bg-white/20 mx-0.5" />
            <button
              type="button"
              onClick={() => onUpdate({ ...shape, hasShadow: !shape.hasShadow })}
              className={`px-2 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                shape.hasShadow
                  ? 'bg-[#0071E3] text-white'
                  : 'bg-white/10 text-gray-300 hover:bg-white/20 hover:text-white'
              }`}
              title="Schatten hinter der Form ein- oder ausschalten"
            >
              Schatten
            </button>
          </>
        )}

        {/* Line Style Selector for 'line' */}
        {isLine && (
          <>
            <div className="w-[1px] h-4 bg-white/20 mx-0.5" />
            <div className="flex items-center bg-white/10 rounded-lg p-0.5">
              {(
                [
                  { id: 'solid', label: '━━', title: 'Durchgezogen' },
                  { id: 'dashed', label: '╌╌', title: 'Gestrichelt' },
                  { id: 'dotted', label: '····', title: 'Gepunktet' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onUpdate({ ...shape, lineStyle: st.id })}
                  className={`px-1.5 py-0.5 rounded text-[11px] font-bold transition cursor-pointer ${
                    (shape.lineStyle || 'solid') === st.id
                      ? 'bg-[#0071E3] text-white'
                      : 'text-gray-300 hover:text-white'
                  }`}
                  title={`Linienstil: ${st.title}`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </>
        )}

        {/* Continuous Rotation Slider + manual degree input + 90° step for all shapes, lines & arrows */}
        {canRotate && (
          <>
            <div className="w-[1px] h-4 bg-white/20 mx-0.5" />
            <div className="flex items-center gap-1 text-[11px] text-gray-300 select-none">
              <RotateCw size={11} className="text-gray-400 shrink-0" />
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={rotation}
                onChange={(e) =>
                  onUpdate({ ...shape, rotation: parseInt(e.target.value, 10) })
                }
                className="w-14 accent-[#0071E3] cursor-pointer"
                title="Form stufenlos drehen (-180° bis +180°)"
              />
              <div className="flex items-center bg-white/10 rounded px-1 py-0.5">
                <input
                  type="number"
                  min={-180}
                  max={180}
                  step={1}
                  aria-label="Drehung in Grad"
                  title="Gradzahl direkt eingeben (-180 bis 180)"
                  value={rotation}
                  onKeyDown={(e) => e.stopPropagation()}
                  onChange={(e) => {
                    const parsed = parseInt(e.target.value, 10);
                    if (!Number.isNaN(parsed)) {
                      onUpdate({ ...shape, rotation: Math.max(-180, Math.min(180, parsed)) });
                    }
                  }}
                  className="w-10 bg-transparent text-white font-mono text-[10px] text-right outline-none"
                />
                <span className="text-[10px] text-gray-300 ml-0.5">°</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = (((rotation + 90 + 180) % 360) + 360) % 360 - 180;
                  onUpdate({ ...shape, rotation: next === -180 ? 180 : next });
                }}
                className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-semibold text-gray-200 hover:text-white cursor-pointer"
                title="Um 90° weiterdrehen"
              >
                +90°
              </button>
              {rotation !== 0 && (
                <button
                  type="button"
                  onClick={() => onUpdate({ ...shape, rotation: 0 })}
                  className="px-1 py-0.5 rounded hover:bg-white/20 text-[11px] text-gray-300 hover:text-white cursor-pointer"
                  title="Drehung auf 0° zurücksetzen"
                >
                  ↺
                </button>
              )}
            </div>
          </>
        )}

        {/* Arrow-specific Controls: Direction, Points, Curve */}
        {isArrow && (
          <>
            <div className="w-[1px] h-4 bg-white/20 mx-0.5" />

            {/* Direction Buttons: →, ←, ↔ */}
            <div className="flex items-center bg-white/10 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => onUpdate({ ...shape, arrowDirection: 'start' })}
                className={`p-1 rounded transition cursor-pointer ${
                  arrowDir === 'start' ? 'bg-[#0071E3] text-white' : 'text-gray-300 hover:text-white'
                }`}
                title="Pfeilrichtung: nach links / umgekehrt (←)"
              >
                <ArrowLeft size={12} />
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ ...shape, arrowDirection: 'end' })}
                className={`p-1 rounded transition cursor-pointer ${
                  arrowDir === 'end' ? 'bg-[#0071E3] text-white' : 'text-gray-300 hover:text-white'
                }`}
                title="Pfeilrichtung: nach rechts / normal (→)"
              >
                <ArrowRight size={12} />
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ ...shape, arrowDirection: 'both' })}
                className={`p-1 rounded transition cursor-pointer ${
                  arrowDir === 'both' ? 'bg-[#0071E3] text-white' : 'text-gray-300 hover:text-white'
                }`}
                title="Pfeilrichtung: beide Seiten (↔)"
              >
                <ArrowLeftRight size={12} />
              </button>
            </div>

            <div className="w-[1px] h-4 bg-white/20 mx-0.5" />

            {/* Control Points Add / Remove & Curve Toggle */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={arrowPoints.length >= 8}
                onClick={() =>
                  onUpdate({
                    ...shape,
                    arrowPoints: addArrowControlPoint(arrowPoints),
                    arrowCurved: shape.arrowCurved !== undefined ? shape.arrowCurved : true,
                  })
                }
                className="flex items-center gap-0.5 px-1.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-[11px] font-semibold transition cursor-pointer"
                title="Weiteren Biegepunkt auf der Pfeillinie hinzufügen (bis zu 8 Punkte)"
              >
                <Plus size={11} />
                <span>Punkt</span>
              </button>

              {arrowPoints.length > 2 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate({
                        ...shape,
                        arrowPoints: removeArrowControlPoint(arrowPoints),
                      })
                    }
                    className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-gray-200 transition cursor-pointer"
                    title="Letzten Biegepunkt entfernen"
                  >
                    <Minus size={11} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdate({ ...shape, arrowCurved: !arrowCurved })}
                    className={`flex items-center gap-1 px-1.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                      arrowCurved
                        ? 'bg-[#0071E3] text-white'
                        : 'bg-white/10 hover:bg-white/20 text-gray-200'
                    }`}
                    title={arrowCurved ? 'Weiche Kurve (Klicken für gerade Knicke)' : 'Gerade Knicke (Klicken für weiche Kurve)'}
                  >
                    <Spline size={11} />
                    <span>{arrowCurved ? 'Weich' : 'Eckig'}</span>
                  </button>
                </>
              )}
            </div>
          </>
        )}

        {/* Quick Rect Layout Helpers */}
        {shape.shapeType === 'rect' && (
          <>
            <div className="w-[1px] h-4 bg-white/20 mx-0.5" />
            <button
              type="button"
              onClick={() => onUpdate({ ...shape, x: 0, width: 1.0 })}
              className="px-1.5 py-0.5 rounded text-[11px] font-medium hover:bg-white/20 text-gray-200 hover:text-white transition cursor-pointer"
              title="Über die gesamte Seitenbreite spannen (100 %)"
            >
              100 %
            </button>
            <button
              type="button"
              onClick={() => onUpdate({ ...shape, y: 0 })}
              className="px-1.5 py-0.5 rounded text-[11px] font-medium hover:bg-white/20 text-gray-200 hover:text-white transition cursor-pointer"
              title="Ganz nach oben an den Seitenrand anheften"
            >
              Oben
            </button>
          </>
        )}

        <div className="w-[1px] h-4 bg-white/20 mx-0.5" />

        {onDuplicate && (
          <button
            type="button"
            onClick={() => onDuplicate(shape)}
            className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white cursor-pointer"
            title="Duplizieren"
          >
            <Copy size={12} />
          </button>
        )}
        {onReorder && (
          <>
            <button
              type="button"
              onClick={() => onReorder(shape.id, 'sendToBack')}
              className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white cursor-pointer"
              title="Ebene: Ganz nach hinten"
            >
              <ArrowDown size={12} />
            </button>
            <button
              type="button"
              onClick={() => onReorder(shape.id, 'bringToFront')}
              className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white cursor-pointer"
              title="Ebene: Ganz nach vorne"
            >
              <ArrowUp size={12} />
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => onDelete(shape.id)}
          className="p-1 hover:bg-red-500 rounded text-red-300 hover:text-white cursor-pointer"
          title="Löschen"
        >
          <Trash2 size={12} />
        </button>
      </div>

      {/* Expandable Colors, Mixer, Gradients & Opacity Popover */}
      {showStyleCard && (
        <div className="mt-1.5 w-[340px] bg-white text-[#1D1D1F] rounded-2xl shadow-2xl border border-gray-200 p-3 z-40">
          {/* Header & Tabs */}
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-0.5 bg-[#F5F5F7] p-0.5 rounded-xl border border-[#E8E8ED]">
              {isBoxShape ? (
                <>
                  {(
                    [
                      { id: 'solid', label: 'Einfarbig' },
                      { id: 'mix', label: 'Mischen' },
                      { id: 'gradient', label: 'Hintergründe' },
                      { id: 'stroke', label: 'Rahmen' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                        activeTab === t.id
                          ? 'bg-white text-[#0071E3] shadow-xs'
                          : 'text-gray-600 hover:text-black'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </>
              ) : (
                <>
                  {(
                    [
                      { id: 'stroke', label: 'Farben' },
                      { id: 'mix', label: 'Mischen' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                        activeTab === t.id
                          ? 'bg-white text-[#0071E3] shadow-xs'
                          : 'text-gray-600 hover:text-black'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowStyleCard(false)}
              className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
              title="Schließen"
            >
              <X size={14} />
            </button>
          </div>

          {/* TAB: SOLID FILL (rect & circle) */}
          {activeTab === 'solid' && isBoxShape && (
            <div className="space-y-2.5">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1.5">
                  Klassische Farben
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {STANDARD_SHAPE_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => applySolidFill(hex)}
                      style={{ backgroundColor: hex }}
                      title={hex}
                      className={`w-7 h-7 rounded-lg border transition cursor-pointer ${
                        isFilled && shape.fillType !== 'gradient' && (shape.fillColor || shape.color) === hex
                          ? 'ring-2 ring-[#0071E3] ring-offset-1 border-white scale-105'
                          : 'border-gray-200 hover:scale-105'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1.5">
                  Pastellfarben
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {PASTEL_SHAPE_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => applySolidFill(hex)}
                      style={{ backgroundColor: hex }}
                      title={hex}
                      className={`w-7 h-7 rounded-lg border transition cursor-pointer ${
                        isFilled && shape.fillType !== 'gradient' && (shape.fillColor || shape.color) === hex
                          ? 'ring-2 ring-[#0071E3] ring-offset-1 border-white scale-105'
                          : 'border-gray-200 hover:scale-105'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-gray-100">
                <label className="flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
                  <span>Eigene Farbe:</span>
                  <input
                    type="color"
                    value={shape.fillColor || shape.color || '#0071E3'}
                    onChange={(e) => applySolidFill(e.target.value)}
                    className="w-7 h-7 rounded cursor-pointer border border-gray-200"
                  />
                  <span className="font-mono text-[11px] text-gray-500 uppercase">
                    {shape.fillColor || shape.color || '#0071E3'}
                  </span>
                </label>
                {isFilled && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate({
                        ...shape,
                        isFilled: false,
                        strokeWidth: strokeW === 0 ? 2 : strokeW,
                      })
                    }
                    className="text-[11px] font-semibold text-gray-500 hover:text-red-600 cursor-pointer"
                  >
                    Ohne Füllung
                  </button>
                )}
              </div>
            </div>
          )}

          {/* TAB: COLOR MIXER */}
          {activeTab === 'mix' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <label className="flex items-center gap-2 bg-[#F5F5F7] rounded-xl p-2 cursor-pointer">
                  <input
                    type="color"
                    value={mixColorA}
                    onChange={(e) => setMixColorA(e.target.value)}
                    className="w-7 h-7 rounded cursor-pointer border border-gray-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold text-gray-500">Farbe A</div>
                    <div className="font-mono text-[11px] text-gray-700 uppercase">{mixColorA}</div>
                  </div>
                </label>
                <label className="flex items-center gap-2 bg-[#F5F5F7] rounded-xl p-2 cursor-pointer">
                  <input
                    type="color"
                    value={mixColorB}
                    onChange={(e) => setMixColorB(e.target.value)}
                    className="w-7 h-7 rounded cursor-pointer border border-gray-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold text-gray-500">Farbe B</div>
                    <div className="font-mono text-[11px] text-gray-700 uppercase">{mixColorB}</div>
                  </div>
                </label>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] font-medium text-gray-600 mb-1">
                  <span>Mischverhältnis</span>
                  <span className="font-mono">{100 - mixRatio}% / {mixRatio}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={mixRatio}
                  onChange={(e) => {
                    const next = parseInt(e.target.value, 10);
                    setMixRatio(next);
                    const liveHex = mixHexColors(mixColorA, mixColorB, next / 100);
                    if (isBoxShape) {
                      applySolidFill(liveHex);
                    } else {
                      applyStrokeColor(liveHex);
                    }
                  }}
                  className="w-full accent-[#0071E3] cursor-pointer"
                />
              </div>

              {/* Mixed result preview + apply buttons */}
              <div className="flex items-center gap-2">
                <div
                  className="h-9 flex-1 rounded-xl border border-gray-200 flex items-center justify-center text-[11px] font-mono font-bold shadow-inner"
                  style={{ backgroundColor: mixedHex, color: '#1D1D1F' }}
                >
                  <span className="bg-white/80 px-2 py-0.5 rounded-md">{mixedHex}</span>
                </div>
                <button
                  type="button"
                  onClick={() => (isBoxShape ? applySolidFill(mixedHex) : applyStrokeColor(mixedHex))}
                  className="h-9 px-3 rounded-xl bg-[#0071E3] hover:bg-[#0077ED] text-white text-xs font-semibold transition cursor-pointer"
                >
                  Übernehmen
                </button>
              </div>

              {isBoxShape && (
                <button
                  type="button"
                  onClick={() => applyGradientFill(mixColorA, mixColorB)}
                  className="w-full py-1.5 rounded-xl bg-[#F5F5F7] hover:bg-blue-50 hover:text-[#0071E3] text-xs font-semibold text-gray-700 border border-gray-200 transition cursor-pointer"
                >
                  Als Farbverlauf (A → B) verwenden
                </button>
              )}
            </div>
          )}

          {/* TAB: GRADIENT BACKGROUNDS (rect & circle) */}
          {activeTab === 'gradient' && isBoxShape && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-4 gap-1.5">
                {SHAPE_GRADIENT_PRESETS.map((preset) => {
                  const isActivePreset =
                    isFilled &&
                    shape.fillType === 'gradient' &&
                    shape.fillColor === preset.start &&
                    shape.fillColorEnd === preset.end;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyGradientFill(preset.start, preset.end, preset.angle)}
                      className={`h-11 rounded-xl border p-1 flex items-end justify-center text-[10px] font-semibold transition cursor-pointer overflow-hidden ${
                        isActivePreset
                          ? 'ring-2 ring-[#0071E3] ring-offset-1 border-white'
                          : 'border-gray-200 hover:scale-[1.03]'
                      }`}
                      style={{
                        background: `linear-gradient(${preset.angle}deg, ${preset.start}, ${preset.end})`,
                      }}
                      title={preset.name}
                    >
                      <span className="bg-white/80 text-gray-800 px-1.5 py-0.2 rounded truncate max-w-full">
                        {preset.name}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Custom Gradient Colors + Angle */}
              <div className="pt-2 border-t border-gray-100 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-[11px] font-medium text-gray-700 cursor-pointer">
                    <span>Start</span>
                    <input
                      type="color"
                      value={shape.fillColor || '#0071E3'}
                      onChange={(e) =>
                        applyGradientFill(e.target.value, shape.fillColorEnd || '#38BDF8')
                      }
                      className="w-6 h-6 rounded cursor-pointer border border-gray-200"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 text-[11px] font-medium text-gray-700 cursor-pointer">
                    <span>Ende</span>
                    <input
                      type="color"
                      value={shape.fillColorEnd || '#38BDF8'}
                      onChange={(e) =>
                        applyGradientFill(shape.fillColor || '#0071E3', e.target.value)
                      }
                      className="w-6 h-6 rounded cursor-pointer border border-gray-200"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 text-[11px] font-medium text-gray-700 flex-1 justify-end">
                    <span>Winkel</span>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={5}
                      value={shape.fillGradientAngle ?? 135}
                      onChange={(e) =>
                        applyGradientFill(
                          shape.fillColor || '#0071E3',
                          shape.fillColorEnd || '#38BDF8',
                          parseInt(e.target.value, 10)
                        )
                      }
                      className="w-16 accent-[#0071E3] cursor-pointer"
                    />
                    <input
                      type="number"
                      min={0}
                      max={360}
                      step={1}
                      aria-label="Verlaufswinkel in Grad"
                      value={shape.fillGradientAngle ?? 135}
                      onKeyDown={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const parsed = parseInt(e.target.value, 10);
                        if (!Number.isNaN(parsed)) {
                          applyGradientFill(
                            shape.fillColor || '#0071E3',
                            shape.fillColorEnd || '#38BDF8',
                            Math.max(0, Math.min(360, parsed))
                          );
                        }
                      }}
                      className="w-11 px-1 py-0.5 rounded border border-gray-200 bg-white font-mono text-[10px] text-right text-gray-800"
                    />
                    <span className="text-[10px] text-gray-500">°</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* TAB: STROKE / LINE COLOR */}
          {activeTab === 'stroke' && (
            <div className="space-y-2.5">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1.5">
                  Klassische Farben
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {STANDARD_SHAPE_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => applyStrokeColor(hex)}
                      style={{ backgroundColor: hex }}
                      title={hex}
                      className={`w-7 h-7 rounded-lg border transition cursor-pointer ${
                        shape.color === hex
                          ? 'ring-2 ring-[#0071E3] ring-offset-1 border-white scale-105'
                          : 'border-gray-200 hover:scale-105'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1.5">
                  Pastellfarben
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {PASTEL_SHAPE_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => applyStrokeColor(hex)}
                      style={{ backgroundColor: hex }}
                      title={hex}
                      className={`w-7 h-7 rounded-lg border transition cursor-pointer ${
                        shape.color === hex
                          ? 'ring-2 ring-[#0071E3] ring-offset-1 border-white scale-105'
                          : 'border-gray-200 hover:scale-105'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-gray-100">
                <label className="flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
                  <span>Eigene Farbe:</span>
                  <input
                    type="color"
                    value={shape.color || '#0071E3'}
                    onChange={(e) => applyStrokeColor(e.target.value)}
                    className="w-7 h-7 rounded cursor-pointer border border-gray-200"
                  />
                  <span className="font-mono text-[11px] text-gray-500 uppercase">
                    {shape.color || '#0071E3'}
                  </span>
                </label>
                {isBoxShape && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate({
                        ...shape,
                        strokeWidth: 0,
                        isFilled: true,
                        fillColor: shape.fillColor || shape.color || '#DBEAFE',
                      })
                    }
                    className="text-[11px] font-semibold text-gray-500 hover:text-red-600 cursor-pointer"
                  >
                    Ohne Rahmen
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Background Opacity Slider (always accessible for rect & circle) */}
          {isBoxShape && (
            <div className="mt-3 pt-2.5 border-t border-gray-200">
              <div className="flex items-center justify-between text-[11px] font-semibold text-gray-700 mb-1">
                <span>Deckkraft Hintergrund</span>
                <span className="font-mono text-[#0071E3]">{fillOpacity} %</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={fillOpacity}
                onChange={(e) => {
                  const nextOpacity = parseInt(e.target.value, 10);
                  onUpdate({
                    ...shape,
                    isFilled: true,
                    fillColor: shape.fillColor || shape.color || '#DBEAFE',
                    fillOpacity: nextOpacity,
                  });
                }}
                className="w-full accent-[#0071E3] cursor-pointer"
                title="Deckkraft des Hintergrunds stufenlos einstellen (0 % – 100 %)"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
