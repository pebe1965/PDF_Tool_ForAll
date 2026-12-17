export interface TextAnnotation {
  id: string;
  type: 'text';
  pageNumber: number; // 1-indexed
  x: number; // normalized 0..1 or pixel relative to viewport
  y: number; // normalized 0..1
  text: string;
  fontSize: number;
  color: string; // e.g. '#000000', '#0071E3'
  width?: number;
  fontFamily?: 'Helvetica' | 'Times' | 'Courier' | 'Impact' | 'Arial Black' | 'Playfair Display' | 'Dancing Script' | 'Caveat' | 'Cinzel' | 'Montserrat' | string;
  isBold?: boolean;
  isItalic?: boolean;
  rotation?: number; // clockwise around the top-left corner
  textShadow?: boolean;
  shadowColor?: string;
  textAlign?: 'left' | 'center' | 'right';
  backgroundColor?: string; // 'transparent', '#FFFFFF', '#FEF08A'
  /** Zusätzlicher Buchstabenabstand in px (z. B. 2..12 für „M E N U“) */
  letterSpacing?: number;
  /** Zeilenabstand-Faktor (Standard 1.4, Bereich 1.0..2.2) */
  lineHeight?: number;
  /** Gemeinsame Gruppen-ID zum gemeinsamen Verschieben */
  groupId?: string;
}

export interface SignatureAnnotation {
  id: string;
  type: 'signature';
  pageNumber: number; // 1-indexed
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0..1 relative to page width
  height: number; // normalized 0..1 relative to page height
  dataUrl: string; // PNG base64
  groupId?: string;
}

export const IMAGE_CORNER_RADIUS = 6.5; // PDF points

export type ImageClipShape = 'rounded' | 'rect' | 'circle' | 'arch' | 'pill';

export interface ImageAnnotation {
  id: string;
  type: 'image';
  pageNumber: number; // 1-indexed
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0..1 relative to page width
  height: number; // normalized 0..1 relative to page height
  dataUrl: string; // PNG base64
  aspectRatio: number; // natural image width / height
  lockAspectRatio?: boolean;
  name?: string;
  /** Bild-Maske / Ausschnittform */
  clipShape?: ImageClipShape;
  /** Optionaler Fotorahmen */
  borderColor?: string;
  borderWidth?: number;
  /** Weicher Schlagschatten */
  shadow?: boolean;
  groupId?: string;
}

export interface HighlightAnnotation {
  id: string;
  type: 'highlight';
  pageNumber: number; // 1-indexed
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0..1
  height: number; // normalized 0..1
  color: string; // e.g. '#FACC15', '#4ADE80', '#F472B6', '#60A5FA'
  /** Stil: Textmarker (Standard), Unterstreichen oder Durchstreichen */
  style?: 'highlight' | 'underline' | 'strikeout';
  groupId?: string;
}

export interface RedactionAnnotation {
  id: string;
  type: 'redaction';
  pageNumber: number; // 1-indexed
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0..1
  height: number; // normalized 0..1
  label?: string; // optional label like 'DSGVO' or 'Geschwärzt'
  /** Art des Unkenntlichmachens; fehlt = schwarzer Balken (ältere Projekte) */
  method?: 'fill' | 'pixelate' | 'blur' | 'frosted';
  /** 1–100, für pixelate/blur/frosted */
  strength?: number;
  /** Farbe für method 'fill' */
  color?: string;
  /** Art der Füllung für Farbbalken ('solid' | 'gradient') */
  fillType?: 'solid' | 'gradient';
  /** Zweite Farbe für Farbverlauf beim Farbbalken */
  fillColorEnd?: string;
  /** Winkel des Farbverlaufs in Grad (0..360) */
  fillGradientAngle?: number;
  /** Deckkraft für Farbbalken in Prozent (0..100, Standard 100) */
  fillOpacity?: number;
  groupId?: string;
}

export interface ShapePoint {
  x: number; // relative to shape box (0..1, can slightly exceed when dragging)
  y: number;
}

export type ShapeType =
  | 'check'
  | 'cross'
  | 'rect'
  | 'circle'
  | 'arrow'
  | 'triangle'
  | 'pill'
  | 'pill-right'
  | 'pill-left'
  | 'arch'
  | 'callout'
  | 'parallelogram'
  | 'diamond'
  | 'hexagon'
  | 'star'
  | 'badge'
  | 'heart'
  | 'line';

export interface ShapeAnnotation {
  id: string;
  type: 'shape';
  pageNumber: number; // 1-indexed
  shapeType: ShapeType;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0..1
  height: number; // normalized 0..1
  color: string; // hex color (stroke / main)
  strokeWidth?: number; // continuous px (0..24)
  isFilled?: boolean;
  fillColor?: string;
  /** Eckenradius für Rechteck (in px bei scale=1, 0..100) */
  borderRadius?: number;
  /** Art der Füllung für Formen */
  fillType?: 'solid' | 'gradient';
  /** Zweite Farbe für Farbverlauf */
  fillColorEnd?: string;
  /** Winkel des Farbverlaufs in Grad (0..360) */
  fillGradientAngle?: number;
  /** Deckkraft der Füllung in Prozent (0..100) */
  fillOpacity?: number;
  /** Drehung in Grad (-180..180) */
  rotation?: number;
  /** Optionaler Offset-/Schlagschatten (z. B. Infografik-Karten) */
  hasShadow?: boolean;
  /** Linienstil für shapeType === 'line' */
  lineStyle?: 'solid' | 'dashed' | 'dotted';
  /** Pfeilrichtung: 'end' (→), 'start' (←), 'both' (↔) */
  arrowDirection?: 'end' | 'start' | 'both';
  /** Verformbare Kontrollpunkte für Pfeile (relativ zur Box 0..1) */
  arrowPoints?: ShapePoint[];
  /** Weiche Kurve durch Kontrollpunkte (true) oder gerade Segmente (false) */
  arrowCurved?: boolean;
  groupId?: string;
}

export type PenToolKind = 'pen' | 'highlighter' | 'brush' | 'line';

export interface FreehandDrawingAnnotation {
  id: string;
  type: 'drawing';
  pageNumber: number;
  points: { x: number; y: number }[]; // normalized 0..1
  color: string;
  strokeWidth: number;
  /** Stift-Art: 'pen' (Kugelschreiber), 'highlighter' (Marker), 'brush' (Pinsel/Füller), 'line' (gerade Linie) */
  tool?: PenToolKind;
  /** Deckkraft 0..1 (Standard 1, Marker ~0.38, Pinsel ~0.85) */
  opacity?: number;
}

export interface TextArtAnnotation {
  id: string;
  type: 'textart';
  pageNumber: number; // 1-indexed
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0..1
  height: number; // normalized 0..1
  text: string;
  fontFamily: string; // 'Impact', 'Arial Black', 'Playfair Display', 'Dancing Script', 'Caveat', 'Cinzel', 'Montserrat', etc.
  fontSize?: number; // base font size in pt or px
  bend: number; // -100 to +100
  curveType: 'arc-up' | 'arc-down' | 'wave' | 'circle' | 'flat';
  fillMode: 'color' | 'gradient' | 'image';
  color: string;
  gradientPreset?: 'gold' | 'sunset' | 'neon' | 'rainbow' | 'silver' | 'ocean';
  imageDataUrl?: string; // image mask data URL
  imageOffsetX?: number; // -100 to +100 (%)
  imageOffsetY?: number; // -100 to +100 (%)
  imageScale?: number; // 0.5 to 3.0
  strokeColor?: string;
  strokeWidth?: number; // 0 = none
  letterSpacing?: number; // in px
  shadowColor?: string;
  has3dShadow?: boolean;
  textAlign?: 'left' | 'center' | 'right';
  stretchToFit?: boolean; // true = fill full box (width & height), false = preserve aspect ratio
  groupId?: string;
}

export type FormFieldKind = 'text' | 'checkbox' | 'dropdown' | 'date';

export interface FormTextAnnotation extends Omit<HighlightAnnotation, 'type' | 'color' | 'style'> {
  type: 'form-text';
  name: string;
  multiline: boolean;
  /** true (Standard) = Rahmen im PDF anzeigen; false = rahmenlos (ideal für Briefköpfe) */
  showBorder?: boolean;
  /** Feldtyp: Text (Standard), Checkbox, Dropdown oder Datumsfeld */
  fieldKind?: FormFieldKind;
  /** Auswahloptionen für Dropdown-Felder */
  options?: string[];
  /** Standard-Häkchen für Checkbox */
  defaultChecked?: boolean;
  groupId?: string;
}

export interface StickyNoteAnnotation {
  id: string;
  type: 'note';
  pageNumber: number; // 1-indexed
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  text: string;
  author?: string;
  color?: string; // e.g. '#FEF08A', '#BBF7D0', '#FBCFE8', '#BFDBFE'
  resolved?: boolean;
  groupId?: string;
}

export interface TableAnnotation {
  id: string;
  type: 'table';
  pageNumber: number; // 1-indexed
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0..1
  height: number; // normalized 0..1
  rows: number; // 1..14
  cols: number; // 1..12
  showColHeaders: boolean;
  colHeaders: string[];
  showRowHeaders: boolean;
  rowHeaders: string[];
  /** Zelleninhalte mit Schlüssel "r-c" (0-basiert) */
  cells?: Record<string, string>;
  headerBgColor: string;
  headerTextColor: string;
  cellBgColor: string; // 'transparent' oder Hex
  borderColor: string;
  borderWidth: number; // 0.5..4
  fontSize: number; // 7..20
  /** Zeilenköpfe um -90° gedreht (z. B. Wochentage vertikal wie beim Meal Plan) */
  rotateRowHeaders?: boolean;
  groupId?: string;
}

export type WorkflowStepsStyle = 'timeline' | 'cards' | 'compact';

export interface WorkflowStepItem {
  id: string;
  title: string;
  description: string;
  /** Optionaler Hinweis, Befehl oder Link */
  tip?: string;
  /** Optionales kleines Badge (z. B. „Empfohlen“, „ca. 2 Min.“) */
  badge?: string;
}

export interface WorkflowStepsAnnotation {
  id: string;
  type: 'workflow-steps';
  pageNumber: number; // 1-indexed
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  /** Breite 0..1 relativ zur Seitenbreite – proportional skalierbar */
  width: number;
  heading?: string;
  subheading?: string;
  steps: WorkflowStepItem[];
  style: WorkflowStepsStyle;
  accentColor: string;
  theme: 'light' | 'dark';
  /** Proportionaler Skalierungsfaktor (Standard 1.0) */
  fontScale?: number;
  groupId?: string;
}

export type HeaderFooterStyle = 'business' | 'editorial' | 'minimal' | 'banner';
export type HeaderFooterDivider = 'none' | 'thin' | 'accent' | 'double';
export type HeaderFooterLogoPosition = 'none' | 'left' | 'center' | 'right';
export type HeaderFooterPageRange = 'all' | 'skip-first' | 'current' | 'custom';
export type HeaderFooterPageNumFormat = 'none' | 'page_x_of_y' | 'x_slash_y' | 'two_digit' | 'only_x';

export interface HeaderFooterConfig {
  enableHeader: boolean;
  enableFooter: boolean;
  // Kopfzeile
  headerLeft: string;
  headerSubtitle?: string;
  headerCenter: string;
  headerRight: string;
  logoDataUrl?: string;
  logoPosition: HeaderFooterLogoPosition;
  logoHeightPx: number; // 16..48
  logoRounded?: boolean;
  // Fußzeile
  footerLeft: string;
  footerCenter: string;
  footerRight: string;
  showFooterLogo?: boolean;
  pageNumFormat: HeaderFooterPageNumFormat;
  pageNumPosition: 'left' | 'center' | 'right';
  // Design
  style: HeaderFooterStyle;
  theme: 'light' | 'dark';
  accentColor: string;
  dividerStyle: HeaderFooterDivider;
  fontSize: number; // 7..13 pt
  // Seitenregel
  pageRange: HeaderFooterPageRange;
  customPageRange?: string; // z.B. "2-6"
}

export interface HeaderFooterAnnotation {
  id: string;
  type: 'header-footer';
  pageNumber: number; // 1-indexed
  slot: 'header' | 'footer';
  templateId?: string;
  templateName?: string;
  config: HeaderFooterConfig;
  totalPages: number;
  documentTitle?: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0..1
  height: number; // normalized 0..1
  groupId?: string;
}

export type Annotation =
  | FormTextAnnotation
  | StickyNoteAnnotation
  | TextAnnotation
  | SignatureAnnotation
  | FreehandDrawingAnnotation
  | ImageAnnotation
  | HighlightAnnotation
  | RedactionAnnotation
  | ShapeAnnotation
  | TextArtAnnotation
  | TableAnnotation
  | WorkflowStepsAnnotation
  | HeaderFooterAnnotation;

export interface PageMetadata {
  pageNumber: number;
  width: number;
  height: number;
  rotation: number;
}

export interface MergePageItem {
  id: string;
  fileId: string;
  fileName: string;
  pageIndex: number; // 0-indexed in the original file
  pageNumber: number; // displayed as 1, 2, ...
  rotation: number; // 0, 90, 180, 270
  thumbnailUrl?: string;
  fileBytes: ArrayBuffer;
}

export interface PdfFormFieldItem {
  name: string;
  type: 'text' | 'checkbox' | 'dropdown' | 'optionlist' | 'radio' | 'unknown';
  value: string | boolean;
  options?: string[];
  readOnly?: boolean;
}

export interface PdfDocumentMetadata {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
}

export interface PageDecorationsConfig {
  // Page numbers / Bates
  enablePageNumbers: boolean;
  pageNumberFormat: 'page_x_of_y' | 'x_slash_y' | 'only_x' | 'bates';
  batesPrefix?: string;
  batesStartNumber?: number;
  pageNumberPosition: 'bottom-right' | 'bottom-center' | 'bottom-left' | 'top-right';
  // Header / Footer
  headerLeft?: string;
  headerCenter?: string;
  headerRight?: string;
  footerLeft?: string;
  // Watermark
  enableWatermark: boolean;
  watermarkText: string;
  watermarkColor: string;
  watermarkOpacity: number; // 0.05 .. 0.5
}
