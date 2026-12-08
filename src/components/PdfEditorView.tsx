import { asDesign, drawDesign, type PageBackground, type PageBackgrounds, type PaperPattern } from '../lib/pageDesign';
import {
  buildSmoothStrokeSvgPath,
  buildExtendedShapeSvgPath,
  EXTENDED_DESIGN_SHAPES,
} from '../lib/shapeEngine';
import {
  recognizeDrawnShape,
  isPointNearStroke,
  eraseCircleFromStroke,
  type RecognizedShape,
} from '../lib/shapeRecognition';
import { SketchToolbar, type SketchSubTool, type EraserMode } from './SketchToolbar';
import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import {
  Upload,
  Type,
  PenTool,
  Download,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  FileText,
  Loader2,
  FilePlus,
  Plus,
  Trash2,
  FileStack,
  FolderOpen,
  Image as ImageIcon,
  Sparkles,
  AtSign,
  EyeOff,
  Undo2,
  Redo2,
  Highlighter,
  Stamp,
  ShieldAlert,
  Shapes,
  Hash,
  Search,
  ScanSearch,
  RotateCw,
  Save,
  X,
  Check,
  Circle,
  Square,
  ArrowRight,
  Pencil,
  ClipboardList,
  ClipboardPaste,
  History,
  List,
  ListOrdered,
  ListChecks,
  Heading1,
  Calendar,
  CheckCircle2,
  Home,
  ChevronDown,
  Printer,
  Palette,
  Magnet,
  TextCursorInput,
  LayoutTemplate,
  Layers,
  Table2,
  Minus,
} from 'lucide-react';
import { pdfjsLib } from '../lib/pdfWorker';
import { AnnotationLayer } from './AnnotationLayer';
import { getLastPdfRedactionMethod, PDF_REDACTION_DEFAULT_STRENGTH } from '../lib/imageEngine';
import { SignatureModal } from './SignatureModal';
import { StampModal } from './StampModal';
import { FormFillerModal } from './FormFillerModal';
import { PageDecorationsModal } from './PageDecorationsModal';
import { PageDesignSidebar, type DesignSidebarTab } from './PageDesignSidebar';
import { BackgroundMotifOverlay } from './BackgroundMotifOverlay';
import { CardTemplatesPanel } from './CardTemplatesPanel';
import { AiTemplateGeneratorBox } from './AiTemplateGeneratorBox';
import { PageLayersPanel } from './PageLayersPanel';
import type { DesignTemplatePreset } from '../lib/cardTemplates';
import {
  blueprintToAnnotations,
  serializePageToBlueprint,
  type AiTemplateBlueprint,
} from '../lib/aiTemplateGenerator';
import { TextArtModal } from './TextArtModal';
import { SaveDocumentModal } from './SaveDocumentModal';
import { WorkspaceQuickFiles } from './WorkspaceQuickFiles';
import { saveBlobToWorkspaceFolder } from '../lib/workspaceFolders';
import { GeminiAiModal } from './GeminiAiModal';
import { TextSearchRedactModal } from './TextSearchRedactModal';
import type { TextMatch } from '../lib/pdfTextSearch';
import { formatMarkdownToCleanText, extractTextFromPdf } from '../lib/geminiService';
import { paginateDocumentForA4 } from '../lib/a4Pagination';
import {
  Annotation,
  TextAnnotation,
  SignatureAnnotation,
  ImageAnnotation,
  HighlightAnnotation,
  RedactionAnnotation,
  ShapeAnnotation,
  FreehandDrawingAnnotation,
  TextArtAnnotation,
  TableAnnotation,
  PdfFormFieldItem,
} from '../types/pdf';
import {
  applyAnnotationsToPdf,
  downloadPdf,
  printPdf,
  createBlankPdfDocument,
  addBlankPageToPdf,
  addMultipleBlankPagesToPdf,
  appendPdfToPdf,
  deletePageFromPdf,
  processImageFile,
  replacePageWithBlank,
  rotatePageInPdf,
  inspectPdfFormFields,
} from '../lib/pdfEngine';
import {
  saveWorkspaceDraft,
  buildProjectFileBlob,
  loadWorkspaceDraft,
  clearWorkspaceDraft,
  exportProjectFile,
  importProjectFile,
  SavedWorkspaceDraft,
} from '../lib/projectStorage';

interface PdfEditorViewProps {
  sharedPdfBytes: ArrayBuffer | null;
  sharedFileName: string;
  onPdfUpdate: (bytes: ArrayBuffer, fileName: string) => void;
  onOpenMergeTab?: () => void;
  onOpenToolsTab?: () => void;
  onOpenMailSignatures?: () => void;
  onOpenImages?: () => void;
  onSmartRouteFiles?: (files: File[]) => boolean;
  isActive?: boolean;
  onGoHome?: () => void;
  isHomeView?: boolean;
  onGoToEditor?: () => void;
  isAiModalOpen?: boolean;
  onToggleAiModal?: (open: boolean) => void;
}

type EditorTool =
  | 'select'
  | 'add-form'
  | 'add-text'
  | 'add-highlight'
  | 'add-redaction'
  | 'draw-freehand';

type ToolbarCategory = 'text' | 'shapes' | 'media' | 'design' | 'protect';

export const PdfEditorView: React.FC<PdfEditorViewProps> = ({
  sharedPdfBytes,
  sharedFileName,
  onPdfUpdate,
  onOpenMergeTab,
  onOpenToolsTab,
  onOpenMailSignatures,
  onOpenImages,
  onSmartRouteFiles,
  isActive = true,
  onGoHome,
  isHomeView = false,
  onGoToEditor,
  isAiModalOpen: externalIsAiModalOpen,
  onToggleAiModal,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);
  const [pdfDoc, setPdfDoc] = useState<any | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [guidesEnabled, setGuidesEnabled] = useState(() => localStorage.getItem('pdf_tool_alignment_guides') !== 'off');
  const [scale, setScale] = useState<number>(1.2);
  const [loading, setLoading] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [documentTitle, setDocumentTitle] = useState<string>('Dokument_bearbeitet');
  const lastSyncRef = useRef<ArrayBuffer | null>(null);

  // Active Tool & Modals
  const [activeTool, setActiveTool] = useState<EditorTool>('select');
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [isStampModalOpen, setIsStampModalOpen] = useState(false);
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isDecorationsModalOpen, setIsDecorationsModalOpen] = useState(false);
  const [pageRaster, setPageRaster] = useState<HTMLCanvasElement | null>(null);
  const [isBackgroundModalOpen, setIsBackgroundModalOpen] = useState(false);
  const [designSidebarTab, setDesignSidebarTab] = useState<DesignSidebarTab>('color');
  const [selectedMotifIndex, setSelectedMotifIndex] = useState<number>(-1);
  const [motifEditOnPage, setMotifEditOnPage] = useState<boolean>(false);
  const [pageBackgrounds, setPageBackgrounds] = useState<PageBackgrounds>({});
  const [isTextArtModalOpen, setIsTextArtModalOpen] = useState(false);
  const [isRedactSearchOpen, setIsRedactSearchOpen] = useState(false);
  const [editingTextArt, setEditingTextArt] = useState<TextArtAnnotation | null>(null);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [isDocSwitcherOpen, setIsDocSwitcherOpen] = useState(false);
  const [isDesignShapesOpen, setIsDesignShapesOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [lastAutoSavedAt, setLastAutoSavedAt] = useState<Date | null>(null);
  const [activeCategory, setActiveCategory] = useState<ToolbarCategory | null>(null);
  const [internalIsAiModalOpen, setInternalIsAiModalOpen] = useState(false);

  // Detected interactive AcroForm fields
  const [formFields, setFormFields] = useState<PdfFormFieldItem[]>([]);

  // Fulltext Search State
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ page: number; snippet: string }[]>([]);
  const [searching, setSearching] = useState(false);

  // Saved draft from IndexedDB
  const [savedDraft, setSavedDraft] = useState<SavedWorkspaceDraft | null>(null);

  // Freehand drawing & Full-Screen iPad Sketch Studio state
  const [isDrawingStroke, setIsDrawingStroke] = useState(false);
  const [currentStrokePoints, setCurrentStrokePoints] = useState<{ x: number; y: number }[]>([]);
  const currentStrokePointsRef = useRef<{ x: number; y: number }[]>([]);
  const [freehandColor, setFreehandColor] = useState('#0071E3');
  const [freehandStrokeWidth, setFreehandStrokeWidth] = useState<number>(2.5);
  const [sketchSubTool, setSketchSubTool] = useState<SketchSubTool>('pen');
  const [eraserMode, setEraserMode] = useState<EraserMode>('precision');
  const [eraserRadius, setEraserRadius] = useState<number>(14);
  const [eraserCursorPos, setEraserCursorPos] = useState<{ x: number; y: number } | null>(null);
  const eraserUndoSavedRef = useRef<boolean>(false);
  const [snappedShapePreview, setSnappedShapePreview] = useState<RecognizedShape | null>(null);
  const snappedShapePreviewRef = useRef<RecognizedShape | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const lastHoldAnchorRef = useRef<{ x: number; y: number } | null>(null);
  const preSketchScaleRef = useRef<number>(1.2);
  const [pencilOnlyMode, setPencilOnlyMode] = useState<boolean>(
    () => localStorage.getItem('pdf_tool_pencil_only') === 'on'
  );
  const activeStrokePointerIdRef = useRef<number | null>(null);
  const sketchOverlayRef = useRef<HTMLDivElement | null>(null);

  const isSketchMode = activeTool === 'draw-freehand';
  const isDrawingOverlayActive = isSketchMode && sketchSubTool !== 'select';

  // Prevent iPadOS Safari from firing pointercancel / text-selection / scroll hijack during Apple Pencil strokes
  useEffect(() => {
    const el = sketchOverlayRef.current;
    if (!el || !isDrawingOverlayActive) return;
    const blockSafariTouchHijack = (ev: TouchEvent) => {
      if (ev.cancelable) ev.preventDefault();
    };
    el.addEventListener('touchstart', blockSafariTouchHijack, { passive: false });
    el.addEventListener('touchmove', blockSafariTouchHijack, { passive: false });
    return () => {
      el.removeEventListener('touchstart', blockSafariTouchHijack);
      el.removeEventListener('touchmove', blockSafariTouchHijack);
    };
  }, [isDrawingOverlayActive]);

  const computeFitScale = () => {
    const renderedW = pageContainerRef.current?.offsetWidth || 0;
    const baseW = renderedW > 0 ? renderedW / Math.max(0.1, scale) : 595;
    const availW = Math.max(320, window.innerWidth - 36);
    return Math.max(0.75, Math.min(2.2, Number((availW / baseW).toFixed(2))));
  };

  const fitPageToScreen = () => {
    setScale(computeFitScale());
  };

  const enterSketchMode = () => {
    preSketchScaleRef.current = scale;
    setSketchSubTool('pen');
    setSelectedAnnId(null);
    setActiveTool('draw-freehand');
    setScale(computeFitScale());
  };

  const exitSketchMode = () => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setIsDrawingStroke(false);
    setCurrentStrokePoints([]);
    currentStrokePointsRef.current = [];
    setSnappedShapePreview(null);
    snappedShapePreviewRef.current = null;
    setActiveTool('select');
    setScale(preSketchScaleRef.current || 1.2);
  };

  const handleSelectSketchSubTool = (tool: SketchSubTool) => {
    setSketchSubTool(tool);
    if (tool === 'highlighter' && freehandStrokeWidth < 8) {
      setFreehandStrokeWidth(14);
      if (freehandColor === '#000000' || freehandColor === '#0071E3') {
        setFreehandColor('#FACC15');
      }
    } else if (tool === 'pen' && freehandStrokeWidth > 8) {
      setFreehandStrokeWidth(2.5);
      if (freehandColor === '#FACC15') setFreehandColor('#0071E3');
    } else if (tool === 'brush' && freehandStrokeWidth < 4) {
      setFreehandStrokeWidth(6);
    }
  };

  const handleChangePaperPattern = (pattern: PaperPattern, patternPrint: boolean) => {
    setPageBackgrounds((prev) => {
      const current = asDesign(prev[currentPage] || '#FFFFFF');
      return {
        ...prev,
        [currentPage]: {
          ...current,
          pattern,
          patternPrint,
        },
      };
    });
  };

  // Page Scroll & Wheel Navigation
  const viewportScrollRef = useRef<HTMLDivElement>(null);
  const lastWheelTurnRef = useRef<number>(0);
  const accumulatedWheelDeltaRef = useRef<number>(0);
  const [pageInputVal, setPageInputVal] = useState<string>('1');

  useEffect(() => {
    setPageInputVal(String(currentPage));
  }, [currentPage]);

  const isAiOpen = externalIsAiModalOpen !== undefined ? externalIsAiModalOpen : internalIsAiModalOpen;
  const setAiOpen = (val: boolean) => {
    if (onToggleAiModal) onToggleAiModal(val);
    setInternalIsAiModalOpen(val);
  };

  // Annotations list + Undo/Redo History
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [undoStack, setUndoStack] = useState<Annotation[][]>([]);
  const [redoStack, setRedoStack] = useState<Annotation[][]>([]);
  const [selectedAnnId, setSelectedAnnId] = useState<string | null>(null);

  // Helper to update annotations with undo history
  const pushAnnotationsChange = useCallback(
    (updater: Annotation[] | ((prev: Annotation[]) => Annotation[])) => {
      setAnnotations((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        setUndoStack((u) => [...u.slice(-29), prev]);
        setRedoStack([]);
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prevUndo) => {
      if (prevUndo.length === 0) return prevUndo;
      const previousState = prevUndo[prevUndo.length - 1];
      setRedoStack((prevRedo) => [...prevRedo, annotations]);
      setAnnotations(previousState);
      return prevUndo.slice(0, -1);
    });
  }, [annotations]);

  const handleRedo = useCallback(() => {
    setRedoStack((prevRedo) => {
      if (prevRedo.length === 0) return prevRedo;
      const nextState = prevRedo[prevRedo.length - 1];
      setUndoStack((prevUndo) => [...prevUndo, annotations]);
      setAnnotations(nextState);
      return prevRedo.slice(0, -1);
    });
  }, [annotations]);

  // Canvas refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pageRenderVersion, setPageRenderVersion] = useState(0);
  const pageContainerRef = useRef<HTMLDivElement | null>(null);
  const [canvasDimensions, setCanvasDimensions] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  // Check for saved workspace draft on startup
  useEffect(() => {
    loadWorkspaceDraft().then((draft) => {
      if (draft && draft.pdfBytes && draft.pdfBytes.byteLength > 0) {
        setSavedDraft(draft);
      }
    });
  }, []);

  // Auto-save current workspace to IndexedDB when annotations, pageBackgrounds or pdfBytes change
  useEffect(() => {
    if (!pdfBytes || !file) return;
    const timer = setTimeout(() => {
      saveWorkspaceDraft({
        fileName: file.name,
        documentTitle,
        pdfBytes,
        annotations,
        pageBackgrounds,
        currentPage,
        updatedAt: Date.now(),
      }).then(() => {
        setLastAutoSavedAt(new Date());
      });
    }, 600);
    return () => clearTimeout(timer);
  }, [pdfBytes, annotations, pageBackgrounds, documentTitle, currentPage, file]);

  // Central Page Change Handler (with scroll positioning)
  const handlePageChange = useCallback(
    (newPage: number, targetScroll: 'top' | 'bottom' | 'preserve' = 'top') => {
      if (numPages <= 0) return;
      const page = Math.max(1, Math.min(numPages, newPage));
      if (page === currentPage) return;
      setCurrentPage(page);
      setPageInputVal(String(page));
      setSelectedAnnId(null);
      requestAnimationFrame(() => {
        if (viewportScrollRef.current) {
          if (targetScroll === 'top') {
            viewportScrollRef.current.scrollTop = 0;
          } else if (targetScroll === 'bottom') {
            viewportScrollRef.current.scrollTop = viewportScrollRef.current.scrollHeight;
          }
        }
      });
    },
    [numPages, currentPage]
  );

  // Mouse wheel / Trackpad page flipping at boundary
  const handleViewportWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (numPages <= 1) return;
    if (e.metaKey || e.ctrlKey) return; // Allow pinch/Cmd zoom without page turn

    const container = viewportScrollRef.current;
    if (!container) return;

    const { scrollTop, scrollHeight, clientHeight } = container;
    const isScrollable = scrollHeight > clientHeight + 10;
    const isAtBottom = !isScrollable || scrollTop + clientHeight >= scrollHeight - 6;
    const isAtTop = !isScrollable || scrollTop <= 6;

    const now = Date.now();
    const timeSinceLast = now - lastWheelTurnRef.current;
    if (timeSinceLast > 350) {
      accumulatedWheelDeltaRef.current = 0;
    }

    // Scroll Down past bottom -> Next Page
    if (e.deltaY > 0 && isAtBottom && currentPage < numPages) {
      accumulatedWheelDeltaRef.current += e.deltaY;
      if (accumulatedWheelDeltaRef.current > 45 && timeSinceLast > 350) {
        lastWheelTurnRef.current = now;
        accumulatedWheelDeltaRef.current = 0;
        handlePageChange(currentPage + 1, 'top');
      }
    }
    // Scroll Up past top -> Previous Page
    else if (e.deltaY < 0 && isAtTop && currentPage > 1) {
      accumulatedWheelDeltaRef.current += e.deltaY;
      if (accumulatedWheelDeltaRef.current < -45 && timeSinceLast > 350) {
        lastWheelTurnRef.current = now;
        accumulatedWheelDeltaRef.current = 0;
        handlePageChange(currentPage - 1, 'bottom');
      }
    } else {
      accumulatedWheelDeltaRef.current = 0;
    }
  };

  // Keyboard shortcuts: Cmd+S (Save), Cmd+Z (Undo), Cmd+Shift+Z / Cmd+Y (Redo), Cmd+F (Search), Delete, Arrow/Page Navigation
  useEffect(() => {
    if (!isActive) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's' && pdfBytes) {
        e.preventDefault();
        setIsSaveModalOpen(true);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'p' && pdfBytes) {
        e.preventDefault();
        handlePrint();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f' && pdfBytes) {
        e.preventDefault();
        setShowSearchBar((s) => !s);
        return;
      }

      if (isInput) return;

      // Page Navigation with Left/Right or PageUp/PageDown (when not editing an annotation)
      if (numPages > 1 && !selectedAnnId) {
        if (e.key === 'ArrowRight' || e.key === 'PageDown') {
          if (currentPage < numPages) {
            e.preventDefault();
            handlePageChange(currentPage + 1, 'top');
            return;
          }
        }
        if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
          if (currentPage > 1) {
            e.preventDefault();
            handlePageChange(currentPage - 1, 'top');
            return;
          }
        }
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedAnnId) {
        e.preventDefault();
        pushAnnotationsChange((prev) => prev.filter((a) => a.id !== selectedAnnId));
        setSelectedAnnId(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isActive, handleUndo, handleRedo, selectedAnnId, pdfBytes, pushAnnotationsChange, numPages, currentPage, handlePageChange]);

  // Reload an updated PDF buffer into pdfjs viewer & inspect AcroForm fields
  const reloadPdfFromBuffer = async (
    buffer: ArrayBuffer | Uint8Array,
    targetPage: number = 1,
    notify: boolean = true
  ) => {
    setLoading(true);
    try {
      const arrayBuf = buffer instanceof Uint8Array ? (buffer.buffer as ArrayBuffer) : buffer;
      const loadingTask = pdfjsLib.getDocument({ data: arrayBuf.slice(0) });
      const loadedDoc = await loadingTask.promise;
      setPdfBytes(arrayBuf);
      setPdfDoc(loadedDoc);
      setNumPages(loadedDoc.numPages);
      setCurrentPage(Math.min(Math.max(1, targetPage), loadedDoc.numPages));

      // Check for interactive AcroForm fields
      inspectPdfFormFields(arrayBuf).then((detected) => {
        setFormFields(detected);
      });

      if (notify) {
        lastSyncRef.current = arrayBuf;
        onPdfUpdate(arrayBuf, file?.name || sharedFileName || 'Dokument.pdf');
      }
    } catch (err) {
      console.error('Fehler beim Neuladen der PDF:', err);
    } finally {
      setLoading(false);
    }
  };

  // Sync when shared document from outside (e.g. merge or tools view) changes
  useEffect(() => {
    if (sharedPdfBytes && sharedPdfBytes !== lastSyncRef.current && sharedPdfBytes !== pdfBytes) {
      lastSyncRef.current = sharedPdfBytes;
      const syncFile = new File([sharedPdfBytes as any], sharedFileName || 'Dokument.pdf', {
        type: 'application/pdf',
      });
      setFile(syncFile);
      if (sharedFileName) {
        setDocumentTitle(sharedFileName.replace(/\.pdf$/i, ''));
      }
      reloadPdfFromBuffer(sharedPdfBytes, currentPage, false);
    }
  }, [sharedPdfBytes, sharedFileName]);

  // Handle PDF or .pdftool file selection
  const handleFileChange = async (selectedFile: File) => {
    const isProject = selectedFile.name.toLowerCase().endsWith('.pdftool');

    if (isProject) {
      setLoading(true);
      try {
        const imported = await importProjectFile(selectedFile);
        const mockFile = new File([imported.pdfBytes as any], imported.fileName, {
          type: 'application/pdf',
        });
        setFile(mockFile);
        setDocumentTitle(imported.documentTitle);
        setAnnotations(imported.annotations);
        setPageBackgrounds(imported.pageBackgrounds || {});
        setUndoStack([]);
        setRedoStack([]);
        await reloadPdfFromBuffer(imported.pdfBytes, imported.currentPage);
        onGoToEditor?.();
      } catch (err: any) {
        alert(err?.message || 'Projektdatei konnte nicht geladen werden.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (selectedFile.type !== 'application/pdf' && !selectedFile.name.toLowerCase().endsWith('.pdf')) {
      alert('Bitte wähle eine gültige PDF-Datei oder .pdftool-Projektdatei aus.');
      return;
    }

    setLoading(true);
    try {
      const buffer = await selectedFile.arrayBuffer();
      setFile(selectedFile);
      const cleanName = selectedFile.name.replace(/\.pdf$/i, '');
      setDocumentTitle(cleanName.endsWith('_bearbeitet') ? cleanName : `${cleanName}_bearbeitet`);
      setAnnotations([]);
      setPageBackgrounds({});
      setUndoStack([]);
      setRedoStack([]);
      await reloadPdfFromBuffer(buffer, 1);
      onGoToEditor?.();
    } catch (err) {
      console.error('Fehler beim Laden der PDF:', err);
      alert('Die PDF konnte nicht geladen werden.');
    } finally {
      setLoading(false);
    }
  };

  // Restore saved IndexedDB draft
  const handleRestoreDraft = async () => {
    if (!savedDraft) return;
    const mockFile = new File([savedDraft.pdfBytes as any], savedDraft.fileName || 'Dokument.pdf', {
      type: 'application/pdf',
    });
    setFile(mockFile);
    setDocumentTitle(savedDraft.documentTitle || 'Dokument_bearbeitet');
    setAnnotations(savedDraft.annotations || []);
    setPageBackgrounds(savedDraft.pageBackgrounds || {});
    setUndoStack([]);
    setRedoStack([]);
    await reloadPdfFromBuffer(savedDraft.pdfBytes, savedDraft.currentPage || 1);
  };

  // Create a brand new blank PDF from scratch
  const handleCreateNewBlankPdf = async () => {
    setLoading(true);
    try {
      const blankBytes = await createBlankPdfDocument();
      const mockFile = new File([blankBytes as any], 'Neues_Dokument.pdf', {
        type: 'application/pdf',
      });
      setFile(mockFile);
      setDocumentTitle('Neues_Dokument');
      setPageBackgrounds({});
      setAnnotations([]);
      setUndoStack([]);
      setRedoStack([]);
      await reloadPdfFromBuffer(blankBytes, 1);
    } catch (err) {
      console.error('Fehler beim Erstellen eines neuen PDFs:', err);
      alert('Neues Dokument konnte nicht erstellt werden.');
    } finally {
      setLoading(false);
    }
  };

  // Close active document safely (state remains saved in workspace draft)
  const handleCloseDocument = () => {
    setFile(null);
    setPdfBytes(null);
    setPdfDoc(null);
    setAnnotations([]);
    setUndoStack([]);
    setRedoStack([]);
  };

  // Add a blank page to the current PDF
  const handleAddBlankPage = async () => {
    if (!pdfBytes) return;
    setLoading(true);
    try {
      const updatedBytes = await addBlankPageToPdf(pdfBytes);
      const newPageNumber = numPages + 1;
      await reloadPdfFromBuffer(updatedBytes, newPageNumber);
    } catch (err) {
      console.error('Fehler beim Hinzufügen einer leeren Seite:', err);
      alert('Leere Seite konnte nicht hinzugefügt werden.');
    } finally {
      setLoading(false);
    }
  };

  // Rotate current or specific page 90 degrees
  const handleRotatePage = async (pageToRotate: number) => {
    if (!pdfBytes) return;
    setLoading(true);
    try {
      const updatedBytes = await rotatePageInPdf(pdfBytes, pageToRotate - 1, 90);
      await reloadPdfFromBuffer(updatedBytes, pageToRotate);
    } catch (err) {
      console.error('Fehler beim Drehen der Seite:', err);
    } finally {
      setLoading(false);
    }
  };

  // Append a second PDF file into current document
  const handleAppendSecondPdf = async (secondFile: File) => {
    if (!pdfBytes || secondFile.type !== 'application/pdf') return;
    setLoading(true);
    try {
      const secondBuffer = await secondFile.arrayBuffer();
      const mergedBytes = await appendPdfToPdf(pdfBytes, secondBuffer);
      const previousPageCount = numPages;
      await reloadPdfFromBuffer(mergedBytes, previousPageCount + 1);
    } catch (err) {
      console.error('Fehler beim Anhängen des zweiten PDFs:', err);
      alert('Zweites PDF konnte nicht angehängt werden.');
    } finally {
      setLoading(false);
    }
  };

  // Delete a page from current PDF
  const handleDeletePage = async (pageToDelete: number) => {
    if (!pdfBytes || numPages <= 1) {
      alert('Das Dokument muss mindestens eine Seite enthalten.');
      return;
    }

    if (!confirm(`Möchtest du Seite ${pageToDelete} wirklich löschen?`)) return;

    setLoading(true);
    try {
      const updatedBytes = await deletePageFromPdf(pdfBytes, pageToDelete - 1);

      pushAnnotationsChange((prev) =>
        prev
          .filter((a) => a.pageNumber !== pageToDelete)
          .map((a) => (a.pageNumber > pageToDelete ? { ...a, pageNumber: a.pageNumber - 1 } : a))
      );

      setPageBackgrounds(prev => Object.fromEntries(Object.entries(prev)
        .filter(([n]) => Number(n) !== pageToDelete)
        .map(([n, bg]) => [Number(n) > pageToDelete ? Number(n) - 1 : n, bg])));
      const targetPage = Math.max(1, Math.min(currentPage, numPages - 1));
      await reloadPdfFromBuffer(updatedBytes, targetPage);
    } catch (err) {
      console.error('Fehler beim Löschen der Seite:', err);
      alert('Seite konnte nicht gelöscht werden.');
    } finally {
      setLoading(false);
    }
  };

  // Fulltext Search across all pages
  const handleRunSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!pdfBytes || !searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const { pageTexts } = await extractTextFromPdf(pdfBytes, undefined, annotations);
      const q = searchQuery.trim().toLowerCase();
      const matches: { page: number; snippet: string }[] = [];

      for (const pt of pageTexts) {
        const idx = pt.text.toLowerCase().indexOf(q);
        if (idx !== -1) {
          const start = Math.max(0, idx - 35);
          const end = Math.min(pt.text.length, idx + q.length + 55);
          const snippet =
            (start > 0 ? '…' : '') + pt.text.slice(start, end) + (end < pt.text.length ? '…' : '');
          matches.push({ page: pt.page, snippet });
        }
      }
      setSearchResults(matches);
      if (matches.length > 0) {
        setCurrentPage(matches[0].page);
      }
    } catch (err) {
      console.error('Suche fehlgeschlagen:', err);
    } finally {
      setSearching(false);
    }
  };

  // Keep the PDF content separate so a moving background motif only needs
  // a new composition, even on a page with complex text or graphics.
  useEffect(() => {
    if (!pdfDoc || isHomeView || !canvasRef.current) {
      setPageRaster(null);
      return;
    }
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<void> } | undefined;
    const render = async () => {
      const page = await pdfDoc.getPage(currentPage);
      if (cancelled) return;
      const viewport = page.getViewport({ scale });
      const dpr = window.devicePixelRatio || 1;
      const raster = document.createElement('canvas');
      raster.width = Math.ceil(viewport.width * dpr);
      raster.height = Math.ceil(viewport.height * dpr);
      task = page.render({
        canvasContext: raster.getContext('2d'), viewport,
        transform: [dpr, 0, 0, dpr, 0, 0], background: 'rgba(0,0,0,0)',
      });
      await task!.promise;
      if (!cancelled) {
        setCanvasDimensions({ width: viewport.width, height: viewport.height });
        setPageRaster(raster);
      }
    };
    render().catch(err => { if (!cancelled) console.error('Render error:', err); });
    return () => { cancelled = true; task?.cancel(); };
  }, [pdfDoc, currentPage, scale, isHomeView]);

  const visibleBackground = pageBackgrounds[currentPage] || '#FFFFFF';
  const currentDesign = asDesign(visibleBackground);
  const isMotifOverlayActive =
    isBackgroundModalOpen &&
    motifEditOnPage &&
    !currentDesign.locked &&
    !isDrawingOverlayActive &&
    canvasDimensions.width > 0;

  useEffect(() => {
    setSelectedMotifIndex(-1);
  }, [currentPage]);

  useEffect(() => {
    if (isSketchMode) setMotifEditOnPage(false);
  }, [isSketchMode]);
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !pageRaster) return;
    if (canvas.width !== pageRaster.width) canvas.width = pageRaster.width;
    if (canvas.height !== pageRaster.height) canvas.height = pageRaster.height;
    if (typeof visibleBackground === 'string') {
      ctx.fillStyle = visibleBackground;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else {
      drawDesign(ctx, visibleBackground, canvas.width, canvas.height, {
        forExport: false,
        showGuidePattern: isSketchMode,
      });
    }
    ctx.drawImage(pageRaster, 0, 0);
    setPageRenderVersion(v => v + 1);
  }, [pageRaster, visibleBackground, isSketchMode]);

  // Handle click on PDF to place Text, Highlight, or Redaction
  const handlePageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (
      activeTool === 'select' ||
      activeTool === 'draw-freehand' ||
      !pageContainerRef.current ||
      canvasDimensions.width <= 0
    ) {
      return;
    }

    const rect = pageContainerRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    const normX = Math.max(0.02, Math.min(0.75, clickX / canvasDimensions.width));
    const normY = Math.max(0.02, Math.min(0.92, clickY / canvasDimensions.height));

    if (activeTool === 'add-form') {
      e.stopPropagation();
      const id = `field_${Date.now()}`;
      pushAnnotationsChange(prev => [...prev, {
        id, type: 'form-text', pageNumber: currentPage, x: Math.min(normX, 0.7), y: normY,
        width: 0.3, height: 0.04, name: `Textfeld ${prev.filter(a => a.type === 'form-text').length + 1}`, multiline: false,
      }]);
      setSelectedAnnId(id);
      setActiveTool('select');
    } else if (activeTool === 'add-text') {
      e.stopPropagation();
      const currentBg = pageBackgrounds[currentPage] || '#FFFFFF';
      const isDark = (() => {
        const clean = asDesign(currentBg).start.replace('#', '');
        if (clean.length !== 6) return false;
        const num = parseInt(clean, 16);
        return ((num >> 16 & 255) * 299 + (num >> 8 & 255) * 587 + (num & 255) * 114) / 1000 < 128;
      })();

      const newTextAnn: TextAnnotation = {
        id: `text_${Date.now()}`,
        type: 'text',
        pageNumber: currentPage,
        x: normX,
        y: normY,
        width: 0.36,
        text: '',
        fontSize: 14,
        color: isDark ? '#FFFFFF' : '#000000',
        backgroundColor: 'transparent',
      };
      pushAnnotationsChange((prev) => [...prev, newTextAnn]);
      setSelectedAnnId(newTextAnn.id);
      setActiveTool('select');
    } else if (activeTool === 'add-highlight') {
      const newHl: HighlightAnnotation = {
        id: `hl_${Date.now()}`,
        type: 'highlight',
        pageNumber: currentPage,
        x: normX,
        y: Math.max(0.01, normY - 0.012),
        width: 0.28,
        height: 0.028,
        color: '#FACC15',
      };
      pushAnnotationsChange((prev) => [...prev, newHl]);
      setSelectedAnnId(newHl.id);
      setActiveTool('select');
    } else if (activeTool === 'add-redaction') {
      const newRed: RedactionAnnotation = {
        id: `red_${Date.now()}`,
        type: 'redaction',
        pageNumber: currentPage,
        x: normX,
        y: Math.max(0.01, normY - 0.015),
        width: 0.25,
        height: 0.032,
        label: 'DSGVO',
        method: getLastPdfRedactionMethod(),
        strength: PDF_REDACTION_DEFAULT_STRENGTH,
      };
      pushAnnotationsChange((prev) => [...prev, newRed]);
      setSelectedAnnId(newRed.id);
      setActiveTool('select');
    }
  };

  // „Text suchen und schwärzen“: Fundstellen als Schwärzungen anlegen
  const handleApplyTextMatches = (matches: TextMatch[]): number => {
    const key = (p: number, x: number, y: number) => `${p}:${x.toFixed(4)}:${y.toFixed(4)}`;
    const existing = new Set(
      annotations.filter((a): a is RedactionAnnotation => a.type === 'redaction').map((a) => key(a.pageNumber, a.x, a.y))
    );
    const method = getLastPdfRedactionMethod();
    const stamp = Date.now();
    const added: RedactionAnnotation[] = [];
    for (const m of matches) {
      for (const b of m.boxes) {
        const k = key(m.pageNumber, b.x, b.y);
        if (existing.has(k)) continue;
        existing.add(k);
        added.push({
          id: `red_${stamp}_${added.length}`,
          type: 'redaction',
          pageNumber: m.pageNumber,
          x: b.x,
          y: b.y,
          width: b.width,
          height: b.height,
          label: 'DSGVO',
          method,
          strength: PDF_REDACTION_DEFAULT_STRENGTH,
        });
      }
    }
    if (added.length === 0) return 0;
    pushAnnotationsChange((prev) => [...prev, ...added]);
    setSelectedAnnId(null);
    setActiveTool('select');
    setCurrentPage(Math.min(...added.map((a) => a.pageNumber)));
    return added.length;
  };

  const handleClearCurrentPage = () => {
    setSelectedAnnId(null);
    pushAnnotationsChange((prev) => prev.filter((a) => a.pageNumber !== currentPage));
  };

  const eraseStrokesAt = (px: number, py: number) => {
    setAnnotations((prev) => {
      let changed = false;
      const next: Annotation[] = [];

      for (const ann of prev) {
        if (ann.type !== 'drawing' || ann.pageNumber !== currentPage) {
          next.push(ann);
          continue;
        }
        if (eraserMode === 'stroke') {
          const hit = isPointNearStroke(
            px,
            py,
            ann.points,
            canvasDimensions.width,
            canvasDimensions.height,
            Math.max(10, (ann.strokeWidth || 2.5) * (scale || 1) + 6)
          );
          if (hit) {
            changed = true;
            continue;
          }
          next.push(ann);
        } else {
          const radiusPx = Math.max(4, eraserRadius * (scale || 1));
          const pieces = eraseCircleFromStroke(
            px,
            py,
            ann.points,
            canvasDimensions.width,
            canvasDimensions.height,
            radiusPx
          );
          if (pieces === null) {
            next.push(ann);
          } else {
            changed = true;
            pieces.forEach((pts, idx) => {
              next.push({
                ...ann,
                id:
                  idx === 0
                    ? ann.id
                    : `draw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}_${idx}`,
                points: pts,
              });
            });
          }
        }
      }

      if (changed && !eraserUndoSavedRef.current) {
        eraserUndoSavedRef.current = true;
        setUndoStack((u) => [...u.slice(-29), prev]);
        setRedoStack([]);
      }
      return changed ? next : prev;
    });
  };

  const clearHoldTimer = () => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const scheduleHoldToShape = () => {
    clearHoldTimer();
    if (sketchSubTool !== 'pen' && sketchSubTool !== 'brush') return;
    holdTimerRef.current = window.setTimeout(() => {
      const recognized = recognizeDrawnShape(
        currentStrokePointsRef.current,
        canvasDimensions.width,
        canvasDimensions.height
      );
      if (recognized) {
        snappedShapePreviewRef.current = recognized;
        setSnappedShapePreview(recognized);
      }
    }, 480);
  };

  // Freehand drawing pointer handlers on page container (Apple Pencil + palm rejection + Hold-to-Shape + Eraser + Lineal)
  const handlePagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTool !== 'draw-freehand' || !pageContainerRef.current || canvasDimensions.width <= 0) {
      return;
    }
    // In 'select' sub-tool inside Sketch Mode, let AnnotationLayer handle taps/drags on shapes & lines
    if (sketchSubTool === 'select') {
      return;
    }
    // Palm rejection: when "Nur Apple Pencil" is active, ignore finger/palm touches so scrolling/zooming still works
    if (pencilOnlyMode && e.pointerType === 'touch') {
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) {
      return;
    }
    e.preventDefault();
    activeStrokePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore if capture unsupported */
    }
    const rect = pageContainerRef.current.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    if (sketchSubTool === 'eraser') {
      eraserUndoSavedRef.current = false;
      setIsDrawingStroke(true);
      setEraserCursorPos({ x: px, y: py });
      eraseStrokesAt(px, py);
      return;
    }

    const pt = {
      x: Math.max(0, Math.min(1, px / canvasDimensions.width)),
      y: Math.max(0, Math.min(1, py / canvasDimensions.height)),
    };
    setSelectedAnnId(null);
    setSnappedShapePreview(null);
    snappedShapePreviewRef.current = null;
    lastHoldAnchorRef.current = { x: px, y: py };
    currentStrokePointsRef.current = [pt];
    setCurrentStrokePoints([pt]);
    setIsDrawingStroke(true);
  };

  const handlePagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDrawingStroke || activeTool !== 'draw-freehand' || !pageContainerRef.current) return;
    if (activeStrokePointerIdRef.current !== null && e.pointerId !== activeStrokePointerIdRef.current) {
      return;
    }
    e.preventDefault();
    const rect = pageContainerRef.current.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    if (sketchSubTool === 'eraser') {
      setEraserCursorPos({ x: px, y: py });
      eraseStrokesAt(px, py);
      return;
    }

    // Lineal (straight line tool): keep exact start + snapped current end
    if (sketchSubTool === 'line') {
      const start = currentStrokePointsRef.current[0];
      if (!start) return;
      let ex = Math.max(0, Math.min(1, px / canvasDimensions.width));
      let ey = Math.max(0, Math.min(1, py / canvasDimensions.height));
      const sxPx = start.x * canvasDimensions.width;
      const syPx = start.y * canvasDimensions.height;
      const exPx = ex * canvasDimensions.width;
      const eyPx = ey * canvasDimensions.height;
      const angle = Math.abs(Math.atan2(eyPx - syPx, exPx - sxPx) * (180 / Math.PI));
      if (angle < 4 || angle > 176) {
        ey = start.y;
      } else if (Math.abs(angle - 90) < 4) {
        ex = start.x;
      }
      const next = [start, { x: ex, y: ey }];
      currentStrokePointsRef.current = next;
      setCurrentStrokePoints(next);
      return;
    }

    // Check hold-to-shape movement threshold
    if (lastHoldAnchorRef.current) {
      const moved = Math.hypot(px - lastHoldAnchorRef.current.x, py - lastHoldAnchorRef.current.y);
      if (moved > 6) {
        lastHoldAnchorRef.current = { x: px, y: py };
        if (snappedShapePreviewRef.current && moved > 18) {
          snappedShapePreviewRef.current = null;
          setSnappedShapePreview(null);
        }
        scheduleHoldToShape();
      }
    }

    const nativeEv = e.nativeEvent as PointerEvent;
    const rawEvents =
      typeof nativeEv.getCoalescedEvents === 'function'
        ? nativeEv.getCoalescedEvents()
        : [nativeEv];
    const samples = rawEvents.length > 0 ? rawEvents : [nativeEv];
    const newPts = samples.map((ev) => ({
      x: Math.max(0, Math.min(1, (ev.clientX - rect.left) / canvasDimensions.width)),
      y: Math.max(0, Math.min(1, (ev.clientY - rect.top) / canvasDimensions.height)),
    }));
    const next = [...currentStrokePointsRef.current];
    for (const pt of newPts) {
      const last = next[next.length - 1];
      if (!last) {
        next.push(pt);
      } else {
        const dx = pt.x - last.x;
        const dy = pt.y - last.y;
        if (dx * dx + dy * dy > 0.0000015) {
          next.push(pt);
        }
      }
    }
    currentStrokePointsRef.current = next;
    setCurrentStrokePoints(next);
  };

  const handlePagePointerUp = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (!isDrawingStroke || activeTool !== 'draw-freehand') return;
    if (e && activeStrokePointerIdRef.current !== null && e.pointerId !== activeStrokePointerIdRef.current) {
      return;
    }
    clearHoldTimer();
    if (e) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
    activeStrokePointerIdRef.current = null;
    setIsDrawingStroke(false);

    if (sketchSubTool === 'eraser') {
      setEraserCursorPos(null);
      eraserUndoSavedRef.current = false;
      return;
    }

    const snapped = snappedShapePreviewRef.current;
    snappedShapePreviewRef.current = null;
    setSnappedShapePreview(null);

    if (snapped) {
      if (snapped.kind === 'line') {
        const newLine: FreehandDrawingAnnotation = {
          id: `draw_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          type: 'drawing',
          pageNumber: currentPage,
          points: [snapped.start, snapped.end],
          color: freehandColor,
          strokeWidth: freehandStrokeWidth,
          tool: 'line',
          opacity: 1,
        };
        pushAnnotationsChange((prev) => [...prev, newLine]);
      } else {
        const newShape: ShapeAnnotation = {
          id: `shape_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          type: 'shape',
          pageNumber: currentPage,
          shapeType: snapped.kind,
          x: snapped.x,
          y: snapped.y,
          width: snapped.width,
          height: snapped.height,
          color: freehandColor,
          strokeWidth: freehandStrokeWidth,
          isFilled: false,
        };
        pushAnnotationsChange((prev) => [...prev, newShape]);
      }
      currentStrokePointsRef.current = [];
      setCurrentStrokePoints([]);
      return;
    }

    const pts = currentStrokePointsRef.current;
    if (pts.length > 1) {
      const toolKind =
        sketchSubTool === 'highlighter' || sketchSubTool === 'brush' || sketchSubTool === 'line'
          ? sketchSubTool
          : 'pen';
      const opacity =
        toolKind === 'highlighter' ? 0.38 : toolKind === 'brush' ? 0.85 : 1;
      const newDrawing: FreehandDrawingAnnotation = {
        id: `draw_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        type: 'drawing',
        pageNumber: currentPage,
        points: pts,
        color: freehandColor,
        strokeWidth: freehandStrokeWidth,
        tool: toolKind,
        opacity,
      };
      pushAnnotationsChange((prev) => [...prev, newDrawing]);
    }
    currentStrokePointsRef.current = [];
    setCurrentStrokePoints([]);
  };

  // Insert quick shape or symbol (Checkmark, Cross, Rect, Circle, Arrow)
  const handleInsertShape = (
    shapeType: ShapeAnnotation['shapeType'],
    defaultColor: string,
    options?: {
      isFilled?: boolean;
      fillColor?: string;
      strokeWidth?: number;
      x?: number;
      y?: number;
      width?: number;
      height?: number;
    }
  ) => {
    const isSymbol = shapeType === 'check' || shapeType === 'cross';
    const newShape: ShapeAnnotation = {
      id: `shape_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      type: 'shape',
      pageNumber: currentPage,
      shapeType,
      x: options?.x ?? (options?.width === 1.0 ? 0 : 0.34),
      y: options?.y ?? 0.35,
      width: options?.width ?? (isSymbol ? 0.045 : 0.22),
      height: options?.height ?? (isSymbol ? 0.032 : shapeType === 'arrow' ? 0.04 : 0.1),
      color: defaultColor,
      strokeWidth: options?.strokeWidth !== undefined ? options.strokeWidth : (isSymbol ? 3 : shapeType === 'arrow' ? 2.5 : 2),
      isFilled: options?.isFilled ?? false,
      fillColor: options?.fillColor,
    };
    pushAnnotationsChange((prev) => [...prev, newShape]);
    setSelectedAnnId(newShape.id);
    setActiveTool('select');
  };

  // Insert editable Table / Grid (Planer, Stundenplan, Tabelle)
  const handleInsertTable = () => {
    const newTable: TableAnnotation = {
      id: `table_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      type: 'table',
      pageNumber: currentPage,
      x: 0.08,
      y: 0.2,
      width: 0.84,
      height: 0.45,
      rows: 5,
      cols: 4,
      showColHeaders: true,
      colHeaders: ['Spalte 1', 'Spalte 2', 'Spalte 3', 'Spalte 4'],
      showRowHeaders: false,
      rowHeaders: ['Zeile 1', 'Zeile 2', 'Zeile 3', 'Zeile 4', 'Zeile 5'],
      cells: {},
      headerBgColor: '#E2E8F0',
      headerTextColor: '#1E293B',
      cellBgColor: '#FFFFFF',
      borderColor: '#94A3B8',
      borderWidth: 1,
      fontSize: 10,
      rotateRowHeaders: false,
    };
    pushAnnotationsChange((prev) => [...prev, newTable]);
    setSelectedAnnId(newTable.id);
    setActiveTool('select');
  };

  // Insert pre-formatted text block (Checklist, Bullet list, Numbered list, Heading, Date)
  const handleInsertListTemplate = (
    templateType: 'checklist' | 'bullet' | 'numbered' | 'heading' | 'date'
  ) => {
    const today = new Date().toLocaleDateString('de-DE');
    let initialText = '';
    if (templateType === 'checklist') {
      initialText = '[ ] Punkt 1\n[ ] Punkt 2\n[ ] Punkt 3';
    } else if (templateType === 'bullet') {
      initialText = '• Erster Punkt\n• Zweiter Punkt\n• Dritter Punkt';
    } else if (templateType === 'numbered') {
      initialText = '1. Erster Schritt\n2. Zweiter Schritt\n3. Dritter Schritt';
    } else if (templateType === 'heading') {
      initialText = '# Überschrift\nHier Text eingeben...';
    } else if (templateType === 'date') {
      initialText = `Datum: ${today}`;
    }

    const newTextAnn: TextAnnotation = {
      id: `text_${Date.now()}`,
      type: 'text',
      pageNumber: currentPage,
      x: 0.12,
      y: 0.2,
      width: 0.45,
      text: initialText,
      fontSize: 14,
      color: '#000000',
      backgroundColor: 'transparent',
    };
    pushAnnotationsChange((prev) => [...prev, newTextAnn]);
    setSelectedAnnId(newTextAnn.id);
    setActiveTool('select');
  };

  // Duplicate an existing annotation
  const handleDuplicateAnnotation = (ann: Annotation) => {
    if (ann.type === 'drawing') return;
    const copy = {
      ...ann,
      id: `${ann.type}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      x: Math.min(0.92, ann.x + 0.03),
      y: Math.min(0.92, ann.y + 0.03),
    };
    pushAnnotationsChange((prev) => [...prev, copy as Annotation]);
    setSelectedAnnId(copy.id);
  };

  // Insert image or screenshot
  const handleInsertImageFile = async (
    fileOrBlob: Blob,
    fileName: string = 'Bild',
    coords?: { x: number; y: number }
  ) => {
    try {
      const { dataUrl, aspectRatio } = await processImageFile(fileOrBlob);

      let initialWidth = 0.28;
      const pageAspect =
        canvasDimensions.width > 0 && canvasDimensions.height > 0
          ? canvasDimensions.width / canvasDimensions.height
          : 0.707;

      let initialHeight = (initialWidth * pageAspect) / aspectRatio;

      if (initialHeight > 0.3) {
        initialHeight = 0.3;
        initialWidth = (initialHeight / pageAspect) * aspectRatio;
      }

      if (initialWidth > 0.45) {
        initialWidth = 0.45;
        initialHeight = (initialWidth * pageAspect) / aspectRatio;
      }

      let initialX = coords ? coords.x - initialWidth / 2 : (1 - initialWidth) / 2;
      let initialY = coords ? coords.y - initialHeight / 2 : 0.25;

      initialX = Math.max(0.02, Math.min(0.96 - initialWidth, initialX));
      initialY = Math.max(0.02, Math.min(0.96 - initialHeight, initialY));

      const newImgAnn: ImageAnnotation = {
        id: `img_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        type: 'image',
        pageNumber: currentPage,
        x: initialX,
        y: initialY,
        width: initialWidth,
        height: initialHeight,
        dataUrl,
        aspectRatio,
        lockAspectRatio: true,
        name: fileName,
      };

      pushAnnotationsChange((prev) => [...prev, newImgAnn]);
      setSelectedAnnId(newImgAnn.id);
    } catch (err) {
      console.error('Fehler beim Einfügen des Bildes:', err);
      alert('Das Bild konnte nicht geladen werden.');
    }
  };

  // Insert Stamp from StampModal
  const handleAddStamp = (dataUrl: string, aspectRatio: number, label: string) => {
    const pageAspect =
      canvasDimensions.width > 0 && canvasDimensions.height > 0
        ? canvasDimensions.width / canvasDimensions.height
        : 0.707;
    const width = 0.26;
    const height = (width * pageAspect) / aspectRatio;

    const stampAnn: ImageAnnotation = {
      id: `stamp_${Date.now()}`,
      type: 'image',
      pageNumber: currentPage,
      x: 0.62,
      y: 0.12,
      width,
      height,
      dataUrl,
      aspectRatio,
      lockAspectRatio: true,
      name: `Stempel: ${label}`,
    };

    pushAnnotationsChange((prev) => [...prev, stampAnn]);
    setSelectedAnnId(stampAnn.id);
  };

  // Insert pasted text (e.g. from external AI research) onto current page or selected text box
  const insertPastedTextContent = useCallback(
    (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;
      const cleanText = formatMarkdownToCleanText(trimmed);

      // If a text annotation on the current page is currently selected, append/insert into it
      if (selectedAnnId) {
        const selectedAnn = annotations.find((a) => a.id === selectedAnnId);
        if (selectedAnn && selectedAnn.type === 'text' && selectedAnn.pageNumber === currentPage) {
          const textAnn = selectedAnn as TextAnnotation;
          const updatedText = textAnn.text ? `${textAnn.text}\n${cleanText}` : cleanText;
          pushAnnotationsChange((prev) =>
            prev.map((a) => (a.id === textAnn.id ? { ...textAnn, text: updatedText } : a))
          );
          return;
        }
      }

      // Check if it's a long multi-page AI research text
      const pages = paginateDocumentForA4(cleanText, 14);
      if (pages.length > 1) {
        handleInsertTextFromAi(cleanText);
        return;
      }

      // Otherwise create a new text box right on the current page
      const isLongBlock = cleanText.length > 160 || cleanText.includes('\n');
      const newTextAnn: TextAnnotation = {
        id: `text_${Date.now()}`,
        type: 'text',
        pageNumber: currentPage,
        x: isLongBlock ? 0.08 : 0.15,
        y: isLongBlock ? 0.12 : 0.2,
        width: isLongBlock ? 0.84 : 0.45,
        text: cleanText,
        fontSize: 14,
        color: '#000000',
        backgroundColor: 'transparent',
      };
      pushAnnotationsChange((prev) => [...prev, newTextAnn]);
      setSelectedAnnId(newTextAnn.id);
      setActiveTool('select');
    },
    [selectedAnnId, annotations, currentPage, pdfBytes]
  );

  const handlePasteFromToolbar = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (clipText && clipText.trim()) {
        insertPastedTextContent(clipText);
      } else {
        alert('Die Zwischenablage enthält aktuell keinen Text.');
      }
    } catch {
      alert(
        'Tipp: Drücke einfach direkt Cmd+V (Mac) bzw. Strg+V (Windows) auf der PDF-Seite, um Text oder Screenshots aus der Zwischenablage einzufügen.'
      );
    }
  };

  // Clipboard paste listener (Cmd+V / Ctrl+V for screenshots AND text / AI research)
  useEffect(() => {
    if (!isActive) return;
    const handlePaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (!pdfBytes || !e.clipboardData) return;

      const items = e.clipboardData.items;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile();
          if (blob) {
            e.preventDefault();
            handleInsertImageFile(blob, 'Screenshot');
            return;
          }
        }
      }

      const pastedText = e.clipboardData.getData('text/plain');
      if (pastedText && pastedText.trim()) {
        e.preventDefault();
        insertPastedTextContent(pastedText);
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isActive, pdfBytes, currentPage, canvasDimensions, insertPastedTextContent]);

  // Add signature
  const handleAddSignature = (dataUrl: string) => {
    const newSigAnn: SignatureAnnotation = {
      id: `sig_${Date.now()}`,
      type: 'signature',
      pageNumber: currentPage,
      x: 0.35,
      y: 0.7,
      width: 0.3,
      height: 0.12,
      dataUrl: dataUrl,
    };

    pushAnnotationsChange((prev) => [...prev, newSigAnn]);
    setSelectedAnnId(newSigAnn.id);
  };

  // Insert AI generated text into current page
  const handleInsertTextFromAi = async (text: string) => {
    const cleanText = formatMarkdownToCleanText(text);
    const pages = paginateDocumentForA4(cleanText, 14);

    if (pages.length <= 1 || !pdfBytes) {
      const newTextAnn: TextAnnotation = {
        id: `text_${Date.now()}`,
        type: 'text',
        pageNumber: currentPage,
        x: 0.08,
        y: 0.08,
        width: 0.84,
        text: pages[0] || cleanText,
        fontSize: 14,
        color: '#000000',
        backgroundColor: '#FFFFFF',
      };

      pushAnnotationsChange((prev) => [...prev, newTextAnn]);
      setSelectedAnnId(newTextAnn.id);
      setAiOpen(false);
      return;
    }

    setLoading(true);
    try {
      const additionalCount = pages.length - 1;
      const updatedBytes = await addMultipleBlankPagesToPdf(
        pdfBytes,
        additionalCount,
        currentPage - 1
      );
      await reloadPdfFromBuffer(updatedBytes, currentPage);

      if (additionalCount) setPageBackgrounds(prev => Object.fromEntries(Object.entries(prev)
        .map(([n, bg]) => [Number(n) > currentPage ? Number(n) + additionalCount : n, bg])));
      const page1Ann: TextAnnotation = {
        id: `text_${Date.now()}_0`,
        type: 'text',
        pageNumber: currentPage,
        x: 0.08,
        y: 0.08,
        width: 0.84,
        text: pages[0],
        fontSize: 14,
        color: '#000000',
        backgroundColor: '#FFFFFF',
      };

      const remainingAnns: TextAnnotation[] = pages.slice(1).map((pageSlice, idx) => ({
        id: `text_${Date.now()}_${idx + 1}`,
        type: 'text',
        pageNumber: currentPage + 1 + idx,
        x: 0.08,
        y: 0.08,
        width: 0.84,
        text: pageSlice,
        fontSize: 14,
        color: '#000000',
        backgroundColor: 'transparent',
      }));

      pushAnnotationsChange((prev) => [
        ...prev.map((a) =>
          a.pageNumber > currentPage ? { ...a, pageNumber: a.pageNumber + additionalCount } : a
        ),
        page1Ann,
        ...remainingAnns,
      ]);
      setSelectedAnnId(page1Ann.id);
      setAiOpen(false);
    } catch (err) {
      console.error('Fehler beim Einfügen in Seite:', err);
      alert('Konnte Text nicht vollständig aufteilen.');
    } finally {
      setLoading(false);
    }
  };

  // Replace current page with clean AI generated text
  const handleReplaceCurrentPageWithAiText = async (text: string) => {
    if (!pdfBytes) return;
    const cleanText = formatMarkdownToCleanText(text);
    const pages = paginateDocumentForA4(cleanText, 14);
    const additionalCount = Math.max(0, pages.length - 1);

    setLoading(true);
    try {
      const updatedBytes = await replacePageWithBlank(
        pdfBytes,
        currentPage - 1,
        additionalCount
      );

      await reloadPdfFromBuffer(updatedBytes, currentPage);

      if (additionalCount) setPageBackgrounds(prev => Object.fromEntries(Object.entries(prev)
        .map(([n, bg]) => [Number(n) > currentPage ? Number(n) + additionalCount : n, bg])));
      const page1Ann: TextAnnotation = {
        id: `text_${Date.now()}_0`,
        type: 'text',
        pageNumber: currentPage,
        x: 0.08,
        y: 0.08,
        width: 0.84,
        text: pages[0] || cleanText,
        fontSize: 14,
        color: '#000000',
        backgroundColor: 'transparent',
      };

      const remainingAnns: TextAnnotation[] = pages.slice(1).map((pageSlice, idx) => ({
        id: `text_${Date.now()}_${idx + 1}`,
        type: 'text',
        pageNumber: currentPage + 1 + idx,
        x: 0.08,
        y: 0.08,
        width: 0.84,
        text: pageSlice,
        fontSize: 14,
        color: '#000000',
        backgroundColor: 'transparent',
      }));

      pushAnnotationsChange((prev) => [
        ...prev
          .filter((a) => a.pageNumber !== currentPage)
          .map((a) =>
            a.pageNumber > currentPage ? { ...a, pageNumber: a.pageNumber + additionalCount } : a
          ),
        page1Ann,
        ...remainingAnns,
      ]);

      setSelectedAnnId(page1Ann.id);
      setAiOpen(false);
    } catch (err) {
      console.error('Fehler beim Ersetzen der Seite durch KI-Text:', err);
      alert('Konnte Seite nicht durch KI-Text ersetzen.');
    } finally {
      setLoading(false);
    }
  };

  // Insert AI generated text as new dedicated A4 page(s)
  const handleInsertAsNewPageFromAi = async (text: string) => {
    if (!pdfBytes) return;
    setLoading(true);
    try {
      const cleanText = formatMarkdownToCleanText(text);
      const pages = paginateDocumentForA4(cleanText, 14);
      const pageCount = pages.length;

      const updatedBytes = await addMultipleBlankPagesToPdf(pdfBytes, pageCount);
      const startPageNum = numPages + 1;
      await reloadPdfFromBuffer(updatedBytes, startPageNum);

      const newAnnotations: TextAnnotation[] = pages.map((pageSlice, idx) => ({
        id: `text_${Date.now()}_${idx}`,
        type: 'text',
        pageNumber: startPageNum + idx,
        x: 0.08,
        y: 0.08,
        width: 0.84,
        text: pageSlice,
        fontSize: 14,
        color: '#000000',
        backgroundColor: 'transparent',
      }));

      pushAnnotationsChange((prev) => [...prev, ...newAnnotations]);
      if (newAnnotations.length > 0) {
        setSelectedAnnId(newAnnotations[0].id);
      }
      setAiOpen(false);
    } catch (err) {
      console.error('Fehler beim Einfügen als neue Seite(n):', err);
      alert('Konnte keine neuen A4-Seiten für den KI-Text anlegen.');
    } finally {
      setLoading(false);
    }
  };

  // Update annotation
  const handleUpdateAnnotation = (updated: Annotation) => {
    setAnnotations((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
  };

  // Delete annotation
  const handleDeleteAnnotation = (id: string) => {
    pushAnnotationsChange((prev) => prev.filter((a) => a.id !== id));
    if (selectedAnnId === id) setSelectedAnnId(null);
  };

  // Export & Save final PDF (with custom name, optional Save-As picker, or direct Desktop target folder)
  const handleExport = async (customTitle?: string, useFilePicker: boolean = false, targetDir?: string) => {
    if (!pdfBytes) return;
    const effectiveTitle = (customTitle ?? documentTitle).trim().replace(/\.pdf$/i, '') || 'Dokument_bearbeitet';
    setDocumentTitle(effectiveTitle);
    setExporting(true);

    try {
      const modifiedBytes = await applyAnnotationsToPdf(pdfBytes, annotations, pageBackgrounds);
      if (targetDir) {
        const pdfBlob = new Blob([modifiedBytes as unknown as BlobPart], { type: 'application/pdf' });
        const savedPath = await saveBlobToWorkspaceFolder(targetDir, `${effectiveTitle}.pdf`, pdfBlob);
        setIsSaveModalOpen(false);
        alert(`PDF erfolgreich gespeichert:\n${savedPath}`);
      } else {
        const saved = await downloadPdf(modifiedBytes, `${effectiveTitle}.pdf`, useFilePicker);
        if (saved) {
          setIsSaveModalOpen(false);
        }
      }
    } catch (err: any) {
      console.error('Export error:', err);
      alert(`Fehler beim Exportieren der PDF: ${err?.message || err}`);
    } finally {
      setExporting(false);
    }
  };

  // Print current PDF with all annotations and backgrounds applied (supports native Mac app and browsers)
  const handlePrint = async () => {
    if (!pdfBytes) return;
    setIsPrinting(true);
    try {
      const modifiedBytes = await applyAnnotationsToPdf(pdfBytes, annotations, pageBackgrounds);
      await printPdf(modifiedBytes);
    } catch (err: any) {
      console.error('Print error:', err);
      alert(`Fehler beim Drucken der PDF: ${err?.message || err}`);
    } finally {
      setIsPrinting(false);
    }
  };

  // Listen to native Mac Menu "Drucken…" (Cmd+P) dispatched from launcher.m
  useEffect(() => {
    const handleAppRequestPrint = () => {
      if (pdfBytes) {
        handlePrint();
      }
    };
    window.addEventListener('app-request-print', handleAppRequestPrint);
    return () => window.removeEventListener('app-request-print', handleAppRequestPrint);
  }, [pdfBytes, annotations, pageBackgrounds]);

  // Save editable .pdftool project file (optional direct Desktop target folder)
  const handleExportProject = async (customTitle?: string, useFilePicker: boolean = false, targetDir?: string) => {
    if (!pdfBytes) return;
    const effectiveTitle = (customTitle ?? documentTitle).trim().replace(/\.(pdf|pdftool)$/i, '') || 'Projekt';
    setDocumentTitle(effectiveTitle);
    if (targetDir) {
      try {
        const projBlob = buildProjectFileBlob(
          pdfBytes,
          annotations,
          file?.name || 'Dokument.pdf',
          effectiveTitle,
          currentPage,
          pageBackgrounds
        );
        const savedPath = await saveBlobToWorkspaceFolder(targetDir, `${effectiveTitle}.pdftool`, projBlob);
        setIsSaveModalOpen(false);
        alert(`Projektdatei erfolgreich gespeichert:\n${savedPath}`);
      } catch (err: any) {
        alert(`Fehler beim Speichern der Projektdatei: ${err?.message || err}`);
      }
      return;
    }
    const saved = await exportProjectFile(
      pdfBytes,
      annotations,
      file?.name || 'Dokument.pdf',
      effectiveTitle,
      currentPage,
      useFilePicker,
      pageBackgrounds
    );
    if (saved) {
      setIsSaveModalOpen(false);
    }
  };

  // Save to internal IndexedDB draft workspace only
  const handleSaveDraftOnly = async (customTitle: string) => {
    if (!pdfBytes || !file) return;
    const effectiveTitle = customTitle.trim().replace(/\.pdf$/i, '') || 'Dokument_bearbeitet';
    setDocumentTitle(effectiveTitle);
    await saveWorkspaceDraft({
      fileName: file.name,
      documentTitle: effectiveTitle,
      pdfBytes,
      annotations,
      pageBackgrounds,
      currentPage,
      updatedAt: Date.now(),
    });
    setLastAutoSavedAt(new Date());
  };

  // Page background handlers
  const handleLiveDesignChange = (patch: Partial<import('../lib/pageDesign').PageDesign>) => {
    setPageBackgrounds((prev) => {
      const current = asDesign(prev[currentPage] || '#FFFFFF');
      const next = { ...current, ...patch };
      return { ...prev, [currentPage]: next };
    });
  };

  const fitTemplateToViewport = (landscape: boolean) => {
    const container = viewportScrollRef.current;
    const pageW = landscape ? 841.89 : 595.28;
    const pageH = landscape ? 595.28 : 841.89;
    const availW = Math.max(300, (container?.clientWidth || window.innerWidth - 520) - 64);
    const availH = Math.max(300, (container?.clientHeight || window.innerHeight - 160) - 64);
    const fit = Math.min(availW / pageW, availH / pageH, 1.25);
    setScale(Math.max(0.55, Number(fit.toFixed(2))));
  };

  const handleStartPresetAsNewDoc = async (preset: DesignTemplatePreset) => {
    const hasCustomAnnotations =
      undoStack.length > 0 ||
      annotations.some((a) => !a.id.startsWith('tpl_text_') && !a.id.startsWith('tpl_table_'));
    if (
      hasCustomAnnotations &&
      !window.confirm(
        `Aktuelles Dokument ersetzen und die Vorlage „${preset.name}“ als neues Dokument öffnen?`
      )
    ) {
      return;
    }
    setLoading(true);
    try {
      const blankBytes = await createBlankPdfDocument({
        landscape: preset.orientation === 'landscape',
        pageCount: preset.pageCount,
      });
      const safeTitle = preset.name.replace(/[^\p{L}\p{N}_-]+/gu, '_');
      const mockFile = new File([blankBytes as any], `${safeTitle}.pdf`, {
        type: 'application/pdf',
      });
      const clonedPages: PageBackgrounds = {};
      for (const [pageKey, pageDesign] of Object.entries(preset.pages)) {
        clonedPages[Number(pageKey)] = {
          ...pageDesign,
          motifs: pageDesign.motifs.map((m) => ({ ...m })),
        };
      }
      const starterAnnotations: TextAnnotation[] = preset.texts.map((t, idx) => ({
        id: `tpl_text_${Date.now()}_${idx}`,
        type: 'text',
        pageNumber: t.pageNumber,
        x: t.x,
        y: t.y,
        width: t.width,
        text: t.text,
        fontSize: t.fontSize,
        color: t.color,
        fontFamily: t.fontFamily,
        isBold: t.isBold,
        isItalic: t.isItalic,
        textAlign: t.textAlign ?? 'center',
        letterSpacing: t.letterSpacing,
        lineHeight: t.lineHeight,
        backgroundColor: 'transparent',
      }));
      const starterTables: TableAnnotation[] = (preset.tables || []).map((t, idx) => ({
        ...t,
        id: `tpl_table_${Date.now()}_${idx}`,
        type: 'table',
        colHeaders: [...(t.colHeaders || [])],
        rowHeaders: [...(t.rowHeaders || [])],
        cells: { ...(t.cells || {}) },
      }));
      setFile(mockFile);
      setDocumentTitle(safeTitle);
      setPageBackgrounds(clonedPages);
      setAnnotations([...starterAnnotations, ...starterTables]);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedAnnId(null);
      setSelectedMotifIndex(-1);
      fitTemplateToViewport(preset.orientation === 'landscape');
      await reloadPdfFromBuffer(blankBytes, 1);
    } catch (err) {
      console.error('Fehler beim Laden der Designvorlage:', err);
      alert('Die Designvorlage konnte nicht erstellt werden.');
    } finally {
      setLoading(false);
    }
  };

  const handleApplyPresetDesignToPage = (preset: DesignTemplatePreset) => {
    const firstPage = preset.pages[1];
    if (!firstPage) return;
    handleLiveDesignChange({
      start: firstPage.start,
      end: firstPage.end,
      gradient: firstPage.gradient,
      opacity: firstPage.opacity,
      intensity: firstPage.intensity,
      texture: firstPage.texture,
      backdropStyle: firstPage.backdropStyle,
      backdropColor: firstPage.backdropColor,
      cardFrame: firstPage.cardFrame,
      cardFrameColor: firstPage.cardFrameColor,
      motifs: firstPage.motifs.map((m) => ({ ...m })),
    });
    setSelectedMotifIndex(-1);
  };

  const handleCreateNewDocFromAiBlueprint = async (blueprint: AiTemplateBlueprint) => {
    setLoading(true);
    try {
      const blankBytes = await createBlankPdfDocument({
        landscape: blueprint.orientation === 'landscape',
        pageCount: 1,
      });
      const safeTitle = blueprint.title.replace(/[^\p{L}\p{N}_-]+/gu, '_') || 'KI_Vorlage';
      const mockFile = new File([blankBytes as any], `${safeTitle}.pdf`, {
        type: 'application/pdf',
      });
      const starterAnnotations = blueprintToAnnotations(blueprint, 1);
      setFile(mockFile);
      setDocumentTitle(safeTitle);
      setPageBackgrounds({
        1: {
          ...blueprint.pageDesign,
          motifs: blueprint.pageDesign.motifs.map((m) => ({ ...m })),
        },
      });
      setAnnotations(starterAnnotations);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedAnnId(null);
      setSelectedMotifIndex(-1);
      fitTemplateToViewport(blueprint.orientation === 'landscape');
      await reloadPdfFromBuffer(blankBytes, 1);
    } finally {
      setLoading(false);
    }
  };

  const handleApplyAiBlueprintToCurrentPage = (blueprint: AiTemplateBlueprint) => {
    handleLiveDesignChange({
      ...blueprint.pageDesign,
      motifs: blueprint.pageDesign.motifs.map((m) => ({ ...m })),
    });
    const nextPageAnns = blueprintToAnnotations(blueprint, currentPage);
    pushAnnotationsChange((prev) => {
      // Behalte Elemente anderer Seiten sowie eigene Fotos/Signaturen/Formularfelder auf dieser Seite
      const kept = prev.filter(
        (a) =>
          a.pageNumber !== currentPage ||
          (a.type !== 'shape' && a.type !== 'table' && a.type !== 'text' && a.type !== 'textart')
      );
      return [...kept, ...nextPageAnns];
    });
    setSelectedAnnId(null);
    setSelectedMotifIndex(-1);
  };

  const handleApplyBackground = (color: PageBackground, scope: 'currentPage' | 'allPages') => {
    setPageBackgrounds((prev) => {
      const updated = { ...prev };
      if (scope === 'allPages') {
        for (let p = 1; p <= numPages; p++) {
          if (p === currentPage || !asDesign(prev[p] || '#ffffff').locked) updated[p] = color;
        }
      } else {
        updated[currentPage] = color;
      }
      return updated;
    });
  };

  const handleResetBackground = (scope: 'currentPage' | 'allPages') => {
    setPageBackgrounds((prev) => {
      const updated = { ...prev };
      if (scope === 'allPages') {
        return Object.fromEntries(Object.entries(prev).filter(([page, bg]) => Number(page) !== currentPage && asDesign(bg).locked));
      } else {
        delete updated[currentPage];
        return updated;
      }
    });
  };

  // TextArt handlers
  const handleEditTextArt = (art: TextArtAnnotation) => {
    setEditingTextArt(art);
    setIsTextArtModalOpen(true);
  };

  const handleSaveTextArt = (
    data: Omit<TextArtAnnotation, 'id' | 'pageNumber' | 'x' | 'y'>
  ) => {
    if (editingTextArt) {
      handleUpdateAnnotation({
        ...editingTextArt,
        ...data,
        // Behalte Größe und Positionierung bei, die der Nutzer auf der Seite manuell angepasst hat
        width: editingTextArt.width,
        height: editingTextArt.height,
        x: editingTextArt.x,
        y: editingTextArt.y,
      });
      setEditingTextArt(null);
    } else {
      const newWidth = data.width || 0.6;
      const newHeight = data.height || 0.22;
      const newX = Math.max(0.02, (1.0 - newWidth) / 2);
      const newY = 0.22;

      const newArt: TextArtAnnotation = {
        ...data,
        id: `textart_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        pageNumber: currentPage,
        x: newX,
        y: newY,
        width: newWidth,
        height: newHeight,
      };
      pushAnnotationsChange((prev) => [...prev, newArt]);
      setSelectedAnnId(newArt.id);
    }
    setIsTextArtModalOpen(false);
  };

  // Layer control: Move annotation to front or back
  const handleReorderAnnotation = (
    id: string,
    action: 'bringToFront' | 'sendToBack' | 'moveUp' | 'moveDown'
  ) => {
    pushAnnotationsChange((prev) => {
      const current = prev.find((a) => a.id === id);
      if (!current) return prev;
      const pageNum = current.pageNumber;

      const pageAnns = prev.filter((a) => a.pageNumber === pageNum);
      const pageIdx = pageAnns.findIndex((a) => a.id === id);
      if (pageIdx === -1) return prev;

      const newPageAnns = [...pageAnns];
      newPageAnns.splice(pageIdx, 1);
      if (action === 'bringToFront') {
        newPageAnns.push(current);
      } else if (action === 'sendToBack') {
        newPageAnns.unshift(current);
      } else if (action === 'moveUp') {
        const nextIdx = Math.min(newPageAnns.length, pageIdx + 1);
        newPageAnns.splice(nextIdx, 0, current);
      } else if (action === 'moveDown') {
        const nextIdx = Math.max(0, pageIdx - 1);
        newPageAnns.splice(nextIdx, 0, current);
      }

      const otherAnns = prev.filter((a) => a.pageNumber !== pageNum);
      return [...otherAnns, ...newPageAnns];
    });
  };

  const [isHomeDragOver, setIsHomeDragOver] = useState(false);
  const [pageThumbnails, setPageThumbnails] = useState<Record<number, string>>({});

  // Echte Seiten-Miniaturen (Thumbnails) im Hintergrund erzeugen
  useEffect(() => {
    if (!pdfDoc || numPages === 0) {
      setPageThumbnails({});
      return;
    }
    let cancelled = false;
    setPageThumbnails({});
    const maxThumbs = Math.min(numPages, 40);
    (async () => {
      for (let p = 1; p <= maxThumbs; p++) {
        if (cancelled) return;
        try {
          const page = await pdfDoc.getPage(p);
          if (cancelled) return;
          const vp = page.getViewport({ scale: 0.22 });
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(vp.width));
          c.height = Math.max(1, Math.round(vp.height));
          const ctx = c.getContext('2d');
          if (!ctx) continue;
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          if (cancelled) return;
          const url = c.toDataURL('image/jpeg', 0.72);
          setPageThumbnails((prev) => ({ ...prev, [p]: url }));
        } catch {
          // Thumbnail-Fehler ignorieren, Fallback-Icon bleibt sichtbar
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, numPages]);

  const handleSmartFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    if (onSmartRouteFiles && onSmartRouteFiles(files)) {
      return;
    }
    await handleFileChange(files[0]);
  };

  // Dropzone drag events
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsHomeDragOver(false);
    if (e.dataTransfer.files?.length) {
      void handleSmartFiles(e.dataTransfer.files);
    }
  };

  const handleViewportDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const droppedFile = e.dataTransfer.files[0];
    if (!droppedFile) return;

    if (droppedFile.type.startsWith('image/')) {
      if (pageContainerRef.current && canvasDimensions.width > 0 && canvasDimensions.height > 0) {
        const rect = pageContainerRef.current.getBoundingClientRect();
        const dropX = (e.clientX - rect.left) / canvasDimensions.width;
        const dropY = (e.clientY - rect.top) / canvasDimensions.height;
        handleInsertImageFile(droppedFile, droppedFile.name, { x: dropX, y: dropY });
      } else {
        handleInsertImageFile(droppedFile, droppedFile.name);
      }
    } else if (
      droppedFile.type === 'application/pdf' ||
      droppedFile.name.toLowerCase().endsWith('.pdf') ||
      droppedFile.name.toLowerCase().endsWith('.pdftool')
    ) {
      handleFileChange(droppedFile);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-64px)] overflow-hidden aurora-app-bg">
      {/* Zentraler Dateiauswahldialog (immer gemountet, damit er aus allen Ansichten funktioniert) */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.pdftool,.xml,application/pdf,application/json,image/*,*"
        className="hidden"
        onClick={(e) => e.stopPropagation()}
        onChange={async (e) => {
          if (e.target.files?.length) {
            await handleSmartFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {isHomeView ? (
        <div
          className="flex-1 flex flex-col items-center p-5 sm:p-8 overflow-y-auto"
          onDragOver={(e) => {
            e.preventDefault();
            if (!isHomeDragOver) setIsHomeDragOver(true);
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) setIsHomeDragOver(false);
          }}
          onDrop={handleDrop}
        >
          <div className="w-full max-w-5xl my-auto space-y-5">
            {/* Active Workspace Document Banner */}
            {file && (
              <div className="p-4 bg-white/95 backdrop-blur border border-sky-200/90 rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-sky-500/20">
                    <FileText size={19} />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      Weiterarbeiten: „{documentTitle}.pdf“
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {numPages} {numPages === 1 ? 'Seite' : 'Seiten'} • {annotations.length} bearbeitbare Elemente
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCloseDocument}
                    className="px-3 py-1.5 rounded-xl text-xs text-slate-600 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                    title="Dokument schließen (Stand bleibt im Verlauf gesichert)"
                  >
                    Schließen
                  </button>
                  <button
                    onClick={onGoToEditor}
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-sm shadow-sky-600/20 transition cursor-pointer"
                  >
                    Im Editor öffnen →
                  </button>
                </div>
              </div>
            )}

            {/* Resume Saved Draft Banner */}
            {!file && savedDraft && (
              <div className="p-4 bg-white/95 backdrop-blur border border-sky-200/90 rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <History size={19} />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      Letzten Entwurf fortsetzen: „{savedDraft.documentTitle}.pdf“
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Automatisch gesichert ({savedDraft.annotations?.length || 0} Elemente, Seite {savedDraft.currentPage})
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      clearWorkspaceDraft();
                      setSavedDraft(null);
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs text-slate-500 hover:bg-slate-100 transition cursor-pointer"
                  >
                    Verwerfen
                  </button>
                  <button
                    onClick={async () => {
                      await handleRestoreDraft();
                      onGoToEditor?.();
                    }}
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
                  >
                    Jetzt weiterbearbeiten →
                  </button>
                </div>
              </div>
            )}

            {/* Bento Hero Row: Smart Drop Zone (2 cols) + Blank A4 Document (1 col) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div
                onClick={() => fileInputRef.current?.click()}
                className={`lg:col-span-2 relative overflow-hidden rounded-3xl p-6 sm:p-7 border-2 border-dashed transition-all cursor-pointer group shadow-sm hover:shadow-md ${
                  isHomeDragOver
                    ? 'border-sky-500 bg-sky-50/90 scale-[1.01]'
                    : 'border-sky-300/90 bg-gradient-to-br from-sky-50/90 via-white to-indigo-50/70 hover:border-sky-500'
                }`}
              >
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-sky-500/25 shrink-0 group-hover:scale-105 transition">
                    <Upload size={26} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-700 bg-sky-100/80 px-2.5 py-0.5 rounded-full mb-1.5">
                      <Sparkles size={11} />
                      <span>Intelligente Datei-Erkennung</span>
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                      Datei einfach hierher ziehen oder auswählen
                    </h2>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      <strong>1 PDF / .pdftool</strong> → Editor · <strong>Mehrere Dateien</strong> → Zusammenführen · <strong>Foto</strong> → Bilder schützen · <strong>XML</strong> → E-Rechnung
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                    className="w-full sm:w-auto px-5 py-2.5 bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-700 hover:to-blue-700 text-white text-xs font-semibold rounded-xl shadow-md shadow-sky-600/20 transition whitespace-nowrap cursor-pointer"
                  >
                    Datei wählen
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={async () => {
                  await handleCreateNewBlankPdf();
                  onGoToEditor?.();
                }}
                className="p-6 bg-white rounded-3xl border border-slate-200/90 hover:border-emerald-400 hover:-translate-y-0.5 transition-all flex flex-col justify-between text-left shadow-sm hover:shadow-md group cursor-pointer"
              >
                <div className="flex items-start justify-between w-full">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-md shadow-emerald-500/20 group-hover:scale-105 transition">
                    <FilePlus size={22} />
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-2.5 py-0.5 rounded-full">
                    DIN A4 · Stift
                  </span>
                </div>
                <div className="mt-4">
                  <h2 className="text-sm font-bold text-slate-900">Neues leeres Dokument</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Brief, Protokoll oder Notizblatt mit Apple Pencil, Lineaturen &amp; Formen.
                  </p>
                </div>
                <div className="mt-4 text-xs font-semibold text-emerald-600 flex items-center gap-1 group-hover:translate-x-0.5 transition">
                  <span>Leeres PDF anlegen</span>
                  <ArrowRight size={13} />
                </div>
              </button>
            </div>

            {/* Color-Sequenced Feature Bento Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <button
                type="button"
                onClick={onOpenMergeTab}
                className="p-5 bg-white rounded-3xl border border-slate-200/90 hover:border-indigo-400 hover:-translate-y-0.5 transition-all flex flex-col text-left shadow-sm hover:shadow-md group cursor-pointer"
              >
                <div className="flex items-center justify-between w-full mb-3.5">
                  <div className="h-1.5 w-11 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" />
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:scale-105 transition">
                    <FileStack size={18} />
                  </div>
                </div>
                <h2 className="text-sm font-bold text-slate-900">Zusammenführen &amp; Sortieren</h2>
                <p className="text-xs text-slate-500 mt-1.5 flex-1 leading-relaxed">
                  Mehrere PDFs und Bilder kombinieren, Seiten per Drag &amp; Drop ordnen, drehen oder löschen.
                </p>
                <div className="mt-4 text-xs font-semibold text-indigo-600 flex items-center gap-1 group-hover:translate-x-0.5 transition">
                  <span>Seiten-Tools öffnen</span>
                  <ArrowRight size={13} />
                </div>
              </button>

              <button
                type="button"
                onClick={onOpenToolsTab}
                className="p-5 bg-white rounded-3xl border border-slate-200/90 hover:border-emerald-400 hover:-translate-y-0.5 transition-all flex flex-col text-left shadow-sm hover:shadow-md group cursor-pointer"
              >
                <div className="flex items-center justify-between w-full mb-3.5">
                  <div className="h-1.5 w-11 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500" />
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-105 transition">
                    <Sparkles size={18} />
                  </div>
                </div>
                <h2 className="text-sm font-bold text-slate-900">Werkzeuge &amp; Business</h2>
                <p className="text-xs text-slate-500 mt-1.5 flex-1 leading-relaxed">
                  PDFs visuell teilen, komprimieren, ZUGFeRD/XRechnung prüfen oder Verträge vergleichen.
                </p>
                <div className="mt-4 text-xs font-semibold text-emerald-600 flex items-center gap-1 group-hover:translate-x-0.5 transition">
                  <span>Werkzeuge öffnen</span>
                  <ArrowRight size={13} />
                </div>
              </button>

              {onOpenImages && (
                <button
                  type="button"
                  onClick={onOpenImages}
                  className="p-5 bg-white rounded-3xl border border-slate-200/90 hover:border-rose-400 hover:-translate-y-0.5 transition-all flex flex-col text-left shadow-sm hover:shadow-md group cursor-pointer"
                >
                  <div className="flex items-center justify-between w-full mb-3.5">
                    <div className="h-1.5 w-11 rounded-full bg-gradient-to-r from-rose-500 to-pink-500" />
                    <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center group-hover:scale-105 transition">
                      <EyeOff size={18} aria-hidden="true" />
                    </div>
                  </div>
                  <h2 className="text-sm font-bold text-slate-900">Bilder &amp; Stapel-Umbenennen</h2>
                  <p className="text-xs text-slate-500 mt-1.5 flex-1 leading-relaxed">
                    Gesichter, Kennzeichen oder Daten verpixeln, weichzeichnen und ohne GPS-Daten speichern.
                  </p>
                  <div className="mt-4 text-xs font-semibold text-rose-600 flex items-center gap-1 group-hover:translate-x-0.5 transition">
                    <span>Bild-Editor öffnen</span>
                    <ArrowRight size={13} />
                  </div>
                </button>
              )}

              {onOpenMailSignatures && (
                <button
                  type="button"
                  onClick={onOpenMailSignatures}
                  className="p-5 bg-white rounded-3xl border border-slate-200/90 hover:border-amber-400 hover:-translate-y-0.5 transition-all flex flex-col text-left shadow-sm hover:shadow-md group cursor-pointer"
                >
                  <div className="flex items-center justify-between w-full mb-3.5">
                    <div className="h-1.5 w-11 rounded-full bg-gradient-to-r from-amber-500 to-orange-500" />
                    <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center group-hover:scale-105 transition">
                      <AtSign size={18} aria-hidden="true" />
                    </div>
                  </div>
                  <h2 className="text-sm font-bold text-slate-900">E-Mail-Signaturen</h2>
                  <p className="text-xs text-slate-500 mt-1.5 flex-1 leading-relaxed">
                    Private und geschäftliche Signaturen mit Logo und Button für Apple Mail, Outlook &amp; Gmail.
                  </p>
                  <div className="mt-4 text-xs font-semibold text-amber-600 flex items-center gap-1 group-hover:translate-x-0.5 transition">
                    <span>Signaturen öffnen</span>
                    <ArrowRight size={13} />
                  </div>
                </button>
              )}
            </div>

            {/* Arbeitsordner-Schnellzugriff (nur Desktop-App wenn Ordner eingerichtet sind) */}
            <WorkspaceQuickFiles
              onOpenFile={(pickedFile) => {
                void handleFileChange(pickedFile);
              }}
            />
          </div>
        </div>
      ) : !file ? (
        /* Eigener, fokussierter Leerzustand für den Tab „PDF-Editor“ */
        <div
          className="flex-1 flex flex-col items-center p-5 sm:p-8 overflow-y-auto"
          onDragOver={(e) => {
            e.preventDefault();
            if (!isHomeDragOver) setIsHomeDragOver(true);
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) setIsHomeDragOver(false);
          }}
          onDrop={handleDrop}
        >
          <div className="w-full max-w-3xl my-auto space-y-5">
            <div className="text-center space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-100/80 text-sky-700 text-xs font-bold">
                <FileText size={13} />
                <span>PDF-Editor</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                Womit möchtest du starten?
              </h2>
              <p className="text-xs text-slate-500">
                Öffne ein vorhandenes PDF oder starte direkt mit einem leeren Blatt – alles bleibt lokal auf deinem Gerät.
              </p>
            </div>

            {savedDraft && (
              <div className="p-4 bg-white/95 border border-sky-200 rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shrink-0">
                    <History size={18} />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      Letzten Entwurf fortsetzen: „{savedDraft.documentTitle}.pdf“
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {savedDraft.annotations?.length || 0} Elemente · Seite {savedDraft.currentPage}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await handleRestoreDraft();
                    onGoToEditor?.();
                  }}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
                >
                  Fortsetzen →
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`p-6 bg-white rounded-3xl border-2 border-dashed transition-all flex flex-col items-center text-center shadow-sm hover:shadow-md cursor-pointer group ${
                  isHomeDragOver
                    ? 'border-sky-500 bg-sky-50/80 scale-[1.01]'
                    : 'border-sky-300 hover:border-sky-500'
                }`}
              >
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 text-white flex items-center justify-center mb-3.5 shadow-md shadow-sky-500/20 group-hover:scale-105 transition">
                  <Upload size={22} />
                </div>
                <h3 className="text-sm font-bold text-slate-900">PDF / Projekt öffnen</h3>
                <p className="text-xs text-slate-500 mt-1 flex-1">
                  Vorhandenes PDF oder <code className="font-mono">.pdftool</code> laden oder hierher ziehen.
                </p>
                <span className="mt-4 text-xs font-semibold text-sky-600">Datei wählen →</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  await handleCreateNewBlankPdf();
                  onGoToEditor?.();
                }}
                className="p-6 bg-white rounded-3xl border border-slate-200 hover:border-emerald-400 hover:-translate-y-0.5 transition-all flex flex-col items-center text-center shadow-sm hover:shadow-md cursor-pointer group"
              >
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center mb-3.5 shadow-md shadow-emerald-500/20 group-hover:scale-105 transition">
                  <FilePlus size={22} />
                </div>
                <h3 className="text-sm font-bold text-slate-900">Leeres A4-Dokument</h3>
                <p className="text-xs text-slate-500 mt-1 flex-1">
                  Neues Blatt für Briefe, Angebote, Protokolle oder Formulare erstellen.
                </p>
                <span className="mt-4 text-xs font-semibold text-emerald-600">Anlegen →</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  await handleCreateNewBlankPdf();
                  onGoToEditor?.();
                  enterSketchMode();
                }}
                className="p-6 bg-white rounded-3xl border border-slate-200 hover:border-indigo-400 hover:-translate-y-0.5 transition-all flex flex-col items-center text-center shadow-sm hover:shadow-md cursor-pointer group"
              >
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center mb-3.5 shadow-md shadow-indigo-500/20 group-hover:scale-105 transition">
                  <Pencil size={22} />
                </div>
                <h3 className="text-sm font-bold text-slate-900">Notizblatt (Stift-Modus)</h3>
                <p className="text-xs text-slate-500 mt-1 flex-1">
                  Startet direkt im Vollbild-Zeichenmodus für Apple Pencil, Lineaturen &amp; Formen.
                </p>
                <span className="mt-4 text-xs font-semibold text-indigo-600">Direkt schreiben →</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          className={
            isSketchMode
              ? 'fixed inset-0 z-50 bg-[#E5E5EA] flex flex-col overflow-hidden'
              : 'flex-1 flex flex-col overflow-hidden'
          }
        >
          {/* Hidden image upload input (always mounted for Medien & Stempel) */}
          <input
            id="image-upload-editor"
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.[0]) {
                handleInsertImageFile(e.target.files[0], e.target.files[0].name);
                e.target.value = '';
              }
            }}
          />

          {/* Full-Screen iPad & Apple Pencil Sketch Toolbar */}
          {isSketchMode && (
            <SketchToolbar
              subTool={sketchSubTool}
              onSelectSubTool={handleSelectSketchSubTool}
              color={freehandColor}
              onChangeColor={setFreehandColor}
              strokeWidth={freehandStrokeWidth}
              onChangeStrokeWidth={setFreehandStrokeWidth}
              eraserMode={eraserMode}
              onChangeEraserMode={setEraserMode}
              eraserRadius={eraserRadius}
              onChangeEraserRadius={setEraserRadius}
              pencilOnlyMode={pencilOnlyMode}
              onTogglePencilOnly={() => {
                const next = !pencilOnlyMode;
                setPencilOnlyMode(next);
                localStorage.setItem('pdf_tool_pencil_only', next ? 'on' : 'off');
              }}
              paperPattern={asDesign(pageBackgrounds[currentPage] || '#FFFFFF').pattern || 'none'}
              patternPrint={asDesign(pageBackgrounds[currentPage] || '#FFFFFF').patternPrint !== false}
              onChangePaperPattern={handleChangePaperPattern}
              hasPageItems={annotations.some((a) => a.pageNumber === currentPage)}
              onClearPage={handleClearCurrentPage}
              canUndo={undoStack.length > 0}
              canRedo={redoStack.length > 0}
              onUndo={handleUndo}
              onRedo={handleRedo}
              currentPage={currentPage}
              numPages={numPages}
              onPageChange={(p) => handlePageChange(p, 'top')}
              scale={scale}
              onZoomIn={() => setScale((s) => Math.min(2.5, Number((s + 0.2).toFixed(2))))}
              onZoomOut={() => setScale((s) => Math.max(0.6, Number((s - 0.2).toFixed(2))))}
              onFitToScreen={fitPageToScreen}
              onFinish={exitSketchMode}
            />
          )}

          {/* Row 1: Main Categories + Uniform Document, Page & Zoom Controls (Normal Mode) */}
          {!isSketchMode && (
          <div className="min-h-[54px] bg-white border-b border-[#E8E8ED] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shadow-xs z-20">
            {/* Left: Undo/Redo + 5 Main Category Tabs */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Undo / Redo */}
              <div className="flex items-center bg-[#F5F5F7] border border-[#E8E8ED] rounded-xl p-0.5 h-8">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={undoStack.length === 0}
                  className="h-7 w-7 flex items-center justify-center rounded-lg hover:bg-white disabled:opacity-30 text-gray-700 transition cursor-pointer"
                  title="Rückgängig (Cmd+Z / Strg+Z)"
                >
                  <Undo2 size={15} />
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={redoStack.length === 0}
                  className="h-7 w-7 flex items-center justify-center rounded-lg hover:bg-white disabled:opacity-30 text-gray-700 transition cursor-pointer"
                  title="Wiederholen (Cmd+Shift+Z)"
                >
                  <Redo2 size={15} />
                </button>
              </div>

              {/* 5 Main Categories (Aurora Color Sequences) + 1-Click Stift-Modus */}
              <div
                role="tablist"
                aria-label="Werkzeugkategorien"
                className="flex flex-wrap items-center gap-0.5 bg-slate-900/[0.04] border border-slate-200/80 p-0.5 rounded-xl"
              >
                {(
                  [
                    {
                      id: 'text' as ToolbarCategory,
                      label: 'Text',
                      icon: Type,
                      hasActiveTool: activeTool === 'add-text',
                      activeClass: 'bg-sky-600 text-white shadow-sm shadow-sky-600/20',
                      dot: 'bg-sky-500',
                    },
                    {
                      id: 'shapes' as ToolbarCategory,
                      label: 'Formen & Zeichnen',
                      icon: Shapes,
                      hasActiveTool: activeTool === 'add-highlight',
                      activeClass: 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20',
                      dot: 'bg-indigo-500',
                    },
                    {
                      id: 'media' as ToolbarCategory,
                      label: 'Medien & Stempel',
                      icon: ImageIcon,
                      hasActiveTool: false,
                      activeClass: 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20',
                      dot: 'bg-emerald-500',
                    },
                    {
                      id: 'design' as ToolbarCategory,
                      label: 'Seite & Design',
                      icon: Palette,
                      hasActiveTool: false,
                      hasIndicator:
                        Boolean(pageBackgrounds[currentPage]) &&
                        pageBackgrounds[currentPage] !== '#FFFFFF',
                      activeClass: 'bg-violet-600 text-white shadow-sm shadow-violet-600/20',
                      dot: 'bg-violet-500',
                    },
                    {
                      id: 'protect' as ToolbarCategory,
                      label: 'Schutz & Formular',
                      icon: ShieldAlert,
                      hasActiveTool:
                        activeTool === 'add-redaction' || activeTool === 'add-form',
                      badgeCount: formFields.length > 0 ? formFields.length : undefined,
                      activeClass: 'bg-rose-600 text-white shadow-sm shadow-rose-600/20',
                      dot: 'bg-rose-500',
                    },
                  ] as const
                ).map((cat) => {
                  const Icon = cat.icon;
                  const isOpen = activeCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={isOpen}
                      aria-expanded={isOpen}
                      onClick={() =>
                        setActiveCategory((prev) => (prev === cat.id ? null : cat.id))
                      }
                      className={`relative flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                        isOpen
                          ? cat.activeClass
                          : 'text-slate-700 hover:bg-white hover:text-slate-900'
                      }`}
                    >
                      {!isOpen && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cat.dot}`} />}
                      <Icon size={14} className="shrink-0" />
                      <span>{cat.label}</span>
                      {'badgeCount' in cat && cat.badgeCount && (
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                            isOpen
                              ? 'bg-white/25 text-white'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {cat.badgeCount}
                        </span>
                      )}
                      {!isOpen && cat.hasActiveTool && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${cat.dot} animate-pulse`}
                          title="Werkzeug aktiv"
                        />
                      )}
                      {!isOpen && 'hasIndicator' in cat && cat.hasIndicator && (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-violet-600 shrink-0"
                          title="Seitenhintergrund aktiv"
                        />
                      )}
                      <ChevronDown
                        size={12}
                        className={`shrink-0 transition-transform duration-150 ${
                          isOpen ? 'rotate-180 opacity-90' : 'opacity-45'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Direkter 1-Klick-Start für Apple Pencil & Vollbild-Zeichenmodus */}
              <button
                type="button"
                onClick={enterSketchMode}
                className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold bg-gradient-to-r from-sky-50 to-indigo-50 hover:from-sky-100 hover:to-indigo-100 text-indigo-700 border border-indigo-200/80 shadow-xs transition cursor-pointer"
                title="Vollbild-Zeichenmodus für Apple Pencil, Stifte, Radiergummi, Lineal, Papier-Lineaturen & Form-Erkennung"
              >
                <Pencil size={13} />
                <span>Stift-Modus</span>
              </button>

              {(() => {
                const pageElementCount =
                  annotations.filter((a) => a.pageNumber === currentPage).length +
                  currentDesign.motifs.length;
                const isLayersOpen = isBackgroundModalOpen && designSidebarTab === 'layers';
                return (
                  <button
                    type="button"
                    onClick={() => {
                      if (isLayersOpen) {
                        setIsBackgroundModalOpen(false);
                        setMotifEditOnPage(false);
                      } else {
                        setDesignSidebarTab('layers');
                        setMotifEditOnPage(false);
                        setIsBackgroundModalOpen(true);
                      }
                    }}
                    className={`flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      isLayersOpen
                        ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700'
                    }`}
                    title="Ebenen-Zentrale: Alle Texte, WordArt, Formen, Bilder & Motive auf dieser Seite direkt auswählen und sortieren"
                  >
                    <Layers size={13} />
                    <span>Ebenen</span>
                    {pageElementCount > 0 && (
                      <span
                        className={`text-[10px] font-bold px-1.5 rounded-full ${
                          isLayersOpen
                            ? 'bg-white/25 text-white'
                            : 'bg-violet-100 text-violet-700'
                        }`}
                      >
                        {pageElementCount}
                      </span>
                    )}
                  </button>
                );
              })()}
            </div>

            {/* Right: Uniform Page/Zoom + Document Actions */}
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Page & Zoom Controls */}
              <div className="flex items-center gap-1.5 bg-[#F5F5F7] border border-[#E8E8ED] px-2 h-8 rounded-xl">
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => handlePageChange(currentPage - 1, 'top')}
                    disabled={currentPage <= 1}
                    className="p-1 rounded-lg hover:bg-white disabled:opacity-30 transition cursor-pointer"
                    title="Vorherige Seite (←)"
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <span className="text-xs font-semibold px-1 whitespace-nowrap">
                    {currentPage} / {numPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => handlePageChange(currentPage + 1, 'top')}
                    disabled={currentPage >= numPages}
                    className="p-1 rounded-lg hover:bg-white disabled:opacity-30 transition cursor-pointer"
                    title="Nächste Seite (→)"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>

                <div className="w-[1px] h-3.5 bg-gray-300" />

                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => setScale((s) => Math.max(0.6, s - 0.2))}
                    className="p-1 rounded-lg hover:bg-white transition cursor-pointer"
                    title="Verkleinern"
                  >
                    <ZoomOut size={14} />
                  </button>
                  <span className="text-[11px] font-mono w-9 text-center">
                    {Math.round(scale * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setScale((s) => Math.min(2.5, s + 0.2))}
                    className="p-1 rounded-lg hover:bg-white transition cursor-pointer"
                    title="Vergrößern"
                  >
                    <ZoomIn size={14} />
                  </button>
                </div>
              </div>

              {/* Document Title + Live Auto-Save Status */}
              <div className="flex items-center gap-1.5 bg-[#F5F5F7] border border-[#E8E8ED] rounded-xl px-2 h-8 focus-within:border-[#0071E3] focus-within:bg-white transition">
                <button
                  type="button"
                  onClick={() => setIsSaveModalOpen(true)}
                  className="text-emerald-600 hover:text-emerald-700 transition cursor-pointer shrink-0"
                  title={
                    lastAutoSavedAt
                      ? `Automatisch zwischengespeichert um ${lastAutoSavedAt.toLocaleTimeString('de-DE')}`
                      : 'Automatische Zwischenspeicherung aktiv'
                  }
                >
                  <CheckCircle2 size={14} />
                </button>
                <input
                  type="text"
                  value={documentTitle}
                  onChange={(e) => setDocumentTitle(e.target.value)}
                  placeholder="Dateiname..."
                  title="Dateiname hier direkt ändern oder im Speichern-Dialog festlegen"
                  className="bg-transparent text-xs font-semibold text-gray-800 focus:outline-none w-24 sm:w-28"
                />
                <span className="text-[11px] font-mono text-gray-400 select-none">.pdf</span>
              </div>

              {/* Search */}
              <button
                type="button"
                onClick={() => setShowSearchBar((s) => !s)}
                aria-pressed={showSearchBar}
                className={`flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  showSearchBar
                    ? 'bg-[#0071E3] text-white border-[#0071E3] shadow-sm'
                    : 'bg-[#F5F5F7] hover:bg-gray-200 text-[#1D1D1F] border-[#E8E8ED]'
                }`}
                title="Volltextsuche im Dokument (Cmd+F / Strg+F)"
              >
                <Search size={14} />
                <span>Suchen</span>
              </button>

              {/* Open / Switch Document */}
              <button
                type="button"
                onClick={() => setIsDocSwitcherOpen(true)}
                className="flex items-center gap-1.5 h-8 px-2.5 bg-[#F5F5F7] hover:bg-gray-200 text-[#1D1D1F] rounded-xl text-xs font-semibold border border-[#E8E8ED] transition cursor-pointer"
                title="Anderes PDF laden, leeres Dokument anlegen oder zur Startseite"
              >
                <FolderOpen size={14} />
                <span>Öffnen</span>
              </button>

              {/* Print */}
              <button
                type="button"
                onClick={handlePrint}
                disabled={isPrinting || exporting}
                className="flex items-center gap-1.5 h-8 px-2.5 bg-[#F5F5F7] hover:bg-gray-200 text-[#1D1D1F] rounded-xl text-xs font-semibold border border-[#E8E8ED] transition disabled:opacity-50 cursor-pointer"
                title="Dokument drucken (Cmd+P / Strg+P)"
              >
                {isPrinting ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />}
                <span>Drucken</span>
              </button>

              {/* Save */}
              <button
                type="button"
                onClick={() => setIsSaveModalOpen(true)}
                disabled={exporting}
                className="flex items-center gap-1.5 h-8 px-3 bg-[#0071E3] hover:bg-[#0077ED] text-white rounded-xl text-xs font-semibold shadow-sm transition disabled:opacity-60 cursor-pointer"
                title="Dokument benennen, Speicherort wählen oder als Projekt speichern (Cmd+S / Strg+S)"
              >
                {exporting ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                <span>Speichern…</span>
              </button>
            </div>
          </div>
          )}

          {/* Row 2: Contextual Feature Bar for the selected Main Category */}
          {!isSketchMode && activeCategory && (
            <div className="bg-[#F8F9FB] border-b border-[#DCE0E8] px-3 py-2 flex items-center justify-between gap-2 shadow-inner z-10">
              <div className="flex flex-wrap items-center gap-1.5">
                {activeCategory === 'text' && (
                  <>
                    <button
                      type="button"
                      aria-pressed={activeTool === 'add-text'}
                      onClick={() =>
                        setActiveTool(activeTool === 'add-text' ? 'select' : 'add-text')
                      }
                      className={`flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        activeTool === 'add-text'
                          ? 'bg-[#0071E3] text-white border-[#0071E3] shadow-sm'
                          : 'bg-white text-[#1D1D1F] border-[#E2E4EA] hover:border-[#0071E3]/40 hover:bg-blue-50/60 hover:text-[#0071E3]'
                      }`}
                      title="Klicke auf die Seite, um ein Textfeld zu platzieren und sofort loszuschreiben"
                    >
                      <Type size={14} />
                      <span>Textfeld</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingTextArt(null);
                        setIsTextArtModalOpen(true);
                      }}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-blue-50 to-indigo-50 hover:from-blue-100 hover:to-indigo-100 text-[#0071E3] border border-blue-200/80 shadow-xs transition cursor-pointer"
                      title="TextArt & WordArt Studio: Gebogene Schriftzüge, 3D-Effekte, Farbverläufe & Foto-in-Buchstaben"
                    >
                      <Sparkles size={14} className="text-[#0071E3]" />
                      <span>TextArt</span>
                    </button>

                    <div className="w-[1px] h-5 bg-gray-300/80 mx-0.5" />

                    <button
                      type="button"
                      onClick={() => handleInsertListTemplate('heading')}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-[#0071E3]/40 hover:bg-blue-50/60 hover:text-[#0071E3] transition cursor-pointer"
                      title="Überschrift mit Textblock einfügen"
                    >
                      <Heading1 size={14} className="text-gray-700" />
                      <span>Überschrift</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleInsertListTemplate('checklist')}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-emerald-400/60 hover:bg-emerald-50/70 transition cursor-pointer"
                      title="Checkliste (☐ zum Abhaken) einfügen"
                    >
                      <ListChecks size={14} className="text-emerald-600" />
                      <span>Checkliste</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleInsertListTemplate('bullet')}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-[#0071E3]/40 hover:bg-blue-50/60 transition cursor-pointer"
                      title="Aufzählung (• Punkte) einfügen"
                    >
                      <List size={14} className="text-[#0071E3]" />
                      <span>Aufzählung</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleInsertListTemplate('numbered')}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-[#0071E3]/40 hover:bg-blue-50/60 transition cursor-pointer"
                      title="Nummerierte Liste (1. 2. 3.) einfügen"
                    >
                      <ListOrdered size={14} className="text-[#0071E3]" />
                      <span>Nummeriert</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleInsertListTemplate('date')}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-[#0071E3]/40 hover:bg-blue-50/60 transition cursor-pointer"
                      title="Aktuelles Tagesdatum einfügen"
                    >
                      <Calendar size={14} className="text-gray-700" />
                      <span>Tagesdatum</span>
                    </button>

                    <div className="w-[1px] h-5 bg-gray-300/80 mx-0.5" />

                    <button
                      type="button"
                      onClick={handlePasteFromToolbar}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-[#0071E3]/40 hover:bg-blue-50/60 hover:text-[#0071E3] transition cursor-pointer"
                      title="Kopierten Text aus der Zwischenablage direkt auf die Seite einfügen (Cmd+V / Strg+V)"
                    >
                      <ClipboardPaste size={14} />
                      <span>Einfügen</span>
                    </button>
                  </>
                )}

                {activeCategory === 'shapes' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleInsertShape('check', '#107C41')}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-emerald-400/60 hover:bg-emerald-50/70 transition cursor-pointer"
                      title="Grünes Häkchen (✓) einfügen"
                    >
                      <Check size={14} className="text-emerald-600 stroke-[3]" />
                      <span>Häkchen</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleInsertShape('cross', '#E02020')}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-red-400/60 hover:bg-red-50/70 transition cursor-pointer"
                      title="Rotes Kreuzchen (✗) einfügen"
                    >
                      <X size={14} className="text-red-600 stroke-[3]" />
                      <span>Kreuz</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleInsertShape('rect', '#E02020')}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-[#0071E3]/40 hover:bg-blue-50/60 transition cursor-pointer"
                      title="Rahmen / Kasten einfügen"
                    >
                      <Square size={14} className="text-red-600" />
                      <span>Rahmen</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleInsertShape('circle', '#E02020')}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-[#0071E3]/40 hover:bg-blue-50/60 transition cursor-pointer"
                      title="Kreis / Markierung einfügen"
                    >
                      <Circle size={14} className="text-red-600" />
                      <span>Kreis</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleInsertShape('arrow', '#0071E3')}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-[#0071E3]/40 hover:bg-blue-50/60 transition cursor-pointer"
                      title="Pfeil einfügen"
                    >
                      <ArrowRight size={14} className="text-[#0071E3]" />
                      <span>Pfeil</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleInsertShape('line', '#334155', {
                          strokeWidth: 2,
                          width: 0.45,
                          height: 0.03,
                        })
                      }
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-[#0071E3]/40 hover:bg-blue-50/60 transition cursor-pointer"
                      title="Trennlinie einfügen (durchgezogen, gestrichelt oder gepunktet, frei drehbar)"
                    >
                      <Minus size={14} className="text-slate-700" />
                      <span>Linie</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleInsertTable}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-teal-400/60 hover:bg-teal-50/60 hover:text-teal-800 transition cursor-pointer"
                      title="Frei bearbeitbare Tabelle / Planer-Raster einfügen (Spalten, Zeilen, Farben & Inhalte anpassbar)"
                    >
                      <Table2 size={14} className="text-teal-600" />
                      <span>Tabelle</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleInsertShape('rect', '#000000', {
                          isFilled: true,
                          strokeWidth: 0,
                          x: 0,
                          y: 0,
                          width: 1.0,
                          height: 0.28,
                        })
                      }
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-[#0071E3]/40 hover:bg-blue-50/60 transition cursor-pointer"
                      title="Hintergrund-Balken (100% Breite, Oben) einfügen"
                    >
                      <span className="w-3.5 h-3.5 bg-black rounded-sm border border-gray-400 shrink-0" />
                      <span>Kopfbalken</span>
                    </button>

                    {/* Design-Formen Picker (11 neue frei färbbare Formen) */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setIsDesignShapesOpen((v) => !v)}
                        className={`flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                          isDesignShapesOpen
                            ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                            : 'bg-white text-[#1D1D1F] border-[#E2E4EA] hover:border-violet-400/60 hover:bg-violet-50 hover:text-violet-700'
                        }`}
                        title="Design-Formen (Kapsel, Rundbogen, Hinweis-Box, Stern, Siegel, Herz …) mit vollem Farb- & Verlaufssystem"
                      >
                        <Sparkles size={13} className={isDesignShapesOpen ? 'text-white' : 'text-violet-600'} />
                        <span>Design-Formen</span>
                        <ChevronDown size={12} />
                      </button>

                      {isDesignShapesOpen && (
                        <div className="absolute left-0 top-full mt-2 w-80 p-3 rounded-2xl bg-white border border-slate-200 shadow-2xl z-50">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-bold text-slate-800">Design-Form einfügen</span>
                            <span className="text-[10px] text-slate-400">Frei färbbar &amp; Verlauf</span>
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {EXTENDED_DESIGN_SHAPES.map((shapeDef) => (
                              <button
                                key={shapeDef.id}
                                type="button"
                                onClick={() => {
                                  handleInsertShape(shapeDef.id, shapeDef.defaultColor, {
                                    isFilled: true,
                                    fillColor: shapeDef.defaultFill,
                                    strokeWidth: 2,
                                    width: shapeDef.width,
                                    height: shapeDef.height,
                                  });
                                  setIsDesignShapesOpen(false);
                                }}
                                className="flex flex-col items-center gap-1 p-2 rounded-xl border border-slate-200 hover:border-violet-400 hover:bg-violet-50/50 transition cursor-pointer"
                              >
                                <svg viewBox="0 0 44 30" className="w-10 h-7">
                                  <path
                                    d={buildExtendedShapeSvgPath(shapeDef.id, 44, 30, 2.5)}
                                    fill={shapeDef.defaultFill}
                                    stroke={shapeDef.defaultColor}
                                    strokeWidth="1.8"
                                    strokeLinejoin="round"
                                  />
                                </svg>
                                <span className="text-[10px] font-medium text-slate-700 text-center leading-tight">
                                  {shapeDef.label}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="w-[1px] h-5 bg-gray-300/80 mx-0.5" />

                    <button
                      type="button"
                      onClick={enterSketchMode}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer bg-white text-[#1D1D1F] border-[#E2E4EA] hover:border-[#0071E3]/40 hover:bg-blue-50/60 hover:text-[#0071E3]"
                      title="Vollbild-Zeichenmodus für Apple Pencil, Stifte, Radiergummi, Lineal, Papier-Lineaturen & Form-Erkennung"
                    >
                      <Pencil size={14} />
                      <span>Freihand-Stift</span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={activeTool === 'add-highlight'}
                      onClick={() =>
                        setActiveTool(
                          activeTool === 'add-highlight' ? 'select' : 'add-highlight'
                        )
                      }
                      className={`flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        activeTool === 'add-highlight'
                          ? 'bg-amber-400 text-amber-950 border-amber-500 shadow-sm'
                          : 'bg-white text-[#1D1D1F] border-[#E2E4EA] hover:border-amber-400/70 hover:bg-amber-50'
                      }`}
                      title="Textmarker auf der Seite platzieren"
                    >
                      <Highlighter size={14} />
                      <span>Textmarker</span>
                    </button>
                  </>
                )}

                {activeCategory === 'media' && (
                  <>
                    <button
                      type="button"
                      onClick={() => document.getElementById('image-upload-editor')?.click()}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-[#0071E3]/40 hover:bg-blue-50/60 hover:text-[#0071E3] transition cursor-pointer"
                      title="Bild, Foto, Logo oder Screenshot einfügen (frei platzierbar & skalierbar)"
                    >
                      <ImageIcon size={14} className="text-[#0071E3]" />
                      <span>Bild / Foto</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsStampModalOpen(true)}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-emerald-400/60 hover:bg-emerald-50/70 hover:text-emerald-700 transition cursor-pointer"
                      title="Firmenstempel (FREIGEGEBEN, BEZAHLT, GEPRÜFT, VERTRAULICH) mit Datum einfügen"
                    >
                      <Stamp size={14} className="text-emerald-600" />
                      <span>Stempel</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsSignatureModalOpen(true)}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-[#0071E3]/40 hover:bg-blue-50/60 hover:text-[#0071E3] transition cursor-pointer"
                      title="Unterschrift zeichnen, tippen oder aus gespeicherten Signaturen einfügen"
                    >
                      <PenTool size={14} className="text-gray-700" />
                      <span>Signatur</span>
                    </button>
                  </>
                )}

                {activeCategory === 'design' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setDesignSidebarTab('color');
                        setIsBackgroundModalOpen((open) => (open && designSidebarTab === 'color' ? false : true));
                      }}
                      className={`flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        (isBackgroundModalOpen && designSidebarTab !== 'templates') ||
                        (pageBackgrounds[currentPage] &&
                        pageBackgrounds[currentPage] !== '#FFFFFF')
                          ? 'bg-purple-100 text-purple-900 border-purple-300 shadow-xs'
                          : 'bg-white text-[#1D1D1F] border-[#E2E4EA] hover:border-purple-400/60 hover:bg-purple-50 hover:text-purple-700'
                      }`}
                      title="Seitenhintergrund mit Farben, Verläufen und Festmotiven direkt neben dem Dokument gestalten"
                    >
                      <Palette
                        size={14}
                        className={
                          pageBackgrounds[currentPage] &&
                          pageBackgrounds[currentPage] !== '#FFFFFF'
                            ? 'text-purple-700'
                            : 'text-purple-600'
                        }
                      />
                      <span>Hintergrund & Motive</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDesignSidebarTab('templates');
                        setMotifEditOnPage(false);
                        setIsBackgroundModalOpen((open) => (open && designSidebarTab === 'templates' ? false : true));
                      }}
                      className={`flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        isBackgroundModalOpen && designSidebarTab === 'templates'
                          ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                          : 'bg-white text-[#1D1D1F] border-[#E2E4EA] hover:border-violet-400/60 hover:bg-violet-50 hover:text-violet-700'
                      }`}
                      title="Karten- und Druckvorlagen mit Falt- und Schneidelinien wählen"
                    >
                      <LayoutTemplate size={14} className={isBackgroundModalOpen && designSidebarTab === 'templates' ? 'text-white' : 'text-violet-600'} />
                      <span>Karten & Vorlagen</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsDecorationsModalOpen(true)}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-indigo-400/60 hover:bg-indigo-50 hover:text-indigo-700 transition cursor-pointer"
                      title="Seitenzahlen, Kopf-/Fußzeile oder Wasserzeichen auf alle Seiten anwenden"
                    >
                      <Hash size={14} className="text-indigo-600" />
                      <span>Seitenzahlen & Wasserzeichen</span>
                    </button>

                    <div className="w-[1px] h-5 bg-gray-300/80 mx-0.5" />

                    <button
                      type="button"
                      aria-pressed={guidesEnabled}
                      onClick={() => {
                        localStorage.setItem(
                          'pdf_tool_alignment_guides',
                          guidesEnabled ? 'off' : 'on'
                        );
                        setGuidesEnabled(!guidesEnabled);
                      }}
                      className={`flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        guidesEnabled
                          ? 'bg-purple-100 text-purple-900 border-purple-300 shadow-xs'
                          : 'bg-white text-[#1D1D1F] border-[#E2E4EA] hover:border-purple-400/60 hover:bg-purple-50'
                      }`}
                      title="Beim Verschieben an Kanten und Mittellinien einrasten. Alt gedrückt halten, um frei zu verschieben."
                    >
                      <Magnet size={14} className={guidesEnabled ? 'text-purple-700' : 'text-gray-500'} />
                      <span>Hilfslinien: {guidesEnabled ? 'An' : 'Aus'}</span>
                    </button>

                    <div className="w-[1px] h-5 bg-gray-300/80 mx-0.5" />

                    <button
                      type="button"
                      onClick={handleAddBlankPage}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-[#0071E3]/40 hover:bg-blue-50/60 hover:text-[#0071E3] transition cursor-pointer"
                      title="Fügt eine leere A4-Seite am Ende des Dokuments ein"
                    >
                      <Plus size={14} className="text-[#0071E3]" />
                      <span>Leere Seite</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRotatePage(currentPage)}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-[#0071E3]/40 hover:bg-blue-50/60 hover:text-[#0071E3] transition cursor-pointer"
                      title="Aktuelle Seite um 90° drehen"
                    >
                      <RotateCw size={14} />
                      <span>90° drehen</span>
                    </button>
                  </>
                )}

                {activeCategory === 'protect' && (
                  <>
                    <button
                      type="button"
                      aria-pressed={activeTool === 'add-redaction'}
                      onClick={() =>
                        setActiveTool(
                          activeTool === 'add-redaction' ? 'select' : 'add-redaction'
                        )
                      }
                      className={`flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        activeTool === 'add-redaction'
                          ? 'bg-red-600 text-white border-red-600 shadow-sm'
                          : 'bg-white text-[#1D1D1F] border-[#E2E4EA] hover:border-red-400/60 hover:bg-red-50 hover:text-red-700'
                      }`}
                      title="Schwärzen & unkenntlich machen: Balken, Verpixeln, Weichzeichnen oder Milchglas – wird beim Speichern unwiderruflich eingebrannt"
                    >
                      <ShieldAlert size={14} className={activeTool === 'add-redaction' ? '' : 'text-red-600'} />
                      <span>Schwärzen</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsRedactSearchOpen(true)}
                      disabled={!pdfDoc}
                      className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#E2E4EA] hover:border-red-400/60 hover:bg-red-50 hover:text-red-700 transition disabled:opacity-40 cursor-pointer"
                      title="Text suchen und schwärzen: Namen, IBANs, E-Mail-Adressen, Telefonnummern oder Daten im ganzen PDF finden und auf einmal schwärzen"
                    >
                      <ScanSearch size={14} className="text-red-600" />
                      <span>Suchen & schwärzen</span>
                    </button>

                    <div className="w-[1px] h-5 bg-gray-300/80 mx-0.5" />

                    <button
                      type="button"
                      aria-pressed={activeTool === 'add-form'}
                      onClick={() =>
                        setActiveTool(activeTool === 'add-form' ? 'select' : 'add-form')
                      }
                      className={`flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        activeTool === 'add-form'
                          ? 'bg-[#0071E3] text-white border-[#0071E3] shadow-sm'
                          : 'bg-white text-[#1D1D1F] border-[#E2E4EA] hover:border-[#0071E3]/40 hover:bg-blue-50/60 hover:text-[#0071E3]'
                      }`}
                      title="Ausfüllbares Textfeld im PDF platzieren"
                    >
                      <TextCursorInput size={14} />
                      <span>Formularfeld</span>
                    </button>

                    {formFields.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setIsFormModalOpen(true)}
                        className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-bold bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-300 transition shadow-xs cursor-pointer"
                        title="Erkannte PDF-Formularfelder ausfüllen & schreibschützen"
                      >
                        <ClipboardList size={14} />
                        <span>Formular ausfüllen ({formFields.length})</span>
                      </button>
                    )}
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => setActiveCategory(null)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-200/70 transition shrink-0 cursor-pointer"
                title="Werkzeugleiste einklappen"
              >
                <X size={15} />
              </button>
            </div>
          )}

          {/* Collapsible Fulltext Search Bar */}
          {!isSketchMode && showSearchBar && (
            <div className="bg-white border-b border-gray-200 px-6 py-2 flex flex-wrap items-center justify-between gap-3 shadow-sm z-20">
              <form onSubmit={handleRunSearch} className="flex items-center gap-2 flex-1 max-w-md">
                <Search size={15} className="text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Begriff im gesamten PDF suchen..."
                  autoFocus
                  className="flex-1 text-xs px-3 py-1.5 rounded-xl border border-gray-300 focus:outline-none focus:border-[#0071E3]"
                />
                <button
                  type="submit"
                  disabled={searching}
                  className="px-3 py-1.5 bg-[#0071E3] text-white rounded-xl text-xs font-semibold"
                >
                  {searching ? 'Suche...' : 'Suchen'}
                </button>
              </form>

              <div className="flex items-center gap-2 overflow-x-auto">
                {searchResults.length > 0 ? (
                  searchResults.map((hit, idx) => (
                    <button
                      key={idx}
                      onClick={() => setCurrentPage(hit.page)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition shrink-0 ${
                        currentPage === hit.page
                          ? 'bg-blue-50 border-[#0071E3] text-[#0071E3]'
                          : 'bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100'
                      }`}
                      title={hit.snippet}
                    >
                      Seite {hit.page}
                    </button>
                  ))
                ) : searchQuery.trim() && !searching ? (
                  <span className="text-xs text-gray-400">Keine Treffer</span>
                ) : null}

                <button
                  onClick={() => setShowSearchBar(false)}
                  className="p-1 text-gray-400 hover:text-gray-700"
                >
                  <X size={15} />
                </button>
              </div>
            </div>
          )}

          {/* Active Tool Banner */}
          {!isSketchMode && activeTool !== 'select' && (
            <div className="bg-[#0071E3] text-white text-xs font-medium py-1.5 px-4 text-center shadow-inner flex items-center justify-center gap-3">
              <span>
                {activeTool === 'add-text' &&
                  'Klicke auf die PDF-Seite, um das Textfeld zu platzieren.'}
                {activeTool === 'add-form' && 'Klicke auf die Seite, um ein ausfüllbares Formularfeld zu platzieren.'}
                {activeTool === 'add-highlight' &&
                  'Klicke auf die Stelle im PDF, die du mit dem Textmarker hervorheben möchtest.'}
                {activeTool === 'add-redaction' &&
                  'Klicke auf den sensiblen Bereich. Danach kannst du die Methode wählen (Balken, Verpixeln, Weichzeichnen, Milchglas) – beim Speichern wird alles unlesbar eingebrannt.'}
              </span>
              <button
                onClick={() => setActiveTool('select')}
                className="underline font-bold hover:opacity-80"
              >
                Fertig / Abbrechen
              </button>
            </div>
          )}

          {/* Main Workspace (Sidebar Thumbnails + Canvas Area) */}
          <div className="flex-1 flex overflow-hidden">
            {/* Sidebar with page management (hidden in Full-Screen Sketch Mode) */}
            {!isSketchMode && (
            <div className="w-52 bg-white border-r border-[#E8E8ED] overflow-y-auto p-3 hidden sm:flex flex-col gap-3">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                  Seiten ({numPages})
                </span>
                <button
                  onClick={() => handleRotatePage(currentPage)}
                  className="flex items-center gap-1 text-[11px] font-semibold text-gray-600 hover:text-[#0071E3] px-1.5 py-0.5 rounded hover:bg-gray-100 transition"
                  title="Aktuelle Seite um 90° drehen"
                >
                  <RotateCw size={12} />
                  <span>90°</span>
                </button>
              </div>

              <div className="flex flex-col gap-1.5 pb-2 border-b border-gray-100">
                <button
                  onClick={handleAddBlankPage}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 bg-blue-50 hover:bg-blue-100 text-[#0071E3] rounded-xl text-xs font-semibold transition"
                  title="Fügt eine leere A4-Seite am Ende des Dokuments ein"
                >
                  <Plus size={14} />
                  <span>Leere Seite</span>
                </button>

                <label className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 bg-gray-50 hover:bg-gray-100 text-gray-700 rounded-xl text-xs font-semibold cursor-pointer transition border border-gray-200/60">
                  <FileStack size={14} />
                  <span>PDF anhängen</span>
                  <input
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.[0]) handleAppendSecondPdf(e.target.files[0]);
                    }}
                  />
                </label>

                {onOpenMergeTab && (
                  <button
                    onClick={onOpenMergeTab}
                    className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded-xl text-xs font-semibold transition border border-purple-200/60"
                  >
                    <FileStack size={14} />
                    <span>Seiten sortieren ({numPages})</span>
                  </button>
                )}
              </div>

              {/* Pages List (mit echten gerenderten Thumbnails) */}
              <div className="flex flex-col gap-2.5">
                {Array.from({ length: numPages }, (_, i) => i + 1).map((pNum) => {
                  const thumb = pageThumbnails[pNum];
                  const isCurrent = currentPage === pNum;
                  return (
                    <div
                      key={pNum}
                      className={`relative p-2 rounded-xl flex flex-col items-center border-2 transition group ${
                        isCurrent
                          ? 'border-sky-500 bg-sky-50/60 shadow-xs'
                          : 'border-transparent hover:bg-slate-100'
                      }`}
                    >
                      <button
                        onClick={() => handlePageChange(pNum, 'top')}
                        className="w-full flex flex-col items-center cursor-pointer"
                      >
                        <div
                          className="w-24 aspect-[1/1.38] border border-slate-200 rounded-md overflow-hidden flex items-center justify-center shadow-xs transition-colors bg-white"
                          style={{
                            backgroundColor: asDesign(pageBackgrounds[pNum] || '#FFFFFF').start,
                          }}
                        >
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={`Vorschau Seite ${pNum}`}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <FileText
                              size={22}
                              className={
                                pageBackgrounds[pNum] && pageBackgrounds[pNum] !== '#FFFFFF'
                                  ? 'text-white/60'
                                  : isCurrent
                                  ? 'text-sky-600'
                                  : 'text-slate-300'
                              }
                            />
                          )}
                        </div>
                        <span className={`text-xs mt-1.5 ${isCurrent ? 'font-bold text-sky-700' : 'font-medium text-slate-600'}`}>
                          Seite {pNum}
                        </span>
                      </button>

                      {/* Rotate & Delete Page Buttons */}
                      <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRotatePage(pNum);
                          }}
                          className="p-1 rounded-md bg-white/95 hover:bg-sky-50 text-slate-500 hover:text-sky-600 shadow-sm border border-slate-200 cursor-pointer"
                          title={`Seite ${pNum} drehen`}
                        >
                          <RotateCw size={12} />
                        </button>

                        {numPages > 1 && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeletePage(pNum);
                            }}
                            className="p-1 rounded-md bg-white/95 hover:bg-rose-50 text-slate-400 hover:text-rose-600 shadow-sm border border-slate-200 cursor-pointer"
                            title={`Seite ${pNum} löschen`}
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>

                      {annotations.some((a) => a.pageNumber === pNum) && (
                        <span
                          className="absolute bottom-2 left-2 w-2 h-2 rounded-full bg-sky-500"
                          title="Enthält Bearbeitungen"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            )}

            {/* PDF Viewport Wrapper (Contains scroll area + floating page navigation controls) */}
            <div className="flex-1 flex flex-col relative overflow-hidden bg-[#E5E5EA]">
              {/* PDF Viewport Scroll Area with Mousewheel / Trackpad Boundary Paging */}
              <div
                ref={viewportScrollRef}
                onWheel={handleViewportWheel}
                className={`flex-1 overflow-auto flex items-start justify-center select-none overscroll-none ${
                  isSketchMode ? 'p-3 sm:p-4' : 'p-8'
                }`}
                onClick={() => setSelectedAnnId(null)}
                onDragOver={handleDragOver}
                onDrop={handleViewportDrop}
              >
                <div
                  ref={pageContainerRef}
                  onClick={handlePageClick}
                  onDragOver={handleDragOver}
                  onDrop={handleViewportDrop}
                  className={`relative shadow-2xl rounded-sm transition-colors ${
                    activeTool !== 'select' && !(isSketchMode && sketchSubTool === 'select')
                      ? 'cursor-crosshair'
                      : 'cursor-default'
                  } ${isSketchMode ? 'touch-none' : ''}`}
                  style={{
                    width: canvasDimensions.width || 'auto',
                    height: canvasDimensions.height || 'auto',
                    backgroundColor: asDesign(pageBackgrounds[currentPage] || '#FFFFFF').start,
                  }}
                >
                  {/* Mozilla PDF.js Canvas */}
                  <canvas
                    ref={canvasRef}
                    className="block"
                    style={{
                      width: canvasDimensions.width, height: canvasDimensions.height,
                      backgroundColor: asDesign(pageBackgrounds[currentPage] || '#FFFFFF').start,
                    }}
                  />

                  {/* Live Smooth Freehand Stroke or Snapped Hold-to-Shape Preview */}
                  {isDrawingStroke && snappedShapePreview && (
                    <svg className="absolute inset-0 w-full h-full pointer-events-none z-40">
                      {snappedShapePreview.kind === 'line' && (
                        <line
                          x1={snappedShapePreview.start.x * canvasDimensions.width}
                          y1={snappedShapePreview.start.y * canvasDimensions.height}
                          x2={snappedShapePreview.end.x * canvasDimensions.width}
                          y2={snappedShapePreview.end.y * canvasDimensions.height}
                          stroke={freehandColor}
                          strokeWidth={Math.max(1.5, freehandStrokeWidth * (scale || 1))}
                          strokeLinecap="round"
                        />
                      )}
                      {snappedShapePreview.kind === 'rect' && (
                        <rect
                          x={snappedShapePreview.x * canvasDimensions.width}
                          y={snappedShapePreview.y * canvasDimensions.height}
                          width={snappedShapePreview.width * canvasDimensions.width}
                          height={snappedShapePreview.height * canvasDimensions.height}
                          fill="none"
                          stroke={freehandColor}
                          strokeWidth={Math.max(1.5, freehandStrokeWidth * (scale || 1))}
                        />
                      )}
                      {snappedShapePreview.kind === 'circle' && (
                        <ellipse
                          cx={(snappedShapePreview.x + snappedShapePreview.width / 2) * canvasDimensions.width}
                          cy={(snappedShapePreview.y + snappedShapePreview.height / 2) * canvasDimensions.height}
                          rx={(snappedShapePreview.width / 2) * canvasDimensions.width}
                          ry={(snappedShapePreview.height / 2) * canvasDimensions.height}
                          fill="none"
                          stroke={freehandColor}
                          strokeWidth={Math.max(1.5, freehandStrokeWidth * (scale || 1))}
                        />
                      )}
                      {snappedShapePreview.kind === 'triangle' && (
                        <polygon
                          points={`${((snappedShapePreview.x + snappedShapePreview.width / 2) * canvasDimensions.width).toFixed(1)},${(snappedShapePreview.y * canvasDimensions.height).toFixed(1)} ${((snappedShapePreview.x + snappedShapePreview.width) * canvasDimensions.width).toFixed(1)},${((snappedShapePreview.y + snappedShapePreview.height) * canvasDimensions.height).toFixed(1)} ${(snappedShapePreview.x * canvasDimensions.width).toFixed(1)},${((snappedShapePreview.y + snappedShapePreview.height) * canvasDimensions.height).toFixed(1)}`}
                          fill="none"
                          stroke={freehandColor}
                          strokeWidth={Math.max(1.5, freehandStrokeWidth * (scale || 1))}
                          strokeLinejoin="round"
                        />
                      )}
                    </svg>
                  )}

                  {isDrawingStroke && snappedShapePreview && (
                    <div className="absolute top-3 left-1/2 -translate-x-1/2 z-50 px-3 py-1 rounded-full bg-[#0071E3] text-white text-xs font-bold shadow-lg pointer-events-none">
                      {snappedShapePreview.kind === 'rect' && 'Rechteck erkannt ✓'}
                      {snappedShapePreview.kind === 'circle' && 'Kreis erkannt ✓'}
                      {snappedShapePreview.kind === 'triangle' && 'Dreieck erkannt ✓'}
                      {snappedShapePreview.kind === 'line' && 'Gerade Linie erkannt ✓'}
                    </div>
                  )}

                  {isDrawingStroke && !snappedShapePreview && currentStrokePoints.length > 1 && (
                    <svg
                      className="absolute inset-0 w-full h-full pointer-events-none z-40"
                      style={{
                        mixBlendMode: sketchSubTool === 'highlighter' ? 'multiply' : undefined,
                      }}
                    >
                      <path
                        d={
                          sketchSubTool === 'line' && currentStrokePoints.length === 2
                            ? `M ${(currentStrokePoints[0].x * canvasDimensions.width).toFixed(2)} ${(currentStrokePoints[0].y * canvasDimensions.height).toFixed(2)} L ${(currentStrokePoints[1].x * canvasDimensions.width).toFixed(2)} ${(currentStrokePoints[1].y * canvasDimensions.height).toFixed(2)}`
                            : buildSmoothStrokeSvgPath(
                                currentStrokePoints,
                                canvasDimensions.width,
                                canvasDimensions.height
                              )
                        }
                        fill="none"
                        stroke={freehandColor}
                        strokeOpacity={
                          sketchSubTool === 'highlighter'
                            ? 0.38
                            : sketchSubTool === 'brush'
                            ? 0.85
                            : 1
                        }
                        strokeWidth={Math.max(1, freehandStrokeWidth * (scale || 1))}
                        strokeLinecap={sketchSubTool === 'highlighter' ? 'butt' : 'round'}
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}

                  {/* Overlaid Interactive Annotations Layer */}
                  {canvasDimensions.width > 0 && (
                    <AnnotationLayer
                      guidesEnabled={guidesEnabled}
                      pageNumber={currentPage}
                      pageWidth={canvasDimensions.width}
                      pageHeight={canvasDimensions.height}
                      scale={scale}
                      annotations={annotations}
                      onUpdateAnnotation={handleUpdateAnnotation}
                      onDeleteAnnotation={handleDeleteAnnotation}
                      onDuplicateAnnotation={handleDuplicateAnnotation}
                      onReorderAnnotation={handleReorderAnnotation}
                      onEditTextArt={handleEditTextArt}
                      selectedAnnotationId={isDrawingOverlayActive ? null : selectedAnnId}
                      onSelectAnnotation={setSelectedAnnId}
                      pageCanvas={canvasRef.current}
                      pageRenderVersion={pageRenderVersion}
                    />
                  )}

                  {/* Interactive Background Motif Direct-Edit Overlay */}
                  {isMotifOverlayActive && (
                    <BackgroundMotifOverlay
                      design={currentDesign}
                      pageWidth={canvasDimensions.width}
                      pageHeight={canvasDimensions.height}
                      guidesEnabled={guidesEnabled}
                      selectedIndex={selectedMotifIndex}
                      onSelectIndex={setSelectedMotifIndex}
                      onChangeDesign={handleLiveDesignChange}
                    />
                  )}

                  {/* Dedicated Full-Page Drawing Capture Shield (blocks accidental clicks on AnnotationLayer + prevents Safari pointercancel) */}
                  {isDrawingOverlayActive && (
                    <div
                      ref={sketchOverlayRef}
                      onPointerDown={handlePagePointerDown}
                      onPointerMove={handlePagePointerMove}
                      onPointerUp={handlePagePointerUp}
                      onPointerCancel={handlePagePointerUp}
                      onClick={(e) => e.stopPropagation()}
                      className="absolute inset-0 z-30 touch-none select-none cursor-crosshair"
                      style={{
                        touchAction: 'none',
                        WebkitUserSelect: 'none',
                        WebkitTouchCallout: 'none',
                      }}
                    >
                      {sketchSubTool === 'eraser' && eraserCursorPos && (
                        <div
                          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-rose-500 bg-rose-400/20"
                          style={{
                            left: `${eraserCursorPos.x}px`,
                            top: `${eraserCursorPos.y}px`,
                            width: `${Math.max(10, (eraserMode === 'precision' ? eraserRadius : 12) * 2 * (scale || 1))}px`,
                            height: `${Math.max(10, (eraserMode === 'precision' ? eraserRadius : 12) * 2 * (scale || 1))}px`,
                          }}
                        />
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Floating Left Arrow: Previous Page */}
              {numPages > 1 && currentPage > 1 && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePageChange(currentPage - 1, 'top');
                  }}
                  className="absolute left-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/90 hover:bg-white text-gray-700 hover:text-[#0071E3] shadow-xl border border-gray-200/80 flex items-center justify-center transition backdrop-blur-md hover:scale-110 active:scale-95 cursor-pointer group"
                  title="Vorherige Seite (← oder Bild ↑)"
                >
                  <ChevronLeft size={22} className="group-hover:-translate-x-0.5 transition" />
                </button>
              )}

              {/* Floating Right Arrow: Next Page */}
              {numPages > 1 && currentPage < numPages && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePageChange(currentPage + 1, 'top');
                  }}
                  className="absolute right-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/90 hover:bg-white text-gray-700 hover:text-[#0071E3] shadow-xl border border-gray-200/80 flex items-center justify-center transition backdrop-blur-md hover:scale-110 active:scale-95 cursor-pointer group"
                  title="Nächste Seite (→ oder Bild ↓)"
                >
                  <ChevronRight size={22} className="group-hover:translate-x-0.5 transition" />
                </button>
              )}

              {/* Floating Banner when Direct Motif Editing is active */}
              {isMotifOverlayActive && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-violet-700/95 text-white text-xs font-semibold shadow-lg backdrop-blur-md">
                  <Sparkles size={13} className="shrink-0" />
                  <span>Hintergrund-Motive direkt auf der Seite ziehen &amp; skalieren</span>
                  <button
                    type="button"
                    onClick={() => {
                      setMotifEditOnPage(false);
                      setSelectedMotifIndex(-1);
                    }}
                    className="px-2 py-0.5 rounded-full bg-white/20 hover:bg-white/30 text-white text-[11px] font-bold transition cursor-pointer"
                  >
                    Text bearbeiten
                  </button>
                </div>
              )}

              {/* Floating Bottom Pager Bar */}
              {numPages > 1 && (
                <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3.5 py-1.5 bg-white/90 backdrop-blur-md border border-gray-200/80 rounded-2xl shadow-xl select-none transition hover:bg-white">
                  <button
                    onClick={() => handlePageChange(currentPage - 1, 'top')}
                    disabled={currentPage <= 1}
                    className="p-1 rounded-xl hover:bg-gray-100 disabled:opacity-30 text-gray-700 disabled:hover:bg-transparent transition cursor-pointer"
                    title="Vorherige Seite (←)"
                  >
                    <ChevronLeft size={16} />
                  </button>

                  <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-800 px-1">
                    <span>Seite</span>
                    <input
                      type="number"
                      min={1}
                      max={numPages}
                      value={pageInputVal}
                      onChange={(e) => setPageInputVal(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          const p = parseInt(pageInputVal, 10);
                          if (!isNaN(p)) handlePageChange(p, 'top');
                        }
                      }}
                      onBlur={() => {
                        const p = parseInt(pageInputVal, 10);
                        if (!isNaN(p)) handlePageChange(p, 'top');
                        else setPageInputVal(String(currentPage));
                      }}
                      className="w-11 text-center bg-gray-100 focus:bg-white border border-gray-300 focus:border-[#0071E3] rounded-lg py-0.5 text-xs font-bold text-gray-900 focus:outline-none"
                    />
                    <span className="text-gray-400">von {numPages}</span>
                  </div>

                  <button
                    onClick={() => handlePageChange(currentPage + 1, 'top')}
                    disabled={currentPage >= numPages}
                    className="p-1 rounded-xl hover:bg-gray-100 disabled:opacity-30 text-gray-700 disabled:hover:bg-transparent transition cursor-pointer"
                    title="Nächste Seite (→)"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              )}
            </div>

            {/* Right Docked Design & Templates Inspector Sidebar */}
            {isBackgroundModalOpen && (
              <PageDesignSidebar
                currentPage={currentPage}
                numPages={numPages}
                design={currentDesign}
                activeTab={designSidebarTab}
                onChangeTab={setDesignSidebarTab}
                selectedMotifIndex={selectedMotifIndex}
                onSelectMotifIndex={setSelectedMotifIndex}
                motifEditOnPage={motifEditOnPage}
                onToggleMotifEditOnPage={setMotifEditOnPage}
                onChangeDesign={handleLiveDesignChange}
                onApplyToAllPages={() => handleApplyBackground(currentDesign, 'allPages')}
                onResetPage={() => {
                  handleResetBackground('currentPage');
                  setSelectedMotifIndex(-1);
                }}
                onClose={() => {
                  setIsBackgroundModalOpen(false);
                  setMotifEditOnPage(false);
                  setSelectedMotifIndex(-1);
                }}
                templatesContent={
                  <div className="space-y-4">
                    <AiTemplateGeneratorBox
                      isCurrentPageLandscape={canvasDimensions.width > canvasDimensions.height}
                      hasEditableContentOnPage={
                        annotations.some((a) => a.pageNumber === currentPage) ||
                        currentDesign.motifs.length > 0
                      }
                      onCreateNewDocFromBlueprint={handleCreateNewDocFromAiBlueprint}
                      onApplyBlueprintToCurrentPage={handleApplyAiBlueprintToCurrentPage}
                      getCurrentPageBlueprint={() =>
                        serializePageToBlueprint(
                          documentTitle,
                          canvasDimensions.width > canvasDimensions.height,
                          currentDesign,
                          annotations.filter((a) => a.pageNumber === currentPage)
                        )
                      }
                    />
                    <CardTemplatesPanel
                      currentPage={currentPage}
                      design={currentDesign}
                      isCurrentPageLandscape={canvasDimensions.width > canvasDimensions.height}
                      onChangeDesign={handleLiveDesignChange}
                      onRotateCurrentPage={() => handleRotatePage(currentPage)}
                      onStartPresetAsNewDoc={handleStartPresetAsNewDoc}
                      onApplyPresetDesignToPage={handleApplyPresetDesignToPage}
                    />
                  </div>
                }
                layersCount={
                  annotations.filter((a) => a.pageNumber === currentPage).length +
                  currentDesign.motifs.length
                }
                layersContent={
                  <PageLayersPanel
                    currentPage={currentPage}
                    pageAnnotations={annotations.filter((a) => a.pageNumber === currentPage)}
                    selectedAnnotationId={selectedAnnId}
                    motifs={currentDesign.motifs}
                    selectedMotifIndex={selectedMotifIndex}
                    backgroundLocked={currentDesign.locked}
                    onSelectAnnotation={(id) => {
                      setMotifEditOnPage(false);
                      setSelectedMotifIndex(-1);
                      setActiveTool('select');
                      setSelectedAnnId(id);
                    }}
                    onEditTextArt={handleEditTextArt}
                    onReorderAnnotation={handleReorderAnnotation}
                    onDuplicateAnnotation={handleDuplicateAnnotation}
                    onDeleteAnnotation={handleDeleteAnnotation}
                    onSelectMotif={(idx) => {
                      setSelectedAnnId(null);
                      setSelectedMotifIndex(idx);
                      setMotifEditOnPage(true);
                    }}
                    onDeleteMotif={(idx) => {
                      handleLiveDesignChange({
                        motifs: currentDesign.motifs.filter((_, i) => i !== idx),
                      });
                      setSelectedMotifIndex(-1);
                    }}
                    onOpenMotifSettings={(idx) => {
                      setSelectedAnnId(null);
                      setSelectedMotifIndex(idx);
                      setMotifEditOnPage(true);
                      setDesignSidebarTab('motifs');
                    }}
                  />
                }
              />
            )}
          </div>
        </div>
      )}

      {/* Signature Modal */}
      <SignatureModal
        isOpen={isSignatureModalOpen}
        onClose={() => setIsSignatureModalOpen(false)}
        onConfirmSignature={handleAddSignature}
      />

      {/* Company & Status Stamp Modal */}
      <StampModal
        isOpen={isStampModalOpen}
        onClose={() => setIsStampModalOpen(false)}
        onConfirmStamp={handleAddStamp}
      />

      {/* Interactive AcroForm Filler Modal */}
      <FormFillerModal
        isOpen={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        pdfBytes={pdfBytes}
        initialFields={formFields}
        onApplyFormChanges={(updatedBytes) => reloadPdfFromBuffer(updatedBytes, currentPage)}
      />

      {/* Page Numbers, Bates, Header/Footer & Watermarks Modal */}
      <PageDecorationsModal
        isOpen={isDecorationsModalOpen}
        onClose={() => setIsDecorationsModalOpen(false)}
        pdfBytes={pdfBytes}
        numPages={numPages}
        onApplyDecorations={(updatedBytes) => reloadPdfFromBuffer(updatedBytes, currentPage)}
      />

      {/* Page Background Sidebar is docked inside the editor viewport */}

      {/* Text suchen und schwärzen */}
      <TextSearchRedactModal
        isOpen={isRedactSearchOpen}
        pdfDoc={pdfDoc}
        onClose={() => setIsRedactSearchOpen(false)}
        onApply={handleApplyTextMatches}
      />

      {/* TextArt & WordArt Studio Modal */}
      <TextArtModal
        isOpen={isTextArtModalOpen}
        onClose={() => {
          setIsTextArtModalOpen(false);
          setEditingTextArt(null);
        }}
        onInsert={handleSaveTextArt}
        initialData={editingTextArt}
      />

      {/* Save & Rename Document Modal (PDF Export, Editable .pdftool Project, or Internal Draft) */}
      <SaveDocumentModal
        isOpen={isSaveModalOpen}
        onClose={() => setIsSaveModalOpen(false)}
        documentTitle={documentTitle}
        originalFileName={file?.name || 'Dokument.pdf'}
        annotationsCount={annotations.length}
        lastAutoSavedAt={lastAutoSavedAt}
        exporting={exporting}
        onSaveFinalPdf={handleExport}
        onSaveEditableProject={handleExportProject}
        onSaveDraftOnly={handleSaveDraftOnly}
        onPrint={handlePrint}
      />

      {/* Gemini AI Assistant Modal / Slide-Over */}
      <GeminiAiModal
        isOpen={isAiOpen}
        onClose={() => setAiOpen(false)}
        pdfBytes={pdfBytes}
        currentPage={currentPage}
        numPages={numPages}
        annotations={annotations}
        onInsertTextIntoPage={handleInsertTextFromAi}
        onInsertAsNewPage={handleInsertAsNewPageFromAi}
        onReplaceCurrentPage={handleReplaceCurrentPageWithAiText}
      />

      {/* Document Switcher Modal */}
      {isDocSwitcherOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-gray-100 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-blue-50 text-[#0071E3] flex items-center justify-center shrink-0">
                <FolderOpen size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-gray-900">Dokument wechseln</h3>
                <p className="text-xs text-gray-500">Dein aktueller Stand bleibt im Zwischenspeicher gesichert.</p>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <button
                onClick={() => {
                  setIsDocSwitcherOpen(false);
                  fileInputRef.current?.click();
                }}
                className="w-full flex items-center gap-3 p-3.5 rounded-2xl bg-blue-50 hover:bg-blue-100/70 text-[#0071E3] font-semibold text-xs transition text-left cursor-pointer"
              >
                <Upload size={18} className="shrink-0" />
                <div>
                  <div className="text-xs font-bold">Anderes PDF oder Projekt öffnen…</div>
                  <div className="text-[11px] text-blue-600/70 font-normal">Wähle eine neue Datei von deinem Computer</div>
                </div>
              </button>

              <button
                onClick={async () => {
                  setIsDocSwitcherOpen(false);
                  await handleCreateNewBlankPdf();
                  onGoToEditor?.();
                }}
                className="w-full flex items-center gap-3 p-3.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100/70 text-emerald-700 font-semibold text-xs transition text-left cursor-pointer"
              >
                <FilePlus size={18} className="shrink-0" />
                <div>
                  <div className="text-xs font-bold">Neues leeres A4-Dokument</div>
                  <div className="text-[11px] text-emerald-600 font-normal">Startet ein frisches leeres Blatt</div>
                </div>
              </button>

              <button
                onClick={() => {
                  setIsDocSwitcherOpen(false);
                  handleCloseDocument();
                  onGoHome?.();
                }}
                className="w-full flex items-center gap-3 p-3.5 rounded-2xl bg-gray-50 hover:bg-gray-100 text-gray-800 font-semibold text-xs transition text-left cursor-pointer"
              >
                <Home size={18} className="shrink-0" />
                <div>
                  <div className="text-xs font-bold">Zur Startseite zurückkehren</div>
                  <div className="text-[11px] text-gray-500 font-normal">Dokument schließen und Hauptmenü anzeigen</div>
                </div>
              </button>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setIsDocSwitcherOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-500 hover:bg-gray-100 transition cursor-pointer"
              >
                Abbrechen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
