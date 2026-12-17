import React, { useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  ChevronRight,
  ClipboardList,
  Crop,
  FileEdit,
  FileSpreadsheet,
  FileStack,
  FileType2,
  GitCompare,
  Hash,
  Image as ImageIcon,
  Layers,
  Lock,
  Minimize2,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  Pencil,
  PenTool,
  ScanText,
  Scissors,
  Search,
  Shapes,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stamp,
  StickyNote,
  TextCursorInput,
  Type,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  EditorSubPanelId,
  PDF_TOOLS,
  PDF_TOOL_CATEGORIES,
  PdfToolDefinition,
  PdfToolId,
  PdfWorkspaceMode,
  filterPdfTools,
} from '../lib/pdfToolRegistry';

interface PdfLeftToolsPanelProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  workspaceMode: PdfWorkspaceMode;
  activeSubPanel: EditorSubPanelId | null;
  onCloseSubPanel: () => void;
  onSelectTool: (tool: PdfToolDefinition) => void;
  onBackToEditor: () => void;
  hasDocument: boolean;
  documentTitle?: string;
  formFieldCount?: number;
  /** Kontext-Werkzeuge für das geöffnete Editor-Unterpanel (z. B. Text, Formen, Schutz) */
  subPanelTitle?: string;
  subPanelContent?: React.ReactNode;
}

const TOOL_ICON_MAP: Record<PdfToolId, LucideIcon> = {
  text: Type,
  shapes: Shapes,
  'sticky-note': StickyNote,
  sketch: Pencil,
  sign: PenTool,
  stamp: Stamp,
  image: ImageIcon,
  'form-fill': ClipboardList,
  'form-add': TextCursorInput,
  merge: FileStack,
  split: Scissors,
  page_layout: Crop,
  bookmarks_links: Bookmark,
  decorations: Hash,
  redact: ShieldAlert,
  'redact-search': Search,
  protect: Lock,
  sanitize: Paperclip,
  ocr: ScanText,
  export_office: FileType2,
  compress: Minimize2,
  batch: Layers,
  images_meta: ShieldCheck,
  design: Palette,
  einvoice: FileSpreadsheet,
  compare: GitCompare,
  ai: Sparkles,
};

const QUICK_RAIL_IDS: PdfToolId[] = [
  'text',
  'shapes',
  'sign',
  'redact',
  'protect',
  'sanitize',
  'merge',
  'split',
  'page_layout',
  'ocr',
  'export_office',
  'compress',
  'design',
  'einvoice',
];

export const PdfLeftToolsPanel: React.FC<PdfLeftToolsPanelProps> = ({
  collapsed,
  onToggleCollapsed,
  workspaceMode,
  activeSubPanel,
  onCloseSubPanel,
  onSelectTool,
  onBackToEditor,
  hasDocument,
  documentTitle,
  formFieldCount = 0,
  subPanelTitle,
  subPanelContent,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const isToolActive = (tool: PdfToolDefinition): boolean => {
    if (tool.workspaceMode && workspaceMode === tool.workspaceMode) return true;
    if (workspaceMode === 'editor' && tool.editorSubPanel && activeSubPanel === tool.editorSubPanel) {
      return true;
    }
    return false;
  };

  // Eingeklappte schmale Icon-Leiste (48px)
  if (collapsed) {
    return (
      <aside
        aria-label="Werkzeuge (kompakt)"
        className="w-12 shrink-0 bg-white/95 border-r border-slate-200/85 flex flex-col items-center py-2 gap-1.5 z-20 select-none"
      >
        <button
          type="button"
          onClick={onToggleCollapsed}
          className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-600 hover:bg-sky-50 hover:text-sky-700 transition cursor-pointer"
          title="Alle Werkzeuge einblenden"
        >
          <PanelLeftOpen size={17} />
        </button>

        {workspaceMode !== 'editor' && (
          <button
            type="button"
            onClick={onBackToEditor}
            className="w-9 h-9 rounded-xl flex items-center justify-center bg-sky-600 text-white hover:bg-sky-700 shadow-xs transition cursor-pointer"
            title="Zurück zum PDF-Editor"
          >
            <FileEdit size={16} />
          </button>
        )}

        <div className="w-6 h-[1px] bg-slate-200 my-0.5" />

        <div className="flex-1 overflow-y-auto flex flex-col items-center gap-1 w-full px-1.5">
          {QUICK_RAIL_IDS.map((id) => {
            const tool = PDF_TOOLS.find((t) => t.id === id);
            if (!tool) return null;
            const Icon = TOOL_ICON_MAP[tool.id];
            const active = isToolActive(tool);
            const disabled = !hasDocument && !tool.worksWithoutDocument;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => onSelectTool(tool)}
                disabled={disabled}
                title={disabled ? `${tool.label} (zuerst PDF öffnen)` : `${tool.label} – ${tool.shortDesc}`}
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition cursor-pointer ${
                  active
                    ? 'bg-sky-600 text-white shadow-xs'
                    : disabled
                    ? 'text-slate-300 cursor-not-allowed'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon size={16} />
              </button>
            );
          })}
        </div>
      </aside>
    );
  }

  // Geöffnetes Kontext-Unterpanel (wie Adobe „PDF bearbeiten“ / „Schwärzen“ links)
  if (workspaceMode === 'editor' && activeSubPanel && subPanelContent) {
    return (
      <aside
        aria-label={subPanelTitle || 'Werkzeug-Optionen'}
        className="w-[264px] shrink-0 bg-white border-r border-slate-200/85 flex flex-col z-20 shadow-xs"
      >
        <div className="px-3 py-2.5 border-b border-slate-200/80 bg-slate-50/80 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onCloseSubPanel}
            className="flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:text-sky-900 hover:bg-sky-50 px-2 py-1 rounded-lg transition cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Alle Werkzeuge</span>
          </button>
          <button
            type="button"
            onClick={onToggleCollapsed}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition cursor-pointer"
            title="Werkzeugleiste einklappen"
          >
            <PanelLeftClose size={15} />
          </button>
        </div>

        {subPanelTitle && (
          <div className="px-4 pt-3 pb-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {subPanelTitle}
            </h2>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2">
          {subPanelContent}
        </div>
      </aside>
    );
  }

  // Standardansicht: „Alle Werkzeuge“ mit Suche & Kategorien (Adobe-Stil)
  const filteredTools = filterPdfTools(searchQuery);

  return (
    <aside
      aria-label="Alle PDF-Werkzeuge"
      className="w-[264px] shrink-0 bg-white border-r border-slate-200/85 flex flex-col z-20 shadow-xs select-none"
    >
      {/* Kopfzeile */}
      <div className="px-3.5 py-2.5 border-b border-slate-200/80 bg-slate-50/70 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-bold text-slate-800 tracking-tight truncate">
            Alle Werkzeuge
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleCollapsed}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition cursor-pointer"
          title="Werkzeugleiste einklappen"
        >
          <PanelLeftClose size={15} />
        </button>
      </div>

      {/* Rücksprung zum Dokument, falls Spezial-Ansicht (Teilen, Komprimieren, …) aktiv ist */}
      {workspaceMode !== 'editor' && (
        <div className="px-3 pt-2.5">
          <button
            type="button"
            onClick={onBackToEditor}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
          >
            <ArrowLeft size={14} className="shrink-0" />
            <span className="truncate">
              {hasDocument && documentTitle ? `Zurück: ${documentTitle}` : 'Zurück zum PDF-Editor'}
            </span>
          </button>
        </div>
      )}

      {/* Werkzeug-Suche */}
      <div className="px-3 pt-2.5 pb-2 border-b border-slate-100">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Werkzeug suchen…"
            className="w-full pl-8 pr-7 py-1.5 rounded-xl bg-slate-100/90 border border-transparent focus:border-sky-400 focus:bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none transition"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              title="Suche leeren"
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Kategorisierte Werkzeug-Liste */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-4">
        {PDF_TOOL_CATEGORIES.map((cat) => {
          const items = filteredTools.filter((t) => t.category === cat.id);
          if (items.length === 0) return null;

          return (
            <div key={cat.id} className="space-y-1">
              <div className="flex items-center gap-1.5 px-2 pb-0.5">
                <span className={`w-1.5 h-1.5 rounded-full ${cat.accentDot}`} />
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {cat.label}
                </span>
              </div>

              {items.map((tool) => {
                const Icon = TOOL_ICON_MAP[tool.id];
                const active = isToolActive(tool);
                const disabled = !hasDocument && !tool.worksWithoutDocument;
                const showFormBadge = tool.id === 'form-fill' && formFieldCount > 0;

                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => onSelectTool(tool)}
                    disabled={disabled}
                    title={disabled ? 'Bitte zuerst ein PDF öffnen oder neu anlegen' : tool.shortDesc}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition group ${
                      active
                        ? 'bg-sky-50 text-sky-900 ring-1 ring-sky-200/90 font-semibold'
                        : disabled
                        ? 'opacity-45 cursor-not-allowed text-slate-400'
                        : 'text-slate-700 hover:bg-slate-100/80 hover:text-slate-900 cursor-pointer'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition ${
                        active
                          ? 'bg-sky-600 text-white shadow-xs'
                          : disabled
                          ? 'bg-slate-100 text-slate-400'
                          : `${cat.accentBg} ${cat.accentText} group-hover:scale-105`
                      }`}
                    >
                      <Icon size={14} />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold truncate">{tool.label}</span>
                        {showFormBadge && (
                          <span className="text-[10px] font-bold px-1.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                            {formFieldCount}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 truncate leading-tight">
                        {tool.shortDesc}
                      </p>
                    </div>

                    {(tool.editorSubPanel || tool.workspaceMode) && !disabled && (
                      <ChevronRight
                        size={13}
                        className={`shrink-0 transition ${
                          active ? 'text-sky-600' : 'text-slate-300 group-hover:text-slate-500'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}

        {filteredTools.length === 0 && (
          <div className="text-center py-8 px-3">
            <p className="text-xs text-slate-400">Kein Werkzeug für „{searchQuery}“ gefunden.</p>
          </div>
        )}
      </div>
    </aside>
  );
};
