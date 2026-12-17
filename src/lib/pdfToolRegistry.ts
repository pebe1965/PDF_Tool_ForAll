/**
 * Zentrale Werkzeug-Registry für den einheitlichen PDF-Arbeitsbereich (Adobe-Stil).
 * Neue Funktionen (z. B. Passwortschutz, Zuschneiden, OCR, Word-Export) werden hier
 * als Eintrag ergänzt und erscheinen automatisch im linken „Alle Werkzeuge“-Panel
 * inklusive Suche und Kategorisierung.
 */

export type PdfToolCategoryId =
  | 'edit'
  | 'sign'
  | 'organize'
  | 'protect'
  | 'optimize'
  | 'business';

export type PdfWorkspaceMode =
  | 'editor'
  | 'merge'
  | 'split'
  | 'page_layout'
  | 'bookmarks_links'
  | 'compress'
  | 'ocr'
  | 'export_office'
  | 'batch'
  | 'protect'
  | 'sanitize'
  | 'einvoice'
  | 'compare'
  | 'images_meta';

export type EditorSubPanelId = 'text' | 'shapes' | 'media' | 'protect';

export type PdfToolId =
  | 'text'
  | 'shapes'
  | 'sticky-note'
  | 'sketch'
  | 'sign'
  | 'stamp'
  | 'image'
  | 'form-fill'
  | 'form-add'
  | 'merge'
  | 'split'
  | 'page_layout'
  | 'bookmarks_links'
  | 'decorations'
  | 'redact'
  | 'redact-search'
  | 'protect'
  | 'sanitize'
  | 'compress'
  | 'ocr'
  | 'export_office'
  | 'batch'
  | 'images_meta'
  | 'design'
  | 'einvoice'
  | 'compare'
  | 'ai';

export interface PdfToolCategoryMeta {
  id: PdfToolCategoryId;
  label: string;
  accentDot: string;
  accentText: string;
  accentBg: string;
}

export interface PdfToolDefinition {
  id: PdfToolId;
  label: string;
  shortDesc: string;
  keywords: string[];
  category: PdfToolCategoryId;
  /** Wenn gesetzt, öffnet das Werkzeug diesen Editor-Unterbereich im linken Panel */
  editorSubPanel?: EditorSubPanelId;
  /** Wenn gesetzt, wechselt der Arbeitsbereich in diese Spezial-Ansicht */
  workspaceMode?: PdfWorkspaceMode;
  /** Darf auch ohne bereits geöffnetes Dokument gestartet werden */
  worksWithoutDocument?: boolean;
}

export const PDF_TOOL_CATEGORIES: PdfToolCategoryMeta[] = [
  {
    id: 'edit',
    label: 'Bearbeiten & Zeichnen',
    accentDot: 'bg-sky-500',
    accentText: 'text-sky-700',
    accentBg: 'bg-sky-50',
  },
  {
    id: 'sign',
    label: 'Ausfüllen & Unterschreiben',
    accentDot: 'bg-emerald-500',
    accentText: 'text-emerald-700',
    accentBg: 'bg-emerald-50',
  },
  {
    id: 'organize',
    label: 'Seiten organisieren',
    accentDot: 'bg-indigo-500',
    accentText: 'text-indigo-700',
    accentBg: 'bg-indigo-50',
  },
  {
    id: 'protect',
    label: 'Schützen & Schwärzen',
    accentDot: 'bg-rose-500',
    accentText: 'text-rose-700',
    accentBg: 'bg-rose-50',
  },
  {
    id: 'optimize',
    label: 'Optimieren & Exportieren',
    accentDot: 'bg-teal-500',
    accentText: 'text-teal-700',
    accentBg: 'bg-teal-50',
  },
  {
    id: 'business',
    label: 'Design, KI & Business',
    accentDot: 'bg-violet-500',
    accentText: 'text-violet-700',
    accentBg: 'bg-violet-50',
  },
];

export const PDF_TOOLS: PdfToolDefinition[] = [
  // Bearbeiten & Zeichnen
  {
    id: 'text',
    label: 'Text, Listen & WordArt',
    shortDesc: 'Textfelder, Überschriften, Checklisten, Datum & TextArt',
    keywords: ['text', 'schreiben', 'überschrift', 'checkliste', 'liste', 'wordart', 'textart', 'datum'],
    category: 'edit',
    editorSubPanel: 'text',
  },
  {
    id: 'shapes',
    label: 'Formen, Marker & Tabellen',
    shortDesc: 'Pfeile, Formen, Textmarker, Unter-/Durchstreichen & Tabellen',
    keywords: ['form', 'pfeil', 'linie', 'häkchen', 'kreuz', 'textmarker', 'highlight', 'unterstreichen', 'durchstreichen', 'tabelle'],
    category: 'edit',
    editorSubPanel: 'shapes',
  },
  {
    id: 'sticky-note',
    label: 'Haftnotiz / Kommentar',
    shortDesc: 'Aufklappbare Kommentar-Notiz direkt auf der Seite anheften',
    keywords: ['notiz', 'haftnotiz', 'kommentar', 'sticky', 'note', 'anmerkung', 'feedback'],
    category: 'edit',
  },
  {
    id: 'sketch',
    label: 'Stift-Modus (Apple Pencil)',
    shortDesc: 'Vollbild-Zeichenmodus mit Radiergummi, Lineal & Lineaturen',
    keywords: ['stift', 'pencil', 'zeichnen', 'freihand', 'ipad', 'notiz', 'skizze', 'radiergummi'],
    category: 'edit',
  },

  // Ausfüllen & Unterschreiben
  {
    id: 'sign',
    label: 'Unterschreiben',
    shortDesc: 'Unterschrift zeichnen, tippen oder gespeicherte einfügen',
    keywords: ['unterschrift', 'signatur', 'signieren', 'unterschreiben'],
    category: 'sign',
  },
  {
    id: 'stamp',
    label: 'Stempel setzen',
    shortDesc: 'FREIGEGEBEN, BEZAHLT, GEPRÜFT oder eigene Stempel mit Datum',
    keywords: ['stempel', 'bezahlt', 'freigegeben', 'geprüft', 'vertraulich'],
    category: 'sign',
  },
  {
    id: 'image',
    label: 'Bild / Foto einfügen',
    shortDesc: 'Logo, Foto oder Screenshot mit Masken & Rahmen platzieren',
    keywords: ['bild', 'foto', 'logo', 'screenshot', 'grafik'],
    category: 'sign',
  },
  {
    id: 'form-fill',
    label: 'Formular ausfüllen',
    shortDesc: 'Vorhandene interaktive PDF-Formularfelder ausfüllen',
    keywords: ['formular', 'ausfüllen', 'acroform', 'felder'],
    category: 'sign',
  },
  {
    id: 'form-add',
    label: 'Formularfelder anlegen',
    shortDesc: 'Textfeld, Checkbox, Dropdown & Datumsfeld auf Seite platzieren',
    keywords: ['formularfeld', 'erstellen', 'eingabefeld', 'checkbox', 'dropdown', 'datum'],
    category: 'sign',
    editorSubPanel: 'protect',
  },

  // Seiten organisieren
  {
    id: 'merge',
    label: 'Zusammenführen & Sortieren',
    shortDesc: 'PDFs & Bilder vereinen, Seiten per Drag & Drop ordnen',
    keywords: ['zusammenführen', 'merge', 'sortieren', 'seiten', 'kombinieren', 'ordnen', 'drehen'],
    category: 'organize',
    workspaceMode: 'merge',
    worksWithoutDocument: true,
  },
  {
    id: 'split',
    label: 'PDF teilen',
    shortDesc: 'Visuell per Schere zwischen Seiten, nach Bereichen oder alle N Seiten',
    keywords: ['teilen', 'split', 'trennen', 'schere', 'extrahieren', 'aufsplitten'],
    category: 'organize',
    workspaceMode: 'split',
    worksWithoutDocument: true,
  },
  {
    id: 'page_layout',
    label: 'Zuschneiden, A4 & 2-auf-1',
    shortDesc: 'Ränder beschneiden (Crop), auf DIN A4 bringen & 2-/4-auf-1 Layout',
    keywords: ['zuschneiden', 'crop', 'rand', 'a4', 'din a4', 'format', '2 auf 1', '4 auf 1', 'nup', 'handout'],
    category: 'organize',
    workspaceMode: 'page_layout',
    worksWithoutDocument: true,
  },
  {
    id: 'bookmarks_links',
    label: 'Lesezeichen & Links',
    shortDesc: 'Inhaltsverzeichnis (Bookmarks) & klickbare Web-/Seiten-Links',
    keywords: ['lesezeichen', 'bookmark', 'inhaltsverzeichnis', 'outline', 'link', 'hyperlink', 'url'],
    category: 'organize',
    workspaceMode: 'bookmarks_links',
    worksWithoutDocument: true,
  },
  {
    id: 'decorations',
    label: 'Seitenzahlen & Wasserzeichen',
    shortDesc: 'Seitennummern, Bates-Nummern, Kopf-/Fußzeilen & Wasserzeichen',
    keywords: ['seitenzahl', 'nummerierung', 'bates', 'kopfzeile', 'fußzeile', 'wasserzeichen'],
    category: 'organize',
  },

  // Schützen & Schwärzen
  {
    id: 'redact',
    label: 'Schwärzen & Verpixeln',
    shortDesc: 'Bereiche irreversibel schwärzen, verpixeln oder weichzeichnen',
    keywords: ['schwärzen', 'dsgvo', 'verpixeln', 'unkenntlich', 'datenschutz', 'balken'],
    category: 'protect',
    editorSubPanel: 'protect',
  },
  {
    id: 'redact-search',
    label: 'Text suchen & schwärzen',
    shortDesc: 'Begriffe, IBAN, E-Mail oder Telefon im ganzen PDF schwärzen',
    keywords: ['suchen', 'iban', 'email', 'telefon', 'automatisch', 'schwärzen'],
    category: 'protect',
  },
  {
    id: 'protect',
    label: 'Passwortschutz & Entsperren',
    shortDesc: 'PDF verschlüsseln, Drucken/Kopieren sperren oder Passwort entfernen',
    keywords: ['passwort', 'schutz', 'verschlüsseln', 'entsperren', 'sperren', 'berechtigungen', 'aes', 'sicherheit'],
    category: 'protect',
    workspaceMode: 'protect',
    worksWithoutDocument: true,
  },
  {
    id: 'sanitize',
    label: 'Bereinigen & PDF-Anhänge',
    shortDesc: '1-Klick-Datenschutz-Bereinigung (Metadaten/XMP) & Anhänge verwalten',
    keywords: ['bereinigen', 'sanitize', 'anhang', 'anhänge', 'attachment', 'metadaten', 'xmp', 'dsgvo'],
    category: 'protect',
    workspaceMode: 'sanitize',
    worksWithoutDocument: true,
  },

  // Optimieren & Exportieren
  {
    id: 'ocr',
    label: 'OCR – Scans durchsuchbar',
    shortDesc: 'Lokale Texterkennung für gescannte PDFs (unsichtbare Textebene)',
    keywords: ['ocr', 'scan', 'texterkennung', 'durchsuchbar', 'erkennen', 'bild', 'kopierbar'],
    category: 'optimize',
    workspaceMode: 'ocr',
    worksWithoutDocument: true,
  },
  {
    id: 'export_office',
    label: 'PDF → Word (.docx) & Text',
    shortDesc: 'Als bearbeitbares Word-Dokument (.docx), .txt oder Markdown speichern',
    keywords: ['word', 'docx', 'office', 'export', 'umwandeln', 'konvertieren', 'text', 'txt', 'markdown'],
    category: 'optimize',
    workspaceMode: 'export_office',
    worksWithoutDocument: true,
  },
  {
    id: 'compress',
    label: 'PDF komprimieren',
    shortDesc: 'Dateigröße in 3 Qualitätsstufen für E-Mail & Upload verkleinern',
    keywords: ['komprimieren', 'verkleinern', 'größe', 'mb', 'email', 'optimieren'],
    category: 'optimize',
    workspaceMode: 'compress',
    worksWithoutDocument: true,
  },
  {
    id: 'batch',
    label: 'PDF-Stapel (Batch)',
    shortDesc: 'Viele PDFs gleichzeitig komprimieren, A4, bereinigen oder schützen',
    keywords: ['stapel', 'batch', 'mehrere', 'gleichzeitig', 'massenverarbeitung', 'alle'],
    category: 'optimize',
    workspaceMode: 'batch',
    worksWithoutDocument: true,
  },
  {
    id: 'images_meta',
    label: 'Als Bilder & Metadaten',
    shortDesc: 'Seiten als PNG/JPEG exportieren & Metadaten bereinigen',
    keywords: ['bilder', 'png', 'jpg', 'jpeg', 'export', 'metadaten', 'autor', 'datenschutz'],
    category: 'optimize',
    workspaceMode: 'images_meta',
    worksWithoutDocument: true,
  },

  // Design, KI & Business
  {
    id: 'design',
    label: 'Hintergrund & Vorlagen',
    shortDesc: 'Farben, Texturen, Lineaturen, Rahmen, Motive & Karten-Vorlagen',
    keywords: ['hintergrund', 'vorlage', 'design', 'karte', 'briefkopf', 'motiv', 'rahmen', 'lineatur'],
    category: 'business',
  },
  {
    id: 'einvoice',
    label: 'E-Rechnung (ZUGFeRD)',
    shortDesc: 'ZUGFeRD- & XRechnung-Daten auslesen und nach Excel exportieren',
    keywords: ['erechnung', 'e-rechnung', 'zugferd', 'xrechnung', 'xml', 'rechnung', 'excel'],
    category: 'business',
    workspaceMode: 'einvoice',
    worksWithoutDocument: true,
  },
  {
    id: 'compare',
    label: 'Dokumente vergleichen',
    shortDesc: 'Zwei PDF-Versionen auf Unterschiede prüfen (Text & KI)',
    keywords: ['vergleichen', 'diff', 'vertrag', 'unterschiede', 'version'],
    category: 'business',
    workspaceMode: 'compare',
    worksWithoutDocument: true,
  },
  {
    id: 'ai',
    label: 'KI-Assistent',
    shortDesc: 'Zusammenfassen, übersetzen, prüfen, Rechnungsdaten & Chat',
    keywords: ['ki', 'ai', 'gemini', 'zusammenfassen', 'übersetzen', 'chat', 'grammatik'],
    category: 'business',
  },
];

export function filterPdfTools(query: string): PdfToolDefinition[] {
  const q = query.trim().toLowerCase();
  if (!q) return PDF_TOOLS;
  return PDF_TOOLS.filter(
    (t) =>
      t.label.toLowerCase().includes(q) ||
      t.shortDesc.toLowerCase().includes(q) ||
      t.keywords.some((k) => k.includes(q))
  );
}
