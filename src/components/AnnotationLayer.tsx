import { TextArtPreview } from './TextArtPreview';
import { ShapeStylePanel } from './ShapeStylePanel';
import { FillStylePopover } from './FillStylePopover';
import { alignAxis, alignmentTargets } from '../lib/alignment';
import { AlignmentGuides, type GuidePosition } from './AlignmentGuides';
import {
  getShapeFillCss,
  getFillBarCss,
  getArrowPoints,
  buildArrowSvgPaths,
  buildSmoothStrokeSvgPath,
  buildExtendedShapeSvgPath,
  isExtendedDesignShape,
} from '../lib/shapeEngine';
import React, { useRef, useState, useEffect } from 'react';
import {
  Trash2,
  Move,
  Plus,
  Minus,
  ArrowLeftRight,
  Copy,
  Lock,
  Unlock,
  Edit3,
  Check,
  ShieldAlert,
  ClipboardPaste,
  List,
  ListOrdered,
  ListChecks,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Calendar,
  Heading1,
  CheckSquare,
  Square,
  ArrowUp,
  ArrowDown,
  Maximize2,
  EyeOff,
  Grid3x3,
  Droplets,
  Palette,
  StickyNote,
  Underline,
  Strikethrough,
  Highlighter,
  ChevronDown,
  Group,
  Ungroup,
  Sun,
  Moon,
} from 'lucide-react';
import {
  TextAnnotation,
  SignatureAnnotation,
  IMAGE_CORNER_RADIUS,
  ImageAnnotation,
  HighlightAnnotation,
  FormTextAnnotation,
  FormFieldKind,
  StickyNoteAnnotation,
  RedactionAnnotation,
  ShapeAnnotation,
  FreehandDrawingAnnotation,
  TextArtAnnotation,
  TableAnnotation,
  WorkflowStepsAnnotation,
  WorkflowStepsStyle,
  HeaderFooterAnnotation,
  Annotation,
} from '../types/pdf';
import {
  formatHeaderFooterPageNum,
  resolveHeaderFooterPlaceholders,
} from '../lib/headerFooterStorage';
import { classifyLine } from '../lib/a4Pagination';
import { formatMarkdownToCleanText } from '../lib/geminiService';
import { buildTextArtSvgMarkup, getFontFamilyCss } from '../lib/textArtHelper';
import {
  METHOD_LABELS,
  PDF_REDACTION_DEFAULT_STRENGTH,
  RedactMethod,
  buildRegionPatch,
  isMethodSecure,
  pdfRedactionRegion,
  setLastPdfRedactionMethod,
} from '../lib/imageEngine';

/**
 * Live-Vorschau einer Schwärzung mit Verpixeln/Weichzeichnen/Milchglas:
 * nimmt die gerenderte PDF-Seite und berechnet den Effekt nur für diesen Ausschnitt.
 */
const RedactionPreview: React.FC<{
  red: RedactionAnnotation;
  pageWidth: number;
  pageCanvas: HTMLCanvasElement | null;
  pageRenderVersion: number;
}> = ({ red, pageWidth, pageCanvas, pageRenderVersion }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const out = ref.current;
    if (!out || !pageCanvas || pageCanvas.width === 0) return;
    const region = pdfRedactionRegion(red, pageCanvas.width, pageCanvas.height);
    const w = Math.max(1, Math.round(region.w));
    const h = Math.max(1, Math.round(region.h));
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    try {
      const patch = buildRegionPatch(pageCanvas, region);
      if (patch) ctx.drawImage(patch.canvas, patch.x - region.x, patch.y - region.y);
    } catch {
      /* Vorschau ist nur Hilfe – Export rechnet neu */
    }
  }, [red.x, red.y, red.width, red.height, red.method, red.strength, pageWidth, pageCanvas, pageRenderVersion]);
  return <canvas ref={ref} className="absolute inset-0 w-full h-full pointer-events-none" />;
};

const REDACTION_METHOD_ICONS: Record<RedactMethod, React.ReactNode> = {
  fill: <EyeOff size={12} />,
  pixelate: <Grid3x3 size={12} />,
  blur: <Droplets size={12} />,
  frosted: <Droplets size={12} className="opacity-60" />,
};

interface AnnotationLayerProps {
  guidesEnabled: boolean;
  pageNumber: number;
  pageWidth: number; // rendered CSS pixel width of current page
  pageHeight: number; // rendered CSS pixel height of current page
  scale?: number; // current zoom scale
  annotations: Annotation[];
  onUpdateAnnotation: (ann: Annotation) => void;
  onDeleteAnnotation: (id: string) => void;
  onDuplicateAnnotation?: (ann: Annotation) => void;
  onReorderAnnotation?: (id: string, action: 'bringToFront' | 'sendToBack') => void;
  onEditTextArt?: (art: TextArtAnnotation) => void;
  onEditWorkflowSteps?: (wf: WorkflowStepsAnnotation) => void;
  onEditHeaderFooter?: (hf: HeaderFooterAnnotation) => void;
  onRemoveAllHeaderFooters?: () => void;
  /** Batch-Update für gemeinsames Verschieben, Gruppieren, Duplizieren & Löschen (1 Undo-Schritt) */
  onBatchUpdateAnnotations?: (updater: (prev: Annotation[]) => Annotation[]) => void;
  /** Erlaubt das Aufziehen eines Auswahlrahmens mit der Maus (im Auswählen-Modus) */
  allowMarquee?: boolean;
  selectedAnnotationId: string | null;
  onSelectAnnotation: (id: string | null) => void;
  /** Gerenderte PDF-Seite für die Vorschau von Verpixeln/Weichzeichnen */
  pageCanvas?: HTMLCanvasElement | null;
  pageRenderVersion?: number;
}

const stripLinePrefix = (line: string): string => {
  return line
    .replace(/^\s*(?:\[\s*\]|\[[xX✓✔]\]|☐|☑)\s*/, '')
    .replace(/^\s*[*•\-]\s+/, '')
    .replace(/^\s*[0-9]+[.)]\s+/, '')
    .replace(/^\s*#{1,4}\s+/, '');
};

// Sub-component for individual text annotation with auto-resizing textarea & word processing tools
const TextAnnotationItem: React.FC<{
  textAnn: TextAnnotation;
  pageWidth: number;
  pageHeight: number;
  scale?: number;
  isSelected: boolean;
  onSelect: () => void;
  onUpdate: (ann: TextAnnotation) => void;
  onDelete: () => void;
  onDuplicate?: () => void;
  onSendToBack?: () => void;
  onBringToFront?: () => void;
  onStartDrag: (e: React.PointerEvent) => void;
  onStartResize: (e: React.PointerEvent) => void;
}> = ({
  textAnn,
  pageWidth,
  pageHeight,
  scale,
  isSelected,
  onSelect,
  onUpdate,
  onDelete,
  onDuplicate,
  onSendToBack,
  onBringToFront,
  onStartDrag,
  onStartResize,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [isEditing, setIsEditing] = useState<boolean>(isSelected && !textAnn.text.trim());

  useEffect(() => {
    if (!isSelected) {
      setIsEditing(false);
    }
  }, [isSelected]);

  useEffect(() => {
    if (isEditing && textareaRef.current) {
      const el = textareaRef.current;
      requestAnimationFrame(() => {
        el.focus();
      });
    }
  }, [isEditing]);

  const zoom = scale && scale > 0 ? scale : pageWidth / 595.28;
  const displayFontSize = Math.max(8, Math.round(textAnn.fontSize * zoom));
  const effectiveWidthNorm = textAnn.width || 0.3;
  const leftPx = textAnn.x * pageWidth;
  const topPx = textAnn.y * pageHeight;
  const widthPx = effectiveWidthNorm * pageWidth;

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.max(28, textareaRef.current.scrollHeight)}px`;
    }
  }, [textAnn.text, textAnn.fontSize, effectiveWidthNorm, pageWidth, textAnn.fontFamily, textAnn.isBold, isEditing, zoom]);

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onUpdate({ ...textAnn, text: e.target.value });
  };

  // Smart Enter key: auto-continue bullet lists (•), numbered lists (1., 2.), and checklists ([ ])
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      const el = e.currentTarget;
      const cursor = el.selectionStart ?? textAnn.text.length;
      const val = textAnn.text;
      const before = val.slice(0, cursor);
      const after = val.slice(el.selectionEnd ?? cursor);

      const lastNewlineIdx = before.lastIndexOf('\n');
      const currentLine = before.slice(lastNewlineIdx + 1);

      // 1. Check if current line is an EMPTY list item -> pressing Enter exits the list
      if (/^\s*(?:•|-|\*|[0-9]+[.)]|\[\s*\]|\[[xX✓✔]\]|☐|☑)\s*$/.test(currentLine)) {
        e.preventDefault();
        const cleanedBefore = before.slice(0, lastNewlineIdx + 1);
        const nextVal = cleanedBefore + after;
        onUpdate({ ...textAnn, text: nextVal });
        requestAnimationFrame(() => {
          if (textareaRef.current) {
            textareaRef.current.selectionStart = textareaRef.current.selectionEnd = cleanedBefore.length;
          }
        });
        return;
      }

      // 2. Checklist continuation: [ ] or [x] -> next line starts with [ ]
      const checkMatch = currentLine.match(/^(\s*)(?:\[\s*\]|\[[xX✓✔]\]|☐|☑)\s+.+/);
      if (checkMatch) {
        e.preventDefault();
        const insert = `\n${checkMatch[1]}[ ] `;
        const nextVal = before + insert + after;
        onUpdate({ ...textAnn, text: nextVal });
        requestAnimationFrame(() => {
          if (textareaRef.current) {
            const newPos = before.length + insert.length;
            textareaRef.current.selectionStart = textareaRef.current.selectionEnd = newPos;
          }
        });
        return;
      }

      // 3. Bullet list continuation: • or - -> next line starts with •
      const bulletMatch = currentLine.match(/^(\s*)[•\-*]\s+.+/);
      if (bulletMatch) {
        e.preventDefault();
        const insert = `\n${bulletMatch[1]}• `;
        const nextVal = before + insert + after;
        onUpdate({ ...textAnn, text: nextVal });
        requestAnimationFrame(() => {
          if (textareaRef.current) {
            const newPos = before.length + insert.length;
            textareaRef.current.selectionStart = textareaRef.current.selectionEnd = newPos;
          }
        });
        return;
      }

      // 4. Numbered list continuation: 1. -> next line starts with 2.
      const numMatch = currentLine.match(/^(\s*)([0-9]+)([.)])\s+.+/);
      if (numMatch) {
        e.preventDefault();
        const nextNum = parseInt(numMatch[2], 10) + 1;
        const insert = `\n${numMatch[1]}${nextNum}${numMatch[3]} `;
        const nextVal = before + insert + after;
        onUpdate({ ...textAnn, text: nextVal });
        requestAnimationFrame(() => {
          if (textareaRef.current) {
            const newPos = before.length + insert.length;
            textareaRef.current.selectionStart = textareaRef.current.selectionEnd = newPos;
          }
        });
        return;
      }
    }
  };

  // Word-processing list & heading formatter for current line or selected lines
  const applyLineFormatting = (mode: 'bullet' | 'numbered' | 'checklist' | 'toggle-check' | 'h1') => {
    const raw = textAnn.text || '';
    if (!raw.trim()) {
      const initialPrefix =
        mode === 'bullet'
          ? '• '
          : mode === 'numbered'
          ? '1. '
          : mode === 'checklist'
          ? '[ ] '
          : mode === 'toggle-check'
          ? '[x] '
          : '# ';
      onUpdate({ ...textAnn, text: initialPrefix });
      setIsEditing(true);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          textareaRef.current.selectionStart = textareaRef.current.selectionEnd = initialPrefix.length;
        }
      });
      return;
    }

    const lines = raw.split('\n');
    let startLine = 0;
    let endLine = lines.length - 1;

    if (isEditing && textareaRef.current) {
      const selStart = textareaRef.current.selectionStart ?? 0;
      const selEnd = textareaRef.current.selectionEnd ?? selStart;
      startLine = raw.slice(0, selStart).split('\n').length - 1;
      endLine = raw.slice(0, selEnd).split('\n').length - 1;
    }

    const targetLines = lines.slice(startLine, endLine + 1);

    if (mode === 'toggle-check') {
      const updated = lines.map((line, idx) => {
        if (idx < startLine || idx > endLine) return line;
        if (/^\s*(?:\[\s*\]|☐)/.test(line)) {
          return line.replace(/^(\s*)(?:\[\s*\]|☐)\s*/, '$1[x] ');
        }
        if (/^\s*(?:\[[xX✓✔]\]|☑)/.test(line)) {
          return line.replace(/^(\s*)(?:\[[xX✓✔]\]|☑)\s*/, '$1[ ] ');
        }
        return `[x] ${stripLinePrefix(line)}`;
      });
      onUpdate({ ...textAnn, text: updated.join('\n') });
      return;
    }

    const allAlreadyMatch = targetLines.every((l) => {
      if (!l.trim()) return true;
      if (mode === 'bullet') return /^\s*[•\-*]\s+/.test(l) && !/^\s*\[/.test(l);
      if (mode === 'numbered') return /^\s*[0-9]+[.)]\s+/.test(l);
      if (mode === 'checklist') return /^\s*(?:\[\s*\]|\[[xX✓✔]\]|☐|☑)/.test(l);
      if (mode === 'h1') return /^\s*#\s+/.test(l);
      return false;
    });

    let counter = 1;
    const updated = lines.map((line, idx) => {
      if (idx < startLine || idx > endLine) return line;
      if (!line.trim() && startLine !== endLine) return line;
      const clean = stripLinePrefix(line);
      if (allAlreadyMatch) {
        return clean;
      }
      if (mode === 'bullet') return `• ${clean}`;
      if (mode === 'numbered') return `${counter++}. ${clean}`;
      if (mode === 'checklist') return `[ ] ${clean}`;
      if (mode === 'h1') return `# ${clean}`;
      return line;
    });

    onUpdate({ ...textAnn, text: updated.join('\n') });
    setIsEditing(true);
  };

  // Toggle a specific checklist line directly by clicking its checkbox in preview mode
  const toggleSpecificChecklistLine = (lineIdx: number) => {
    const lines = (textAnn.text || '').split('\n');
    if (lineIdx < 0 || lineIdx >= lines.length) return;
    const line = lines[lineIdx];
    if (/^\s*(?:\[\s*\]|☐)/.test(line)) {
      lines[lineIdx] = line.replace(/^(\s*)(?:\[\s*\]|☐)\s*/, '$1[x] ');
    } else if (/^\s*(?:\[[xX✓✔]\]|☑)/.test(line)) {
      lines[lineIdx] = line.replace(/^(\s*)(?:\[[xX✓✔]\]|☑)\s*/, '$1[ ] ');
    }
    onUpdate({ ...textAnn, text: lines.join('\n') });
  };

  const insertSnippet = (snippet: string) => {
    const raw = textAnn.text || '';
    if (isEditing && textareaRef.current) {
      const start = textareaRef.current.selectionStart ?? raw.length;
      const end = textareaRef.current.selectionEnd ?? start;
      const next = raw.slice(0, start) + snippet + raw.slice(end);
      onUpdate({ ...textAnn, text: next });
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          textareaRef.current.selectionStart = textareaRef.current.selectionEnd = start + snippet.length;
        }
      });
    } else {
      const next = raw ? `${raw}\n${snippet}` : snippet;
      onUpdate({ ...textAnn, text: next });
      setIsEditing(true);
    }
  };

  const handlePasteFromClipboardButton = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (!clipText) return;
      const cleaned = formatMarkdownToCleanText(clipText);
      const nextText = textAnn.text ? `${textAnn.text}\n${cleaned}` : cleaned;
      onUpdate({ ...textAnn, text: nextText });
      setIsEditing(true);
    } catch {
      alert('Bitte nutze direkt die Tastenkombination Cmd+V (Mac) bzw. Strg+V (Windows), um Text einzufügen.');
    }
  };

  const adjustWidthDelta = (deltaNorm: number) => {
    const newWidth = Math.max(0.08, Math.min(0.98 - textAnn.x, effectiveWidthNorm + deltaNorm));
    onUpdate({ ...textAnn, width: newWidth });
  };

  const hasBackground = textAnn.backgroundColor && textAnn.backgroundColor !== 'transparent';
  const align = textAnn.textAlign || 'left';

  // Smart toolbar placement: flip below if near top of page (needs ~84px for 2-row word processor bar), and shift left if near right edge
  const showToolbarBelow = topPx < 180;
  const estimatedToolbarWidth = Math.min(pageWidth - 16, 680);
  const toolbarOffsetLeft = Math.min(0, Math.max(-leftPx + 8, pageWidth - leftPx - estimatedToolbarWidth));

  return (
    <div
      style={{
        position: 'absolute',
        left: `${leftPx}px`,
        top: `${topPx}px`,
        width: `${widthPx}px`,
        zIndex: isSelected ? 35 : undefined,
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      className="group pointer-events-auto"
    >
      {isSelected && isEditing && (
        <div
          style={{ left: toolbarOffsetLeft, width: estimatedToolbarWidth }}
          className={`absolute ${
            showToolbarBelow ? 'top-full mt-2.5' : 'bottom-full mb-7'
          } flex flex-col gap-1.5 bg-[#1D1D1F] text-white px-2.5 py-2 rounded-2xl shadow-2xl text-xs z-50 select-none whitespace-nowrap border border-white/10`}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {/* Row 1: Font, Size, Style, Alignment, Color, Background, Actions */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setIsEditing(false)}
              className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white"
              title="Bearbeitung abschließen (Ansichtsmodus)"
            >
              <Check size={12} /><span>Fertig</span>
            </button>

            <button
              onClick={handlePasteFromClipboardButton}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium transition"
              title="Text aus Zwischenablage (z. B. aus KI-Recherche) hier einfügen (oder Cmd+V / Strg+V drücken)"
            >
              <ClipboardPaste size={12} />
              <span>Einfügen</span>
            </button>

            <div className="w-[1px] h-3.5 bg-white/20" />

            <select
              value={textAnn.fontFamily || 'Helvetica'}
              onChange={(e) => onUpdate({ ...textAnn, fontFamily: e.target.value as any })}
              className="bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium rounded-lg px-2 py-1 outline-none border border-white/10 cursor-pointer"
            >
              <option value="Helvetica" className="bg-[#1D1D1F] text-white">Sans (Standard)</option>
              <option value="Times" className="bg-[#1D1D1F] text-white">Serif (Times)</option>
              <option value="Courier" className="bg-[#1D1D1F] text-white">Mono (Courier)</option>
              <option value="Impact" className="bg-[#1D1D1F] text-white">Impact (Plakat)</option>
              <option value="Arial Black" className="bg-[#1D1D1F] text-white">Arial Black (Massiv)</option>
              <option value="Montserrat" className="bg-[#1D1D1F] text-white">Montserrat (Modern)</option>
              <option value="Playfair Display" className="bg-[#1D1D1F] text-white">Playfair Display (Design)</option>
              <option value="Dancing Script" className="bg-[#1D1D1F] text-white">Dancing Script (Schreibschrift)</option>
              <option value="Caveat" className="bg-[#1D1D1F] text-white">Caveat (Handschrift)</option>
              <option value="Cinzel" className="bg-[#1D1D1F] text-white">Cinzel (Klassisch)</option>
            </select>

            <div className="flex items-center bg-white/10 p-0.5 rounded-lg">
              <button
                onClick={() => onUpdate({ ...textAnn, isBold: !textAnn.isBold })}
                className={`w-5 h-5 flex items-center justify-center font-bold text-xs rounded transition ${
                  textAnn.isBold ? 'bg-[#0071E3] text-white' : 'text-gray-300 hover:text-white'
                }`}
                title="Fett"
              >
                B
              </button>
              <button
                onClick={() => onUpdate({ ...textAnn, isItalic: !textAnn.isItalic })}
                className={`w-5 h-5 flex items-center justify-center italic text-xs rounded transition ${
                  textAnn.isItalic ? 'bg-[#0071E3] text-white' : 'text-gray-300 hover:text-white'
                }`}
                title="Kursiv"
              >
                I
              </button>
            </div>

            {/* Text Alignment (Left / Center / Right) */}
            <div className="flex items-center bg-white/10 p-0.5 rounded-lg" title="Textausrichtung">
              <button
                onClick={() => onUpdate({ ...textAnn, textAlign: 'left' })}
                className={`p-1 rounded transition ${
                  align === 'left' ? 'bg-[#0071E3] text-white' : 'text-gray-300 hover:text-white'
                }`}
                title="Linksbündig"
              >
                <AlignLeft size={12} />
              </button>
              <button
                onClick={() => onUpdate({ ...textAnn, textAlign: 'center' })}
                className={`p-1 rounded transition ${
                  align === 'center' ? 'bg-[#0071E3] text-white' : 'text-gray-300 hover:text-white'
                }`}
                title="Zentriert"
              >
                <AlignCenter size={12} />
              </button>
              <button
                onClick={() => onUpdate({ ...textAnn, textAlign: 'right' })}
                className={`p-1 rounded transition ${
                  align === 'right' ? 'bg-[#0071E3] text-white' : 'text-gray-300 hover:text-white'
                }`}
                title="Rechtsbündig"
              >
                <AlignRight size={12} />
              </button>
            </div>

            <div className="w-[1px] h-3.5 bg-white/20" />

            <div className="flex items-center gap-1 bg-white/10 px-1.5 py-0.5 rounded-lg">
              <button
                onClick={() => onUpdate({ ...textAnn, fontSize: Math.max(8, textAnn.fontSize - 2) })}
                className="p-0.5 hover:bg-white/20 rounded text-gray-300 hover:text-white"
                title="Schrift kleiner"
              >
                <Minus size={12} />
              </button>
              <span className="text-[11px] font-mono px-1 font-semibold">{textAnn.fontSize}px</span>
              <button
                onClick={() => onUpdate({ ...textAnn, fontSize: Math.min(64, textAnn.fontSize + 2) })}
                className="p-0.5 hover:bg-white/20 rounded text-gray-300 hover:text-white"
                title="Schrift größer"
              >
                <Plus size={12} />
              </button>
            </div>

            <div className="flex items-center gap-1 bg-white/10 px-1.5 py-0.5 rounded-lg">
              <span className="text-[10px] text-gray-400 flex items-center gap-0.5">
                <ArrowLeftRight size={10} />
              </span>
              <button
                onClick={() => adjustWidthDelta(-0.05)}
                className="px-1 hover:bg-white/20 rounded text-gray-300 hover:text-white font-mono text-[11px]"
                title="Box schmaler"
              >
                -
              </button>
              <button
                onClick={() => adjustWidthDelta(0.05)}
                className="px-1 hover:bg-white/20 rounded text-gray-300 hover:text-white font-mono text-[11px]"
                title="Box breiter"
              >
                +
              </button>
            </div>

            <div className="w-[1px] h-3.5 bg-white/20" />

            <div className="flex items-center gap-1" title="Textfarbe">
              <input type="color" aria-label="Textfarbe wählen" title="Freie Textfarbe wählen"
                value={textAnn.color} onChange={e => onUpdate({ ...textAnn, color: e.target.value })}
                className="w-6 h-5 cursor-pointer" />
              {['#000000', '#FFFFFF', '#0071E3', '#2BB3A3', '#F0A33A', '#E02020', '#107C41'].map((c) => (
                <button
                  key={c}
                  onClick={() => onUpdate({ ...textAnn, color: c })}
                  style={{ backgroundColor: c }}
                  className={`w-3.5 h-3.5 rounded-full border border-white/50 transition ${
                    textAnn.color === c ? 'scale-125 ring-2 ring-white/50' : 'hover:scale-110'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-1 bg-white/10 px-1.5 py-0.5 rounded-lg" title="Hintergrund / Text abdecken">
              <input type="color" aria-label="Hintergrundfarbe wählen" title="Freie Hintergrundfarbe wählen"
                value={hasBackground ? textAnn.backgroundColor : '#ffffff'}
                onChange={e => onUpdate({ ...textAnn, backgroundColor: e.target.value })}
                className="w-6 h-5 cursor-pointer" />
              <button
                onClick={() => onUpdate({ ...textAnn, backgroundColor: 'transparent' })}
                className={`text-[10px] px-1 py-0.5 rounded ${
                  !textAnn.backgroundColor || textAnn.backgroundColor === 'transparent' ? 'bg-white/30 text-white' : 'text-gray-400'
                }`}
                title="Ohne Hintergrund"
              >
                Klar
              </button>
              <button
                onClick={() => onUpdate({ ...textAnn, backgroundColor: '#FFFFFF' })}
                className={`text-[10px] px-1 py-0.5 rounded ${
                  textAnn.backgroundColor === '#FFFFFF' ? 'bg-white text-black font-bold' : 'text-gray-300 hover:text-white'
                }`}
                title="Weiß (alten Text überdecken)"
              >
                Weiß
              </button>
              <button
                onClick={() => onUpdate({ ...textAnn, backgroundColor: '#FEF08A' })}
                className={`text-[10px] px-1 py-0.5 rounded ${
                  textAnn.backgroundColor === '#FEF08A' ? 'bg-yellow-200 text-yellow-900 font-bold' : 'text-gray-300 hover:text-white'
                }`}
                title="Post-it Gelb"
              >
                Gelb
              </button>
            </div>

            <div className="w-[1px] h-3.5 bg-white/20" />

            {onDuplicate && (
              <button
                onClick={onDuplicate}
                className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white transition"
                title="Feld duplizieren"
              >
                <Copy size={13} />
              </button>
            )}

            {onSendToBack && (
              <button
                onClick={onSendToBack}
                className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white transition"
                title="Ebene: Ganz nach hinten (hinter andere Elemente legen)"
              >
                <ArrowDown size={13} />
              </button>
            )}

            {onBringToFront && (
              <button
                onClick={onBringToFront}
                className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white transition"
                title="Ebene: Ganz nach vorne (vor alle anderen Elemente legen)"
              >
                <ArrowUp size={13} />
              </button>
            )}

            <button
              onClick={onDelete}
              className="p-1 hover:bg-red-500 rounded text-red-300 hover:text-white transition"
              title="Löschen"
            >
              <Trash2 size={13} />
            </button>
          </div>

          {/* Row 2: Word-Processing Tools (Lists, Checklists, Headings, Divider, Date) */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/10">
            <span className="text-[10px] uppercase tracking-wider text-gray-400 font-semibold mr-0.5">
              Format:
            </span>

            <button
              onClick={() => applyLineFormatting('bullet')}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-[#0071E3] text-gray-200 hover:text-white text-[11px] font-medium transition"
              title="Aufzählung mit Punkten (•) einfügen / umschalten (Enter führt Liste automatisch fort)"
            >
              <List size={12} />
              <span>• Punkte</span>
            </button>

            <button
              onClick={() => applyLineFormatting('numbered')}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-[#0071E3] text-gray-200 hover:text-white text-[11px] font-medium transition"
              title="Nummerierte Liste (1. 2. 3.) einfügen / umschalten (Enter zählt automatisch weiter)"
            >
              <ListOrdered size={12} />
              <span>1. Zahlen</span>
            </button>

            <button
              onClick={() => applyLineFormatting('checklist')}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-emerald-600 text-gray-200 hover:text-white text-[11px] font-medium transition"
              title="Checkliste (☐ Aufgaben zum Abhaken) einfügen / umschalten"
            >
              <ListChecks size={12} />
              <span>☐ Checkliste</span>
            </button>

            <button
              onClick={() => applyLineFormatting('toggle-check')}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600/30 hover:bg-emerald-600 text-emerald-200 hover:text-white text-[11px] font-medium transition border border-emerald-500/30"
              title="Aktuellen Checklisten-Punkt abhaken (☑) oder wieder öffnen (☐)"
            >
              <CheckSquare size={12} />
              <span>Abhaken ☑</span>
            </button>

            <div className="w-[1px] h-3.5 bg-white/20 mx-0.5" />

            <button
              onClick={() => applyLineFormatting('h1')}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-gray-200 hover:text-white text-[11px] font-medium transition"
              title="Als Überschrift formatieren (#)"
            >
              <Heading1 size={12} />
              <span>Überschrift</span>
            </button>

            <button
              onClick={() => insertSnippet('---')}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-gray-200 hover:text-white text-[11px] font-medium transition"
              title="Horizontale Trennlinie einfügen"
            >
              <Minus size={12} />
              <span>Trennlinie</span>
            </button>

            <button
              onClick={() => insertSnippet(new Date().toLocaleDateString('de-DE'))}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-gray-200 hover:text-white text-[11px] font-medium transition"
              title="Heutiges Datum an der Cursorposition einfügen"
            >
              <Calendar size={12} />
              <span>Datum</span>
            </button>
            <label className="flex items-center gap-1"><input type="checkbox"
              checked={!!textAnn.textShadow} onChange={e => onUpdate({ ...textAnn, textShadow: e.target.checked })} />Schatten</label>
            {textAnn.textShadow && <input type="color" aria-label="Schattenfarbe" title="Schattenfarbe"
              value={textAnn.shadowColor || '#000000'} onChange={e => onUpdate({ ...textAnn, shadowColor: e.target.value })}
              className="w-6 h-5 cursor-pointer" />}
            <div className="flex items-center gap-1">
              <span>Drehung</span>
              <input
                type="range"
                min="-180"
                max="180"
                value={textAnn.rotation || 0}
                onChange={(e) => onUpdate({ ...textAnn, rotation: Number(e.target.value) })}
                className="w-16"
              />
              <div className="flex items-center bg-white/10 rounded px-1 py-0.5">
                <input
                  type="number"
                  min={-180}
                  max={180}
                  step={1}
                  aria-label="Textdrehung in Grad"
                  title="Gradzahl direkt eingeben (-180 bis 180)"
                  value={textAnn.rotation || 0}
                  onKeyDown={(e) => e.stopPropagation()}
                  onChange={(e) => {
                    const parsed = parseInt(e.target.value, 10);
                    if (!Number.isNaN(parsed)) {
                      onUpdate({ ...textAnn, rotation: Math.max(-180, Math.min(180, parsed)) });
                    }
                  }}
                  className="w-10 bg-transparent text-white font-mono text-[10px] text-right outline-none"
                />
                <span className="text-[10px] text-gray-300 ml-0.5">°</span>
              </div>
              <button
                type="button"
                title="Um 90° weiterdrehen"
                onClick={() => {
                  const cur = textAnn.rotation || 0;
                  const next = (((cur + 90 + 180) % 360) + 360) % 360 - 180;
                  onUpdate({ ...textAnn, rotation: next === -180 ? 180 : next });
                }}
                className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-semibold cursor-pointer"
              >
                +90°
              </button>
              {!!textAnn.rotation && (
                <button
                  type="button"
                  title="Drehung zurücksetzen"
                  onClick={() => onUpdate({ ...textAnn, rotation: 0 })}
                  className="px-1 py-0.5 rounded hover:bg-white/20 cursor-pointer"
                >
                  ↺
                </button>
              )}
            </div>
            <label className="flex items-center gap-1" title="Buchstabenabstand (z. B. für gesperrte Überschriften wie M E N U)">Abstand
              <input type="range" min="0" max="14" step="0.5" value={textAnn.letterSpacing || 0}
                onChange={e => onUpdate({ ...textAnn, letterSpacing: Number(e.target.value) })} className="w-16" />
              <span className="w-6 text-right">{textAnn.letterSpacing || 0}</span>
            </label>
            <label className="flex items-center gap-1" title="Zeilenabstand">Zeile
              <input type="range" min="1" max="2.2" step="0.1" value={textAnn.lineHeight || 1.4}
                onChange={e => onUpdate({ ...textAnn, lineHeight: Number(e.target.value) })} className="w-14" />
              <span className="w-7 text-right">{(textAnn.lineHeight || 1.4).toFixed(1)}</span>
            </label>
          </div>
        </div>
      )}

      <div data-text-box={textAnn.id} style={{
        transform: `rotate(${textAnn.rotation || 0}deg)`, transformOrigin: 'top left',
        backgroundColor: hasBackground ? textAnn.backgroundColor : undefined,
      }}
      className={`relative w-full transition-shadow ${
        hasBackground ? 'rounded-lg shadow-sm border border-gray-300/60 p-1' : ''
      } ${
        isSelected
          ? 'ring-2 ring-[#0071E3] ring-offset-2 rounded-xl bg-white/85 shadow-xl'
          : 'hover:ring-1 hover:ring-blue-300 rounded-xl hover:bg-white/40'
      }`}
    >
      {/* External Drag Handle Tab (does not push or displace text inside box) */}
      {(isSelected || !isEditing) && (
        <div
          onPointerDown={e => { setIsEditing(false); onStartDrag(e); }}
          className={`absolute bottom-full left-0 flex items-center gap-1 px-2 py-0.5 rounded-t-md touch-none cursor-grab active:cursor-grabbing transition select-none z-30 text-[11px] font-semibold ${
            isSelected
              ? 'bg-[#0071E3] text-white shadow'
              : 'opacity-0 group-hover:opacity-100 bg-gray-700 text-white shadow-sm'
          }`}
          title="Gedrückt halten zum Verschieben"
        >
          <Move size={12} />
          <span>Verschieben</span>
        </div>
      )}

      {/* Box Inner Layout */}
      <div style={{ textShadow: textAnn.textShadow
        ? `${2 * zoom}px ${2 * zoom}px 0 ${textAnn.shadowColor || '#000000'}99` : undefined }}
        className={`relative w-full ${hasBackground ? 'p-1.5' : 'p-0'}`}>
        {isEditing ? (
          <textarea
            ref={textareaRef}
            value={textAnn.text}
            onChange={handleTextChange}
            onKeyDown={handleKeyDown}
            style={{
              fontSize: `${displayFontSize}px`,
              color: textAnn.color,
              lineHeight: String(textAnn.lineHeight || 1.45),
              letterSpacing: textAnn.letterSpacing ? `${textAnn.letterSpacing * zoom}px` : undefined,
              fontFamily: getFontFamilyCss(textAnn.fontFamily),
              fontWeight: textAnn.isBold ? 'bold' : 'normal',
              fontStyle: textAnn.isItalic ? 'italic' : 'normal',
              textAlign: align,
              backgroundColor: 'transparent',
              textShadow: 'inherit',
            }}
            className="w-full bg-transparent border-0 focus:outline-none resize-none p-0 m-0 overflow-hidden break-words"
            placeholder="Direkt losschreiben, Liste wählen oder mit Cmd+V / Strg+V einfügen..."
            rows={1}
          />
        ) : (
          <div
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
              setIsEditing(true);
            }}
            style={{
              fontFamily: getFontFamilyCss(textAnn.fontFamily),
              color: textAnn.color,
              textAlign: align,
              letterSpacing: textAnn.letterSpacing ? `${textAnn.letterSpacing * zoom}px` : undefined,
              lineHeight: textAnn.lineHeight ? String(textAnn.lineHeight) : undefined,
            }}
            className="w-full select-text cursor-text leading-relaxed"
            title="Klicken zum direkten Bearbeiten (Checkboxen können direkt abgehakt werden)"
          >
            {textAnn.text ? (
              textAnn.text.split('\n').map((line, idx) => {
                const classified = classifyLine(line, textAnn.fontSize);
                if (classified.type === 'empty') {
                  return <div key={idx} style={{ height: `${displayFontSize * 0.7}px` }} />;
                }
                if (classified.type === 'divider') {
                  return <hr key={idx} className="my-2 border-t border-gray-300" />;
                }
                if (classified.type === 'h1') {
                  return (
                    <h1
                      key={idx}
                      style={{
                        fontSize: `${Math.round(classified.fontSize * zoom)}px`,
                        fontWeight: 'bold',
                        marginTop: idx === 0 ? '0px' : `${Math.round(10 * zoom)}px`,
                        marginBottom: `${Math.round(3 * zoom)}px`,
                        lineHeight: '1.25',
                        color: textAnn.color,
                        textAlign: align,
                      }}
                    >
                      {classified.text}
                    </h1>
                  );
                }
                if (classified.type === 'h2') {
                  return (
                    <h2
                      key={idx}
                      style={{
                        fontSize: `${Math.round(classified.fontSize * zoom)}px`,
                        fontWeight: 'bold',
                        marginTop: idx === 0 ? '0px' : `${Math.round(8 * zoom)}px`,
                        marginBottom: `${Math.round(2 * zoom)}px`,
                        lineHeight: '1.3',
                        color: textAnn.color,
                        textAlign: align,
                      }}
                    >
                      {classified.text}
                    </h2>
                  );
                }
                if (classified.type === 'checklist') {
                  const checkSize = Math.max(9, Math.round(displayFontSize * 0.70));
                  return (
                    <div
                      key={idx}
                      style={{
                        fontSize: `${displayFontSize}px`,
                        lineHeight: '1.45',
                        display: 'flex',
                        alignItems: 'center',
                        gap: `${Math.max(3, Math.round(5 * zoom))}px`,
                        marginTop: `${Math.round(2 * zoom)}px`,
                        textAlign: 'left',
                      }}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect();
                          toggleSpecificChecklistLine(idx);
                        }}
                        style={{
                          width: `${checkSize}px`,
                          height: `${checkSize}px`,
                        }}
                        className="shrink-0 flex items-center justify-center transition"
                        title={classified.checked ? 'Als offen markieren' : 'Abhaken'}
                      >
                        {classified.checked ? (
                          <div
                            style={{
                              width: `${checkSize}px`,
                              height: `${checkSize}px`,
                            }}
                            className="bg-emerald-600 rounded-[2.5px] flex items-center justify-center text-white"
                          >
                            <svg
                              viewBox="0 0 12 12"
                              style={{ width: `${checkSize * 0.75}px`, height: `${checkSize * 0.75}px` }}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <polyline points="2.5 6.5 4.5 9 9.5 3" />
                            </svg>
                          </div>
                        ) : (
                          <div
                            style={{
                              width: `${checkSize}px`,
                              height: `${checkSize}px`,
                              borderWidth: `${Math.max(1.2, 1.2 * zoom)}px`,
                            }}
                            className="rounded-[2.5px] border-gray-600 hover:border-[#0071E3] transition bg-white"
                          />
                        )}
                      </button>
                      <span
                        style={{
                          fontWeight: textAnn.isBold ? 'bold' : 'normal',
                          fontStyle: textAnn.isItalic ? 'italic' : 'normal',
                        }}
                      >
                        {classified.text}
                      </span>
                    </div>
                  );
                }
                if (classified.type === 'numbered') {
                  return (
                    <div
                      key={idx}
                      style={{
                        fontSize: `${displayFontSize}px`,
                        lineHeight: '1.4',
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: `${Math.max(4, Math.round(6 * zoom))}px`,
                        marginTop: `${Math.round(2 * zoom)}px`,
                        textAlign: 'left',
                      }}
                    >
                      <span style={{ fontWeight: 'bold', minWidth: `${Math.round(18 * zoom)}px` }}>
                        {classified.marker}
                      </span>
                      <span
                        style={{
                          fontWeight: textAnn.isBold ? 'bold' : 'normal',
                          fontStyle: textAnn.isItalic ? 'italic' : 'normal',
                        }}
                      >
                        {classified.text}
                      </span>
                    </div>
                  );
                }
                if (classified.type === 'bullet') {
                  return (
                    <div
                      key={idx}
                      style={{
                        fontSize: `${displayFontSize}px`,
                        lineHeight: '1.4',
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: `${Math.max(4, Math.round(7 * zoom))}px`,
                        marginTop: `${Math.round(2 * zoom)}px`,
                        textAlign: 'left',
                      }}
                    >
                      <span style={{ fontSize: `${displayFontSize}px`, fontWeight: 'bold' }}>•</span>
                      <span
                        style={{
                          fontWeight: textAnn.isBold ? 'bold' : 'normal',
                          fontStyle: textAnn.isItalic ? 'italic' : 'normal',
                        }}
                      >
                        {classified.text}
                      </span>
                    </div>
                  );
                }
                return (
                  <p
                    key={idx}
                    style={{
                      fontSize: `${displayFontSize}px`,
                      lineHeight: '1.4',
                      marginTop: `${Math.round(2 * zoom)}px`,
                      fontWeight: textAnn.isBold ? 'bold' : 'normal',
                      fontStyle: textAnn.isItalic ? 'italic' : 'normal',
                      textAlign: align,
                    }}
                  >
                    {classified.text}
                  </p>
                );
              })
            ) : (
              <span className="text-gray-400 italic text-xs">Hier klicken und losschreiben...</span>
            )}
          </div>
        )}
      </div>

      {isSelected && (
        <>
          <div
            onPointerDown={onStartResize}
            className="absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-8 bg-white border-2 border-[#0071E3] rounded-full flex items-center justify-center cursor-ew-resize shadow-md hover:scale-110 active:scale-110 transition z-30"
            title="Breite durch Ziehen anpassen"
          >
            <div className="w-0.5 h-3 bg-[#0071E3] rounded-full" />
          </div>

          <div
            onPointerDown={onStartResize}
            className="absolute -bottom-2 -right-2 w-5 h-5 bg-[#0071E3] text-white rounded-full flex items-center justify-center cursor-se-resize shadow-md hover:scale-110 active:scale-110 transition z-30"
            title="Größe anpassen"
          >
            <div className="w-1.5 h-1.5 bg-white rounded-full" />
          </div>
        </>
      )}
    </div>
    </div>
  );
};

// Sub-component for inserted Image or Screenshot or Stamp
const ImageAnnotationItem: React.FC<{
  imgAnn: ImageAnnotation;
  scale: number;
  pageWidth: number;
  pageHeight: number;
  isSelected: boolean;
  onSelect: () => void;
  onUpdate: (ann: ImageAnnotation) => void;
  onDelete: () => void;
  onDuplicate?: () => void;
  onSendToBack?: () => void;
  onBringToFront?: () => void;
  onStartDrag: (e: React.PointerEvent) => void;
  onStartCornerResize: (e: React.PointerEvent) => void;
  onStartRightResize: (e: React.PointerEvent) => void;
  onStartBottomResize: (e: React.PointerEvent) => void;
}> = ({
  imgAnn,
  scale,
  pageWidth,
  pageHeight,
  isSelected,
  onSelect,
  onUpdate,
  onDelete,
  onDuplicate,
  onSendToBack,
  onBringToFront,
  onStartDrag,
  onStartCornerResize,
  onStartRightResize,
  onStartBottomResize,
}) => {
  const leftPx = imgAnn.x * pageWidth;
  const topPx = imgAnn.y * pageHeight;
  const widthPx = imgAnn.width * pageWidth;
  const heightPx = imgAnn.height * pageHeight;
  const isLocked = imgAnn.lockAspectRatio !== false;

  const adjustScale = (factor: number) => {
    let newW = Math.max(0.04, Math.min(0.96 - imgAnn.x, imgAnn.width * factor));
    let newH = isLocked
      ? (newW * (pageWidth / pageHeight)) / imgAnn.aspectRatio
      : Math.max(0.02, Math.min(0.96 - imgAnn.y, imgAnn.height * factor));

    if (newH > 0.96 - imgAnn.y) {
      newH = 0.96 - imgAnn.y;
      if (isLocked) {
        newW = newH * (pageHeight / pageWidth) * imgAnn.aspectRatio;
      }
    }

    onUpdate({
      ...imgAnn,
      width: newW,
      height: newH,
    });
  };

  const setPresetWidth = (targetWidthNorm: number) => {
    let newW = Math.max(0.05, Math.min(0.92, targetWidthNorm));
    let newH = isLocked
      ? (newW * (pageWidth / pageHeight)) / imgAnn.aspectRatio
      : imgAnn.height;

    if (newH > 0.92) {
      newH = 0.92;
      if (isLocked) {
        newW = newH * (pageHeight / pageWidth) * imgAnn.aspectRatio;
      }
    }

    const newX = Math.max(0.02, Math.min(0.98 - newW, imgAnn.x));
    const newY = Math.max(0.02, Math.min(0.98 - newH, imgAnn.y));

    onUpdate({
      ...imgAnn,
      x: newX,
      y: newY,
      width: newW,
      height: newH,
    });
  };

  const centerHorizontally = () => {
    const newX = Math.max(0.02, (1 - imgAnn.width) / 2);
    onUpdate({
      ...imgAnn,
      x: newX,
    });
  };

  const toggleAspectLock = () => {
    onUpdate({
      ...imgAnn,
      lockAspectRatio: !isLocked,
    });
  };

  const showToolbarBelow = topPx < 88;
  const toolbarOffsetLeft = Math.min(0, Math.max(-leftPx + 8, pageWidth - leftPx - 480));
  const clipShape = imgAnn.clipShape || 'rounded';
  const borderWidth = imgAnn.borderWidth || 0;
  const borderColor = imgAnn.borderColor || '#FFFFFF';
  const imageBorderRadius =
    clipShape === 'circle'
      ? '50%'
      : clipShape === 'arch'
      ? '50% 50% 0 0 / 38% 38% 0 0'
      : clipShape === 'pill'
      ? '9999px'
      : clipShape === 'rect'
      ? '0px'
      : `${IMAGE_CORNER_RADIUS * scale}px`;
  const usesCover = clipShape === 'circle' || clipShape === 'arch' || clipShape === 'pill';

  return (
    <div
      style={{
        position: 'absolute',
        left: `${leftPx}px`,
        top: `${topPx}px`,
        width: `${widthPx}px`,
        height: `${heightPx}px`,
        zIndex: isSelected ? 35 : undefined,
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onPointerDown={onStartDrag}
      className={`pointer-events-auto group cursor-move select-none touch-none ${
        isSelected
          ? 'ring-2 ring-[#0071E3] ring-offset-2 rounded-xl shadow-2xl bg-blue-50/20'
          : 'hover:ring-1 hover:ring-blue-300 rounded-xl hover:bg-black/5'
      }`}
      title="Gedrückt halten zum freien Verschieben – an den Ecken/Rändern ziehen für Größe"
    >
      <img
        src={imgAnn.dataUrl}
        alt={imgAnn.name || 'Bild'}
        style={{
          borderRadius: imageBorderRadius,
          border: borderWidth > 0 ? `${borderWidth * scale}px solid ${borderColor}` : undefined,
          boxShadow: imgAnn.shadow ? `0 ${8 * scale}px ${22 * scale}px rgba(15, 23, 42, 0.28)` : undefined,
        }}
        className={`w-full h-full ${usesCover ? 'object-cover' : 'object-contain'} pointer-events-none`}
        draggable={false}
      />

      {isSelected && (
        <div
          style={{ left: `${toolbarOffsetLeft}px` }}
          className={`absolute ${
            showToolbarBelow ? 'top-full mt-2.5' : 'bottom-full mb-2.5'
          } flex flex-col gap-1.5 bg-[#1D1D1F] text-white px-2.5 py-1.5 rounded-xl shadow-2xl text-xs z-50 select-none whitespace-nowrap border border-white/10`}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5">
          <button
            onClick={toggleAspectLock}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition ${
              isLocked
                ? 'bg-[#0071E3] text-white'
                : 'bg-white/10 text-gray-300 hover:text-white'
            }`}
            title={isLocked ? 'Seitenverhältnis gesperrt (proportional)' : 'Freie Skalierung'}
          >
            {isLocked ? <Lock size={12} /> : <Unlock size={12} />}
            <span>{isLocked ? 'Proportional' : 'Frei'}</span>
          </button>

          <div className="w-[1px] h-3.5 bg-white/20" />

          <div className="flex items-center gap-1 bg-white/10 px-1.5 py-0.5 rounded-lg">
            <button
              onClick={() => adjustScale(0.85)}
              className="p-0.5 hover:bg-white/20 rounded text-gray-300 hover:text-white"
              title="Kleiner"
            >
              <Minus size={12} />
            </button>
            <span className="text-[10px] text-gray-300 px-1 font-mono">
              {Math.round(imgAnn.width * 100)}%
            </span>
            <button
              onClick={() => adjustScale(1.15)}
              className="p-0.5 hover:bg-white/20 rounded text-gray-300 hover:text-white"
              title="Größer"
            >
              <Plus size={12} />
            </button>
          </div>

          {/* Quick Size Presets */}
          <div className="flex items-center gap-0.5 bg-white/10 p-0.5 rounded-lg" title="Schnell-Größe">
            {[
              { label: 'Klein', w: 0.2 },
              { label: 'Mittel', w: 0.38 },
              { label: 'Groß', w: 0.6 },
              { label: 'Breit', w: 0.84 },
            ].map((p) => (
              <button
                key={p.label}
                onClick={() => setPresetWidth(p.w)}
                className="px-1.5 py-0.5 rounded text-[10px] text-gray-300 hover:bg-white/20 hover:text-white transition"
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            onClick={centerHorizontally}
            className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] text-gray-200 hover:text-white transition"
            title="Bild horizontal auf der Seite zentrieren"
          >
            Zentrieren
          </button>

          <div className="w-[1px] h-3.5 bg-white/20" />

          {onDuplicate && (
            <button
              onClick={onDuplicate}
              className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white transition"
              title="Duplizieren"
            >
              <Copy size={13} />
            </button>
          )}

          {onSendToBack && (
            <button
              onClick={onSendToBack}
              className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white transition"
              title="Ebene: Ganz nach hinten (hinter andere Elemente legen)"
            >
              <ArrowDown size={13} />
            </button>
          )}

          {onBringToFront && (
            <button
              onClick={onBringToFront}
              className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white transition"
              title="Ebene: Ganz nach vorne (vor alle anderen Elemente legen)"
            >
              <ArrowUp size={13} />
            </button>
          )}

          <button
            onClick={onDelete}
            className="p-1 hover:bg-red-500 rounded text-red-300 hover:text-white transition"
            title="Löschen"
          >
            <Trash2 size={13} />
          </button>
          </div>

          {/* 2. Zeile: Bild-Maske (Form), Rahmen & Schatten */}
          <div className="flex items-center gap-1.5 pt-1 border-t border-white/10 text-[11px]">
            <span className="text-gray-400">Form:</span>
            <div className="flex items-center gap-0.5 bg-white/10 p-0.5 rounded-lg">
              {(
                [
                  { id: 'rounded', label: 'Rund' },
                  { id: 'rect', label: 'Eckig' },
                  { id: 'circle', label: 'Kreis' },
                  { id: 'arch', label: 'Bogen' },
                  { id: 'pill', label: 'Kapsel' },
                ] as const
              ).map((shape) => (
                <button
                  key={shape.id}
                  type="button"
                  onClick={() => {
                    if (shape.id === 'circle') {
                      const squareH = Math.min(0.92, (imgAnn.width * pageWidth) / Math.max(1, pageHeight));
                      onUpdate({
                        ...imgAnn,
                        clipShape: 'circle',
                        height: squareH,
                        lockAspectRatio: false,
                      });
                    } else {
                      onUpdate({ ...imgAnn, clipShape: shape.id });
                    }
                  }}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition cursor-pointer ${
                    clipShape === shape.id
                      ? 'bg-[#0071E3] text-white'
                      : 'text-gray-300 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  {shape.label}
                </button>
              ))}
            </div>

            <div className="w-[1px] h-3.5 bg-white/20" />

            <label className="flex items-center gap-1 text-gray-300">
              <span>Rahmen</span>
              <select
                value={borderWidth}
                onChange={(e) =>
                  onUpdate({
                    ...imgAnn,
                    borderWidth: Number(e.target.value),
                    borderColor: imgAnn.borderColor || '#FFFFFF',
                  })
                }
                className="bg-white/15 text-white rounded px-1 py-0.5 text-[10px]"
              >
                <option value={0} className="text-black">Ohne</option>
                <option value={2} className="text-black">Fein</option>
                <option value={5} className="text-black">Mittel</option>
                <option value={9} className="text-black">Stark</option>
              </select>
            </label>
            {borderWidth > 0 && (
              <input
                type="color"
                aria-label="Rahmenfarbe"
                title="Rahmenfarbe"
                value={borderColor}
                onChange={(e) => onUpdate({ ...imgAnn, borderColor: e.target.value })}
                className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent"
              />
            )}

            <label className="flex items-center gap-1 text-gray-300 cursor-pointer ml-0.5">
              <input
                type="checkbox"
                checked={!!imgAnn.shadow}
                onChange={(e) => onUpdate({ ...imgAnn, shadow: e.target.checked })}
              />
              <span>Schatten</span>
            </label>
          </div>
        </div>
      )}

      {isSelected && (
        <>
          {/* Right edge handle */}
          <div
            onPointerDown={onStartRightResize}
            className="absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-8 bg-white border-2 border-[#0071E3] rounded-full flex items-center justify-center cursor-ew-resize shadow-md hover:scale-110 active:scale-110 transition z-30"
            title="Breite ziehen"
          >
            <div className="w-0.5 h-3 bg-[#0071E3] rounded-full" />
          </div>

          {/* Bottom edge handle */}
          <div
            onPointerDown={onStartBottomResize}
            className="absolute left-1/2 -bottom-2 -translate-x-1/2 w-8 h-4 bg-white border-2 border-[#0071E3] rounded-full flex items-center justify-center cursor-ns-resize shadow-md hover:scale-110 active:scale-110 transition z-30"
            title="Höhe ziehen"
          >
            <div className="h-0.5 w-3 bg-[#0071E3] rounded-full" />
          </div>

          {/* Corner resize handles */}
          <div
            onPointerDown={onStartCornerResize}
            className="absolute -top-2 -left-2 w-4 h-4 bg-white border-2 border-[#0071E3] rounded-full shadow pointer-events-none z-30"
          />
          <div
            onPointerDown={onStartCornerResize}
            className="absolute -top-2 -right-2 w-4 h-4 bg-white border-2 border-[#0071E3] rounded-full shadow pointer-events-none z-30"
          />
          <div
            onPointerDown={onStartCornerResize}
            className="absolute -bottom-2 -left-2 w-4 h-4 bg-white border-2 border-[#0071E3] rounded-full shadow pointer-events-none z-30"
          />
          <div
            onPointerDown={onStartCornerResize}
            className="absolute -bottom-2 -right-2 w-6 h-6 bg-[#0071E3] text-white rounded-full flex items-center justify-center cursor-se-resize shadow-lg hover:scale-125 active:scale-125 transition z-30 ring-2 ring-white"
            title="Größe durch Ziehen stufenlos anpassen"
          >
            <div className="w-2 h-2 bg-white rounded-full" />
          </div>
        </>
      )}
    </div>
  );
};

export const AnnotationLayer: React.FC<AnnotationLayerProps> = ({
  guidesEnabled,
  pageNumber,
  pageWidth,
  pageHeight,
  scale,
  annotations,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onDuplicateAnnotation,
  onReorderAnnotation,
  onEditTextArt,
  onEditWorkflowSteps,
  onEditHeaderFooter,
  onRemoveAllHeaderFooters,
  onBatchUpdateAnnotations,
  allowMarquee = false,
  selectedAnnotationId,
  onSelectAnnotation,
  pageCanvas = null,
  pageRenderVersion = 0,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [guides, setGuides] = useState<GuidePosition>({});
  const [openRedactionColorId, setOpenRedactionColorId] = useState<string | null>(null);
  // Mehrfachauswahl & Gruppen-Status
  const [multiSelectedIds, setMultiSelectedIds] = useState<string[]>([]);
  const [marquee, setMarquee] = useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    active: boolean;
  } | null>(null);
  const [multiDrag, setMultiDrag] = useState<{
    startX: number;
    startY: number;
    items: { id: string; x: number; y: number }[];
    bounds: { x: number; y: number; width: number; height: number };
    targets: ReturnType<typeof alignmentTargets>;
  } | null>(null);
  const suppressNextBgClickRef = useRef(false);
  // Dragging state
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragStartPos, setDragStartPos] = useState<{
    x: number;
    y: number;
    initialAnnX: number;
    initialAnnY: number;
    offsetX: number;
    offsetY: number;
    width: number;
    height: number;
    targets: ReturnType<typeof alignmentTargets>;
  } | null>(null);

  // Resizing state for Signatures / Boxes (Highlight, Redaction, Shape, TextArt)
  const [resizingBoxId, setResizingBoxId] = useState<string | null>(null);
  const [resizeBoxStartPos, setResizeBoxStartPos] = useState<{
    x: number;
    y: number;
    initialW: number;
    initialH: number;
    type?: 'corner' | 'right' | 'bottom';
  } | null>(null);

  // Resizing state for Text
  const [resizingTextId, setResizingTextId] = useState<string | null>(null);
  const [resizeTextStartPos, setResizeTextStartPos] = useState<{
    x: number;
    y: number;
    initialW: number;
  } | null>(null);

  // Resizing state for Images
  const [resizingImage, setResizingImage] = useState<{
    id: string;
    type: 'corner' | 'right' | 'bottom';
    startX: number;
    startY: number;
    initialW: number;
    initialH: number;
    aspectRatio: number;
    lockAspectRatio: boolean;
  } | null>(null);

  // Proportionale Skalierung für Workflow-Anleitungen (Breite + Schrift/Abstände zusammen)
  const [resizingWorkflow, setResizingWorkflow] = useState<{
    id: string;
    startX: number;
    initialW: number;
    initialFontScale: number;
  } | null>(null);

  const pageAnnotations = annotations.filter((a) => a.pageNumber === pageNumber);

  // Hilfsfunktion: normalisierte Box (0..1) für jedes Element ermitteln
  const getAnnotationNormBox = (obj: Annotation): { x: number; y: number; width: number; height: number } | null => {
    if (obj.type === 'drawing') return null;
    if (obj.type === 'text') {
      const origin = containerRef.current?.getBoundingClientRect();
      const el = containerRef.current?.querySelector(`[data-text-ann-id="${obj.id}"]`) as HTMLElement | null;
      if (origin && el && pageWidth > 0 && pageHeight > 0) {
        const r = el.getBoundingClientRect();
        return {
          x: (r.left - origin.left) / pageWidth,
          y: (r.top - origin.top) / pageHeight,
          width: Math.max(0.03, r.width / pageWidth),
          height: Math.max(0.02, r.height / pageHeight),
        };
      }
      const lines = (obj.text || ' ').split('\n').length;
      const approxH = Math.max(0.028, (lines * (obj.fontSize || 14) * (obj.lineHeight || 1.4)) / Math.max(1, pageHeight));
      return { x: obj.x, y: obj.y, width: obj.width || 0.25, height: approxH };
    }
    if (obj.type === 'note') {
      return { x: obj.x, y: obj.y, width: 0.04, height: 0.04 };
    }
    if (obj.type === 'workflow-steps') {
      const origin = containerRef.current?.getBoundingClientRect();
      const el = containerRef.current?.querySelector(`[data-workflow-ann-id="${obj.id}"]`) as HTMLElement | null;
      if (origin && el && pageWidth > 0 && pageHeight > 0) {
        const r = el.getBoundingClientRect();
        return {
          x: (r.left - origin.left) / pageWidth,
          y: (r.top - origin.top) / pageHeight,
          width: Math.max(0.15, r.width / pageWidth),
          height: Math.max(0.06, r.height / pageHeight),
        };
      }
      return { x: obj.x, y: obj.y, width: obj.width, height: 0.25 };
    }
    return { x: obj.x, y: obj.y, width: obj.width, height: obj.height };
  };

  useEffect(() => {
    setMultiSelectedIds([]);
  }, [pageNumber]);

  useEffect(() => {
    if (selectedAnnotationId) {
      setMultiSelectedIds((prev) => (prev.length > 1 && prev.includes(selectedAnnotationId) ? prev : []));
    }
  }, [selectedAnnotationId]);

  const activeMultiIds = multiSelectedIds.filter((id) => pageAnnotations.some((a) => a.id === id));
  const multiSelectedAnns = activeMultiIds
    .map((id) => pageAnnotations.find((a) => a.id === id))
    .filter((a): a is Annotation => Boolean(a && a.type !== 'drawing'));

  const sharedGroupId: string | null = (() => {
    if (multiSelectedAnns.length < 2) return null;
    const firstGid = (multiSelectedAnns[0] as any).groupId as string | undefined;
    if (!firstGid) return null;
    return multiSelectedAnns.every((a) => (a as any).groupId === firstGid) ? firstGid : null;
  })();

  const combinedMultiBounds = (() => {
    if (multiSelectedAnns.length < 2) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const a of multiSelectedAnns) {
      const b = getAnnotationNormBox(a);
      if (!b) continue;
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.width);
      maxY = Math.max(maxY, b.y + b.height);
    }
    if (!Number.isFinite(minX)) return null;
    return { x: minX, y: minY, width: Math.max(0.02, maxX - minX), height: Math.max(0.02, maxY - minY) };
  })();

  const applyBatch = (updater: (prev: Annotation[]) => Annotation[]) => {
    if (onBatchUpdateAnnotations) {
      onBatchUpdateAnnotations(updater);
    } else {
      const next = updater(annotations);
      for (const item of next) {
        const prev = annotations.find((a) => a.id === item.id);
        if (prev && prev !== item) onUpdateAnnotation(item);
      }
    }
  };

  const handleGroupSelected = () => {
    if (activeMultiIds.length < 2) return;
    const newGroupId = `grp_${Date.now()}`;
    const idSet = new Set(activeMultiIds);
    applyBatch((prev) =>
      prev.map((a) => (idSet.has(a.id) && a.type !== 'drawing' ? ({ ...a, groupId: newGroupId } as Annotation) : a))
    );
  };

  const handleUngroupSelected = () => {
    if (activeMultiIds.length < 2) return;
    const idSet = new Set(activeMultiIds);
    applyBatch((prev) =>
      prev.map((a) => {
        if (!idSet.has(a.id) || a.type === 'drawing') return a;
        const copy = { ...a } as any;
        delete copy.groupId;
        return copy as Annotation;
      })
    );
  };

  const handleDuplicateSelected = () => {
    if (multiSelectedAnns.length < 2) return;
    const stamp = Date.now();
    const newGroupId = sharedGroupId ? `grp_${stamp}` : undefined;
    const clones: Annotation[] = multiSelectedAnns.map((a, idx) => ({
      ...(a as any),
      id: `${a.type}_${stamp}_${idx}`,
      x: Math.min(0.94, (a as any).x + 0.025),
      y: Math.min(0.94, (a as any).y + 0.025),
      ...(newGroupId ? { groupId: newGroupId } : {}),
    }));
    applyBatch((prev) => [...prev, ...clones]);
    setMultiSelectedIds(clones.map((c) => c.id));
    onSelectAnnotation(null);
  };

  const handleDeleteSelected = () => {
    if (activeMultiIds.length < 2) return;
    const idSet = new Set(activeMultiIds);
    if (onBatchUpdateAnnotations) {
      onBatchUpdateAnnotations((prev) => prev.filter((a) => !idSet.has(a.id)));
    } else {
      activeMultiIds.forEach((id) => onDeleteAnnotation(id));
    }
    setMultiSelectedIds([]);
    onSelectAnnotation(null);
  };

  // Tastaturkürzel: Cmd+G (Gruppieren), Cmd+Shift+G (Aufheben), Entf (Löschen), Esc (Abwählen)
  useEffect(() => {
    if (activeMultiIds.length < 2) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (inInput) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        if (e.shiftKey) handleUngroupSelected();
        else handleGroupSelected();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteSelected();
      } else if (e.key === 'Escape') {
        setMultiSelectedIds([]);
        onSelectAnnotation(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeMultiIds.join(','), sharedGroupId]);

  const startMultiDrag = (e: React.PointerEvent, idsToDrag: string[]) => {
    const idSet = new Set(idsToDrag);
    const items = pageAnnotations
      .filter((a) => idSet.has(a.id) && a.type !== 'drawing')
      .map((a) => ({ id: a.id, x: (a as any).x as number, y: (a as any).y as number }));
    if (items.length < 2) return;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const otherBoxes: { id: string; x: number; y: number; width: number; height: number }[] = [];
    for (const a of pageAnnotations) {
      const b = getAnnotationNormBox(a);
      if (!b) continue;
      if (idSet.has(a.id)) {
        minX = Math.min(minX, b.x);
        minY = Math.min(minY, b.y);
        maxX = Math.max(maxX, b.x + b.width);
        maxY = Math.max(maxY, b.y + b.height);
      } else {
        otherBoxes.push({ id: a.id, ...b });
      }
    }
    if (!Number.isFinite(minX)) return;

    setMultiDrag({
      startX: e.clientX,
      startY: e.clientY,
      items,
      bounds: { x: minX, y: minY, width: Math.max(0.02, maxX - minX), height: Math.max(0.02, maxY - minY) },
      targets: alignmentTargets(otherBoxes),
    });
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  // Aufzieh-Rahmen (Marquee) auf leerer Seitenfläche starten
  const handleMarqueePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!allowMarquee || e.button !== 0) return;
    const origin = containerRef.current?.getBoundingClientRect();
    if (!origin) return;
    const sx = e.clientX - origin.left;
    const sy = e.clientY - origin.top;
    setMarquee({ startX: sx, startY: sy, curX: sx, curY: sy, active: false });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  // Start dragging annotation
  const handlePointerDownDrag = (
    e: React.PointerEvent,
    ann:
      | TextAnnotation
      | SignatureAnnotation
      | ImageAnnotation
      | FormTextAnnotation | StickyNoteAnnotation | HighlightAnnotation
      | RedactionAnnotation
      | ShapeAnnotation
      | TextArtAnnotation
      | TableAnnotation
      | WorkflowStepsAnnotation
  ) => {
    e.stopPropagation();

    // Shift+Klick: Element (oder ganze Gruppe) zur Mehrfachauswahl hinzufügen/entfernen
    if (e.shiftKey) {
      e.preventDefault();
      const gid = ann.groupId;
      const groupMembers = gid
        ? pageAnnotations.filter((a) => a.type !== 'drawing' && (a as any).groupId === gid).map((a) => a.id)
        : [ann.id];
      const baseIds =
        activeMultiIds.length > 0
          ? activeMultiIds
          : selectedAnnotationId
          ? [selectedAnnotationId]
          : [];
      const set = new Set(baseIds);
      const allPresent = groupMembers.every((id) => set.has(id));
      if (allPresent) groupMembers.forEach((id) => set.delete(id));
      else groupMembers.forEach((id) => set.add(id));
      const next = Array.from(set);
      if (next.length >= 2) {
        setMultiSelectedIds(next);
        onSelectAnnotation(null);
      } else {
        setMultiSelectedIds([]);
        onSelectAnnotation(next[0] ?? null);
      }
      return;
    }

    // Alt+Klick: Einzelnes Element innerhalb einer Gruppe direkt bearbeiten
    if (!e.altKey) {
      if (activeMultiIds.length >= 2 && activeMultiIds.includes(ann.id)) {
        e.preventDefault();
        startMultiDrag(e, activeMultiIds);
        return;
      }

      if (ann.groupId && selectedAnnotationId !== ann.id) {
        const groupIds = pageAnnotations
          .filter((a) => a.type !== 'drawing' && (a as any).groupId === ann.groupId)
          .map((a) => a.id);
        if (groupIds.length >= 2) {
          e.preventDefault();
          setMultiSelectedIds(groupIds);
          onSelectAnnotation(null);
          startMultiDrag(e, groupIds);
          return;
        }
      }
    }

    setMultiSelectedIds([]);
    e.preventDefault();
    onSelectAnnotation(ann.id);
    setDraggingId(ann.id);
    const textSizes = new Map(Array.from(containerRef.current!.querySelectorAll<HTMLElement>('[data-text-box]'),
      el => [el.dataset.textBox, el.getBoundingClientRect()] as const));
    const origin = containerRef.current!.getBoundingClientRect();
    const boxes = pageAnnotations.flatMap(obj => {
      if (obj.type === 'drawing') return [];
      const rect = textSizes.get(obj.id);
      return [{ id: obj.id, x: rect ? (rect.left - origin.left) / pageWidth : obj.x,
        y: rect ? (rect.top - origin.top) / pageHeight : obj.y,
        width: obj.type === 'text' ? (rect?.width ?? pageWidth * .3) / pageWidth : obj.type === 'note' ? 0.04 : obj.type === 'workflow-steps' ? obj.width : obj.width,
        height: obj.type === 'text' ? (rect?.height ?? pageHeight * .04) / pageHeight : obj.type === 'note' ? 0.04 : obj.type === 'workflow-steps' ? (getAnnotationNormBox(obj)?.height ?? 0.25) : obj.height }];
    });
    const box = boxes.find(item => item.id === ann.id)!;
    setDragStartPos({
      x: e.clientX,
      y: e.clientY,
      initialAnnX: box.x, initialAnnY: box.y,
      offsetX: ann.x - box.x, offsetY: ann.y - box.y,
      width: box.width, height: box.height,
      targets: alignmentTargets(boxes.filter(item => item !== box)),
    });
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  // Start resizing text box
  const handlePointerDownTextResize = (e: React.PointerEvent, ann: TextAnnotation) => {
    e.stopPropagation();
    e.preventDefault();
    onSelectAnnotation(ann.id);
    setResizingTextId(ann.id);
    setResizeTextStartPos({
      x: e.clientX,
      y: e.clientY,
      initialW: ann.width || 0.3,
    });
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  // Drag a freehand drawing or recognized straight line by shifting all its points
  const handlePointerDownDrawingDrag = (
    e: React.PointerEvent,
    draw: FreehandDrawingAnnotation
  ) => {
    e.stopPropagation();
    e.preventDefault();
    onSelectAnnotation(draw.id);
    const startX = e.clientX;
    const startY = e.clientY;
    const initialPoints = draw.points.map((p) => ({ ...p }));
    const pointerId = e.pointerId;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      ev.preventDefault();
      const dx = (ev.clientX - startX) / Math.max(1, pageWidth);
      const dy = (ev.clientY - startY) / Math.max(1, pageHeight);
      onUpdateAnnotation({
        ...draw,
        points: initialPoints.map((p) => ({
          x: Math.max(0, Math.min(1, p.x + dx)),
          y: Math.max(0, Math.min(1, p.y + dy)),
        })),
      });
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Drag an individual control point on an arrow shape (supports rotated arrows)
  const handlePointerDownArrowPoint = (
    e: React.PointerEvent,
    sh: ShapeAnnotation,
    pointIndex: number
  ) => {
    e.stopPropagation();
    e.preventDefault();
    onSelectAnnotation(sh.id);
    const startX = e.clientX;
    const startY = e.clientY;
    const initialPoints = getArrowPoints(sh).map((p) => ({ ...p }));
    const boxW = Math.max(1, sh.width * pageWidth);
    const boxH = Math.max(1, sh.height * pageHeight);
    const rotRad = -((sh.rotation || 0) * Math.PI) / 180;
    const cosR = Math.cos(rotRad);
    const sinR = Math.sin(rotRad);

    const onMove = (ev: PointerEvent) => {
      const dxScreen = ev.clientX - startX;
      const dyScreen = ev.clientY - startY;
      const dxLocal = dxScreen * cosR - dyScreen * sinR;
      const dyLocal = dxScreen * sinR + dyScreen * cosR;
      const nextPoints = initialPoints.map((p, idx) =>
        idx === pointIndex
          ? {
              x: Math.max(-0.5, Math.min(1.5, p.x + dxLocal / boxW)),
              y: Math.max(-2.5, Math.min(3.5, p.y + dyLocal / boxH)),
            }
          : p
      );
      onUpdateAnnotation({
        ...sh,
        arrowPoints: nextPoints,
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Start resizing generic 2D box (Signature, Highlight, Redaction, Shape, TextArt)
  const handlePointerDownBoxResize = (
    e: React.PointerEvent,
    ann: SignatureAnnotation | FormTextAnnotation | HighlightAnnotation | RedactionAnnotation | ShapeAnnotation | TextArtAnnotation | TableAnnotation,
    resizeType: 'corner' | 'right' | 'bottom' = 'corner'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    onSelectAnnotation(ann.id);
    setResizingBoxId(ann.id);
    setResizeBoxStartPos({
      x: e.clientX,
      y: e.clientY,
      initialW: ann.width,
      initialH: ann.height,
      type: resizeType,
    });
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  // Start resizing image
  const handlePointerDownImageResize = (
    e: React.PointerEvent,
    ann: ImageAnnotation,
    resizeType: 'corner' | 'right' | 'bottom'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    onSelectAnnotation(ann.id);
    setResizingImage({
      id: ann.id,
      type: resizeType,
      startX: e.clientX,
      startY: e.clientY,
      initialW: ann.width,
      initialH: ann.height,
      aspectRatio: ann.aspectRatio || ann.width / ann.height,
      lockAspectRatio: ann.lockAspectRatio !== false,
    });
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  // Move handler for drag and all types of resize
  const handlePointerMove = (e: React.PointerEvent) => {
    if (marquee) {
      const origin = containerRef.current?.getBoundingClientRect();
      if (!origin) return;
      const cx = Math.max(0, Math.min(pageWidth, e.clientX - origin.left));
      const cy = Math.max(0, Math.min(pageHeight, e.clientY - origin.top));
      const moved = Math.hypot(cx - marquee.startX, cy - marquee.startY) > 5;
      setMarquee((prev) => (prev ? { ...prev, curX: cx, curY: cy, active: prev.active || moved } : null));
      return;
    }

    if (multiDrag) {
      e.preventDefault();
      const rawDx = (e.clientX - multiDrag.startX) / pageWidth;
      const rawDy = (e.clientY - multiDrag.startY) / pageHeight;

      const minX = 0;
      const maxX = Math.max(0, 1.0 - multiDrag.bounds.width);
      const minY = 0;
      const maxY = Math.max(0, 1.0 - multiDrag.bounds.height);

      const targets = guidesEnabled && !e.altKey ? multiDrag.targets : { x: [], y: [] };
      const alignedX = alignAxis(multiDrag.bounds.x + rawDx, multiDrag.bounds.width, targets.x, pageWidth, minX, maxX);
      const alignedY = alignAxis(multiDrag.bounds.y + rawDy, multiDrag.bounds.height, targets.y, pageHeight, minY, maxY);
      setGuides({ x: alignedX.guide, y: alignedY.guide });

      const dx = alignedX.position - multiDrag.bounds.x;
      const dy = alignedY.position - multiDrag.bounds.y;
      const startMap = new Map(multiDrag.items.map((it) => [it.id, it]));

      applyBatch((prev) =>
        prev.map((a) => {
          const orig = startMap.get(a.id);
          if (!orig || a.type === 'drawing') return a;
          return { ...a, x: orig.x + dx, y: orig.y + dy } as Annotation;
        })
      );
      return;
    }

    if (draggingId && dragStartPos) {
      e.preventDefault();
      const deltaX = (e.clientX - dragStartPos.x) / pageWidth;
      const deltaY = (e.clientY - dragStartPos.y) / pageHeight;

      const ann = annotations.find((a) => a.id === draggingId);
      if (!ann || ann.type === 'drawing') return;

      const annWidth = dragStartPos.width;
      const annHeight = dragStartPos.height;

      // Shapes, images, redactions, highlights and textart can be placed flush to edges (0.0 .. 1.0)
      const isFullBleed =
        ann.type === 'shape' ||
        ann.type === 'redaction' ||
        ann.type === 'image' ||
        ann.type === 'highlight' ||
        ann.type === 'textart' ||
        ann.type === 'table';
      const minX = isFullBleed ? 0 : 0.005;
      const maxX = isFullBleed ? Math.max(0, 1.0 - annWidth) : Math.max(0.005, 0.995 - annWidth);
      const minY = isFullBleed ? 0 : 0.005;
      const maxY = isFullBleed ? Math.max(0, 1.0 - annHeight) : Math.max(0.005, 0.995 - annHeight);

      const targets = guidesEnabled && !e.altKey ? dragStartPos.targets : { x: [], y: [] };
      const x = alignAxis(dragStartPos.initialAnnX + deltaX, annWidth, targets.x, pageWidth, minX, maxX);
      const y = alignAxis(dragStartPos.initialAnnY + deltaY, annHeight, targets.y, pageHeight, minY, maxY);
      setGuides({ x: x.guide, y: y.guide });
      onUpdateAnnotation({ ...ann, x: x.position + dragStartPos.offsetX, y: y.position + dragStartPos.offsetY });
    } else if (resizingWorkflow) {
      e.preventDefault();
      const ann = annotations.find((a) => a.id === resizingWorkflow.id) as WorkflowStepsAnnotation | undefined;
      if (!ann || ann.type !== 'workflow-steps') return;
      const deltaW = (e.clientX - resizingWorkflow.startX) / pageWidth;
      const newW = Math.max(0.28, Math.min(0.96 - ann.x, resizingWorkflow.initialW + deltaW));
      const ratio = newW / Math.max(0.1, resizingWorkflow.initialW);
      const newFontScale = Math.max(0.65, Math.min(1.65, Number((resizingWorkflow.initialFontScale * ratio).toFixed(3))));
      onUpdateAnnotation({ ...ann, width: newW, fontScale: newFontScale });
    } else if (resizingTextId && resizeTextStartPos) {
      e.preventDefault();


      const ann = annotations.find((a) => a.id === resizingTextId) as TextAnnotation | undefined;
      if (!ann || ann.type !== 'text') return;

      const radians = (ann.rotation || 0) * Math.PI / 180;
      const delta = (e.clientX - resizeTextStartPos.x) * Math.cos(radians) +
        (e.clientY - resizeTextStartPos.y) * Math.sin(radians);
      const newW = Math.max(0.08, Math.min(ann.rotation ? 1 : 0.98 - ann.x, resizeTextStartPos.initialW + delta / pageWidth));
      onUpdateAnnotation({
        ...ann,
        width: newW,
      });
    } else if (resizingBoxId && resizeBoxStartPos) {
      e.preventDefault();
      const deltaX = (e.clientX - resizeBoxStartPos.x) / pageWidth;
      const deltaY = (e.clientY - resizeBoxStartPos.y) / pageHeight;

      const ann = annotations.find((a) => a.id === resizingBoxId) as
        | SignatureAnnotation
        | FormTextAnnotation | StickyNoteAnnotation | HighlightAnnotation
        | RedactionAnnotation
        | ShapeAnnotation
        | TextArtAnnotation
        | TableAnnotation
        | undefined;
      if (!ann) return;

      const isShape = ann.type === 'shape' || ann.type === 'textart' || ann.type === 'table';
      const minW = isShape ? 0.02 : 0.04;
      const minH = ann.type === 'highlight' || ann.type === 'redaction' ? 0.015 : 0.02;

      // Allow shapes & textart to stretch flush to page edges
      const maxW = isShape ? Math.max(minW, 1.0 - ann.x) : Math.max(minW, 0.98 - ann.x);
      const maxH = isShape ? Math.max(minH, 1.0 - ann.y) : Math.max(minH, 0.98 - ann.y);

      if (ann.type === 'note') return;
      let newW = ann.width;
      let newH = ann.height;

      const resizeType = resizeBoxStartPos.type || 'corner';
      if (ann.type === 'textart' && resizeType === 'corner' && (ann as TextArtAnnotation).stretchToFit === false) {
        const initialAspect =
          (resizeBoxStartPos.initialW * pageWidth) /
          Math.max(1, resizeBoxStartPos.initialH * pageHeight);
        newW = Math.max(minW, Math.min(maxW, resizeBoxStartPos.initialW + deltaX));
        newH = (newW * (pageWidth / pageHeight)) / initialAspect;
        if (newH > maxH) {
          newH = maxH;
          newW = Math.max(minW, Math.min(maxW, newH * (pageHeight / pageWidth) * initialAspect));
        }
      } else {
        if (resizeType === 'right' || resizeType === 'corner') {
          newW = Math.max(minW, Math.min(maxW, resizeBoxStartPos.initialW + deltaX));
        }
        if (resizeType === 'bottom' || resizeType === 'corner') {
          newH = Math.max(minH, Math.min(maxH, resizeBoxStartPos.initialH + deltaY));
        }
      }

      onUpdateAnnotation({
        ...ann,
        width: newW,
        height: newH,
      } as any);
    } else if (resizingImage) {
      e.preventDefault();
      const deltaX = (e.clientX - resizingImage.startX) / pageWidth;
      const deltaY = (e.clientY - resizingImage.startY) / pageHeight;

      const ann = annotations.find((a) => a.id === resizingImage.id) as ImageAnnotation | undefined;
      if (!ann || ann.type !== 'image') return;

      let newW = ann.width;
      let newH = ann.height;

      if (resizingImage.type === 'corner') {
        newW = Math.max(0.04, Math.min(0.96 - ann.x, resizingImage.initialW + deltaX));
        if (resizingImage.lockAspectRatio) {
          newH = (newW * (pageWidth / pageHeight)) / resizingImage.aspectRatio;
          if (newH > 0.96 - ann.y) {
            newH = 0.96 - ann.y;
            newW = newH * (pageHeight / pageWidth) * resizingImage.aspectRatio;
          }
        } else {
          newH = Math.max(0.02, Math.min(0.96 - ann.y, resizingImage.initialH + deltaY));
        }
      } else if (resizingImage.type === 'right') {
        newW = Math.max(0.04, Math.min(0.96 - ann.x, resizingImage.initialW + deltaX));
        if (resizingImage.lockAspectRatio) {
          newH = (newW * (pageWidth / pageHeight)) / resizingImage.aspectRatio;
        }
      } else if (resizingImage.type === 'bottom') {
        newH = Math.max(0.02, Math.min(0.96 - ann.y, resizingImage.initialH + deltaY));
        if (resizingImage.lockAspectRatio) {
          newW = newH * (pageHeight / pageWidth) * resizingImage.aspectRatio;
        }
      }

      onUpdateAnnotation({
        ...ann,
        width: newW,
        height: newH,
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (marquee) {
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch (_) {}
      if (marquee.active && pageWidth > 0 && pageHeight > 0) {
        const rx1 = Math.min(marquee.startX, marquee.curX) / pageWidth;
        const ry1 = Math.min(marquee.startY, marquee.curY) / pageHeight;
        const rx2 = Math.max(marquee.startX, marquee.curX) / pageWidth;
        const ry2 = Math.max(marquee.startY, marquee.curY) / pageHeight;

        const hitIds = new Set<string>();
        for (const a of pageAnnotations) {
          const b = getAnnotationNormBox(a);
          if (!b) continue;
          const overlaps = b.x <= rx2 && b.x + b.width >= rx1 && b.y <= ry2 && b.y + b.height >= ry1;
          if (overlaps) {
            hitIds.add(a.id);
            const gid = (a as any).groupId as string | undefined;
            if (gid) {
              pageAnnotations
                .filter((other) => other.type !== 'drawing' && (other as any).groupId === gid)
                .forEach((other) => hitIds.add(other.id));
            }
          }
        }
        const ids = Array.from(hitIds);
        suppressNextBgClickRef.current = true;
        if (ids.length >= 2) {
          setMultiSelectedIds(ids);
          onSelectAnnotation(null);
        } else if (ids.length === 1) {
          setMultiSelectedIds([]);
          onSelectAnnotation(ids[0]);
        } else {
          setMultiSelectedIds([]);
          onSelectAnnotation(null);
        }
      } else {
        setMultiSelectedIds([]);
        onSelectAnnotation(null);
      }
      setMarquee(null);
      return;
    }

    if (multiDrag) {
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch (_) {}
      setGuides({});
      setMultiDrag(null);
      return;
    }

    if (draggingId) {
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch (_) {}
      setGuides({});
      setDraggingId(null);
      setDragStartPos(null);
    }
    if (resizingTextId) {
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch (_) {}
      setResizingTextId(null);
      setResizeTextStartPos(null);
    }
    if (resizingBoxId) {
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch (_) {}
      setResizingBoxId(null);
      setResizeBoxStartPos(null);
    }
    if (resizingImage) {
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch (_) {}
      setResizingImage(null);
    }
    if (resizingWorkflow) {
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch (_) {}
      setResizingWorkflow(null);
    }
  };

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 pointer-events-none select-none overflow-visible"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onLostPointerCapture={handlePointerUp}
    >
      {/* Transparenter Hintergrund für Maus-Aufziehrahmen (Marquee-Auswahl) */}
      {allowMarquee && (
        <div
          className="absolute inset-0 pointer-events-auto"
          onPointerDown={handleMarqueePointerDown}
          onClick={(e) => {
            if (suppressNextBgClickRef.current) {
              suppressNextBgClickRef.current = false;
              e.stopPropagation();
            } else {
              setMultiSelectedIds([]);
              onSelectAnnotation(null);
            }
          }}
        />
      )}

      {guidesEnabled && (draggingId || multiDrag) && <AlignmentGuides {...guides} />}

      {/* Sichtbarer blauer Maus-Aufziehrahmen */}
      {marquee && marquee.active && (
        <div
          className="absolute pointer-events-none border-[1.5px] border-sky-500 bg-sky-500/15 rounded-xs z-50"
          style={{
            left: `${Math.min(marquee.startX, marquee.curX)}px`,
            top: `${Math.min(marquee.startY, marquee.curY)}px`,
            width: `${Math.abs(marquee.curX - marquee.startX)}px`,
            height: `${Math.abs(marquee.curY - marquee.startY)}px`,
          }}
        />
      )}

      {/* Gemeinsamer Gruppen-/Mehrfachauswahl-Rahmen + Aktionsleiste */}
      {combinedMultiBounds && activeMultiIds.length >= 2 && (
        <div
          style={{
            position: 'absolute',
            left: `${combinedMultiBounds.x * pageWidth - 6}px`,
            top: `${combinedMultiBounds.y * pageHeight - 6}px`,
            width: `${combinedMultiBounds.width * pageWidth + 12}px`,
            height: `${combinedMultiBounds.height * pageHeight + 12}px`,
            zIndex: 42,
          }}
          className="pointer-events-none rounded-lg border-2 border-dashed border-sky-500 bg-sky-500/[0.04]"
        >
          <div
            className="pointer-events-auto absolute left-0 -top-11 flex items-center gap-1.5 rounded-xl bg-[#1D1D1F] text-white px-2.5 py-1.5 text-xs shadow-xl whitespace-nowrap z-50"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                if (e.button === 0) startMultiDrag(e, activeMultiIds);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-300 px-1.5 py-0.5 rounded-lg hover:bg-white/10 cursor-move"
              title="Hier greifen oder beliebiges markiertes Element ziehen, um alles gemeinsam zu verschieben"
            >
              <Move size={12} />
              <span>{sharedGroupId ? `Gruppe (${activeMultiIds.length})` : `${activeMultiIds.length} markiert`}</span>
            </button>
            <div className="w-[1px] h-3.5 bg-white/20" />
            {sharedGroupId ? (
              <button
                type="button"
                onClick={handleUngroupSelected}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold transition cursor-pointer"
                title="Gruppe aufheben (Cmd+Shift+G)"
              >
                <Ungroup size={12} />
                <span>Aufheben</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGroupSelected}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold transition cursor-pointer"
                title="Ausgewählte Elemente gruppieren (Cmd+G)"
              >
                <Group size={12} />
                <span>Gruppieren</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDuplicateSelected}
              className="p-1 hover:bg-white/20 rounded-lg text-gray-200 hover:text-white transition cursor-pointer"
              title="Komplette Auswahl duplizieren"
            >
              <Copy size={12} />
            </button>
            <button
              type="button"
              onClick={handleDeleteSelected}
              className="p-1 hover:bg-rose-500 rounded-lg text-rose-300 hover:text-white transition cursor-pointer"
              title="Alle markierten Elemente löschen (Entf)"
            >
              <Trash2 size={12} />
            </button>
          </div>
        </div>
      )}

      {pageAnnotations.map((ann) => {
        const isSelected = selectedAnnotationId === ann.id;

        if (ann.type === 'text') {
          return (
            <TextAnnotationItem
              key={ann.id}
              textAnn={ann as TextAnnotation}
              pageWidth={pageWidth}
              pageHeight={pageHeight}
              scale={scale}
              isSelected={isSelected}
              onSelect={() => onSelectAnnotation(ann.id)}
              onUpdate={(updated) => onUpdateAnnotation(updated)}
              onDelete={() => onDeleteAnnotation(ann.id)}
              onDuplicate={() => onDuplicateAnnotation && onDuplicateAnnotation(ann)}
              onSendToBack={() => onReorderAnnotation && onReorderAnnotation(ann.id, 'sendToBack')}
              onBringToFront={() => onReorderAnnotation && onReorderAnnotation(ann.id, 'bringToFront')}
              onStartDrag={(e) => handlePointerDownDrag(e, ann as TextAnnotation)}
              onStartResize={(e) => handlePointerDownTextResize(e, ann as TextAnnotation)}
            />
          );
        }

        if (ann.type === 'image') {
          return (
            <ImageAnnotationItem
              key={ann.id}
              scale={scale || 1}
              imgAnn={ann as ImageAnnotation}
              pageWidth={pageWidth}
              pageHeight={pageHeight}
              isSelected={isSelected}
              onSelect={() => onSelectAnnotation(ann.id)}
              onUpdate={(updated) => onUpdateAnnotation(updated)}
              onDelete={() => onDeleteAnnotation(ann.id)}
              onDuplicate={() => onDuplicateAnnotation && onDuplicateAnnotation(ann)}
              onSendToBack={() => onReorderAnnotation && onReorderAnnotation(ann.id, 'sendToBack')}
              onBringToFront={() => onReorderAnnotation && onReorderAnnotation(ann.id, 'bringToFront')}
              onStartDrag={(e) => handlePointerDownDrag(e, ann as ImageAnnotation)}
              onStartCornerResize={(e) => handlePointerDownImageResize(e, ann as ImageAnnotation, 'corner')}
              onStartRightResize={(e) => handlePointerDownImageResize(e, ann as ImageAnnotation, 'right')}
              onStartBottomResize={(e) => handlePointerDownImageResize(e, ann as ImageAnnotation, 'bottom')}
            />
          );
        }

        if (ann.type === 'header-footer') {
          const hf = ann as HeaderFooterAnnotation;
          const cfg = hf.config;
          const leftPx = hf.x * pageWidth;
          const topPx = hf.y * pageHeight;
          const widthPx = Math.max(120, hf.width * pageWidth);
          const heightPx = Math.max(24, hf.height * pageHeight);
          const isBannerHeader = hf.slot === 'header' && cfg.style === 'banner';
          const isDark = cfg.theme === 'dark';
          const isEditorial = cfg.style === 'editorial';
          const accent = cfg.accentColor || '#0071E3';
          const pxScale = Math.max(0.65, widthPx / 500);
          const fontPx = Math.max(8, (cfg.fontSize || 9) * pxScale * 1.12);
          const r = (t?: string) =>
            resolveHeaderFooterPlaceholders(t, hf.pageNumber, hf.totalPages, hf.documentTitle);
          const pageNumStr = formatHeaderFooterPageNum(
            cfg.pageNumFormat,
            hf.pageNumber,
            hf.totalPages
          );
          const dividerBorder =
            cfg.dividerStyle === 'none'
              ? 'none'
              : cfg.dividerStyle === 'accent'
                ? `${Math.max(1.5, 1.8 * pxScale)}px solid ${accent}`
                : cfg.dividerStyle === 'double'
                  ? `${Math.max(2.5, 3 * pxScale)}px double ${accent}`
                  : `1px solid ${isDark ? 'rgba(148,163,184,0.34)' : 'rgba(15,23,42,0.16)'}`;

          return (
            <div
              key={hf.id}
              data-ann-id={hf.id}
              onPointerDown={(e) => {
                e.stopPropagation();
                onSelectAnnotation(hf.id);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onEditHeaderFooter?.(hf);
              }}
              style={{
                position: 'absolute',
                left: leftPx,
                top: topPx,
                width: widthPx,
                height: heightPx,
                zIndex: isSelected ? 35 : 8,
                backgroundColor: isBannerHeader ? accent : 'transparent',
                paddingLeft: isBannerHeader ? Math.round(widthPx * 0.05) : 0,
                paddingRight: isBannerHeader ? Math.round(widthPx * 0.05) : 0,
                borderBottom: hf.slot === 'header' && !isBannerHeader ? dividerBorder : 'none',
                borderTop: hf.slot === 'footer' ? dividerBorder : 'none',
              }}
              className={`pointer-events-auto select-none flex items-center cursor-pointer transition-shadow ${
                isSelected
                  ? 'ring-2 ring-sky-500 ring-offset-1 rounded-sm'
                  : 'hover:ring-1 hover:ring-sky-400/60 rounded-sm'
              }`}
              title="Doppelklick zum Bearbeiten im Kopf- & Fußzeilen-Studio"
            >
              {hf.slot === 'header' ? (
                <div className="w-full flex items-center justify-between gap-2">
                  {/* Left */}
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {cfg.logoDataUrl && cfg.logoPosition === 'left' && (
                      <img
                        src={cfg.logoDataUrl}
                        alt="Logo"
                        style={{
                          height: Math.min(heightPx - 6, Math.max(12, cfg.logoHeightPx * pxScale * 0.85)),
                          borderRadius: cfg.logoRounded ? Math.round(4 * pxScale) : 0,
                        }}
                        className="w-auto object-contain shrink-0 pointer-events-none"
                      />
                    )}
                    <div className="min-w-0 leading-tight">
                      {r(cfg.headerLeft) && (
                        <div
                          className={`truncate ${
                            isEditorial ? 'uppercase tracking-wider font-bold' : 'font-bold'
                          }`}
                          style={{
                            fontSize: fontPx + 0.5,
                            color: isBannerHeader
                              ? '#FFFFFF'
                              : isEditorial
                                ? accent
                                : isDark
                                  ? '#F8FAFC'
                                  : '#0F172A',
                          }}
                        >
                          {r(cfg.headerLeft)}
                        </div>
                      )}
                      {r(cfg.headerSubtitle) && (
                        <div
                          className="truncate"
                          style={{
                            fontSize: Math.max(7, fontPx - 1.5),
                            color: isBannerHeader
                              ? 'rgba(255,255,255,0.82)'
                              : isDark
                                ? '#94A3B8'
                                : '#64748B',
                          }}
                        >
                          {r(cfg.headerSubtitle)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Center */}
                  <div className="flex items-center justify-center shrink-0 max-w-[34%]">
                    {cfg.logoDataUrl && cfg.logoPosition === 'center' ? (
                      <img
                        src={cfg.logoDataUrl}
                        alt="Logo"
                        style={{
                          height: Math.min(heightPx - 6, Math.max(12, cfg.logoHeightPx * pxScale * 0.85)),
                          borderRadius: cfg.logoRounded ? Math.round(4 * pxScale) : 0,
                        }}
                        className="w-auto object-contain pointer-events-none"
                      />
                    ) : (
                      r(cfg.headerCenter) && (
                        <span
                          className={`truncate ${isEditorial ? 'uppercase tracking-wider' : ''}`}
                          style={{
                            fontSize: fontPx,
                            color: isBannerHeader
                              ? 'rgba(255,255,255,0.85)'
                              : isDark
                                ? '#94A3B8'
                                : '#64748B',
                          }}
                        >
                          {r(cfg.headerCenter)}
                        </span>
                      )
                    )}
                  </div>

                  {/* Right */}
                  <div className="flex items-center justify-end gap-2 min-w-0 flex-1">
                    {r(cfg.headerRight) && (
                      <span
                        className={`truncate ${isEditorial ? 'uppercase tracking-wider' : ''}`}
                        style={{
                          fontSize: fontPx,
                          color: isBannerHeader
                            ? 'rgba(255,255,255,0.88)'
                            : isDark
                              ? '#94A3B8'
                              : '#64748B',
                        }}
                      >
                        {r(cfg.headerRight)}
                      </span>
                    )}
                    {cfg.logoDataUrl && cfg.logoPosition === 'right' && (
                      <img
                        src={cfg.logoDataUrl}
                        alt="Logo"
                        style={{
                          height: Math.min(heightPx - 6, Math.max(12, cfg.logoHeightPx * pxScale * 0.85)),
                          borderRadius: cfg.logoRounded ? Math.round(4 * pxScale) : 0,
                        }}
                        className="w-auto object-contain shrink-0 pointer-events-none"
                      />
                    )}
                  </div>
                </div>
              ) : (
                <div className="w-full flex items-center justify-between gap-2">
                  {/* Footer Left */}
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    {cfg.showFooterLogo && cfg.logoDataUrl && (
                      <img
                        src={cfg.logoDataUrl}
                        alt="Logo"
                        style={{
                          height: Math.min(heightPx - 8, Math.max(10, 14 * pxScale)),
                          borderRadius: cfg.logoRounded ? 3 : 0,
                        }}
                        className="w-auto object-contain shrink-0 pointer-events-none"
                      />
                    )}
                    {cfg.pageNumPosition === 'left' && pageNumStr && (
                      <span
                        className="font-bold shrink-0"
                        style={{
                          fontSize: fontPx,
                          color:
                            isEditorial || cfg.style === 'business'
                              ? accent
                              : isDark
                                ? '#F8FAFC'
                                : '#0F172A',
                        }}
                      >
                        {pageNumStr}
                      </span>
                    )}
                    {r(cfg.footerLeft) && (
                      <span
                        className="truncate"
                        style={{
                          fontSize: Math.max(7.5, fontPx - 0.5),
                          color: isDark ? '#94A3B8' : '#64748B',
                        }}
                      >
                        {r(cfg.footerLeft)}
                      </span>
                    )}
                  </div>

                  {/* Footer Center */}
                  <div className="flex items-center justify-center gap-1.5 shrink-0 max-w-[36%]">
                    {r(cfg.footerCenter) && (
                      <span
                        className="truncate"
                        style={{
                          fontSize: Math.max(7.5, fontPx - 0.5),
                          color: isDark ? '#94A3B8' : '#64748B',
                        }}
                      >
                        {r(cfg.footerCenter)}
                      </span>
                    )}
                    {cfg.pageNumPosition === 'center' && pageNumStr && (
                      <span
                        className="font-bold shrink-0"
                        style={{
                          fontSize: fontPx,
                          color:
                            isEditorial || cfg.style === 'business'
                              ? accent
                              : isDark
                                ? '#F8FAFC'
                                : '#0F172A',
                        }}
                      >
                        {r(cfg.footerCenter) ? `· ${pageNumStr}` : pageNumStr}
                      </span>
                    )}
                  </div>

                  {/* Footer Right */}
                  <div className="flex items-center justify-end gap-2 min-w-0 flex-1">
                    {r(cfg.footerRight) && (
                      <span
                        className="truncate"
                        style={{
                          fontSize: Math.max(7.5, fontPx - 0.5),
                          color: isDark ? '#94A3B8' : '#64748B',
                        }}
                      >
                        {r(cfg.footerRight)}
                      </span>
                    )}
                    {cfg.pageNumPosition === 'right' && pageNumStr && (
                      <span
                        className="font-bold shrink-0"
                        style={{
                          fontSize: fontPx,
                          color:
                            isEditorial || cfg.style === 'business'
                              ? accent
                              : isDark
                                ? '#F8FAFC'
                                : '#0F172A',
                        }}
                      >
                        {pageNumStr}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Floating Quick Toolbar when selected */}
              {isSelected && (
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className={`absolute left-1/2 -translate-x-1/2 flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-900/95 text-white text-[11px] font-semibold shadow-xl border border-slate-700 whitespace-nowrap z-50 ${
                    hf.slot === 'header' ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onEditHeaderFooter?.(hf)}
                    className="px-2 py-0.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white transition cursor-pointer"
                  >
                    Studio bearbeiten
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteAnnotation(hf.id)}
                    className="px-2 py-0.5 rounded-lg hover:bg-slate-700 text-slate-200 transition cursor-pointer"
                    title="Nur auf dieser Seite löschen"
                  >
                    Diese Seite löschen
                  </button>
                  {onRemoveAllHeaderFooters && (
                    <button
                      type="button"
                      onClick={() => onRemoveAllHeaderFooters()}
                      className="px-2 py-0.5 rounded-lg hover:bg-red-600 text-red-200 hover:text-white transition cursor-pointer"
                      title="Auf allen Seiten entfernen"
                    >
                      Alle entfernen
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        }

        if (ann.type === 'workflow-steps') {
          const wf = ann as WorkflowStepsAnnotation;
          const leftPx = wf.x * pageWidth;
          const topPx = wf.y * pageHeight;
          const widthPx = Math.max(140, wf.width * pageWidth);
          const k = Math.max(0.55, Math.min(1.8, (wf.fontScale ?? 1) * (widthPx / 460)));
          const isDark = wf.theme === 'dark';
          const accent = wf.accentColor || (isDark ? '#F59E0B' : '#0071E3');
          const cleanHex = accent.replace('#', '');
          const colInt = cleanHex.length === 6 ? parseInt(cleanHex, 16) : 0;
          const accentIsLight = cleanHex.length === 6 && (((colInt >> 16) & 255) * 299 + ((colInt >> 8) & 255) * 587 + (colInt & 255) * 114) / 1000 > 165;
          const accentText = accentIsLight ? '#0F172A' : '#FFFFFF';
          const titleColor = isDark ? '#FFFFFF' : '#0F172A';
          const bodyColor = isDark ? '#CBD5E1' : '#475569';
          const mutedColor = isDark ? '#94A3B8' : '#64748B';
          const borderColor = isDark ? 'rgba(148, 163, 184, 0.28)' : 'rgba(15, 23, 42, 0.12)';
          const cardBg = isDark ? 'rgba(15, 23, 42, 0.78)' : '#FFFFFF';
          const tipBg = isDark ? 'rgba(2, 6, 23, 0.65)' : '#F8FAFC';

          return (
            <div
              key={wf.id}
              data-workflow-ann-id={wf.id}
              style={{
                position: 'absolute',
                left: `${leftPx}px`,
                top: `${topPx}px`,
                width: `${widthPx}px`,
                padding: `${12 * k}px`,
                zIndex: isSelected ? 36 : 15,
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectAnnotation(wf.id);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onEditWorkflowSteps?.(wf);
              }}
              onPointerDown={(e) => handlePointerDownDrag(e, wf)}
              className={`pointer-events-auto cursor-move touch-none rounded-xl transition-shadow ${
                isSelected
                  ? 'ring-2 ring-[#0071E3] ring-offset-1 shadow-lg'
                  : 'hover:ring-1 hover:ring-sky-400/70'
              }`}
            >
              {/* Kopfzeile der Workflow-Anleitung */}
              {(wf.heading?.trim() || wf.subheading?.trim()) && (
                <div style={{ marginBottom: `${10 * k}px` }}>
                  {wf.heading?.trim() && (
                    <div
                      style={{
                        fontSize: `${18 * k}px`,
                        lineHeight: 1.25,
                        fontWeight: 700,
                        color: titleColor,
                      }}
                    >
                      {wf.heading}
                    </div>
                  )}
                  {wf.subheading?.trim() && (
                    <div
                      style={{
                        fontSize: `${10.5 * k}px`,
                        lineHeight: 1.4,
                        color: mutedColor,
                        marginTop: `${3 * k}px`,
                      }}
                    >
                      {wf.subheading}
                    </div>
                  )}
                </div>
              )}

              {/* Schritte */}
              <div
                className="relative"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: `${(wf.style === 'cards' ? 10 : wf.style === 'compact' ? 8 : 14) * k}px`,
                }}
              >
                {wf.style === 'timeline' && wf.steps.length > 1 && (
                  <div
                    className="pointer-events-none absolute"
                    style={{
                      left: `${11 * k}px`,
                      top: `${12 * k}px`,
                      bottom: `${12 * k}px`,
                      width: `${Math.max(1.5, 2 * k)}px`,
                      backgroundColor: accent,
                      opacity: isDark ? 0.35 : 0.25,
                    }}
                  />
                )}

                {wf.steps.map((step, idx) => {
                  const numLabel = String(idx + 1).padStart(2, '0');
                  return (
                    <div
                      key={step.id}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: wf.style === 'cards' ? 0 : `${(wf.style === 'timeline' ? 12 : 10) * k}px`,
                        ...(wf.style === 'cards'
                          ? {
                              flexDirection: 'column' as const,
                              backgroundColor: cardBg,
                              border: `${Math.max(1, 1 * k)}px solid ${borderColor}`,
                              borderRadius: `${8 * k}px`,
                              padding: `${12 * k}px ${14 * k}px`,
                            }
                          : wf.style === 'compact' && idx > 0
                          ? {
                              borderTop: `${Math.max(0.8, 0.8 * k)}px solid ${borderColor}`,
                              paddingTop: `${8 * k}px`,
                            }
                          : {}),
                      }}
                    >
                      {wf.style === 'timeline' && (
                        <div
                          className="shrink-0 flex items-center justify-center font-bold relative z-10"
                          style={{
                            width: `${24 * k}px`,
                            height: `${24 * k}px`,
                            borderRadius: `${7 * k}px`,
                            backgroundColor: accent,
                            color: accentText,
                            fontSize: `${10 * k}px`,
                          }}
                        >
                          {numLabel}
                        </div>
                      )}

                      {wf.style === 'compact' && (
                        <div
                          className="shrink-0 font-bold"
                          style={{
                            width: `${18 * k}px`,
                            color: accent,
                            fontSize: `${11 * k}px`,
                            lineHeight: 1.35,
                          }}
                        >
                          {numLabel}
                        </div>
                      )}

                      {wf.style === 'cards' && (
                        <div className="flex items-center gap-1.5" style={{ marginBottom: `${5 * k}px` }}>
                          <span
                            className="font-bold uppercase"
                            style={{
                              backgroundColor: accent,
                              color: accentText,
                              fontSize: `${8.5 * k}px`,
                              padding: `${2 * k}px ${6 * k}px`,
                              borderRadius: `${4 * k}px`,
                            }}
                          >
                            SCHRITT {numLabel}
                          </span>
                          {step.badge?.trim() && (
                            <span
                              className="font-bold"
                              style={{
                                color: accent,
                                backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)',
                                fontSize: `${8.5 * k}px`,
                                padding: `${2 * k}px ${6 * k}px`,
                                borderRadius: `${4 * k}px`,
                              }}
                            >
                              {step.badge}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div
                            style={{
                              fontSize: `${12.5 * k}px`,
                              lineHeight: 1.3,
                              fontWeight: 700,
                              color: titleColor,
                            }}
                          >
                            {step.title}
                          </div>
                          {wf.style !== 'cards' && step.badge?.trim() && (
                            <span
                              className="shrink-0 font-bold"
                              style={{
                                color: accent,
                                backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)',
                                fontSize: `${8.5 * k}px`,
                                padding: `${2 * k}px ${6 * k}px`,
                                borderRadius: `${4 * k}px`,
                              }}
                            >
                              {step.badge}
                            </span>
                          )}
                        </div>

                        {step.description?.trim() && (
                          <div
                            style={{
                              fontSize: `${10.2 * k}px`,
                              lineHeight: 1.42,
                              color: bodyColor,
                              marginTop: `${3 * k}px`,
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {step.description}
                          </div>
                        )}

                        {step.tip?.trim() && (
                          <div
                            style={{
                              marginTop: `${6 * k}px`,
                              backgroundColor: tipBg,
                              border: `${Math.max(0.8, 0.8 * k)}px solid ${borderColor}`,
                              borderLeft: `${3 * k}px solid ${accent}`,
                              borderRadius: `${4 * k}px`,
                              padding: `${5 * k}px ${8 * k}px`,
                              fontSize: `${9.5 * k}px`,
                              lineHeight: 1.4,
                              color: titleColor,
                              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {step.tip}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Schwebende Werkzeugleiste & Proportional-Griff bei Auswahl */}
              {isSelected && (
                <>
                  <div
                    className="absolute left-0 -top-11 flex items-center gap-1.5 rounded-xl bg-[#1D1D1F] text-white px-2.5 py-1.5 text-xs shadow-xl whitespace-nowrap z-50 cursor-default"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onEditWorkflowSteps?.(wf)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold transition cursor-pointer"
                      title="Schritte, Titel & Tipps bearbeiten (oder Doppelklick)"
                    >
                      <Edit3 size={11} />
                      <span>Bearbeiten</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onUpdateAnnotation({
                          ...wf,
                          steps: [
                            ...wf.steps,
                            {
                              id: `step_${Date.now()}`,
                              title: `Schritt ${wf.steps.length + 1}`,
                              description: 'Beschreibung für den neuen Schritt eingeben…',
                            },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold transition cursor-pointer"
                      title="Direkt einen weiteren Schritt anhängen"
                    >
                      <Plus size={11} />
                      <span>Schritt</span>
                    </button>

                    <div className="w-[1px] h-3.5 bg-white/20" />

                    <select
                      aria-label="Stil"
                      value={wf.style}
                      onChange={(e) =>
                        onUpdateAnnotation({ ...wf, style: e.target.value as WorkflowStepsStyle })
                      }
                      className="rounded bg-white/15 text-white px-1.5 py-0.5 text-[11px] font-semibold focus:outline-none cursor-pointer"
                    >
                      <option value="timeline" className="text-black">Timeline</option>
                      <option value="cards" className="text-black">Karten</option>
                      <option value="compact" className="text-black">Kompakt</option>
                    </select>

                    <button
                      type="button"
                      onClick={() =>
                        onUpdateAnnotation({ ...wf, theme: wf.theme === 'dark' ? 'light' : 'dark' })
                      }
                      className="p-1 rounded-lg hover:bg-white/20 text-gray-200 hover:text-white cursor-pointer"
                      title="Hell / Dunkel umschalten"
                    >
                      {wf.theme === 'dark' ? <Moon size={12} className="text-amber-400" /> : <Sun size={12} className="text-sky-300" />}
                    </button>

                    <div className="flex items-center gap-1">
                      {['#0071E3', '#F59E0B', '#10B981', '#7C3AED', '#E11D48'].map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => onUpdateAnnotation({ ...wf, accentColor: c })}
                          style={{ backgroundColor: c }}
                          className={`w-3.5 h-3.5 rounded-full border border-white/60 cursor-pointer ${
                            wf.accentColor === c ? 'scale-125 ring-2 ring-white' : ''
                          }`}
                        />
                      ))}
                    </div>

                    <div className="w-[1px] h-3.5 bg-white/20" />

                    {onDuplicateAnnotation && (
                      <button
                        type="button"
                        onClick={() => onDuplicateAnnotation(wf)}
                        className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white cursor-pointer"
                        title="Duplizieren"
                      >
                        <Copy size={12} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteAnnotation(wf.id)}
                      className="p-1 hover:bg-red-500 rounded text-red-300 hover:text-white cursor-pointer"
                      title="Anleitung löschen"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>

                  {/* Proportionaler Skalierungs-Griff unten rechts */}
                  <div
                    title="Proportional vergrößern / verkleinern"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      setResizingWorkflow({
                        id: wf.id,
                        startX: e.clientX,
                        initialW: wf.width,
                        initialFontScale: wf.fontScale ?? 1,
                      });
                      try {
                        (e.currentTarget as Element).setPointerCapture(e.pointerId);
                      } catch {}
                    }}
                    className="absolute -bottom-2.5 -right-2.5 w-6 h-6 bg-[#0071E3] text-white rounded-full flex items-center justify-center cursor-nwse-resize shadow-lg hover:scale-125 transition ring-2 ring-white z-40"
                  >
                    <div className="w-2 h-2 bg-white rounded-full" />
                  </div>
                </>
              )}
            </div>
          );
        }

        if (ann.type === 'form-text') {
          const hasBorder = ann.showBorder !== false;
          const fieldKind: FormFieldKind = ann.fieldKind || 'text';
          return (
            <div key={ann.id} onPointerDown={e => handlePointerDownDrag(e, ann)}
              onClick={e => { e.stopPropagation(); onSelectAnnotation(ann.id); }}
              className={`absolute pointer-events-auto cursor-move touch-none text-slate-700 flex items-center ${
                hasBorder
                  ? 'border border-slate-500 bg-white'
                  : 'border border-dashed border-slate-300 bg-white/60'
              } ${isSelected ? 'ring-2 ring-blue-500' : ''}`}
              style={{ left: ann.x * pageWidth, top: ann.y * pageHeight, width: ann.width * pageWidth, height: ann.height * pageHeight, zIndex: isSelected ? 35 : undefined }}>
              {fieldKind === 'checkbox' ? (
                <div className="w-full h-full flex items-center justify-center">
                  {ann.defaultChecked ? <Check size={14} className="text-sky-700 stroke-[3]" /> : <span className="text-[10px] text-slate-400">☐</span>}
                </div>
              ) : fieldKind === 'dropdown' ? (
                <div className="w-full flex items-center justify-between px-1.5 text-xs truncate">
                  <span className="truncate">{ann.options?.[0] || ann.name || 'Auswahl'}</span>
                  <ChevronDown size={12} className="text-slate-400 shrink-0" />
                </div>
              ) : fieldKind === 'date' ? (
                <div className="w-full flex items-center justify-between px-1.5 text-xs text-slate-500 truncate">
                  <span className="truncate">{ann.name || 'Datum'} (TT.MM.JJJJ)</span>
                  <Calendar size={11} className="text-slate-400 shrink-0" />
                </div>
              ) : (
                <span className="block truncate px-1 text-xs">{ann.name || 'Formularfeld'}</span>
              )}
              {isSelected && <>
                <div className="absolute left-0 bottom-full mb-1.5 flex flex-wrap items-center gap-1.5 rounded-xl bg-[#1D1D1F] text-white px-2.5 py-1.5 text-xs shadow-xl z-50 whitespace-nowrap"
                  onPointerDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
                  <select
                    aria-label="Feldtyp"
                    value={fieldKind}
                    onChange={e => {
                      const nextKind = e.target.value as FormFieldKind;
                      onUpdateAnnotation({
                        ...ann,
                        fieldKind: nextKind,
                        ...(nextKind === 'checkbox' ? { width: 0.035, height: 0.026 } : {}),
                        ...(nextKind === 'dropdown' && (!ann.options || ann.options.length === 0)
                          ? { options: ['Option 1', 'Option 2', 'Option 3'] }
                          : {}),
                      });
                    }}
                    className="rounded bg-white/15 text-white px-1.5 py-0.5 text-[11px] font-semibold focus:outline-none"
                  >
                    <option value="text" className="text-black">Textfeld</option>
                    <option value="checkbox" className="text-black">Checkbox</option>
                    <option value="dropdown" className="text-black">Dropdown</option>
                    <option value="date" className="text-black">Datum</option>
                  </select>
                  <input aria-label="Feldname" placeholder="Feldname" className="w-24 rounded text-black px-1.5 py-0.5 text-[11px]"
                    value={ann.name} onChange={e => onUpdateAnnotation({ ...ann, name: e.target.value })} />
                  {fieldKind === 'text' && (
                    <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={ann.multiline}
                      onChange={e => onUpdateAnnotation({ ...ann, multiline: e.target.checked })} />Mehrzeilig</label>
                  )}
                  {fieldKind === 'checkbox' && (
                    <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={Boolean(ann.defaultChecked)}
                      onChange={e => onUpdateAnnotation({ ...ann, defaultChecked: e.target.checked })} />Aktiv</label>
                  )}
                  {fieldKind === 'dropdown' && (
                    <input
                      aria-label="Dropdown-Optionen"
                      placeholder="Optionen mit Komma…"
                      className="w-36 rounded text-black px-1.5 py-0.5 text-[11px]"
                      value={(ann.options || []).join(', ')}
                      onChange={e =>
                        onUpdateAnnotation({
                          ...ann,
                          options: e.target.value.split(',').map(s => s.trim()).filter(Boolean),
                        })
                      }
                    />
                  )}
                  {fieldKind !== 'checkbox' && (
                    <label className="flex items-center gap-1 cursor-pointer" title="Rahmen im gespeicherten PDF anzeigen oder ausblenden"><input type="checkbox" checked={hasBorder}
                      onChange={e => onUpdateAnnotation({ ...ann, showBorder: e.target.checked })} />Rahmen</label>
                  )}
                  {onReorderAnnotation && (
                    <>
                      <div className="w-[1px] h-3.5 bg-white/20 mx-0.5" />
                      <button
                        type="button"
                        onClick={() => onReorderAnnotation(ann.id, 'sendToBack')}
                        className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white cursor-pointer"
                        title="In den Hintergrund"
                      >
                        <ArrowDown size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onReorderAnnotation(ann.id, 'bringToFront')}
                        className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white cursor-pointer"
                        title="In den Vordergrund"
                      >
                        <ArrowUp size={12} />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    title="Feld löschen"
                    onClick={() => onDeleteAnnotation(ann.id)}
                    className="p-1 hover:bg-red-500 rounded text-red-300 hover:text-white cursor-pointer"
                  >
                    <Trash2 size={12}/>
                  </button>
                </div>
                <div title="Feldgröße ändern" onPointerDown={e => handlePointerDownBoxResize(e, ann)}
                  className="absolute -bottom-2 -right-2 w-4 h-4 bg-blue-600 rounded-full cursor-se-resize ring-2 ring-white z-40" />
              </>}
            </div>
          );
        }

        if (ann.type === 'note') {
          const note = ann as StickyNoteAnnotation;
          const leftPx = note.x * pageWidth;
          const topPx = note.y * pageHeight;
          const noteBg = note.color || '#FEF08A';

          return (
            <div
              key={note.id}
              style={{
                position: 'absolute',
                left: `${leftPx}px`,
                top: `${topPx}px`,
                zIndex: isSelected ? 45 : 30,
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectAnnotation(note.id);
              }}
              onPointerDown={(e) => handlePointerDownDrag(e, note)}
              className="pointer-events-auto cursor-move touch-none select-none"
            >
              {/* Haftnotiz-Pin */}
              <div
                style={{ backgroundColor: noteBg }}
                className={`w-7 h-7 rounded-xl border border-black/15 shadow-md flex items-center justify-center transition ${
                  isSelected ? 'ring-2 ring-[#0071E3] scale-110' : 'hover:scale-105'
                } ${note.resolved ? 'opacity-60' : ''}`}
                title={note.text || 'Haftnotiz (klicken zum Bearbeiten)'}
              >
                {note.resolved ? (
                  <Check size={14} className="text-emerald-700 stroke-[3]" />
                ) : (
                  <StickyNote size={14} className="text-amber-900" />
                )}
              </div>

              {/* Aufgeklappte Notizkarte bei Auswahl */}
              {isSelected && (
                <div
                  style={{ backgroundColor: noteBg }}
                  className="absolute left-9 top-0 w-64 rounded-2xl border border-black/15 shadow-2xl p-3 space-y-2 z-50 cursor-default"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1">
                      {['#FEF08A', '#BBF7D0', '#FBCFE8', '#BFDBFE'].map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => onUpdateAnnotation({ ...note, color: c })}
                          style={{ backgroundColor: c }}
                          className={`w-4 h-4 rounded-full border border-black/20 cursor-pointer ${
                            noteBg === c ? 'ring-2 ring-slate-800 scale-110' : ''
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onUpdateAnnotation({ ...note, resolved: !note.resolved })}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                          note.resolved
                            ? 'bg-emerald-600 text-white'
                            : 'bg-black/10 text-slate-800 hover:bg-black/20'
                        }`}
                      >
                        {note.resolved ? 'Erledigt ✓' : 'Abhaken'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAnnotation(note.id)}
                        className="p-1 rounded-lg hover:bg-rose-500 hover:text-white text-slate-700 transition cursor-pointer"
                        title="Notiz löschen"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                  <textarea
                    value={note.text}
                    onChange={(e) => onUpdateAnnotation({ ...note, text: e.target.value })}
                    placeholder="Kommentar oder Hinweis eingeben…"
                    rows={3}
                    autoFocus
                    className="w-full rounded-xl bg-white/75 border border-black/10 p-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white resize-y"
                  />
                </div>
              )}
            </div>
          );
        }

        if (ann.type === 'highlight') {
          const hl = ann as HighlightAnnotation;
          const leftPx = hl.x * pageWidth;
          const topPx = hl.y * pageHeight;
          const widthPx = hl.width * pageWidth;
          const heightPx = hl.height * pageHeight;
          const style = hl.style || 'highlight';

          return (
            <div
              key={hl.id}
              style={{
                position: 'absolute',
                left: `${leftPx}px`,
                top: `${topPx}px`,
                width: `${widthPx}px`,
                height: `${heightPx}px`,
                zIndex: isSelected ? 35 : undefined,
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectAnnotation(hl.id);
              }}
              onPointerDown={(e) => handlePointerDownDrag(e, hl)}
              className={`pointer-events-auto cursor-move touch-none rounded-sm ${
                isSelected ? 'ring-2 ring-[#0071E3] ring-offset-1' : 'hover:ring-1 hover:ring-amber-500'
              }`}
            >
              {style === 'underline' ? (
                <div
                  className="w-full h-full pointer-events-none flex items-end"
                >
                  <div
                    className="w-full rounded-full"
                    style={{
                      height: `${Math.max(2, Math.min(4, heightPx * 0.16))}px`,
                      backgroundColor: hl.color || '#EF4444',
                    }}
                  />
                </div>
              ) : style === 'strikeout' ? (
                <div className="w-full h-full pointer-events-none flex items-center">
                  <div
                    className="w-full rounded-full"
                    style={{
                      height: `${Math.max(2, Math.min(4, heightPx * 0.16))}px`,
                      backgroundColor: hl.color || '#EF4444',
                    }}
                  />
                </div>
              ) : (
                <div
                  className="w-full h-full rounded-sm pointer-events-none"
                  style={{
                    backgroundColor: hl.color || '#FACC15',
                    opacity: 0.42,
                    mixBlendMode: 'multiply',
                  }}
                />
              )}
              {isSelected && (
                <>
                  <div
                    className="absolute -top-10 left-0 flex items-center gap-1.5 bg-[#1D1D1F] text-white px-2 py-1 rounded-xl shadow-xl text-xs z-50 whitespace-nowrap"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onUpdateAnnotation({ ...hl, style: 'highlight' })}
                      className={`p-1 rounded cursor-pointer ${style === 'highlight' ? 'bg-white/25 text-white' : 'text-gray-300 hover:bg-white/15'}`}
                      title="Textmarker"
                    >
                      <Highlighter size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateAnnotation({ ...hl, style: 'underline' })}
                      className={`p-1 rounded cursor-pointer ${style === 'underline' ? 'bg-white/25 text-white' : 'text-gray-300 hover:bg-white/15'}`}
                      title="Unterstreichen"
                    >
                      <Underline size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateAnnotation({ ...hl, style: 'strikeout' })}
                      className={`p-1 rounded cursor-pointer ${style === 'strikeout' ? 'bg-white/25 text-white' : 'text-gray-300 hover:bg-white/15'}`}
                      title="Durchstreichen"
                    >
                      <Strikethrough size={12} />
                    </button>
                    <div className="w-[1px] h-3.5 bg-white/20 mx-0.5" />
                    {['#FACC15', '#4ADE80', '#F472B6', '#60A5FA', '#EF4444'].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => onUpdateAnnotation({ ...hl, color: c })}
                        style={{ backgroundColor: c }}
                        className={`w-4 h-4 rounded-full border border-white/60 cursor-pointer ${
                          hl.color === c ? 'scale-125 ring-2 ring-white' : ''
                        }`}
                      />
                    ))}
                    <div className="w-[1px] h-3.5 bg-white/20 mx-0.5" />
                    {onDuplicateAnnotation && (
                      <button
                        type="button"
                        onClick={() => onDuplicateAnnotation(hl)}
                        className="p-1 hover:bg-white/20 rounded cursor-pointer"
                        title="Duplizieren"
                      >
                        <Copy size={12} />
                      </button>
                    )}
                    {onReorderAnnotation && (
                      <>
                        <button
                          type="button"
                          onClick={() => onReorderAnnotation(hl.id, 'sendToBack')}
                          className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white cursor-pointer"
                          title="In den Hintergrund"
                        >
                          <ArrowDown size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onReorderAnnotation(hl.id, 'bringToFront')}
                          className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white cursor-pointer"
                          title="In den Vordergrund"
                        >
                          <ArrowUp size={12} />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteAnnotation(hl.id)}
                      className="p-1 hover:bg-red-500 rounded text-red-300 hover:text-white cursor-pointer"
                      title="Löschen"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                  <div
                    onPointerDown={(e) => handlePointerDownBoxResize(e, hl)}
                    className="absolute -bottom-2 -right-2 w-4 h-4 bg-[#0071E3] rounded-full cursor-se-resize ring-2 ring-white shadow z-40"
                  />
                </>
              )}
            </div>
          );
        }

        if (ann.type === 'redaction') {
          const red = ann as RedactionAnnotation;
          const leftPx = red.x * pageWidth;
          const topPx = red.y * pageHeight;
          const widthPx = red.width * pageWidth;
          const heightPx = red.height * pageHeight;
          const method: RedactMethod = red.method || 'fill';
          const strength = red.strength ?? PDF_REDACTION_DEFAULT_STRENGTH;
          const fillColor = red.color || '#000000';
          const fillOpacity = red.fillOpacity !== undefined ? red.fillOpacity : 100;
          const fillBgCss = getFillBarCss(red);
          const secure = method === 'fill' ? fillOpacity >= 100 : isMethodSecure(method, strength);
          const showColorPanel = openRedactionColorId === red.id && method === 'fill';
          const setMethod = (m: RedactMethod) => {
            setLastPdfRedactionMethod(m);
            if (m !== 'fill' && openRedactionColorId === red.id) setOpenRedactionColorId(null);
            onUpdateAnnotation({ ...red, method: m });
          };

          return (
            <div
              key={red.id}
              style={{
                position: 'absolute',
                left: `${leftPx}px`,
                top: `${topPx}px`,
                width: `${widthPx}px`,
                height: `${heightPx}px`,
                zIndex: isSelected ? 35 : undefined,
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectAnnotation(red.id);
              }}
              onPointerDown={(e) => handlePointerDownDrag(e, red)}
              className={`pointer-events-auto cursor-move touch-none flex items-center justify-center ${
                isSelected
                  ? 'ring-2 ring-red-500 ring-offset-1'
                  : 'border border-red-500/60 hover:ring-1 hover:ring-red-400'
              }`}
              title={`${METHOD_LABELS[method]}: Darunterliegender Inhalt wird beim Speichern unwiderruflich entfernt`}
            >
              {method === 'fill' ? (
                <div
                  className="absolute inset-0 pointer-events-none flex items-center justify-center"
                  style={{ background: fillBgCss }}
                >
                  {red.fillType !== 'gradient' &&
                    fillColor.toLowerCase() === '#000000' &&
                    fillOpacity >= 100 && (
                      <span className="text-[9px] font-mono font-bold text-red-400/80 uppercase tracking-wider truncate px-1 pointer-events-none">
                        {heightPx > 14 && widthPx > 55 ? 'DSGVO-SCHWÄRZUNG' : ''}
                      </span>
                    )}
                </div>
              ) : (
                <RedactionPreview red={red} pageWidth={pageWidth} pageCanvas={pageCanvas} pageRenderVersion={pageRenderVersion} />
              )}

              {isSelected && (
                <>
                  <div
                    className={`absolute ${red.y < 0.12 ? 'top-full mt-2' : '-top-11'} left-0 z-50`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-1 bg-[#1D1D1F] text-white px-2 py-1 rounded-xl shadow-xl text-[11px] whitespace-nowrap">
                      <ShieldAlert size={12} className={secure ? 'text-emerald-400' : 'text-amber-400'} />
                      {(['fill', 'pixelate', 'blur', 'frosted'] as RedactMethod[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setMethod(m)}
                          aria-pressed={method === m}
                          className={`flex items-center gap-1 px-1.5 py-1 rounded-lg cursor-pointer ${method === m ? 'bg-white text-[#1D1D1F] font-semibold' : 'hover:bg-white/20'}`}
                          title={METHOD_LABELS[m]}
                        >
                          {REDACTION_METHOD_ICONS[m]}
                          {method === m && <span>{METHOD_LABELS[m]}</span>}
                        </button>
                      ))}
                      <div className="w-[1px] h-3.5 bg-white/20 mx-0.5" />
                      {method === 'fill' ? (
                        <button
                          type="button"
                          onClick={() =>
                            setOpenRedactionColorId((prev) => (prev === red.id ? null : red.id))
                          }
                          className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                            showColorPanel
                              ? 'bg-[#0071E3] text-white'
                              : 'bg-white/10 hover:bg-white/20 text-white'
                          }`}
                          title="Farbpalette, Pastellfarben, Farben mischen, Verläufe & Deckkraft"
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-white/80 shrink-0"
                            style={{ background: fillBgCss }}
                          />
                          <Palette size={12} />
                          <span>Farben & Hintergrund</span>
                        </button>
                      ) : (
                        <label className="flex items-center gap-1" title={secure ? 'Stärke – sicher' : 'Stärke – zu schwach für Text, bitte erhöhen'}>
                          <span className="text-white/70">Stärke</span>
                          <input
                            type="range"
                            min={1}
                            max={100}
                            value={strength}
                            onChange={(e) => onUpdateAnnotation({ ...red, strength: Number(e.target.value) })}
                            className="w-20 accent-[#0071E3]"
                          />
                          {!secure && <span className="text-amber-300 font-semibold">schwach</span>}
                        </label>
                      )}
                      <div className="w-[1px] h-3.5 bg-white/20 mx-0.5" />
                      {onDuplicateAnnotation && (
                        <button
                          type="button"
                          onClick={() => onDuplicateAnnotation(red)}
                          className="p-1 hover:bg-white/20 rounded cursor-pointer"
                          title="Duplizieren"
                        >
                          <Copy size={12} />
                        </button>
                      )}
                      {onReorderAnnotation && (
                        <>
                          <button
                            type="button"
                            onClick={() => onReorderAnnotation(red.id, 'sendToBack')}
                            className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white cursor-pointer"
                            title="In den Hintergrund"
                          >
                            <ArrowDown size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onReorderAnnotation(red.id, 'bringToFront')}
                            className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white cursor-pointer"
                            title="In den Vordergrund"
                          >
                            <ArrowUp size={12} />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteAnnotation(red.id)}
                        className="p-1 hover:bg-red-500 rounded text-red-300 hover:text-white cursor-pointer"
                        title="Löschen"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>

                    {showColorPanel && (
                      <FillStylePopover
                        value={{
                          color: fillColor,
                          fillType: red.fillType || 'solid',
                          fillColorEnd: red.fillColorEnd,
                          fillGradientAngle: red.fillGradientAngle,
                          fillOpacity,
                        }}
                        onChange={(next) =>
                          onUpdateAnnotation({
                            ...red,
                            color: next.color,
                            fillType: next.fillType,
                            fillColorEnd: next.fillColorEnd,
                            fillGradientAngle: next.fillGradientAngle,
                            fillOpacity: next.fillOpacity,
                          })
                        }
                        onClose={() => setOpenRedactionColorId(null)}
                        showRedactionOpacityHint
                      />
                    )}
                  </div>
                  <div
                    onPointerDown={(e) => handlePointerDownBoxResize(e, red)}
                    className="absolute -bottom-2 -right-2 w-4 h-4 bg-red-600 rounded-full cursor-se-resize ring-2 ring-white shadow z-40"
                  />
                </>
              )}
            </div>
          );
        }

        if (ann.type === 'shape') {
          const sh = ann as ShapeAnnotation;
          const leftPx = sh.x * pageWidth;
          const topPx = sh.y * pageHeight;
          const widthPx = sh.width * pageWidth;
          const heightPx = sh.height * pageHeight;
          const strokeC = sh.color || '#0071E3';
          const strokeW = sh.strokeWidth !== undefined ? sh.strokeWidth : sh.shapeType === 'arrow' ? 2.5 : 2;
          const scaledStroke = strokeW > 0 ? Math.max(0.5, strokeW * (scale || 1)) : 0;
          const fillCss = getShapeFillCss(sh);
          const scaledRadius = Math.round((sh.borderRadius || 0) * (scale || 1));
          const arrowPts = sh.shapeType === 'arrow' ? getArrowPoints(sh) : [];
          const arrowSvg =
            sh.shapeType === 'arrow'
              ? buildArrowSvgPaths(
                  arrowPts,
                  Math.max(1, widthPx),
                  Math.max(1, heightPx),
                  Math.max(1, scaledStroke),
                  sh.arrowDirection || 'end',
                  sh.arrowCurved !== false
                )
              : null;

          return (
            <div
              key={sh.id}
              style={{
                position: 'absolute',
                left: `${leftPx}px`,
                top: `${topPx}px`,
                width: `${widthPx}px`,
                height: `${heightPx}px`,
                zIndex: isSelected ? 35 : undefined,
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectAnnotation(sh.id);
              }}
              onPointerDown={(e) => handlePointerDownDrag(e, sh)}
              className={`pointer-events-auto cursor-move touch-none ${
                isSelected ? 'ring-2 ring-[#0071E3] ring-offset-2' : 'hover:ring-1 hover:ring-blue-300'
              }`}
            >
              {sh.shapeType === 'line' ? (
                <div
                  className="w-full h-full pointer-events-none"
                  style={{
                    transform: sh.rotation ? `rotate(${sh.rotation}deg)` : undefined,
                    transformOrigin: 'center center',
                  }}
                >
                  <svg
                    viewBox={`0 0 ${Math.max(1, widthPx)} ${Math.max(1, heightPx)}`}
                    className="w-full h-full overflow-visible pointer-events-none"
                  >
                    <line
                      x1={0}
                      y1={heightPx / 2}
                      x2={widthPx}
                      y2={heightPx / 2}
                      stroke={strokeC}
                      strokeWidth={Math.max(1, scaledStroke)}
                      strokeLinecap="round"
                      strokeDasharray={
                        sh.lineStyle === 'dashed'
                          ? `${Math.max(4, scaledStroke * 4)} ${Math.max(3, scaledStroke * 2.5)}`
                          : sh.lineStyle === 'dotted'
                            ? `${Math.max(1, scaledStroke * 0.5)} ${Math.max(3, scaledStroke * 2.5)}`
                            : undefined
                      }
                    />
                  </svg>
                </div>
              ) : sh.shapeType === 'rect' ? (
                <div
                  className="w-full h-full pointer-events-none"
                  style={{
                    background: fillCss,
                    border: strokeW > 0 ? `${scaledStroke}px solid ${strokeC}` : 'none',
                    boxSizing: 'border-box',
                    borderRadius: `${scaledRadius}px`,
                    boxShadow: sh.hasShadow ? `${4 * (scale || 1)}px ${5 * (scale || 1)}px 0 ${strokeW > 0 ? strokeC : 'rgba(15,23,42,0.22)'}` : undefined,
                    transform: sh.rotation ? `rotate(${sh.rotation}deg)` : undefined,
                    transformOrigin: 'center center',
                  }}
                />
              ) : sh.shapeType === 'circle' ? (
                <div
                  className="w-full h-full pointer-events-none rounded-full"
                  style={{
                    background: fillCss,
                    border: strokeW > 0 ? `${scaledStroke}px solid ${strokeC}` : 'none',
                    boxSizing: 'border-box',
                    boxShadow: sh.hasShadow ? `${4 * (scale || 1)}px ${5 * (scale || 1)}px 0 ${strokeW > 0 ? strokeC : 'rgba(15,23,42,0.22)'}` : undefined,
                    transform: sh.rotation ? `rotate(${sh.rotation}deg)` : undefined,
                    transformOrigin: 'center center',
                  }}
                />
              ) : sh.shapeType === 'triangle' ? (
                <svg
                  viewBox={`0 0 ${Math.max(1, widthPx)} ${Math.max(1, heightPx)}`}
                  className="w-full h-full overflow-visible pointer-events-none"
                  style={{
                    filter: sh.hasShadow ? `drop-shadow(${4 * (scale || 1)}px ${5 * (scale || 1)}px 0 ${strokeW > 0 ? strokeC : 'rgba(15,23,42,0.22)'})` : undefined,
                    transform: sh.rotation ? `rotate(${sh.rotation}deg)` : undefined,
                    transformOrigin: 'center center',
                  }}
                >
                  {sh.isFilled && sh.fillType === 'gradient' && (
                    <defs>
                      <linearGradient
                        id={`tri-grad-${sh.id}`}
                        gradientTransform={`rotate(${(sh.fillGradientAngle ?? 135) - 90} 0.5 0.5)`}
                      >
                        <stop offset="0%" stopColor={sh.fillColor || sh.color || '#0071E3'} />
                        <stop offset="100%" stopColor={sh.fillColorEnd || '#FFFFFF'} />
                      </linearGradient>
                    </defs>
                  )}
                  <polygon
                    points={`${(widthPx / 2).toFixed(1)},${(scaledStroke / 2 + 1).toFixed(1)} ${(widthPx - scaledStroke / 2 - 1).toFixed(1)},${(heightPx - scaledStroke / 2 - 1).toFixed(1)} ${(scaledStroke / 2 + 1).toFixed(1)},${(heightPx - scaledStroke / 2 - 1).toFixed(1)}`}
                    fill={
                      sh.isFilled
                        ? sh.fillType === 'gradient'
                          ? `url(#tri-grad-${sh.id})`
                          : sh.fillColor || sh.color || '#0071E3'
                        : 'none'
                    }
                    fillOpacity={(sh.fillOpacity ?? 100) / 100}
                    stroke={strokeW > 0 ? strokeC : 'none'}
                    strokeWidth={scaledStroke}
                    strokeLinejoin="round"
                  />
                </svg>
              ) : isExtendedDesignShape(sh.shapeType) ? (
                <svg
                  viewBox={`0 0 ${Math.max(1, widthPx)} ${Math.max(1, heightPx)}`}
                  className="w-full h-full overflow-visible pointer-events-none"
                  style={{
                    filter: sh.hasShadow ? `drop-shadow(${4 * (scale || 1)}px ${5 * (scale || 1)}px 0 ${strokeW > 0 ? strokeC : 'rgba(15,23,42,0.22)'})` : undefined,
                    transform: sh.rotation ? `rotate(${sh.rotation}deg)` : undefined,
                    transformOrigin: 'center center',
                  }}
                >
                  {sh.isFilled && sh.fillType === 'gradient' && (
                    <defs>
                      <linearGradient
                        id={`ext-grad-${sh.id}`}
                        gradientTransform={`rotate(${(sh.fillGradientAngle ?? 135) - 90} 0.5 0.5)`}
                      >
                        <stop offset="0%" stopColor={sh.fillColor || sh.color || '#0071E3'} />
                        <stop offset="100%" stopColor={sh.fillColorEnd || '#FFFFFF'} />
                      </linearGradient>
                    </defs>
                  )}
                  <path
                    d={buildExtendedShapeSvgPath(
                      sh.shapeType,
                      Math.max(1, widthPx),
                      Math.max(1, heightPx),
                      scaledStroke / 2 + 1
                    )}
                    fill={
                      sh.isFilled
                        ? sh.fillType === 'gradient'
                          ? `url(#ext-grad-${sh.id})`
                          : sh.fillColor || sh.color || '#0071E3'
                        : 'none'
                    }
                    fillOpacity={(sh.fillOpacity ?? 100) / 100}
                    stroke={strokeW > 0 ? strokeC : 'none'}
                    strokeWidth={scaledStroke}
                    strokeLinejoin="round"
                  />
                </svg>
              ) : sh.shapeType === 'arrow' && arrowSvg ? (
                <div
                  className="w-full h-full relative"
                  style={{
                    transform: sh.rotation ? `rotate(${sh.rotation}deg)` : undefined,
                    transformOrigin: 'center center',
                  }}
                >
                  <svg
                    viewBox={`0 0 ${Math.max(1, widthPx)} ${Math.max(1, heightPx)}`}
                    className="w-full h-full overflow-visible pointer-events-none"
                  >
                    {isSelected && arrowPts.length >= 3 && (
                      <polyline
                        points={arrowPts
                          .map((p) => `${p.x * widthPx},${p.y * heightPx}`)
                          .join(' ')}
                        fill="none"
                        stroke="#0071E3"
                        strokeOpacity={0.35}
                        strokeWidth={1}
                        strokeDasharray="4 3"
                      />
                    )}
                    <path
                      d={arrowSvg.shaftPath}
                      fill="none"
                      stroke={strokeC}
                      strokeWidth={Math.max(1.5, scaledStroke)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {arrowSvg.headPaths.map((d, i) => (
                      <path
                        key={i}
                        d={d}
                        fill="none"
                        stroke={strokeC}
                        strokeWidth={Math.max(1.5, scaledStroke)}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ))}
                  </svg>

                  {/* Draggable Control Points for Deforming the Arrow */}
                  {isSelected &&
                    arrowPts.map((pt, idx) => (
                      <div
                        key={idx}
                        onPointerDown={(e) => handlePointerDownArrowPoint(e, sh, idx)}
                        style={{
                          left: `${pt.x * 100}%`,
                          top: `${pt.y * 100}%`,
                        }}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full border-2 shadow-md cursor-grab active:cursor-grabbing z-30 transition-transform hover:scale-125 ${
                          idx === 0 || idx === arrowPts.length - 1
                            ? 'bg-[#0071E3] border-white'
                            : 'bg-white border-[#0071E3]'
                        }`}
                        title={
                          idx === 0
                            ? 'Startpunkt ziehen'
                            : idx === arrowPts.length - 1
                            ? 'Endpunkt ziehen'
                            : `Biegepunkt ${idx} ziehen`
                        }
                      />
                    ))}
                </div>
              ) : (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="w-full h-full overflow-visible pointer-events-none"
                >
                  {sh.shapeType === 'check' && (
                    <path
                      d="M 16 54 L 42 80 L 85 20"
                      fill="none"
                      stroke={strokeC}
                      strokeWidth={Math.max(2, (strokeW || 3) * 2.5)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  {sh.shapeType === 'cross' && (
                    <path
                      d="M 20 20 L 80 80 M 80 20 L 20 80"
                      fill="none"
                      stroke={strokeC}
                      strokeWidth={Math.max(2, (strokeW || 3) * 2.5)}
                      strokeLinecap="round"
                    />
                  )}
                </svg>
              )}

              {isSelected && (
                <>
                  <ShapeStylePanel
                    shape={sh}
                    onUpdate={onUpdateAnnotation}
                    onDelete={onDeleteAnnotation}
                    onDuplicate={onDuplicateAnnotation}
                    onReorder={onReorderAnnotation}
                  />

                  {/* Corner resize handle */}
                  <div
                    onPointerDown={(e) => handlePointerDownBoxResize(e, sh, 'corner')}
                    className="absolute -bottom-2 -right-2 w-4 h-4 bg-[#0071E3] rounded-full cursor-se-resize ring-2 ring-white shadow z-30"
                    title="Größe anpassen (Ecke)"
                  />
                  {/* Right edge resize handle */}
                  <div
                    onPointerDown={(e) => handlePointerDownBoxResize(e, sh, 'right')}
                    className="absolute top-1/2 -right-1.5 -translate-y-1/2 w-3 h-5 bg-[#0071E3] rounded-sm cursor-e-resize ring-2 ring-white shadow z-30"
                    title="Breite anpassen"
                  />
                  {/* Bottom edge resize handle */}
                  <div
                    onPointerDown={(e) => handlePointerDownBoxResize(e, sh, 'bottom')}
                    className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-5 h-3 bg-[#0071E3] rounded-sm cursor-s-resize ring-2 ring-white shadow z-30"
                    title="Höhe anpassen"
                  />
                </>
              )}
            </div>
          );
        }

        if (ann.type === 'table') {
          const tbl = ann as TableAnnotation;
          const leftPx = tbl.x * pageWidth;
          const topPx = tbl.y * pageHeight;
          const widthPx = tbl.width * pageWidth;
          const heightPx = tbl.height * pageHeight;
          const cols = Math.max(1, Math.min(12, tbl.cols || 1));
          const rows = Math.max(1, Math.min(14, tbl.rows || 1));
          const fontSizePx = Math.max(7, (tbl.fontSize || 11) * (scale || 1));
          const borderPx = Math.max(0.5, (tbl.borderWidth ?? 1) * (scale || 1));
          const rowHeaderPx = tbl.showRowHeaders
            ? tbl.rotateRowHeaders
              ? Math.min(widthPx * 0.14, Math.max(22 * (scale || 1), widthPx * 0.08))
              : Math.min(widthPx * 0.24, Math.max(44 * (scale || 1), widthPx / (cols + 1)))
            : 0;
          const colHeaderPx = tbl.showColHeaders
            ? Math.min(heightPx * 0.22, Math.max(22 * (scale || 1), fontSizePx * 2.1))
            : 0;

          const updateCols = (nextCols: number) => {
            const clamped = Math.max(1, Math.min(12, nextCols));
            const nextHeaders = [...(tbl.colHeaders || [])];
            while (nextHeaders.length < clamped) nextHeaders.push(`Spalte ${nextHeaders.length + 1}`);
            onUpdateAnnotation({ ...tbl, cols: clamped, colHeaders: nextHeaders });
          };
          const updateRows = (nextRows: number) => {
            const clamped = Math.max(1, Math.min(14, nextRows));
            const nextHeaders = [...(tbl.rowHeaders || [])];
            while (nextHeaders.length < clamped) nextHeaders.push(`Zeile ${nextHeaders.length + 1}`);
            onUpdateAnnotation({ ...tbl, rows: clamped, rowHeaders: nextHeaders });
          };
          const updateColHeader = (c: number, val: string) => {
            const next = [...(tbl.colHeaders || [])];
            while (next.length < cols) next.push('');
            next[c] = val;
            onUpdateAnnotation({ ...tbl, colHeaders: next });
          };
          const updateRowHeader = (r: number, val: string) => {
            const next = [...(tbl.rowHeaders || [])];
            while (next.length < rows) next.push('');
            next[r] = val;
            onUpdateAnnotation({ ...tbl, rowHeaders: next });
          };
          const updateCell = (r: number, c: number, val: string) => {
            const nextCells = { ...(tbl.cells || {}) };
            if (val) nextCells[`${r}-${c}`] = val;
            else delete nextCells[`${r}-${c}`];
            onUpdateAnnotation({ ...tbl, cells: nextCells });
          };
          const applyTablePreset = (presetId: string) => {
            if (!presetId) return;
            if (presetId === 'week-cols') {
              onUpdateAnnotation({
                ...tbl,
                cols: 7,
                rows: Math.max(1, Math.min(6, tbl.rows)),
                showColHeaders: true,
                colHeaders: ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'],
                showRowHeaders: false,
                rotateRowHeaders: false,
              });
            } else if (presetId === 'week-rows') {
              onUpdateAnnotation({
                ...tbl,
                cols: Math.max(1, Math.min(6, tbl.cols || 4)),
                rows: 7,
                showColHeaders: true,
                colHeaders: tbl.colHeaders?.length ? tbl.colHeaders : ['Frühstück', 'Mittag', 'Abend', 'Snacks'],
                showRowHeaders: true,
                rowHeaders: ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'],
                rotateRowHeaders: true,
              });
            } else if (presetId === 'months-12') {
              const months = [
                'Januar', 'Februar', 'März', 'April',
                'Mai', 'Juni', 'Juli', 'August',
                'September', 'Oktober', 'November', 'Dezember',
              ];
              const cells: Record<string, string> = {};
              months.forEach((m, idx) => {
                cells[`${Math.floor(idx / 4)}-${idx % 4}`] = m;
              });
              onUpdateAnnotation({
                ...tbl,
                cols: 4,
                rows: 3,
                showColHeaders: false,
                showRowHeaders: false,
                rotateRowHeaders: false,
                cells,
              });
            } else if (presetId === 'clear') {
              onUpdateAnnotation({ ...tbl, cells: {} });
            }
          };

          const showToolbarBelow = tbl.y < 0.14;
          const tableSwatches = ['#F1F5F9', '#E9D8D8', '#D8E3DC', '#E0E7FF', '#FEF3C7', '#1E293B'];

          return (
            <div
              key={tbl.id}
              style={{
                position: 'absolute',
                left: `${leftPx}px`,
                top: `${topPx}px`,
                width: `${widthPx}px`,
                height: `${heightPx}px`,
                zIndex: isSelected ? 35 : undefined,
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectAnnotation(tbl.id);
              }}
              onPointerDown={(e) => handlePointerDownDrag(e, tbl)}
              className={`pointer-events-auto touch-none select-none ${
                isSelected ? 'ring-2 ring-[#0071E3] ring-offset-2' : 'hover:ring-1 hover:ring-blue-300'
              }`}
            >
              {/* Drag Handle Pill when selected */}
              {isSelected && (
                <div
                  onPointerDown={(e) => handlePointerDownDrag(e, tbl)}
                  className="absolute -top-6 right-0 flex items-center gap-1 px-2 py-0.5 bg-[#0071E3] text-white text-[10px] font-semibold rounded-t-md cursor-move shadow z-40"
                  title="Tabelle verschieben"
                >
                  <Move size={10} />
                  <span>Verschieben</span>
                </div>
              )}

              {/* Interactive Table Grid */}
              <div
                className="w-full h-full grid overflow-hidden"
                style={{
                  gridTemplateColumns: tbl.showRowHeaders
                    ? `${rowHeaderPx}px repeat(${cols}, minmax(0, 1fr))`
                    : `repeat(${cols}, minmax(0, 1fr))`,
                  gridTemplateRows: tbl.showColHeaders
                    ? `${colHeaderPx}px repeat(${rows}, minmax(0, 1fr))`
                    : `repeat(${rows}, minmax(0, 1fr))`,
                }}
              >
                {/* Top-left corner cell */}
                {tbl.showRowHeaders && tbl.showColHeaders && (
                  <div
                    style={{
                      backgroundColor: tbl.rotateRowHeaders ? 'transparent' : tbl.headerBgColor || '#F1F5F9',
                      borderRight: `${borderPx}px solid ${tbl.borderColor || '#CBD5E1'}`,
                      borderBottom: `${borderPx}px solid ${tbl.borderColor || '#CBD5E1'}`,
                      borderLeft: tbl.rotateRowHeaders ? 'none' : `${borderPx}px solid ${tbl.borderColor || '#CBD5E1'}`,
                      borderTop: tbl.rotateRowHeaders ? 'none' : `${borderPx}px solid ${tbl.borderColor || '#CBD5E1'}`,
                    }}
                  />
                )}

                {/* Column Headers */}
                {tbl.showColHeaders &&
                  Array.from({ length: cols }).map((_, c) => (
                    <div
                      key={`ch-${c}`}
                      style={{
                        backgroundColor: tbl.headerBgColor || '#F1F5F9',
                        borderTop: `${borderPx}px solid ${tbl.borderColor || '#CBD5E1'}`,
                        borderRight: `${borderPx}px solid ${tbl.borderColor || '#CBD5E1'}`,
                        borderBottom: `${borderPx}px solid ${tbl.borderColor || '#CBD5E1'}`,
                        borderLeft: !tbl.showRowHeaders && c === 0 ? `${borderPx}px solid ${tbl.borderColor || '#CBD5E1'}` : 'none',
                      }}
                      className="flex items-center justify-center px-1 min-w-0 overflow-hidden"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onSelectAnnotation(tbl.id);
                      }}
                    >
                      <input
                        type="text"
                        value={tbl.colHeaders?.[c] ?? ''}
                        onChange={(e) => updateColHeader(c, e.target.value)}
                        placeholder={`Sp. ${c + 1}`}
                        style={{
                          fontSize: `${fontSizePx}px`,
                          color: tbl.headerTextColor || '#1E293B',
                        }}
                        className="w-full bg-transparent text-center font-semibold outline-none truncate"
                      />
                    </div>
                  ))}

                {/* Rows */}
                {Array.from({ length: rows }).map((_, r) => (
                  <React.Fragment key={`row-${r}`}>
                    {tbl.showRowHeaders && (
                      <div
                        style={{
                          backgroundColor: tbl.headerBgColor || '#F1F5F9',
                          borderLeft: `${borderPx}px solid ${tbl.borderColor || '#CBD5E1'}`,
                          borderRight: `${borderPx}px solid ${tbl.borderColor || '#CBD5E1'}`,
                          borderBottom: `${borderPx}px solid ${tbl.borderColor || '#CBD5E1'}`,
                          borderTop: !tbl.showColHeaders && r === 0 ? `${borderPx}px solid ${tbl.borderColor || '#CBD5E1'}` : 'none',
                        }}
                        className="flex items-center justify-center overflow-hidden relative"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onSelectAnnotation(tbl.id);
                        }}
                      >
                        {tbl.rotateRowHeaders ? (
                          <input
                            type="text"
                            value={tbl.rowHeaders?.[r] ?? ''}
                            onChange={(e) => updateRowHeader(r, e.target.value)}
                            placeholder={`Z.${r + 1}`}
                            style={{
                              fontSize: `${Math.max(6, fontSizePx * 0.9)}px`,
                              color: tbl.headerTextColor || '#1E293B',
                              transform: 'rotate(-90deg)',
                              width: `${Math.max(32, (heightPx - colHeaderPx) / rows)}px`,
                            }}
                            className="bg-transparent text-center font-semibold outline-none shrink-0"
                          />
                        ) : (
                          <input
                            type="text"
                            value={tbl.rowHeaders?.[r] ?? ''}
                            onChange={(e) => updateRowHeader(r, e.target.value)}
                            placeholder={`Zeile ${r + 1}`}
                            style={{
                              fontSize: `${fontSizePx}px`,
                              color: tbl.headerTextColor || '#1E293B',
                            }}
                            className="w-full bg-transparent text-center font-semibold outline-none px-1 truncate"
                          />
                        )}
                      </div>
                    )}

                    {Array.from({ length: cols }).map((__, c) => (
                      <div
                        key={`cell-${r}-${c}`}
                        style={{
                          backgroundColor:
                            tbl.cellBgColor && tbl.cellBgColor !== 'transparent'
                              ? tbl.cellBgColor
                              : 'transparent',
                          borderRight: `${borderPx}px solid ${tbl.borderColor || '#CBD5E1'}`,
                          borderBottom: `${borderPx}px solid ${tbl.borderColor || '#CBD5E1'}`,
                          borderLeft: !tbl.showRowHeaders && c === 0 ? `${borderPx}px solid ${tbl.borderColor || '#CBD5E1'}` : 'none',
                          borderTop: !tbl.showColHeaders && r === 0 ? `${borderPx}px solid ${tbl.borderColor || '#CBD5E1'}` : 'none',
                        }}
                        className="min-w-0 min-h-0 overflow-hidden"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onSelectAnnotation(tbl.id);
                        }}
                      >
                        <textarea
                          value={tbl.cells?.[`${r}-${c}`] ?? ''}
                          onChange={(e) => updateCell(r, c, e.target.value)}
                          style={{
                            fontSize: `${fontSizePx}px`,
                            lineHeight: 1.3,
                            color: '#1E293B',
                          }}
                          className="w-full h-full resize-none bg-transparent outline-none p-1 leading-snug"
                        />
                      </div>
                    ))}
                  </React.Fragment>
                ))}
              </div>

              {/* Floating Toolbar when selected */}
              {isSelected && (
                <>
                  <div
                    className={`absolute ${showToolbarBelow ? 'top-full mt-2' : 'bottom-full mb-7'} left-0 flex flex-col gap-1.5 bg-[#1D1D1F] text-white px-2.5 py-2 rounded-xl shadow-2xl text-[11px] z-50 whitespace-nowrap border border-white/10`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {/* Row 1: Columns, Rows, Header Toggles, Quick Presets */}
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1 bg-white/10 px-1.5 py-0.5 rounded-lg">
                        <span className="text-gray-300">Spalten</span>
                        <button
                          type="button"
                          onClick={() => updateCols(cols - 1)}
                          className="p-0.5 hover:bg-white/20 rounded cursor-pointer"
                          title="Spalte entfernen"
                        >
                          <Minus size={11} />
                        </button>
                        <span className="font-mono font-bold w-4 text-center">{cols}</span>
                        <button
                          type="button"
                          onClick={() => updateCols(cols + 1)}
                          className="p-0.5 hover:bg-white/20 rounded cursor-pointer"
                          title="Spalte hinzufügen"
                        >
                          <Plus size={11} />
                        </button>
                      </div>

                      <div className="flex items-center gap-1 bg-white/10 px-1.5 py-0.5 rounded-lg">
                        <span className="text-gray-300">Zeilen</span>
                        <button
                          type="button"
                          onClick={() => updateRows(rows - 1)}
                          className="p-0.5 hover:bg-white/20 rounded cursor-pointer"
                          title="Zeile entfernen"
                        >
                          <Minus size={11} />
                        </button>
                        <span className="font-mono font-bold w-4 text-center">{rows}</span>
                        <button
                          type="button"
                          onClick={() => updateRows(rows + 1)}
                          className="p-0.5 hover:bg-white/20 rounded cursor-pointer"
                          title="Zeile hinzufügen"
                        >
                          <Plus size={11} />
                        </button>
                      </div>

                      <label className="flex items-center gap-1 cursor-pointer text-gray-200">
                        <input
                          type="checkbox"
                          checked={tbl.showColHeaders}
                          onChange={(e) => onUpdateAnnotation({ ...tbl, showColHeaders: e.target.checked })}
                        />
                        <span>Kopfzeile</span>
                      </label>

                      <label className="flex items-center gap-1 cursor-pointer text-gray-200">
                        <input
                          type="checkbox"
                          checked={tbl.showRowHeaders}
                          onChange={(e) => onUpdateAnnotation({ ...tbl, showRowHeaders: e.target.checked })}
                        />
                        <span>Randspalte</span>
                      </label>

                      {tbl.showRowHeaders && (
                        <label className="flex items-center gap-1 cursor-pointer text-gray-200" title="Randspalte um 90° drehen (z. B. Wochentage)">
                          <input
                            type="checkbox"
                            checked={!!tbl.rotateRowHeaders}
                            onChange={(e) => onUpdateAnnotation({ ...tbl, rotateRowHeaders: e.target.checked })}
                          />
                          <span>Hochkant</span>
                        </label>
                      )}

                      <select
                        value=""
                        onChange={(e) => applyTablePreset(e.target.value)}
                        className="bg-white/15 text-white rounded-lg px-1.5 py-0.5 text-[11px] cursor-pointer outline-none"
                        title="Tabelle mit 1 Klick füllen"
                      >
                        <option value="" className="text-black">Füllen…</option>
                        <option value="week-cols" className="text-black">Wochentage (Spalten Mo–So)</option>
                        <option value="week-rows" className="text-black">Wochentage (Zeilen Mo–So)</option>
                        <option value="months-12" className="text-black">12 Monate (4×3)</option>
                        <option value="clear" className="text-black">Alle Zellen leeren</option>
                      </select>
                    </div>

                    {/* Row 2: Colors, Cell BG, Font Size, Layer/Duplicate/Delete */}
                    <div className="flex items-center gap-2 pt-1 border-t border-white/10">
                      <div className="flex items-center gap-1">
                        <span className="text-gray-400">Kopf:</span>
                        {tableSwatches.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() =>
                              onUpdateAnnotation({
                                ...tbl,
                                headerBgColor: hex,
                                headerTextColor: hex === '#1E293B' ? '#FFFFFF' : '#1E293B',
                              })
                            }
                            style={{ backgroundColor: hex }}
                            className={`w-4 h-4 rounded-full border cursor-pointer ${
                              tbl.headerBgColor === hex ? 'ring-2 ring-[#0071E3] border-white' : 'border-white/40'
                            }`}
                            title={`Kopffarbe ${hex}`}
                          />
                        ))}
                        <input
                          type="color"
                          value={tbl.headerBgColor || '#F1F5F9'}
                          onChange={(e) => onUpdateAnnotation({ ...tbl, headerBgColor: e.target.value })}
                          className="w-4 h-4 rounded cursor-pointer border-0 bg-transparent"
                          title="Eigene Kopffarbe"
                        />
                      </div>

                      <label className="flex items-center gap-1 text-gray-400">
                        <span>Linien</span>
                        <input
                          type="color"
                          value={tbl.borderColor || '#CBD5E1'}
                          onChange={(e) => onUpdateAnnotation({ ...tbl, borderColor: e.target.value })}
                          className="w-4 h-4 rounded cursor-pointer border-0 bg-transparent"
                          title="Linienfarbe"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() =>
                          onUpdateAnnotation({
                            ...tbl,
                            cellBgColor: tbl.cellBgColor === '#FFFFFF' ? 'transparent' : '#FFFFFF',
                          })
                        }
                        className={`px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                          tbl.cellBgColor === '#FFFFFF'
                            ? 'bg-white text-black'
                            : 'bg-white/10 text-gray-300 hover:bg-white/20'
                        }`}
                        title="Zellenhintergrund zwischen Weiß und Transparent wechseln"
                      >
                        {tbl.cellBgColor === '#FFFFFF' ? 'Zellen: Weiß' : 'Zellen: Transp.'}
                      </button>

                      <div className="flex items-center gap-0.5 bg-white/10 px-1 py-0.5 rounded-lg">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateAnnotation({ ...tbl, fontSize: Math.max(7, (tbl.fontSize || 11) - 1) })
                          }
                          className="p-0.5 hover:bg-white/20 rounded cursor-pointer"
                          title="Schrift kleiner"
                        >
                          <Minus size={10} />
                        </button>
                        <span className="font-mono text-[10px] px-1">{tbl.fontSize || 11}pt</span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateAnnotation({ ...tbl, fontSize: Math.min(20, (tbl.fontSize || 11) + 1) })
                          }
                          className="p-0.5 hover:bg-white/20 rounded cursor-pointer"
                          title="Schrift größer"
                        >
                          <Plus size={10} />
                        </button>
                      </div>

                      <div className="w-[1px] h-3.5 bg-white/20" />

                      {onDuplicateAnnotation && (
                        <button
                          type="button"
                          onClick={() => onDuplicateAnnotation(tbl)}
                          className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white cursor-pointer"
                          title="Tabelle duplizieren"
                        >
                          <Copy size={12} />
                        </button>
                      )}
                      {onReorderAnnotation && (
                        <>
                          <button
                            type="button"
                            onClick={() => onReorderAnnotation(tbl.id, 'sendToBack')}
                            className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white cursor-pointer"
                            title="Ganz nach hinten"
                          >
                            <ArrowDown size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onReorderAnnotation(tbl.id, 'bringToFront')}
                            className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white cursor-pointer"
                            title="Ganz nach vorne"
                          >
                            <ArrowUp size={12} />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteAnnotation(tbl.id)}
                        className="p-1 hover:bg-red-500 rounded text-red-300 hover:text-white cursor-pointer"
                        title="Tabelle löschen"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>

                  {/* Resize handles */}
                  <div
                    onPointerDown={(e) => handlePointerDownBoxResize(e, tbl, 'corner')}
                    className="absolute -bottom-2 -right-2 w-4 h-4 bg-[#0071E3] rounded-full cursor-se-resize ring-2 ring-white shadow z-30"
                    title="Größe anpassen (Ecke)"
                  />
                  <div
                    onPointerDown={(e) => handlePointerDownBoxResize(e, tbl, 'right')}
                    className="absolute top-1/2 -right-1.5 -translate-y-1/2 w-3 h-5 bg-[#0071E3] rounded-sm cursor-e-resize ring-2 ring-white shadow z-30"
                    title="Breite anpassen"
                  />
                  <div
                    onPointerDown={(e) => handlePointerDownBoxResize(e, tbl, 'bottom')}
                    className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-5 h-3 bg-[#0071E3] rounded-sm cursor-s-resize ring-2 ring-white shadow z-30"
                    title="Höhe anpassen"
                  />
                </>
              )}
            </div>
          );
        }

        if (ann.type === 'textart') {
          const art = ann as TextArtAnnotation;
          const leftPx = art.x * pageWidth;
          const topPx = art.y * pageHeight;
          const widthPx = art.width * pageWidth;
          const heightPx = art.height * pageHeight;
          const svgMarkup = buildTextArtSvgMarkup(art, 800, 320, `layer_${art.id}`);

          return (
            <div
              key={art.id}
              style={{
                position: 'absolute',
                left: `${leftPx}px`,
                top: `${topPx}px`,
                width: `${widthPx}px`,
                height: `${heightPx}px`,
                zIndex: isSelected ? 35 : undefined,
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectAnnotation(art.id);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (onEditTextArt) onEditTextArt(art);
              }}
              onPointerDown={(e) => handlePointerDownDrag(e, art)}
              className={`pointer-events-auto cursor-move touch-none ${
                isSelected ? 'ring-2 ring-[#0071E3] ring-offset-2 rounded-xl' : 'hover:ring-1 hover:ring-blue-300 rounded'
              }`}
            >
              <TextArtPreview text={art.text} markup={svgMarkup} align={art.textAlign} />

              {isSelected && (
                <>
                  <div
                    className={`absolute ${art.y < 0.08 ? 'top-full mt-2' : '-top-11'} left-0 flex items-center gap-1.5 bg-[#1D1D1F] text-white px-2.5 py-1.5 rounded-xl shadow-xl text-xs z-50 whitespace-nowrap`}
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    {onEditTextArt && (
                      <button
                        onClick={() => onEditTextArt(art)}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#0071E3] hover:bg-blue-600 text-white flex items-center gap-1.5 transition"
                        title="TextArt & Biegung bearbeiten"
                      >
                        <Edit3 size={13} />
                        <span>Bearbeiten</span>
                      </button>
                    )}

                    {(['left', 'center', 'right'] as const).map((align, i) => {
                      const Icon = [AlignLeft, AlignCenter, AlignRight][i];
                      return <button key={align} title={['Linksbündig', 'Zentriert', 'Rechtsbündig'][i]}
                        aria-pressed={(art.textAlign ?? 'center') === align}
                        onClick={() => onUpdateAnnotation({ ...art, textAlign: align })}
                        className="p-1 rounded hover:bg-white/20 aria-pressed:bg-blue-600"><Icon size={14}/></button>;
                    })}
                    {/* Volle Seitenbreite Button */}
                    <button
                      onClick={() => {
                        const fullW = 0.94;
                        const fullX = 0.03;
                        onUpdateAnnotation({
                          ...art,
                          x: fullX,
                          width: fullW,
                        });
                      }}
                      className="px-2 py-1 hover:bg-white/20 rounded text-gray-300 hover:text-white flex items-center gap-1 transition"
                      title="Volle Seitenbreite (94%) zentriert nutzen"
                    >
                      <Maximize2 size={13} />
                      <span className="text-[11px] font-medium hidden sm:inline">Volle Breite</span>
                    </button>

                    {/* Vollflächig vs Proportional Toggle */}
                    <button
                      onClick={() => {
                        onUpdateAnnotation({
                          ...art,
                          stretchToFit: art.stretchToFit === false ? true : false,
                        });
                      }}
                      className={`px-2 py-1 rounded text-[11px] font-semibold transition flex items-center gap-1 ${
                        art.stretchToFit !== false
                          ? 'bg-blue-600/90 text-white hover:bg-blue-600 shadow-sm'
                          : 'text-gray-300 hover:bg-white/20 hover:text-white'
                      }`}
                      title={
                        art.stretchToFit !== false
                          ? 'Aktuell: Ganze Box ausfüllen (Breite & Höhe) — Klicken für proportional'
                          : 'Aktuell: Proportional — Klicken um ganze Box (Breite & Höhe) auszufüllen'
                      }
                    >
                      <span>{art.stretchToFit !== false ? 'Vollflächig' : 'Proportional'}</span>
                    </button>

                    <div className="w-[1px] h-3.5 bg-white/20 mx-0.5" />

                    {onDuplicateAnnotation && (
                      <button
                        onClick={() => onDuplicateAnnotation(art)}
                        className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white"
                        title="Duplizieren"
                      >
                        <Copy size={13} />
                      </button>
                    )}

                    {onReorderAnnotation && (
                      <>
                        <button
                          onClick={() => onReorderAnnotation(art.id, 'sendToBack')}
                          className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white"
                          title="Ebene: Ganz nach hinten"
                        >
                          <ArrowDown size={13} />
                        </button>
                        <button
                          onClick={() => onReorderAnnotation(art.id, 'bringToFront')}
                          className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white"
                          title="Ebene: Ganz nach vorne"
                        >
                          <ArrowUp size={13} />
                        </button>
                      </>
                    )}

                    <button
                      onClick={() => onDeleteAnnotation(art.id)}
                      className="p-1 hover:bg-red-500 rounded text-red-300 hover:text-white"
                      title="Löschen"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>

                  {/* Corner resize handle */}
                  <div
                    onPointerDown={(e) => handlePointerDownBoxResize(e, art, 'corner')}
                    className="absolute -bottom-2 -right-2 w-4 h-4 bg-[#0071E3] rounded-full cursor-se-resize ring-2 ring-white shadow z-30"
                    title="Größe anpassen (Ecke)"
                  />
                  {/* Right edge resize handle */}
                  <div
                    onPointerDown={(e) => handlePointerDownBoxResize(e, art, 'right')}
                    className="absolute top-1/2 -right-1.5 -translate-y-1/2 w-3 h-5 bg-[#0071E3] rounded-sm cursor-e-resize ring-2 ring-white shadow z-30"
                    title="Breite anpassen"
                  />
                  {/* Bottom edge resize handle */}
                  <div
                    onPointerDown={(e) => handlePointerDownBoxResize(e, art, 'bottom')}
                    className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-5 h-3 bg-[#0071E3] rounded-sm cursor-s-resize ring-2 ring-white shadow z-30"
                    title="Höhe anpassen"
                  />
                </>
              )}
            </div>
          );
        }

        if (ann.type === 'drawing') {
          const draw = ann as FreehandDrawingAnnotation;
          if (!draw.points || draw.points.length < 2) return null;
          const isStraightLine = draw.tool === 'line' && draw.points.length === 2;
          const smoothPath = isStraightLine
            ? `M ${(draw.points[0].x * pageWidth).toFixed(2)} ${(draw.points[0].y * pageHeight).toFixed(2)} L ${(draw.points[1].x * pageWidth).toFixed(2)} ${(draw.points[1].y * pageHeight).toFixed(2)}`
            : buildSmoothStrokeSvgPath(draw.points, pageWidth, pageHeight);
          const strokeW = draw.strokeWidth || 2.5;
          const scaledW = Math.max(1, strokeW * (scale || 1));
          const drawOpacity =
            draw.opacity !== undefined
              ? draw.opacity
              : draw.tool === 'highlighter'
              ? 0.38
              : draw.tool === 'brush'
              ? 0.85
              : 1;
          const minX = Math.min(...draw.points.map((p) => p.x)) * pageWidth;
          const minY = Math.min(...draw.points.map((p) => p.y)) * pageHeight;

          return (
            <div key={draw.id} className="absolute inset-0 pointer-events-none">
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                style={{
                  mixBlendMode: draw.tool === 'highlighter' ? 'multiply' : undefined,
                }}
              >
                {/* Invisible wider hit target so thin Apple Pencil strokes & lines are easy to tap and drag */}
                <path
                  d={smoothPath}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={Math.max(14, scaledW + 10)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAnnotation(draw.id);
                  }}
                  onPointerDown={(e) => handlePointerDownDrawingDrag(e, draw)}
                  className="pointer-events-auto cursor-move touch-none"
                  style={{ touchAction: 'none' }}
                />
                <path
                  d={smoothPath}
                  fill="none"
                  stroke={draw.color || '#0071E3'}
                  strokeOpacity={drawOpacity}
                  strokeWidth={scaledW}
                  strokeLinecap={draw.tool === 'highlighter' ? 'butt' : 'round'}
                  strokeLinejoin="round"
                  className={`pointer-events-none ${
                    isSelected ? 'filter drop-shadow-[0_0_4px_rgba(0,113,227,0.8)]' : ''
                  }`}
                />
              </svg>
              {isSelected && (
                <div
                  style={{
                    left: `${Math.max(8, Math.min(pageWidth - 260, minX))}px`,
                    top: `${Math.max(8, minY - 40)}px`,
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute pointer-events-auto flex items-center gap-1.5 bg-[#1D1D1F] text-white px-2.5 py-1 rounded-xl shadow-xl text-xs z-50 whitespace-nowrap"
                >
                  <input
                    type="color"
                    value={draw.color || '#0071E3'}
                    onChange={(e) => onUpdateAnnotation({ ...draw, color: e.target.value })}
                    className="w-5 h-5 rounded cursor-pointer border border-white/40 bg-transparent"
                    title="Linienfarbe ändern"
                  />
                  <label className="flex items-center gap-1 text-[11px] text-gray-300 select-none">
                    <span>Stärke</span>
                    <input
                      type="range"
                      min={1}
                      max={20}
                      step={0.5}
                      value={strokeW}
                      onChange={(e) =>
                        onUpdateAnnotation({ ...draw, strokeWidth: parseFloat(e.target.value) })
                      }
                      className="w-16 accent-[#0071E3] cursor-pointer"
                      title="Strichstärke anpassen"
                    />
                    <span className="font-mono text-[10px] w-7 text-right text-white">
                      {strokeW}px
                    </span>
                  </label>
                  {onReorderAnnotation && (
                    <>
                      <div className="w-[1px] h-3.5 bg-white/20 mx-0.5" />
                      <button
                        type="button"
                        onClick={() => onReorderAnnotation(draw.id, 'sendToBack')}
                        className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white cursor-pointer"
                        title="In den Hintergrund"
                      >
                        <ArrowDown size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onReorderAnnotation(draw.id, 'bringToFront')}
                        className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white cursor-pointer"
                        title="In den Vordergrund"
                      >
                        <ArrowUp size={12} />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteAnnotation(draw.id)}
                    className="p-1 hover:bg-red-500 rounded text-red-300 hover:text-white cursor-pointer"
                    title="Löschen"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              )}
            </div>
          );
        }

        if (ann.type === 'signature') {
          const sigAnn = ann as SignatureAnnotation;
          const leftPx = sigAnn.x * pageWidth;
          const topPx = sigAnn.y * pageHeight;
          const widthPx = sigAnn.width * pageWidth;
          const heightPx = sigAnn.height * pageHeight;

          return (
            <div
              key={sigAnn.id}
              style={{
                position: 'absolute',
                left: `${leftPx}px`,
                top: `${topPx}px`,
                width: `${widthPx}px`,
                height: `${heightPx}px`,
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectAnnotation(sigAnn.id);
              }}
              onPointerDown={(e) => handlePointerDownDrag(e, sigAnn)}
              className={`pointer-events-auto group cursor-move select-none touch-none p-1 ${
                isSelected
                  ? 'border-2 border-[#0071E3] rounded-lg shadow-lg bg-blue-50/10'
                  : 'hover:border hover:border-blue-300'
              }`}
            >
              <img
                src={sigAnn.dataUrl}
                alt="Unterschrift"
                className="w-full h-full object-contain pointer-events-none"
              />

              {isSelected && (
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  className={`absolute ${sigAnn.y < 0.08 ? 'top-full mt-2' : '-top-10'} left-0 flex items-center gap-1 bg-[#1D1D1F] text-white px-2 py-1 rounded-xl shadow-xl text-xs z-50 whitespace-nowrap`}
                >
                  <span className="text-[11px] font-semibold text-gray-300 px-1">Signatur</span>
                  {onDuplicateAnnotation && (
                    <button
                      type="button"
                      onClick={() => onDuplicateAnnotation(sigAnn)}
                      className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white cursor-pointer"
                      title="Duplizieren"
                    >
                      <Copy size={12} />
                    </button>
                  )}
                  {onReorderAnnotation && (
                    <>
                      <button
                        type="button"
                        onClick={() => onReorderAnnotation(sigAnn.id, 'sendToBack')}
                        className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white cursor-pointer"
                        title="In den Hintergrund"
                      >
                        <ArrowDown size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onReorderAnnotation(sigAnn.id, 'bringToFront')}
                        className="p-1 hover:bg-white/20 rounded text-gray-300 hover:text-white cursor-pointer"
                        title="In den Vordergrund"
                      >
                        <ArrowUp size={12} />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteAnnotation(sigAnn.id)}
                    className="p-1 hover:bg-red-500 rounded text-red-300 hover:text-white cursor-pointer"
                    title="Unterschrift entfernen"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              )}

              {isSelected && (
                <div
                  onPointerDown={(e) => handlePointerDownBoxResize(e, sigAnn)}
                  className="absolute -bottom-2 -right-2 w-5 h-5 bg-[#0071E3] text-white rounded-full flex items-center justify-center cursor-nwse-resize shadow-md hover:scale-110 transition z-30"
                  title="Größe anpassen"
                >
                  <div className="w-2 h-2 bg-white rounded-full" />
                </div>
              )}
            </div>
          );
        }

        return null;
      })}
    </div>
  );
};
