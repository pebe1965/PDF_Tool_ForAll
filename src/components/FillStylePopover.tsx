import React, { useState } from 'react';
import { X } from 'lucide-react';
import {
  STANDARD_SHAPE_COLORS,
  PASTEL_SHAPE_COLORS,
  SHAPE_GRADIENT_PRESETS,
  mixHexColors,
} from '../lib/shapeEngine';

export interface FillStyleValue {
  color: string;
  fillType: 'solid' | 'gradient';
  fillColorEnd?: string;
  fillGradientAngle?: number;
  fillOpacity: number;
}

interface FillStylePopoverProps {
  value: FillStyleValue;
  onChange: (next: FillStyleValue) => void;
  onClose: () => void;
  showRedactionOpacityHint?: boolean;
}

type FillTab = 'solid' | 'mix' | 'gradient';

export const FillStylePopover: React.FC<FillStylePopoverProps> = ({
  value,
  onChange,
  onClose,
  showRedactionOpacityHint = false,
}) => {
  const [activeTab, setActiveTab] = useState<FillTab>(
    value.fillType === 'gradient' ? 'gradient' : 'solid'
  );
  const [mixColorA, setMixColorA] = useState<string>(value.color || '#000000');
  const [mixColorB, setMixColorB] = useState<string>(value.fillColorEnd || '#FDE68A');
  const [mixRatio, setMixRatio] = useState<number>(50);

  const mixedHex = mixHexColors(mixColorA, mixColorB, mixRatio / 100);

  const applySolid = (hex: string) => {
    onChange({
      ...value,
      fillType: 'solid',
      color: hex,
    });
  };

  const applyGradient = (start: string, end: string, angle?: number) => {
    onChange({
      ...value,
      fillType: 'gradient',
      color: start,
      fillColorEnd: end,
      fillGradientAngle: angle !== undefined ? angle : value.fillGradientAngle ?? 135,
    });
  };

  return (
    <div
      className="mt-1.5 w-[330px] bg-white text-[#1D1D1F] rounded-2xl shadow-2xl border border-gray-200 p-3 z-50"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header & Tabs */}
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-0.5 bg-[#F5F5F7] p-0.5 rounded-xl border border-[#E8E8ED]">
          {(
            [
              { id: 'solid', label: 'Einfarbig' },
              { id: 'mix', label: 'Mischen' },
              { id: 'gradient', label: 'Hintergründe' },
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
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
          title="Schließen"
        >
          <X size={14} />
        </button>
      </div>

      {/* TAB: SOLID */}
      {activeTab === 'solid' && (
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
                  onClick={() => applySolid(hex)}
                  style={{ backgroundColor: hex }}
                  title={hex}
                  className={`w-7 h-7 rounded-lg border transition cursor-pointer ${
                    value.fillType !== 'gradient' &&
                    value.color.toLowerCase() === hex.toLowerCase()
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
                  onClick={() => applySolid(hex)}
                  style={{ backgroundColor: hex }}
                  title={hex}
                  className={`w-7 h-7 rounded-lg border transition cursor-pointer ${
                    value.fillType !== 'gradient' &&
                    value.color.toLowerCase() === hex.toLowerCase()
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
                value={value.color || '#000000'}
                onChange={(e) => applySolid(e.target.value)}
                className="w-7 h-7 rounded cursor-pointer border border-gray-200"
              />
              <span className="font-mono text-[11px] text-gray-500 uppercase">
                {value.color || '#000000'}
              </span>
            </label>
          </div>
        </div>
      )}

      {/* TAB: MIX */}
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
              <span className="font-mono">
                {100 - mixRatio}% / {mixRatio}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={mixRatio}
              onChange={(e) => {
                const next = parseInt(e.target.value, 10);
                setMixRatio(next);
                applySolid(mixHexColors(mixColorA, mixColorB, next / 100));
              }}
              className="w-full accent-[#0071E3] cursor-pointer"
            />
          </div>

          <div className="flex items-center gap-2">
            <div
              className="h-9 flex-1 rounded-xl border border-gray-200 flex items-center justify-center text-[11px] font-mono font-bold shadow-inner"
              style={{ backgroundColor: mixedHex, color: '#1D1D1F' }}
            >
              <span className="bg-white/80 px-2 py-0.5 rounded-md">{mixedHex}</span>
            </div>
            <button
              type="button"
              onClick={() => applySolid(mixedHex)}
              className="h-9 px-3 rounded-xl bg-[#0071E3] hover:bg-[#0077ED] text-white text-xs font-semibold transition cursor-pointer"
            >
              Übernehmen
            </button>
          </div>

          <button
            type="button"
            onClick={() => applyGradient(mixColorA, mixColorB)}
            className="w-full py-1.5 rounded-xl bg-[#F5F5F7] hover:bg-blue-50 hover:text-[#0071E3] text-xs font-semibold text-gray-700 border border-gray-200 transition cursor-pointer"
          >
            Als Farbverlauf (A → B) verwenden
          </button>
        </div>
      )}

      {/* TAB: GRADIENTS */}
      {activeTab === 'gradient' && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-4 gap-1.5">
            {SHAPE_GRADIENT_PRESETS.map((preset) => {
              const isActivePreset =
                value.fillType === 'gradient' &&
                value.color === preset.start &&
                value.fillColorEnd === preset.end;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyGradient(preset.start, preset.end, preset.angle)}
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

          <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-gray-700 cursor-pointer">
              <span>Start</span>
              <input
                type="color"
                value={value.color || '#0071E3'}
                onChange={(e) => applyGradient(e.target.value, value.fillColorEnd || '#38BDF8')}
                className="w-6 h-6 rounded cursor-pointer border border-gray-200"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-gray-700 cursor-pointer">
              <span>Ende</span>
              <input
                type="color"
                value={value.fillColorEnd || '#38BDF8'}
                onChange={(e) => applyGradient(value.color || '#0071E3', e.target.value)}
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
                value={value.fillGradientAngle ?? 135}
                onChange={(e) =>
                  applyGradient(
                    value.color || '#0071E3',
                    value.fillColorEnd || '#38BDF8',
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
                value={value.fillGradientAngle ?? 135}
                onKeyDown={(e) => e.stopPropagation()}
                onChange={(e) => {
                  const parsed = parseInt(e.target.value, 10);
                  if (!Number.isNaN(parsed)) {
                    applyGradient(
                      value.color || '#0071E3',
                      value.fillColorEnd || '#38BDF8',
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
      )}

      {/* Opacity Slider */}
      <div className="mt-3 pt-2.5 border-t border-gray-200">
        <div className="flex items-center justify-between text-[11px] font-semibold text-gray-700 mb-1">
          <span>Deckkraft</span>
          <span className="font-mono text-[#0071E3]">{value.fillOpacity} %</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={value.fillOpacity}
          onChange={(e) =>
            onChange({ ...value, fillOpacity: parseInt(e.target.value, 10) })
          }
          className="w-full accent-[#0071E3] cursor-pointer"
          title="Deckkraft stufenlos einstellen (0 % – 100 %)"
        />
        {showRedactionOpacityHint && value.fillOpacity < 100 && (
          <p className="text-[10px] text-amber-700 mt-1">
            Hinweis: Unter 100 % bleibt darunterliegender Inhalt sichtbar (für sichere DSGVO-Schwärzung 100 % wählen).
          </p>
        )}
      </div>
    </div>
  );
};
