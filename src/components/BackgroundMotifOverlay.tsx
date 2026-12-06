import React, { useEffect, useRef, useState } from 'react';
import { Copy, RotateCw, Trash2 } from 'lucide-react';
import { alignAxis, alignmentTargets } from '../lib/alignment';
import { AlignmentGuides, type GuidePosition } from './AlignmentGuides';
import type { Motif, PageDesign } from '../lib/pageDesign';

interface BackgroundMotifOverlayProps {
  design: PageDesign;
  pageWidth: number;
  pageHeight: number;
  guidesEnabled: boolean;
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
  onChangeDesign: (patch: Partial<PageDesign>) => void;
}

type DragState =
  | {
      kind: 'move';
      pointerId: number;
      index: number;
      offsetX: number; // normalized
      offsetY: number; // normalized
    }
  | {
      kind: 'resize';
      pointerId: number;
      index: number;
      cx: number; // px
      cy: number; // px
      startDist: number; // px
      startSize: number; // normalized
    }
  | {
      kind: 'rotate';
      pointerId: number;
      index: number;
      cx: number; // px
      cy: number; // px
    };

export const BackgroundMotifOverlay: React.FC<BackgroundMotifOverlayProps> = ({
  design,
  pageWidth,
  pageHeight,
  guidesEnabled,
  selectedIndex,
  onSelectIndex,
  onChangeDesign,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [guides, setGuides] = useState<GuidePosition>({});

  const minSide = Math.min(pageWidth, pageHeight);
  const aspect = pageHeight > 0 ? pageWidth / pageHeight : 0.707;

  // Tastatur-Shortcuts: Entf/Backspace löscht ausgewähltes Motiv, Esc hebt Auswahl auf
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (selectedIndex < 0 || selectedIndex >= design.motifs.length) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'Escape') {
        onSelectIndex(-1);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        onChangeDesign({
          motifs: design.motifs.filter((_, i) => i !== selectedIndex),
        });
        onSelectIndex(-1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedIndex, design.motifs, onChangeDesign, onSelectIndex]);

  const updateMotif = (index: number, patch: Partial<Motif>) => {
    onChangeDesign({
      motifs: design.motifs.map((m, i) => (i === index ? { ...m, ...patch } : m)),
    });
  };

  const duplicateMotif = (index: number) => {
    const source = design.motifs[index];
    if (!source) return;
    const copy: Motif = {
      ...source,
      x: Math.min(0.92, source.x + 0.05),
      y: Math.min(0.92, source.y + 0.05),
    };
    onChangeDesign({ motifs: [...design.motifs, copy] });
    onSelectIndex(design.motifs.length);
  };

  const deleteMotif = (index: number) => {
    onChangeDesign({
      motifs: design.motifs.filter((_, i) => i !== index),
    });
    onSelectIndex(-1);
  };

  const rotateMotif90 = (index: number) => {
    const source = design.motifs[index];
    if (!source) return;
    const next = ((Math.round((source.rotation ?? 0) / 90) * 90 + 90) % 360 + 360) % 360;
    updateMotif(index, { rotation: next });
  };

  const getLocalCoords = (e: React.PointerEvent) => {
    const rect = containerRef.current!.getBoundingClientRect();
    return {
      px: e.clientX - rect.left,
      py: e.clientY - rect.top,
      nx: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      ny: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
      rect,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !containerRef.current) return;
    const { px, py, nx, ny, rect } = getLocalCoords(e);

    if (drag.kind === 'move') {
      const boxes = design.motifs.map((m) => {
        const width = m.size * Math.min(1, 1 / aspect);
        const height = m.size * Math.min(1, aspect);
        return { x: m.x - width / 2, y: m.y - height / 2, width, height };
      });
      const box = boxes[drag.index];
      if (!box) return;
      const targets =
        guidesEnabled && !e.altKey
          ? alignmentTargets(boxes.filter((_, i) => i !== drag.index))
          : { x: [], y: [] };
      const snap = (
        center: number,
        offset: number,
        size: number,
        anchors: number[],
        pixels: number
      ) => alignAxis(center - offset - size / 2, size, anchors, pixels, -size / 2, 1 - size / 2);

      const snappedX = snap(nx, drag.offsetX, box.width, targets.x, rect.width);
      const snappedY = snap(ny, drag.offsetY, box.height, targets.y, rect.height);
      setGuides({ x: snappedX.guide, y: snappedY.guide });
      updateMotif(drag.index, {
        x: snappedX.position + box.width / 2,
        y: snappedY.position + box.height / 2,
      });
    } else if (drag.kind === 'resize') {
      const dist = Math.hypot(px - drag.cx, py - drag.cy);
      const factor = drag.startDist > 4 ? dist / drag.startDist : 1;
      const nextSize = Math.max(0.04, Math.min(0.75, drag.startSize * factor));
      updateMotif(drag.index, { size: Math.round(nextSize * 1000) / 1000 });
    } else if (drag.kind === 'rotate') {
      let deg = (Math.atan2(py - drag.cy, px - drag.cx) * 180) / Math.PI + 90;
      deg = ((deg % 360) + 360) % 360;
      if (!e.altKey) {
        const snapAngles = [0, 45, 90, 135, 180, 225, 270, 315, 360];
        for (const a of snapAngles) {
          if (Math.abs(deg - a) <= 5) {
            deg = a % 360;
            break;
          }
        }
      }
      updateMotif(drag.index, { rotation: Math.round(deg) });
    }
  };

  const endDrag = () => {
    dragRef.current = null;
    setGuides({});
  };

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 z-30 touch-none select-none"
      onPointerDown={(e) => {
        if (e.target === containerRef.current) {
          e.stopPropagation();
          onSelectIndex(-1);
        }
      }}
      onClick={(e) => {
        e.stopPropagation();
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {guidesEnabled && <AlignmentGuides {...guides} />}

      {design.motifs.map((motif, index) => {
        const side = Math.max(24, minSide * motif.size);
        const cx = motif.x * pageWidth;
        const cy = motif.y * pageHeight;
        const isSelected = index === selectedIndex;
        const rot = motif.rotation ?? 0;

        return (
          <div
            key={index}
            style={{
              left: cx - side / 2,
              top: cy - side / 2,
              width: side,
              height: side,
              transform: rot ? `rotate(${rot}deg)` : undefined,
            }}
            className={`absolute group cursor-move rounded-sm transition-shadow ${
              isSelected
                ? 'ring-2 ring-[#0071E3] shadow-[0_0_0_1px_rgba(255,255,255,0.9)]'
                : 'hover:ring-2 hover:ring-[#0071E3]/50 hover:bg-[#0071E3]/5'
            }`}
            onPointerDown={(e) => {
              if (e.button !== 0 || !e.isPrimary) return;
              if ((e.target as HTMLElement).closest('button,[data-handle]')) return;
              e.stopPropagation();
              onSelectIndex(index);
              const { nx, ny } = getLocalCoords(e);
              dragRef.current = {
                kind: 'move',
                pointerId: e.pointerId,
                index,
                offsetX: nx - motif.x,
                offsetY: ny - motif.y,
              };
              containerRef.current?.setPointerCapture(e.pointerId);
            }}
          >
            {isSelected && (
              <>
                {/* 4 Ecken-Anfasser zum Vergrößern/Verkleinern */}
                {(
                  [
                    { pos: '-top-1.5 -left-1.5', cursor: 'nwse-resize' },
                    { pos: '-top-1.5 -right-1.5', cursor: 'nesw-resize' },
                    { pos: '-bottom-1.5 -left-1.5', cursor: 'nesw-resize' },
                    { pos: '-bottom-1.5 -right-1.5', cursor: 'nwse-resize' },
                  ] as const
                ).map((corner, cIdx) => (
                  <div
                    key={cIdx}
                    data-handle="resize"
                    style={{ cursor: corner.cursor }}
                    className={`absolute ${corner.pos} w-3.5 h-3.5 rounded-full bg-white border-2 border-[#0071E3] shadow-sm hover:scale-125 transition-transform`}
                    onPointerDown={(e) => {
                      if (e.button !== 0 || !e.isPrimary) return;
                      e.stopPropagation();
                      const { px, py } = getLocalCoords(e);
                      dragRef.current = {
                        kind: 'resize',
                        pointerId: e.pointerId,
                        index,
                        cx,
                        cy,
                        startDist: Math.hypot(px - cx, py - cy),
                        startSize: motif.size,
                      };
                      containerRef.current?.setPointerCapture(e.pointerId);
                    }}
                  />
                ))}

                {/* Dreh-Anfasser oben */}
                <div
                  data-handle="rotate"
                  title="Ziehen zum Drehen (Alt für stufenlos)"
                  className="absolute -top-7 left-1/2 -translate-x-1/2 flex flex-col items-center cursor-grab active:cursor-grabbing"
                  onPointerDown={(e) => {
                    if (e.button !== 0 || !e.isPrimary) return;
                    e.stopPropagation();
                    dragRef.current = {
                      kind: 'rotate',
                      pointerId: e.pointerId,
                      index,
                      cx,
                      cy,
                    };
                    containerRef.current?.setPointerCapture(e.pointerId);
                  }}
                >
                  <span className="w-5 h-5 rounded-full bg-white border-2 border-[#0071E3] shadow-sm flex items-center justify-center text-[#0071E3] hover:bg-[#0071E3] hover:text-white transition">
                    <RotateCw size={10} />
                  </span>
                  <span className="w-0.5 h-2 bg-[#0071E3]" />
                </div>

                {/* Schwebende Mini-Aktionsleiste unten */}
                <div
                  style={rot ? { transform: `translateX(-50%) rotate(${-rot}deg)` } : undefined}
                  className={`absolute -bottom-10 left-1/2 ${
                    rot ? '' : '-translate-x-1/2'
                  } flex items-center gap-1 px-1.5 py-1 rounded-xl bg-white/95 backdrop-blur border border-slate-200 shadow-lg`}
                >
                  <button
                    type="button"
                    title="Um 90° drehen"
                    onClick={(e) => {
                      e.stopPropagation();
                      rotateMotif90(index);
                    }}
                    className="p-1 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#0071E3] transition cursor-pointer"
                  >
                    <RotateCw size={13} />
                  </button>
                  <button
                    type="button"
                    title="Motiv duplizieren"
                    onClick={(e) => {
                      e.stopPropagation();
                      duplicateMotif(index);
                    }}
                    className="p-1 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#0071E3] transition cursor-pointer"
                  >
                    <Copy size={13} />
                  </button>
                  <button
                    type="button"
                    title="Motiv entfernen (Entf)"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteMotif(index);
                    }}
                    className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
};
