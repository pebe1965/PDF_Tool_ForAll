import { useEffect, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import {
  AlignLeft, ArrowDown, ArrowRight, ArrowUp, Check, CheckCircle2, ChevronDown, Columns2, Copy, CopyPlus, Download, ExternalLink, FolderOpen,
  ImagePlus, Info, Mail, Minus, Monitor, MessageSquareQuote, MousePointerClick, Palette, Plus, Redo2, Rows2, Scale, Send,
  Smartphone, Sparkles, Trash2, Undo2, UserRound, Wand2, ZoomIn, ZoomOut,
} from 'lucide-react';
import { TextArtModal } from './TextArtModal';
import { PALETTE_MIME, SignatureCanvas } from './SignatureCanvas';
import type { CanvasSelection, InlineText, PaletteItem, PreviewMode } from './SignatureCanvas';
import { SignatureStylePanel } from './SignatureStylePanel';
import { renderTextArtToPngBytes } from '../lib/textArtHelper';
import {
  contactFieldLabels, createAppleMailSignature, createSignature, downloadSignature, exportSignatureProject, fields, httpsUrl,
  importSignature, loadSignatureLibrary, readSignatureImage, renderSignature, resizeSignatureImage,
  saveSignatureLibrary, signatureBlockOrder, signatureBlocks, signatureContactOrder, signatureFileName, signatureFonts, signatureLogoPosition,
} from '../lib/mailSignatures';
import type {
  ContactFieldKey, ContactLabelStyle, DividerStyle, ImageShape, LogoPosition, SignatureBlock, SignatureFields, SignatureImageSlot,
  SignatureLibrary, SignatureProject, SignatureTextStyle, SignatureTextTarget, SpacingStyle, VerticalAlign,
} from '../lib/mailSignatures';
import type { TextArtAnnotation } from '../types/pdf';
import {
  folderBaseName,
  listFolderFiles,
  openFolderInSystem,
  pickFolderNative,
  readLocalFileAsFile,
  saveBlobToWorkspaceFolder,
  useWorkspaceFolders,
  WorkspaceFileEntry,
} from '../lib/workspaceFolders';

const inputClass = 'w-full rounded-lg border border-gray-200 bg-[#F5F5F7] px-2.5 py-2 text-xs font-medium text-gray-900 focus:border-[#0071E3] focus:bg-white focus:outline-none';
const pillClass = 'inline-flex items-center gap-1.5 rounded-xl bg-[#F5F5F7] px-2.5 py-1.5 text-xs font-semibold text-[#1D1D1F] transition hover:bg-gray-200 disabled:opacity-40';
const primaryClass = 'inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0071E3] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0077ED] disabled:opacity-50';
const secondaryClass = 'inline-flex items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-800 transition hover:bg-gray-100 disabled:opacity-50';
const sectionTitle = 'px-1 text-[11px] font-bold uppercase tracking-wider text-gray-400';
const segmentClass = 'flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition aria-pressed:bg-white aria-pressed:text-[#0071E3] aria-pressed:shadow-sm text-gray-600 hover:text-gray-900';
const zoomSteps = [0.6, 0.75, 0.9, 1, 1.15, 1.3, 1.5];
const accentSwatches = ['#0284C7', '#145a8d', '#4F46E5', '#059669', '#E11D48', '#D97706', '#7C3AED', '#1D1D1F'];

type DesignTemplate = {
  id: string;
  name: string;
  tagline: string;
  bar: string;
  patch: Partial<SignatureProject>;
};

const DESIGN_TEMPLATES: DesignTemplate[] = [
  {
    id: 'modern-business',
    name: 'Modern Business',
    tagline: '2 Spalten · Ozean-Blau · Symbole',
    bar: 'from-sky-500 to-blue-600',
    patch: {
      profile: 'business',
      layout: 'columns',
      font: 'Arial',
      color: '#0284C7',
      dividerStyle: 'accent',
      dividerWidth: 2,
      valign: 'middle',
      imageShape: 'rounded',
      imageBorder: false,
      contactLabels: 'icon',
      spacing: 'normal',
      showDivider: false,
    },
  },
  {
    id: 'executive',
    name: 'Executive Klassik',
    tagline: 'Serifenschrift · Bernstein · Edel',
    bar: 'from-amber-600 to-orange-600',
    patch: {
      profile: 'business',
      layout: 'columns',
      font: 'Georgia',
      color: '#B45309',
      dividerStyle: 'gray',
      dividerWidth: 1,
      valign: 'top',
      imageShape: 'square',
      imageBorder: false,
      contactLabels: 'text',
      spacing: 'relaxed',
      showDivider: true,
      horizontalDividerColor: 'gray',
      horizontalDividerWidth: 1,
    },
  },
  {
    id: 'creative',
    name: 'Kreativ & Frisch',
    tagline: 'Indigo · Rundes Foto · Akzentbalken',
    bar: 'from-indigo-500 to-violet-600',
    patch: {
      profile: 'business',
      layout: 'columns',
      font: 'Trebuchet MS',
      color: '#4F46E5',
      dividerStyle: 'accent',
      dividerWidth: 3,
      valign: 'middle',
      imageShape: 'circle',
      imageBorder: true,
      contactLabels: 'compact',
      spacing: 'normal',
      showDivider: false,
    },
  },
  {
    id: 'minimal',
    name: 'Minimalist',
    tagline: '1 Spalte · Smaragd · Klar & luftig',
    bar: 'from-emerald-500 to-teal-600',
    patch: {
      profile: 'business',
      layout: 'stacked',
      font: 'Helvetica',
      color: '#059669',
      dividerStyle: 'none',
      imageShape: 'rounded',
      imageBorder: false,
      contactLabels: 'compact',
      spacing: 'relaxed',
      showDivider: true,
      horizontalDividerColor: 'accent',
      horizontalDividerWidth: 2,
    },
  },
  {
    id: 'personal',
    name: 'Privat & Herzlich',
    tagline: 'Korall-Rose · Persönlich · Offen',
    bar: 'from-rose-500 to-pink-600',
    patch: {
      profile: 'private',
      layout: 'columns',
      font: 'Trebuchet MS',
      color: '#E11D48',
      dividerStyle: 'accent',
      dividerWidth: 2,
      valign: 'middle',
      imageShape: 'circle',
      imageBorder: false,
      contactLabels: 'icon',
      spacing: 'relaxed',
      showDivider: false,
    },
  },
  {
    id: 'compact',
    name: 'Kompakt & Mobil',
    tagline: 'Schmal · Ideal für Smartphone',
    bar: 'from-slate-600 to-sky-700',
    patch: {
      layout: 'stacked',
      font: 'Verdana',
      color: '#145a8d',
      dividerStyle: 'none',
      imageShape: 'rounded',
      contactLabels: 'none',
      spacing: 'compact',
      showDivider: true,
      horizontalDividerColor: 'gray',
      horizontalDividerWidth: 1,
    },
  },
];

type ClientGuide = {
  steps: string[];
  tip: string;
  webUrl?: string;
  webLabel?: string;
};

const clientGuides: Record<keyof typeof clients, ClientGuide> = {
  apple: {
    steps: [
      'Klicke oben auf „Direkt in Apple Mail öffnen“ (oder lade die .eml-Datei herunter und doppelklicke sie).',
      'Klicke in der geöffneten E-Mail einmal in deine Signatur und drücke ⌘A (Alles markieren) und dann ⌘C (Kopieren).',
      'Öffne in Apple Mail oben im Menü: Mail → Einstellungen (⌘,) → Tab „Signaturen“ und klicke auf das „+“-Zeichen für eine neue Signatur.',
      'WICHTIG: Entferne unten rechts den Haken bei „Immer an Standardschrift der E-Mail anpassen“ – dann klicke ins rechte Feld und drücke ⌘V.',
    ],
    tip: 'Der häufigste Fehler in Apple Mail: Bleibt der Haken bei „Immer an Standardschrift der E-Mail anpassen“ gesetzt, überschreibt Apple Mail deine Schriftart und Farben!',
  },
  outlook: {
    steps: [
      'Klicke oben auf „Signatur formatiert kopieren“.',
      'Öffne Outlook (App oder im Browser) → Zahnrad oben rechts (Einstellungen) → Konto → Signaturen.',
      'Klicke auf „+ Neue Signatur“, gib einen Namen ein, klicke ins große Textfeld und füge mit Strg+V (Mac: ⌘V) ein.',
      'Wähle unten deine neue Signatur als Standard für neue Nachrichten aus und klicke auf „Speichern“.',
    ],
    tip: 'Falls Bilder in Outlook Web nicht direkt mitkopiert werden, lade deine Grafik über „Grafik laden“ herunter und füge sie im Outlook-Editor über das Bild-Symbol ein.',
    webUrl: 'https://outlook.live.com/mail/0/options/mail/messageContent',
    webLabel: 'Outlook Web-Einstellungen öffnen',
  },
  gmail: {
    steps: [
      'Klicke oben auf „Signatur formatiert kopieren“.',
      'Öffne Gmail → Zahnrad oben rechts → „Alle Einstellungen aufrufen“ → Reiter „Allgemein“.',
      'Scrolle nach unten zum Abschnitt „Signatur“, klicke auf „+ Neu erstellen“ und gib einen Namen ein.',
      'Klicke ins Signaturfeld, drücke Strg+V (Mac: ⌘V) und scrolle ganz nach unten auf „Änderungen speichern“.',
    ],
    tip: 'Vergiss nicht, ganz unten auf der Gmail-Einstellungsseite auf „Änderungen speichern“ zu klicken – sonst verwirft Gmail die neue Signatur beim Schließen.',
    webUrl: 'https://mail.google.com/mail/u/0/#settings/general',
    webLabel: 'Gmail-Einstellungen direkt öffnen',
  },
  thunderbird: {
    steps: [
      'Klicke oben auf „HTML-Signaturdatei laden“ und merke dir den Speicherort (z. B. Dokumente-Ordner).',
      'Öffne Thunderbird → Extras / Menü → Konten-Einstellungen und wähle links dein E-Mail-Konto aus.',
      'Setze rechts das Häkchen bei „Stattdessen eine Datei als Signatur anhängen (Text, HTML oder Grafik)“.',
      'Klicke auf „Durchsuchen…“ und wähle die eben gespeicherte .html-Datei aus – fertig!',
    ],
    tip: 'Bewahre die .html-Datei an einem festen Ort auf (z. B. in „Dokumente“), da Thunderbird sie bei jeder neuen E-Mail von dort einliest.',
  },
  classic: {
    steps: [
      'Klicke oben auf „Signatur formatiert kopieren“.',
      'Öffne im klassischen Outlook für Windows eine neue E-Mail → Menü „Einfügen“ → „Signatur“ → „Signaturen…“.',
      'Klicke auf „Neu“, gib einen Namen ein, klicke ins Feld „Signatur bearbeiten“ und drücke Strg+V.',
      'Wähle oben rechts dein E-Mail-Konto und die Signatur für neue Nachrichten aus und bestätige mit „OK“.',
    ],
    tip: 'Sollte das klassische Outlook die Abstände verändern, füge die Signatur erst in Word ein, kopiere sie dort erneut und füge sie dann in Outlook ein.',
  },
  mac: {
    steps: [
      'Klicke oben auf „Signatur formatiert kopieren“.',
      'Öffne Outlook für Mac → oben im Menü: Outlook → Einstellungen (⌘,) → „Signaturen“.',
      'Klicke auf „+“, benenne die Signatur, klicke ins Textfeld und drücke ⌘V.',
      'Wähle unten die neue Signatur als Standard für dein Konto aus und speichere.',
    ],
    tip: 'Im neuen Outlook für Mac werden Farben, Trennlinien und Aktions-Buttons beim Einfügen per ⌘V direkt übernommen.',
  },
  ionos: {
    steps: [
      'Klicke oben auf „Signatur formatiert kopieren“.',
      'Öffne IONOS Webmail → Zahnrad oben rechts (Einstellungen) → E-Mail → Signaturen.',
      'Klicke auf „Signatur hinzufügen“, gib einen Namen ein und drücke im Textfeld Strg+V (Mac: ⌘V).',
      'Klicke auf „Speichern“ und wähle sie als Standard-Signatur aus.',
    ],
    tip: 'Prüfe mit einer kurzen Test-E-Mail an dich selbst, ob dein Logo im IONOS-Webmail sauber angezeigt wird.',
    webUrl: 'https://mail.ionos.de/',
    webLabel: 'IONOS Webmail öffnen',
  },
  strato: {
    steps: [
      'Klicke oben auf „Signatur formatiert kopieren“.',
      'Öffne STRATO Webmail → Zahnrad oben rechts → E-Mail → Signaturen → „Signatur hinzufügen“.',
      'Klicke ins Eingabefeld, drücke Strg+V (Mac: ⌘V) und speichere die Signatur.',
    ],
    tip: 'Aktiviere in den STRATO-Einstellungen „HTML-Format“ für ausgehende E-Mails, damit Farben und Links erhalten bleiben.',
    webUrl: 'https://webmail.strato.de/',
    webLabel: 'STRATO Webmail öffnen',
  },
  hetzner: {
    steps: [
      'Klicke oben auf „Signatur formatiert kopieren“.',
      'Öffne Hetzner Webmail (Roundcube) → links auf „Einstellungen“ → „Identitäten“ → deine E-Mail-Adresse anklicken.',
      'WICHTIG: Setze zuerst das Häkchen bei „HTML-Signatur“!',
      'Klicke ins Signaturfeld, drücke Strg+V (Mac: ⌘V) und klicke auf „Speichern“.',
    ],
    tip: 'Ohne das Häkchen bei „HTML-Signatur“ entfernt Roundcube alle Farben, Fettschrift und Links.',
    webUrl: 'https://webmail.your-server.de/',
    webLabel: 'Hetzner Webmail öffnen',
  },
  dogado: {
    steps: [
      'Klicke oben auf „Signatur formatiert kopieren“.',
      'Öffne Dogado Webmail → Einstellungen → Identitäten / Signaturen → deine E-Mail-Adresse wählen.',
      'Aktiviere „HTML-Signatur“, klicke ins Feld, drücke Strg+V (Mac: ⌘V) und speichere.',
    ],
    tip: 'Sende dir nach dem Speichern eine kurze Test-E-Mail, um die Darstellung zu prüfen.',
    webUrl: 'https://webmail.dogado.de/',
    webLabel: 'Dogado Webmail öffnen',
  },
  mobile: {
    steps: [
      'Klicke oben auf „Klartext kopieren“ (oder sende dir eine Test-E-Mail mit deiner Signatur vom Mac/PC).',
      'iPhone / iPad: Öffne Einstellungen → Apps → Mail → Signatur und füge sie ein.',
      'Tipp für formatierte iPhone-Signatur: Nach dem Einfügen auf dem iPhone kurz schütteln und „Attributänderungen widerrufen“ tippen, damit die Formatierung erhalten bleibt!',
    ],
    tip: 'Auf Smartphones funktionieren kompakte, 1-spaltige Signaturen am zuverlässigsten.',
  },
};

const QUICK_CLIENTS: { key: keyof typeof clients; label: string }[] = [
  { key: 'apple', label: 'Apple Mail' },
  { key: 'outlook', label: 'Outlook' },
  { key: 'gmail', label: 'Gmail' },
  { key: 'thunderbird', label: 'Thunderbird' },
  { key: 'mobile', label: 'iPhone / Mobil' },
];

const clients = {
  apple: 'Apple Mail auf dem Mac',
  thunderbird: 'Thunderbird',
  outlook: 'Neues Outlook / Outlook im Web',
  classic: 'Klassisches Outlook für Windows',
  mac: 'Outlook für Mac',
  gmail: 'Gmail im Browser',
  ionos: '1&1 / IONOS Webmail',
  strato: 'Strato Webmail',
  hetzner: 'Hetzner Webmail (Roundcube)',
  dogado: 'Dogado Webmail',
  mobile: 'Apple Mail auf dem iPhone / Outlook Mobile',
};

const clientGroups = [
  {
    group: 'E-Mail-Programme & Apps',
    items: [
      { key: 'apple', label: 'Apple Mail auf dem Mac' },
      { key: 'thunderbird', label: 'Thunderbird' },
      { key: 'outlook', label: 'Neues Outlook / Outlook im Web' },
      { key: 'classic', label: 'Klassisches Outlook für Windows' },
      { key: 'mac', label: 'Outlook für Mac' },
      { key: 'gmail', label: 'Gmail im Browser' },
      { key: 'mobile', label: 'Apple Mail auf dem iPhone / Outlook Mobile' },
    ],
  },
  {
    group: 'Webmail & Domain-Hosting',
    items: [
      { key: 'ionos', label: '1&1 / IONOS Webmail' },
      { key: 'strato', label: 'Strato Webmail' },
      { key: 'hetzner', label: 'Hetzner Webmail (Roundcube)' },
      { key: 'dogado', label: 'Dogado Webmail' },
    ],
  },
] as const;

const instructions: Record<keyof typeof clients, string> = {
  apple: 'Lade die .eml-Datei und öffne sie in Apple Mail. Klicke in den Nachrichteninhalt und drücke ⌘A und ⌘C. Öffne Mail → Einstellungen → Signaturen, deaktiviere dort für deine Signatur die Option für die Standardschrift und füge den Inhalt mit ⌘V ein.',
  thunderbird: 'Lade die HTML-Datei herunter. Wähle in den Konten-Einstellungen die Option für eine Signatur aus einer Datei und öffne die heruntergeladene Datei.',
  outlook: 'Öffne Einstellungen → Konten → Signaturen, erstelle eine Signatur, füge die Vorlage ein und speichere sie.',
  classic: 'Öffne eine neue Nachricht und wähle Signatur → Signaturen. Füge die Vorlage ein. Falls nötig, kopiere sie über Word und setze das Logo über den Bildbutton ein.',
  mac: 'Öffne Outlook → Einstellungen → Signaturen und füge die Vorlage in eine neue Signatur ein.',
  gmail: 'Öffne Einstellungen → Alle Einstellungen aufrufen → Allgemein → Signatur. Füge die Vorlage ein und speichere die Änderungen.',
  ionos: 'Melde dich im 1&1 / IONOS Webmail an (mail.ionos.de). Klicke oben rechts auf Einstellungen (Zahnrad) → E-Mail → Signaturen → „Signatur hinzufügen“. Klicke hier auf „Formatiert kopieren“ und füge die Signatur im Textfeld mit ⌘V (bzw. Strg+V) ein.',
  strato: 'Melde dich im STRATO Webmail an (webmail.strato.de). Klicke oben rechts auf Einstellungen (Zahnrad) → E-Mail → Signaturen → „Signatur hinzufügen“. Klicke hier auf „Formatiert kopieren“ und füge die Signatur mit ⌘V (bzw. Strg+V) in das Eingabefeld ein.',
  hetzner: 'Melde dich bei Hetzner Webmail an (webmail.your-server.de). Klicke links auf Einstellungen (Zahnrad) → Identitäten und wähle deine E-Mail-Adresse. Wichtig: Setze das Häkchen bei „HTML-Signatur“. Klicke hier auf „Formatiert kopieren“ und füge die Signatur mit ⌘V (bzw. Strg+V) ein.',
  dogado: 'Melde dich im Dogado Webmail an (webmail.dogado.de). Klicke auf Einstellungen (Zahnrad) → Identitäten (oder Signaturen) und wähle deine Adresse. Aktiviere die Option „HTML-Signatur“, klicke hier auf „Formatiert kopieren“ und füge sie mit ⌘V (bzw. Strg+V) ein.',
  mobile: 'Kopiere die Textfassung. Öffne auf dem iPhone Einstellungen → Apps → Mail → Signatur oder in Outlook Einstellungen → Signatur.',
};

const legalTemplates = {
  company: {
    label: 'GmbH / UG',
    text: 'Rechtsform und Sitz: [Angabe]\nRegistergericht und Registernummer: [Angabe]\nGeschäftsführung: [Name(n)]',
    hint: 'Ergänze die Angaben deiner Gesellschaft und prüfe, welche weiteren Angaben für sie gelten.',
    source: '§ 35a GmbHG',
    url: 'https://www.gesetze-im-internet.de/gmbhg/__35a.html',
  },
  soleTrader: {
    label: 'Einzelunternehmen ohne Handelsregistereintrag',
    text: '[Vorname Nachname]\n[Straße Hausnummer]\n[PLZ Ort]',
    hint: 'Verwende deinen ausgeschriebenen Namen und eine ladungsfähige Geschäftsanschrift. Wenn dein Name schon oben steht, kannst du ihn hier weglassen.',
    source: 'IHK zu Geschäftsbriefen',
    url: 'https://www.ihk.de/koblenz/unternehmensservice/recht/rechtsauskuenfte-von-a-z/allgemeine-infos/pflichtangaben-auf-geschaeftsbriefen-faxen-und-e-mails-3480308',
  },
  registeredTrader: {
    label: 'Eingetragenes Einzelunternehmen (e.K.)',
    text: '[Eingetragene Firma mit Rechtsformzusatz]\nOrt der Handelsniederlassung: [Ort]\nRegistergericht: [Gericht]\nHandelsregisternummer: [HRA-Nummer]',
    hint: 'Übernimm den Firmennamen einschließlich Rechtsformzusatz aus dem Handelsregister.',
    source: '§ 37a HGB',
    url: 'https://www.gesetze-im-internet.de/hgb/__37a.html',
  },
};

const smallBusinessNote = 'Gemäß § 19 UStG wird keine Umsatzsteuer ausgewiesen.';

const previewModes: { value: PreviewMode; label: string }[] = [
  { value: 'edit', label: 'Gestalten' },
  { value: 'light', label: 'Hell' },
  { value: 'dark', label: 'Dunkel' },
  { value: 'blocked', label: 'Ohne Bilder' },
  { value: 'plain', label: 'Klartext' },
];

const paletteItems: { item: PaletteItem; label: string; icon: typeof Mail; businessOnly?: boolean }[] = [
  { item: 'greeting', label: 'Grußformel', icon: MessageSquareQuote },
  { item: 'identity', label: 'Name & Kontakt', icon: UserRound },
  { item: 'logo', label: 'Logo / Foto', icon: ImagePlus },
  { item: 'divider', label: 'Trennlinie', icon: Minus },
  { item: 'textArt', label: 'TextArt', icon: Sparkles },
  { item: 'note', label: 'Freier Text', icon: AlignLeft },
  { item: 'legal', label: 'Pflichtangaben', icon: Scale, businessOnly: true },
];

type History = { past: SignatureLibrary[]; future: SignatureLibrary[]; key?: string; time: number };

export function MailSignaturesView() {
  const [library, setLibrary] = useState<SignatureLibrary>();
  const [persistError, setPersistError] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [legalTemplate, setLegalTemplate] = useState<keyof typeof legalTemplates>('company');
  const [client, setClient] = useState<keyof typeof clients>('apple');
  const [mode, setMode] = useState<PreviewMode>('edit');
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [zoom, setZoom] = useState(1.15);
  const [selection, setSelection] = useState<CanvasSelection>();
  const [identityTarget, setIdentityTarget] = useState<'name' | 'identity'>('name');
  const [studioStep, setStudioStep] = useState<'content' | 'design' | 'setup'>('content');
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [copiedFlag, setCopiedFlag] = useState<'formatted' | 'plain' | null>(null);
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [textArtOpen, setTextArtOpen] = useState(false);
  const [textArtBefore, setTextArtBefore] = useState<SignatureBlock | null>();
  const { desktop: wsDesktop, folders: wsFolders, exists: wsExists } = useWorkspaceFolders();
  const [wsLogoFiles, setWsLogoFiles] = useState<WorkspaceFileEntry[]>([]);
  const libraryRef = useRef<SignatureLibrary>();
  const history = useRef<History>({ past: [], future: [], time: 0 });
  const importInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  libraryRef.current = library;

  useEffect(() => {
    let active = true;
    function initialize(saved?: SignatureLibrary) {
      if (!active) return;
      const first = createSignature('private');
      setLibrary(saved?.projects.length ? saved : { activeId: first.id, projects: [first] });
    }
    loadSignatureLibrary().then(initialize).catch(() => initialize());
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!library) return;
    let active = true;
    saveSignatureLibrary(library).then(
      () => { if (active) setPersistError(false); },
      () => { if (active) setPersistError(true); },
    );
    return () => { active = false; };
  }, [library]);

  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(''), 6000);
    return () => window.clearTimeout(timer);
  }, [status]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.closest('input, textarea, select, [contenteditable="true"]'))) return;
      if (!(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) { event.preventDefault(); undo(); }
      else if ((key === 'z' && event.shiftKey) || key === 'y') { event.preventDefault(); redo(); }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  useEffect(() => {
    if (!wsDesktop || !wsFolders.signaturesSource || !wsExists.signaturesSource) {
      setWsLogoFiles([]);
      return;
    }
    listFolderFiles(wsFolders.signaturesSource, 'images', 40)
      .then(setWsLogoFiles)
      .catch(() => setWsLogoFiles([]));
  }, [wsDesktop, wsFolders.signaturesSource, wsExists.signaturesSource]);

  const project = library?.projects.find(item => item.id === library.activeId);
  if (!library || !project) return <p className="p-6">Signaturen werden geladen …</p>;

  const output = renderSignature(project);
  const previewOutput = renderSignature(project, { hideImage: mode === 'blocked', preferLocalImage: true });
  const designOutput = renderSignature(project, { preferLocalImage: true, markImages: true });
  const fileName = signatureFileName(project.title);
  const template = legalTemplates[legalTemplate];
  const legalText = project.legal.trim();
  const canInsertTemplate = !legalText || legalText === smallBusinessNote;
  const legalWithNote = [project.legal.trimEnd(), smallBusinessNote].filter(Boolean).join('\n\n');
  const canvasBlocks = designOutput.blocks.filter(({ key, html }) =>
    key === 'identity' || (Boolean(html) && (key !== 'legal' || project.profile === 'business') && (key !== 'divider' || project.showDivider)),
  );
  const hasGraphics = Boolean(project.image || project.textArt || httpsUrl(project.imageUrl));
  const hasLogo = Boolean(project.image || httpsUrl(project.imageUrl));
  const activeSelection = selection === 'logo'
    ? (hasLogo ? 'logo' : undefined)
    : canvasBlocks.some(block => block.key === selection) ? selection : undefined;

  // ---------- state changes with undo history ----------

  function commit(next: SignatureLibrary, key?: string) {
    const current = libraryRef.current;
    const h = history.current;
    const now = Date.now();
    if (current && !(key && h.key === key && now - h.time < 1200)) {
      h.past.push(current);
      if (h.past.length > 100) h.past.shift();
    }
    h.future = [];
    h.key = key;
    h.time = now;
    libraryRef.current = next;
    setLibrary(next);
  }

  function update(changes: Partial<SignatureProject>, key?: string, id = project!.id) {
    const current = libraryRef.current;
    if (!current) return;
    commit({
      ...current,
      projects: current.projects.map(item => item.id === id ? { ...item, ...changes } : item),
    }, key);
  }

  function restore(from: SignatureLibrary[], to: SignatureLibrary[], message: string) {
    const current = libraryRef.current;
    const previous = from.pop();
    if (!current || !previous) return;
    to.push(current);
    history.current.key = undefined;
    const activeId = previous.projects.some(item => item.id === current.activeId) ? current.activeId : previous.activeId;
    const next = { ...previous, activeId };
    libraryRef.current = next;
    setLibrary(next);
    setStatus(message);
  }

  function undo() { restore(history.current.past, history.current.future, 'Rückgängig gemacht.'); }
  function redo() { restore(history.current.future, history.current.past, 'Wiederhergestellt.'); }

  function placedOrder(block: SignatureBlock, before: SignatureBlock | null) {
    const order = signatureBlockOrder(project!.blockOrder).filter(item => item !== block);
    if (before && before !== block) {
      order.splice(order.indexOf(before), 0, block);
    } else {
      const visible = canvasBlocks.map(item => item.key).filter(item => item !== block);
      const last = Math.max(-1, ...visible.map(item => order.indexOf(item)));
      order.splice(last + 1, 0, block);
    }
    return order;
  }

  function placeBlock(block: SignatureBlock, before: SignatureBlock | null) {
    update({ blockOrder: placedOrder(block, before) });
  }

  function insertFromPalette(item: PaletteItem, before: SignatureBlock | null) {
    setMode('edit');
    setStudioStep('design');
    if (item === 'logo') {
      imageInput.current?.click();
      return;
    }
    if (item === 'textArt' && !project!.textArt) {
      setTextArtBefore(before);
      setTextArtOpen(true);
      return;
    }
    if (item === 'divider') {
      update({ showDivider: true, blockOrder: placedOrder('divider', before) });
      setSelection('divider');
      setStatus('Trennlinie eingefügt.');
      return;
    }
    const changes: Partial<SignatureProject> = { blockOrder: placedOrder(item, before) };
    if (item === 'greeting' && !project!.greeting.trim()) {
      changes.greeting = project!.profile === 'business' ? 'Mit freundlichen Grüßen' : 'Viele Grüße';
    }
    if (item === 'note' && !project!.note.trim()) changes.note = 'Dein Text – Doppelklick zum Bearbeiten';
    if (item === 'legal' && !project!.legal.trim()) changes.legal = template.text;
    update(changes);
    setSelection(item);
    setStatus(`${signatureBlocks[item]} eingefügt.`);
  }

  function paletteClick(item: PaletteItem) {
    if (item === 'logo' ? hasLogo : item === 'divider' ? project!.showDivider : canvasBlocks.some(block => block.key === item)) {
      setMode('edit');
      setStudioStep('design');
      setSelection(item);
    } else {
      insertFromPalette(item, null);
    }
  }

  function clear(target: CanvasSelection) {
    if (target === 'identity') return;
    if (target === 'logo') update({ image: '', imageUrl: '' });
    else if (target === 'textArt') update({ textArt: undefined });
    else if (target === 'divider') update({ showDivider: false });
    else update({ [target]: '' });
    setSelection(undefined);
    setStatus(`${target === 'logo' ? 'Grafik' : signatureBlocks[target]} entfernt – mit ⌘Z / Strg+Z rückgängig.`);
  }

  function changeTextStyle(target: SignatureTextTarget, style: Partial<SignatureTextStyle> | null) {
    const textStyles = { ...project!.textStyles };
    if (style) {
      textStyles[target] = { ...textStyles[target], ...style };
      if (style.size !== undefined) textStyles[target]!.size = Math.max(9, Math.min(36, style.size));
    } else {
      delete textStyles[target];
    }
    update({ textStyles }, style?.color ? `color-${target}` : undefined);
  }

  function changeImageWidth(slot: SignatureImageSlot, width: number) {
    if (slot === 'logo') update({ imageWidth: width }, 'width-logo');
    else if (project!.textArt) update({ textArt: { ...project!.textArt, width } }, 'width-textArt');
  }

  function add(item: SignatureProject) {
    const current = libraryRef.current;
    if (!current) return;
    commit({ activeId: item.id, projects: [...current.projects, item] });
    setSelection(undefined);
    setStatus('');
  }

  function remove(item: SignatureProject) {
    if (!window.confirm(`„${item.title || 'Signatur'}“ aus diesem Browser löschen?`)) return;
    const current = libraryRef.current;
    if (!current) return;
    const remaining = current.projects.filter(other => other.id !== item.id);
    const projects = remaining.length ? remaining : [createSignature('private')];
    commit({ activeId: projects[0].id, projects });
    setSelection(undefined);
    setStatus('Signatur gelöscht – mit ⌘Z / Strg+Z rückgängig.');
  }

  function focusField(key: keyof SignatureFields) {
    const element = document.getElementById(`sig-field-${key}`);
    element?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    element?.focus();
  }

  // ---------- templates & export ----------

  function applyDesignTemplate(tpl: DesignTemplate) {
    update(tpl.patch);
    setStatus(`Vorlage „${tpl.name}“ angewendet.`);
  }

  function fillSampleData() {
    const isBiz = project!.profile === 'business';
    update({
      greeting: isBiz ? 'Mit freundlichen Grüßen' : 'Viele Grüße',
      name: 'Max Mustermann',
      role: isBiz ? 'Geschäftsführung' : '',
      company: isBiz ? 'Musterstudio GmbH' : '',
      address: isBiz ? 'Hauptstraße 12 · 80331 München' : 'München',
      phone: '+49 89 123456-0',
      email: isBiz ? 'max@musterstudio.de' : 'max.mustermann@beispiel.de',
      website: isBiz ? 'https://www.musterstudio.de' : '',
      ctaText: isBiz ? 'Termin vereinbaren' : '',
      ctaUrl: isBiz ? 'https://www.musterstudio.de/kontakt' : '',
    });
    setStatus('Musterdaten eingefügt – einfach mit deinen eigenen Angaben überschreiben.');
  }

  async function copy(formatted: boolean) {
    let ok = false;
    try {
      if (formatted) {
        await navigator.clipboard.write([new ClipboardItem({
          'text/html': new Blob([output.html], { type: 'text/html' }),
          'text/plain': new Blob([output.plain], { type: 'text/plain' }),
        })]);
      } else {
        await navigator.clipboard.writeText(output.plain);
      }
      ok = true;
    } catch {
      // Fallback unter macOS Desktop-App: nativer Rich-Text-Export in Zwischenablage via server.py
      if (formatted) {
        try {
          const resp = await fetch('/api/signature-copy-rtf', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ html: output.html }),
          });
          if (resp.ok) ok = true;
        } catch {
          // weiter zum manuellen Fallback
        }
      }
    }

    if (ok) {
      setCopiedFlag(formatted ? 'formatted' : 'plain');
      window.setTimeout(() => setCopiedFlag(prev => (prev === (formatted ? 'formatted' : 'plain') ? null : prev)), 3500);
      setStatus(formatted ? '✓ Formatierte Signatur kopiert! Jetzt im Mailprogramm mit ⌘V / Strg+V einfügen.' : '✓ Klartext kopiert!');
      return;
    }

    setMode(formatted ? 'light' : 'plain');
    setStatus('Markiere die Signatur in der Vorschau und kopiere sie mit ⌘C / Strg+C.');
    window.setTimeout(() => {
      if (!preview.current) return;
      const range = document.createRange();
      range.selectNodeContents(preview.current);
      const selected = window.getSelection();
      selected?.removeAllRanges();
      selected?.addRange(range);
      preview.current.scrollIntoView({ block: 'nearest' });
    }, 50);
  }

  async function openInAppleMail() {
    setBusy(true);
    try {
      const emlBlob = await createAppleMailSignature(project!);
      const emlText = await emlBlob.text();
      try {
        const resp = await fetch('/api/signature-open-mail', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ eml: emlText, filename: `${fileName}.eml` }),
        });
        if (resp.ok) {
          setCheckedSteps(prev => ({ ...prev, ['apple-0']: true }));
          setStatus('✓ Direkt in Apple Mail geöffnet! Dort einmal reinklicken, ⌘A und ⌘C drücken.');
          return;
        }
      } catch {
        // Im reinen Browser-Modus ohne lokalen Server: normaler .eml-Download
      }
      downloadSignature(`${fileName}.eml`, emlBlob);
      setCheckedSteps(prev => ({ ...prev, ['apple-0']: true }));
      setStatus('Datei für Apple Mail heruntergeladen – doppelklicke die .eml-Datei zum Öffnen in Mail.');
    } catch {
      setStatus('Der Export ist fehlgeschlagen. Prüfe, ob die Grafik in der Vorschau angezeigt wird.');
    } finally {
      setBusy(false);
    }
  }

  async function downloadAppleMail() {
    setBusy(true);
    try {
      downloadSignature(`${fileName}.eml`, await createAppleMailSignature(project!));
      setStatus('Datei für Apple Mail heruntergeladen.');
    } catch {
      setStatus('Der Export ist fehlgeschlagen. Prüfe, ob die Grafik in der Vorschau angezeigt wird.');
    } finally {
      setBusy(false);
    }
  }

  async function downloadImage() {
    setBusy(true);
    try {
      const { blob, width } = await resizeSignatureImage(project!);
      const extension = blob.type === 'image/jpeg' ? 'jpg' : 'png';
      downloadSignature(`${fileName}-${width}px.${extension}`, blob);
      setStatus('Grafik in der gewählten Größe heruntergeladen.');
    } catch {
      setStatus('Die Grafik konnte nicht skaliert werden.');
    } finally {
      setBusy(false);
    }
  }

  // ---------- files ----------

  async function loadFile(file: File) {
    setBusy(true);
    try {
      add(await importSignature(file));
      setStatus(/\.json$/i.test(file.name)
        ? 'Signaturprojekt geöffnet.'
        : 'Vorhandene Signatur importiert. Prüfe Text, Links und Bilder in der Vorschau.');
    } catch (error) {
      setStatus(error instanceof Error && !(error instanceof SyntaxError) ? error.message : 'Die Projektdatei ist ungültig.');
    } finally {
      setBusy(false);
    }
  }

  async function addImage(file: File) {
    const id = project!.id;
    setBusy(true);
    try {
      update({ image: await readSignatureImage(file), imageUrl: '' }, undefined, id);
      setSelection('logo');
      setMode('edit');
      setStatus('Logo / Foto übernommen! Ziehe an der blauen Ecke für die Größe.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Die Grafik konnte nicht geöffnet werden.');
    } finally {
      setBusy(false);
    }
  }

  function dropFile(file: File) {
    if (file.type.startsWith('image/')) void addImage(file);
    else void loadFile(file);
  }

  async function addTextArt(data: Omit<TextArtAnnotation, 'id' | 'pageNumber' | 'x' | 'y'>) {
    const item = project!;
    setBusy(true);
    try {
      const bytes = await renderTextArtToPngBytes({ ...data, id: item.id, pageNumber: 1, x: 0, y: 0 }, 240, 96);
      const image = await readSignatureImage(new File([bytes], 'TextArt.png', { type: 'image/png' }));
      const changes: Partial<SignatureProject> = {
        textArt: { image, alt: data.text.slice(0, 500), width: item.textArt?.width ?? 160 },
      };
      if (textArtBefore !== undefined) changes.blockOrder = placedOrder('textArt', textArtBefore);
      update(changes, undefined, item.id);
      setSelection('textArt');
      setMode('edit');
      setStatus('TextArt als eigener Baustein eingefügt.');
    } catch {
      setStatus('TextArt konnte nicht als Grafik übernommen werden.');
    } finally {
      setTextArtBefore(undefined);
      setBusy(false);
    }
  }

  // ---------- small render helpers ----------

  function textField(key: keyof SignatureFields, multiline = false) {
    const shared = {
      id: `sig-field-${key}`,
      className: inputClass,
      value: project![key],
      maxLength: 12_000,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        update({ [key]: event.target.value }, `text-${key}`),
      onFocus: () => {
        const block = key === 'greeting' || key === 'note' || key === 'legal' ? key
          : ['name', 'role', 'company', 'email', 'phone', 'website', 'social'].includes(key) ? 'identity' : undefined;
        if (block && canvasBlocks.some(item => item.key === block)) setSelection(block);
      },
    };
    return (
      <label className="block min-w-0 space-y-1" key={key}>
        <span className="text-[11px] font-semibold text-gray-500">{fields[key]}</span>
        {multiline ? <textarea {...shared} rows={3} /> : <input {...shared} />}
      </label>
    );
  }

  function layoutSwitch() {
    const pos = signatureLogoPosition(project!);
    const setPos = (next: LogoPosition) => {
      update({
        logoPosition: next,
        layout: next === 'left' || next === 'right' ? 'columns' : 'stacked',
      });
    };
    return (
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-0.5" role="group" aria-label="Logo-Position">
        {([
          { value: 'left', label: 'Links' },
          { value: 'right', label: 'Rechts' },
          { value: 'top', label: 'Oben' },
          { value: 'bottom', label: 'Unten' },
        ] as const).map(opt => (
          <button
            key={opt.value}
            type="button"
            aria-pressed={pos === opt.value}
            onClick={() => setPos(opt.value)}
            className={`rounded-lg py-1.5 text-[11px] font-semibold transition cursor-pointer ${
              pos === opt.value
                ? 'bg-white text-amber-700 shadow-xs ring-1 ring-amber-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    );
  }

  function moveContactField(key: ContactFieldKey, delta: -1 | 1) {
    const order = signatureContactOrder(project!.contactOrder);
    const idx = order.indexOf(key);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= order.length) return;
    const next = [...order];
    [next[idx], next[target]] = [next[target], next[idx]];
    update({ contactOrder: next });
  }

  function columnDividerControls(item: SignatureProject) {
    return (
      <div className="space-y-2 pt-1">
        <label className="block space-y-1">
          <span className="text-[11px] font-medium text-gray-600">Vertikaler Trennstrich</span>
          <select className={inputClass} value={item.dividerStyle ?? (item.profile === 'business' ? 'accent' : 'none')}
            onChange={event => update({ dividerStyle: event.currentTarget.value as DividerStyle })}>
            <option value="none">Kein Trennstrich</option>
            <option value="accent">Akzentfarbe (wie im Beispiel)</option>
            <option value="gray">Dezentes Grau</option>
          </select>
        </label>
        {(item.dividerStyle === 'accent' || item.dividerStyle === 'gray') && (
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-gray-600">Strichstärke</span>
            <select className={inputClass} value={item.dividerWidth ?? 2}
              onChange={event => update({ dividerWidth: Number(event.currentTarget.value) })}>
              <option value="1">1 px (fein)</option>
              <option value="2">2 px (markant wie Vorlage)</option>
              <option value="3">3 px (kräftig)</option>
            </select>
          </label>
        )}
        <label className="block space-y-1">
          <span className="text-[11px] font-medium text-gray-600">Vertikale Ausrichtung</span>
          <select className={inputClass} value={item.valign ?? (item.profile === 'business' ? 'middle' : 'top')}
            onChange={event => update({ valign: event.currentTarget.value as VerticalAlign })}>
            <option value="middle">Mittig zentriert (ausbalanciert)</option>
            <option value="top">Oben bündig</option>
          </select>
        </label>
      </div>
    );
  }

  function widthSlider(label: string, value: number, onChange: (value: number) => void) {
    return (
      <label className="block space-y-1">
        <span className="flex justify-between text-[11px] font-semibold text-gray-500"><span>{label}</span><span>{value} px</span></span>
        <input className="block w-full accent-[#0071E3]" type="range" min="32" max="240" value={value}
          onChange={event => onChange(Number(event.currentTarget.value))} />
      </label>
    );
  }

  function blockTextArea(key: InlineText) {
    return (
      <label className="block space-y-1">
        <span className="text-[11px] font-semibold text-gray-500">Text</span>
        <textarea className={inputClass} rows={key === 'legal' ? 5 : 3} maxLength={12_000} value={project![key]}
          onChange={event => update({ [key]: event.currentTarget.value }, `text-${key}`)} />
      </label>
    );
  }

  function inspector() {
    const item = project!;
    if (!activeSelection) {
      return (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-gray-200 px-4 py-6 text-center">
          <MousePointerClick size={22} className="text-[#0071E3]" />
          <p className="text-xs font-semibold text-gray-800">Baustein in der Signatur anklicken</p>
          <p className="text-[11px] text-gray-500">Dann erscheinen hier Schrift, Farbe, Größe und weitere Einstellungen.</p>
        </div>
      );
    }
    if (activeSelection === 'divider') {
      return (
        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-gray-500">Linienfarbe</span>
            <select className={inputClass} value={item.horizontalDividerColor ?? 'gray'}
              onChange={event => update({ horizontalDividerColor: event.currentTarget.value as 'accent' | 'gray' })}>
              <option value="gray">Dezentes Grau</option>
              <option value="accent">Akzentfarbe ({item.color})</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-gray-500">Linienstärke</span>
            <select className={inputClass} value={item.horizontalDividerWidth ?? 1}
              onChange={event => update({ horizontalDividerWidth: Number(event.currentTarget.value) })}>
              <option value="1">1 px (fein)</option>
              <option value="2">2 px (markant)</option>
              <option value="3">3 px (kräftig)</option>
            </select>
          </label>
          <div className="rounded-xl border border-gray-200/70 bg-[#F5F5F7] p-2.5 text-[11px] leading-relaxed text-gray-600">
            💡 <strong>Hinweis:</strong> Dies ist die waagerechte Trennlinie, die du per Drag & Drop frei verschieben kannst. Den <em>senkrechten</em> Strich neben dem Logo stellst du ein, indem du auf das Logo klickst.
          </div>
          <button type="button" className={`${secondaryClass} w-full text-red-600 hover:bg-red-50`} onClick={() => clear('divider')}>
            <Trash2 size={14} /> Trennlinie entfernen
          </button>
        </div>
      );
    }
    if (activeSelection === 'logo') {
      return (
        <div className="space-y-3">
          {item.image && (
            <div className="flex items-center justify-center rounded-xl bg-[#F5F5F7] p-3">
              <img src={item.image} alt="" className="max-h-24 max-w-full object-contain" />
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={secondaryClass} disabled={busy} onClick={() => imageInput.current?.click()}>
              <ImagePlus size={14} /> Ersetzen
            </button>
            <button type="button" className={secondaryClass} disabled={busy} onClick={() => clear('logo')}>
              <Trash2 size={14} /> Entfernen
            </button>
          </div>
          {widthSlider('Breite', item.imageWidth, width => changeImageWidth('logo', width))}
          
          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-gray-500">Bildform & Stil</span>
            <div className="flex rounded-xl bg-[#F5F5F7] p-0.5" role="group" aria-label="Bildform">
              <button type="button" className={segmentClass} aria-pressed={(!item.imageShape || item.imageShape === 'square')}
                onClick={() => update({ imageShape: 'square' })}>Eckig</button>
              <button type="button" className={segmentClass} aria-pressed={item.imageShape === 'rounded'}
                onClick={() => update({ imageShape: 'rounded' })}>Abgerundet</button>
              <button type="button" className={segmentClass} aria-pressed={item.imageShape === 'circle'}
                onClick={() => update({ imageShape: 'circle' })}>Rund (Avatar)</button>
            </div>
            <label className="flex items-center gap-2 pt-1 text-[11px] font-medium text-gray-700 cursor-pointer">
              <input type="checkbox" checked={Boolean(item.imageBorder)} onChange={event => update({ imageBorder: event.currentTarget.checked })} />
              Feiner Rahmen um die Grafik
            </label>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-gray-500">Anordnung</span>
            {layoutSwitch()}
          </div>

          {item.layout === 'columns' && (
            <div className="space-y-2 border-t border-gray-100 pt-3">
              <span className="text-[11px] font-semibold text-gray-500">Trennstrich & Ausrichtung</span>
              {columnDividerControls(item)}
            </div>
          )}

          {textField('imageAlt')}
          {textField('imageUrl')}
          {item.imageUrl && !httpsUrl(item.imageUrl) && <p className="text-[11px] text-amber-800">Gib eine vollständige HTTPS-Adresse für die Grafik ein.</p>}
          {item.image && (
            <button type="button" className={secondaryClass} disabled={busy} onClick={() => void downloadImage()}>
              <Download size={14} /> Grafik laden ({item.imageWidth} px)
            </button>
          )}
        </div>
      );
    }
    if (activeSelection === 'textArt' && item.textArt) {
      return (
        <div className="space-y-3">
          {widthSlider('Breite', item.textArt.width, width => changeImageWidth('textArt', width))}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={secondaryClass} disabled={busy} onClick={() => setTextArtOpen(true)}>
              <Sparkles size={14} /> Ersetzen
            </button>
            <button type="button" className={secondaryClass} disabled={busy} onClick={() => clear('textArt')}>
              <Trash2 size={14} /> Entfernen
            </button>
          </div>
        </div>
      );
    }
    if (activeSelection === 'identity') {
      return (
        <div className="space-y-3">
          <div className="flex rounded-xl bg-[#F5F5F7] p-0.5" role="group" aria-label="Textbereich">
            <button type="button" className={segmentClass} aria-pressed={identityTarget === 'name'}
              onClick={() => setIdentityTarget('name')}>Name</button>
            <button type="button" className={segmentClass} aria-pressed={identityTarget === 'identity'}
              onClick={() => setIdentityTarget('identity')}>Kontaktdaten</button>
          </div>
          <SignatureStylePanel project={item} target={identityTarget} onChangeStyle={changeTextStyle} />

          <div className="space-y-1 border-t border-gray-100 pt-3">
            <span className="text-[11px] font-semibold text-gray-500">Kontaktzeilen-Beschriftung</span>
            <select className={inputClass} value={item.contactLabels ?? (item.profile === 'business' ? 'text' : 'none')}
              onChange={event => update({ contactLabels: event.currentTarget.value as ContactLabelStyle })}>
              <option value="text">Klassisch (Tel., E-Mail, Web)</option>
              <option value="compact">Kompakt (T:, E:, W:)</option>
              <option value="icon">Symbole (📞, ✉️, 🌐)</option>
              <option value="none">Ohne Präfix (nur Kontaktdaten)</option>
            </select>
          </div>

          <div className="space-y-2 border-t border-gray-100 pt-3">
            <span className="text-[11px] font-semibold text-gray-500">Logo / Foto & Trennstrich</span>
            {hasLogo ? (
              <>
                {layoutSwitch()}
                {item.layout === 'columns' && columnDividerControls(item)}
                <button type="button" className={`${secondaryClass} w-full`} onClick={() => setSelection('logo')}>
                  <ImagePlus size={14} /> Grafik & Form bearbeiten
                </button>
              </>
            ) : (
              <button type="button" className={`${secondaryClass} w-full`} disabled={busy} onClick={() => imageInput.current?.click()}>
                <ImagePlus size={14} /> Foto, Logo oder Banner hinzufügen
              </button>
            )}
          </div>
        </div>
      );
    }
    const key = activeSelection as InlineText;
    return (
      <div className="space-y-3">
        <SignatureStylePanel project={item} target={key} onChangeStyle={changeTextStyle} />
        {blockTextArea(key)}
        {key === 'legal' && (
          <div className="space-y-2 border-t border-gray-100 pt-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-gray-500">Textbaustein für Geschäftsangaben</span>
              <select className={inputClass} value={legalTemplate} onChange={event =>
                setLegalTemplate(event.currentTarget.value as keyof typeof legalTemplates)}>
                {Object.entries(legalTemplates).map(([value, entry]) => <option key={value} value={value}>{entry.label}</option>)}
              </select>
            </label>
            <button type="button" className={`${secondaryClass} w-full`} disabled={!canInsertTemplate}
              onClick={() => update({ legal: [template.text, legalText].filter(Boolean).join('\n\n') })}>Textbaustein einsetzen</button>
            {!canInsertTemplate && <p className="text-[11px] text-gray-500">Leere das Textfeld, um eine Vorlage einzusetzen.</p>}
            <p className="text-[11px] text-gray-500">{template.hint} <a className="underline" href={template.url} target="_blank" rel="noreferrer">{template.source}</a></p>
            <button type="button" className={`${secondaryClass} w-full`}
              disabled={item.legal.includes(smallBusinessNote) || legalWithNote.length > 12_000}
              onClick={() => update({ legal: legalWithNote })}>Kleinunternehmer-Hinweis ergänzen</button>
            <p className="text-[11px] text-gray-500">Optional, wenn du die Kleinunternehmerregelung anwendest. Bei steuerfreien Kleinunternehmerumsätzen gehört der Hinweis auch auf die Rechnung. <a className="underline" href="https://www.gesetze-im-internet.de/ustdv_1980/__34a.html" target="_blank" rel="noreferrer">§ 34a UStDV</a></p>
          </div>
        )}
      </div>
    );
  }

  const selectionLabel = activeSelection === 'logo' ? 'Logo / Foto' : activeSelection ? signatureBlocks[activeSelection] : 'Auswahl';
  const zoomIndex = zoomSteps.indexOf(zoom);

  return (
    <section className="flex h-[calc(100vh-64px)] flex-col overflow-y-auto aurora-app-bg lg:overflow-hidden" aria-labelledby="mail-signatures-title">
      <h2 id="mail-signatures-title" className="sr-only">E-Mail-Signaturen</h2>
      <input ref={importInput} className="hidden" type="file" accept=".json,.html,.htm,.txt"
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void loadFile(file);
        }} />
      <input ref={imageInput} className="hidden" type="file" accept="image/*" onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file) void addImage(file);
      }} />

      {/* ---------- Top toolbar: project & view ---------- */}
      <div className="z-20 flex min-h-[56px] flex-wrap items-center justify-between gap-2 border-b border-[#E8E8ED] bg-white px-3 py-1.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-xs" title="E-Mail-Signaturen">
            <Mail size={16} aria-hidden="true" />
          </span>
          <label className="relative">
            <span className="sr-only">Meine Signaturen</span>
            <select className="h-8 max-w-[200px] appearance-none rounded-xl border border-gray-200 bg-[#F5F5F7] pl-2.5 pr-7 text-xs font-semibold focus:border-[#0071E3] focus:outline-none"
              value={project.id} disabled={busy} title={`Meine Signaturen (${library.projects.length})`}
              onChange={event => {
                const activeId = event.currentTarget.value;
                const next = { ...library, activeId };
                libraryRef.current = next;
                setLibrary(next);
                setSelection(undefined);
                setStatus('');
              }}>
              {library.projects.map(item => <option key={item.id} value={item.id}>{item.title || 'Unbenannte Signatur'}</option>)}
            </select>
            <ChevronDown size={14} className="pointer-events-none absolute right-2 top-2 text-gray-500" />
          </label>
          <input aria-label="Projektname" className="h-8 w-36 rounded-xl border border-gray-200 bg-white px-2.5 text-xs font-semibold focus:border-[#0071E3] focus:outline-none sm:w-44"
            value={project.title} maxLength={200} onChange={event => update({ title: event.currentTarget.value }, 'text-title')} />
          <div className="relative">
            <button type="button" className={pillClass} disabled={busy} aria-expanded={newMenuOpen} onClick={() => setNewMenuOpen(open => !open)}>
              <Plus size={14} /> Neu <ChevronDown size={12} />
            </button>
            {newMenuOpen && (
              <div className="absolute left-0 top-9 z-40 w-48 space-y-1 rounded-2xl border border-gray-200 bg-white p-2 text-xs shadow-2xl"
                onMouseLeave={() => setNewMenuOpen(false)}>
                {(['private', 'business'] as const).map(profile => (
                  <button key={profile} type="button" className="flex w-full items-center gap-2 rounded-xl px-3 py-2 font-semibold hover:bg-gray-100"
                    onClick={() => { add(createSignature(profile)); setNewMenuOpen(false); }}>
                    <Plus size={14} className="text-[#0071E3]" /> {profile === 'private' ? 'Private Signatur' : 'Geschäftliche Signatur'}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button type="button" className={pillClass} disabled={busy} onClick={() => importInput.current?.click()} title="Signaturprojekt (.json), HTML- oder Textdatei öffnen">
            <FolderOpen size={14} /> <span className="hidden xl:inline">Öffnen</span>
          </button>
          <button type="button" className={pillClass} disabled={busy} title="Duplizieren" onClick={() => add({
            ...project, id: createSignature(project.profile).id, title: `${project.title} – Kopie`,
          })}><CopyPlus size={14} /> <span className="hidden xl:inline">Duplizieren</span></button>
          <button type="button" className={`${pillClass} hover:bg-red-50 hover:text-red-600`} disabled={busy} title="Signatur löschen" onClick={() => remove(project)}>
            <Trash2 size={14} />
          </button>
          <div className="ml-0.5 flex items-center rounded-xl bg-[#F5F5F7] p-0.5">
            <button type="button" className="rounded-lg p-1.5 text-gray-700 transition hover:bg-white disabled:opacity-30" disabled={!history.current.past.length}
              title="Rückgängig (⌘Z / Strg+Z)" aria-label="Rückgängig" onClick={undo}><Undo2 size={15} /></button>
            <button type="button" className="rounded-lg p-1.5 text-gray-700 transition hover:bg-white disabled:opacity-30" disabled={!history.current.future.length}
              title="Wiederholen (⌘⇧Z / Strg+Y)" aria-label="Wiederholen" onClick={redo}><Redo2 size={15} /></button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex rounded-xl bg-[#F5F5F7] p-0.5" role="group" aria-label="Ansicht">
            {previewModes.map(item => (
              <button key={item.value} type="button" className={`${segmentClass} flex-none`} aria-pressed={mode === item.value}
                onClick={() => setMode(item.value)}>{item.label}</button>
            ))}
          </div>
          <button type="button" className={primaryClass} disabled={busy} onClick={() => {
            exportSignatureProject(project);
            setStatus('Projektdatei heruntergeladen.');
          }}><Download size={14} /> Projekt sichern</button>
        </div>
      </div>
      {persistError && (
        <p role="alert" className="border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-xs font-medium text-amber-900">
          Der Browser konnte den Entwurf nicht sichern. Lade eine Projektdatei herunter.
        </p>
      )}

      {/* ---------- Workspace: Dominant Live Preview | Guided 3-Step Studio ---------- */}
      <div className="flex flex-1 flex-col lg:flex-row lg:overflow-hidden">
        {/* Left/Center: Large Live E-Mail Preview Canvas */}
        <div className="relative flex min-h-[55vh] flex-1 flex-col bg-slate-200/75 lg:min-h-0">
          <SignatureCanvas
            key={project.id}
            project={project}
            blocks={canvasBlocks}
            selection={activeSelection}
            mode={mode}
            device={device}
            zoom={zoom}
            previewHtml={previewOutput.html}
            plain={output.plain}
            previewRef={preview}
            onSelect={next => {
              setSelection(next);
              if (next) setStudioStep('design');
            }}
            onPlace={placeBlock}
            onPaletteDrop={insertFromPalette}
            onFileDrop={dropFile}
            onClear={clear}
            onReplaceImage={() => imageInput.current?.click()}
            onChangeText={(field, value) => update({ [field]: value }, `text-${field}`)}
            onEditIdentity={() => {
              setStudioStep('content');
              window.setTimeout(() => focusField('name'), 40);
            }}
            onImageWidth={changeImageWidth}
          />

          {status && (
            <div role="status" className="pointer-events-none absolute left-1/2 top-4 z-20 max-w-[90%] -translate-x-1/2 rounded-2xl bg-slate-900/92 px-4 py-2 text-xs font-medium text-white shadow-xl backdrop-blur">
              {status}
            </div>
          )}

          {/* Floating view controls */}
          <div className="absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-slate-200/90 bg-white/92 px-3 py-1.5 shadow-lg backdrop-blur-md">
            <div className="flex rounded-full bg-slate-100 p-0.5" role="group" aria-label="Bildschirmbreite">
              <button type="button" className={`${segmentClass} rounded-full`} aria-pressed={device === 'desktop'} title="Desktop-Ansicht"
                onClick={() => setDevice('desktop')}><Monitor size={14} /><span className="hidden sm:inline">Desktop</span></button>
              <button type="button" className={`${segmentClass} rounded-full`} aria-pressed={device === 'mobile'} title="Schmale Ansicht (Smartphone)"
                onClick={() => setDevice('mobile')}><Smartphone size={14} /><span className="hidden sm:inline">Mobil</span></button>
            </div>
            <div className="h-4 w-px bg-slate-200" />
            <button type="button" className="rounded-full p-1 text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer" aria-label="Verkleinern"
              disabled={zoomIndex <= 0} onClick={() => setZoom(zoomSteps[zoomIndex - 1])}><ZoomOut size={15} /></button>
            <button type="button" className="w-10 text-center font-mono text-[11px] font-semibold text-slate-700 cursor-pointer" title="Auf 100 % zurücksetzen"
              onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
            <button type="button" className="rounded-full p-1 text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer" aria-label="Vergrößern"
              disabled={zoomIndex >= zoomSteps.length - 1} onClick={() => setZoom(zoomSteps[zoomIndex + 1])}><ZoomIn size={15} /></button>
          </div>

          {mode === 'edit' && (
            <p className="pointer-events-none absolute left-4 top-3 hidden max-w-[290px] text-[11px] leading-snug text-slate-500 xl:block">
              Klicke auf Elemente zum Bearbeiten · Bilder direkt aus dem Finder hierher ziehen
            </p>
          )}
        </div>

        {/* Right: Guided 3-Step Studio Panel */}
        <aside className="flex flex-col border-t border-slate-200/80 bg-white lg:w-[410px] lg:shrink-0 lg:overflow-hidden lg:border-l lg:border-t-0">
          {/* 3-Step Guided Stepper */}
          <div className="border-b border-slate-200/80 bg-slate-50/70 p-2.5">
            <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-900/[0.05] p-1" role="tablist" aria-label="Schritte">
              {([
                { id: 'content', num: '1', label: 'Vorlage & Daten' },
                { id: 'design', num: '2', label: 'Design' },
                { id: 'setup', num: '3', label: 'Einrichten' },
              ] as const).map(item => {
                const active = studioStep === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStudioStep(item.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-white text-amber-700 shadow-sm ring-1 ring-amber-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
                      active ? 'bg-amber-500 text-white' : 'bg-slate-200 text-slate-600'
                    }`}>
                      {item.num}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 space-y-5 p-4 lg:overflow-y-auto">
            {/* ==================== SCHRITT 1: VORLAGE & DATEN ==================== */}
            {studioStep === 'content' && (
              <>
                {/* 6 Fertige Design-Vorlagen */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className={sectionTitle}>Design-Vorlage wählen (1 Klick)</span>
                    {!project.name.trim() && (
                      <button
                        type="button"
                        onClick={fillSampleData}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-100 border border-amber-200/80 transition cursor-pointer"
                      >
                        <Wand2 size={12} />
                        <span>Musterdaten testen</span>
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {DESIGN_TEMPLATES.map(tpl => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => applyDesignTemplate(tpl)}
                        className="group rounded-2xl border border-slate-200 bg-white p-2.5 text-left transition hover:border-amber-400 hover:shadow-xs cursor-pointer"
                      >
                        <div className={`mb-2 h-1.5 w-10 rounded-full bg-gradient-to-r ${tpl.bar}`} />
                        <div className="text-xs font-bold text-slate-900 group-hover:text-amber-700 transition">{tpl.name}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{tpl.tagline}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Privat / Geschäftlich + Logo/Foto Upload */}
                <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-4">
                  <div className="flex rounded-xl bg-slate-100 p-0.5" role="group" aria-label="Profil">
                    {(['private', 'business'] as const).map(p => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => update({ profile: p })}
                        className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition cursor-pointer ${
                          project.profile === p ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {p === 'private' ? 'Privat' : 'Geschäftlich'}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => imageInput.current?.click()}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-amber-300 bg-amber-50/60 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100/70 transition cursor-pointer"
                  >
                    <ImagePlus size={14} />
                    <span>{hasLogo ? 'Logo / Foto ändern' : 'Logo / Foto laden'}</span>
                  </button>
                </div>

                {/* Logos direkt aus dem konfigurierten Signaturen-Quellordner */}
                {wsLogoFiles.length > 0 && (
                  <div className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-amber-800">
                      <span>Logos aus „{folderBaseName(wsFolders.signaturesSource)}“</span>
                      <button
                        type="button"
                        onClick={() => void openFolderInSystem(wsFolders.signaturesSource)}
                        className="text-amber-700 hover:underline inline-flex items-center gap-0.5 cursor-pointer font-semibold normal-case"
                      >
                        Ordner <ExternalLink size={10} />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {wsLogoFiles.slice(0, 12).map((entry) => (
                        <button
                          key={entry.path}
                          type="button"
                          onClick={async () => {
                            try {
                              const file = await readLocalFileAsFile(entry);
                              await addImage(file);
                            } catch (err) {
                              setStatus(err instanceof Error ? err.message : 'Logo konnte nicht geladen werden.');
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white hover:bg-amber-100/60 border border-amber-200 text-[11px] font-medium text-slate-700 hover:text-amber-950 transition cursor-pointer max-w-[170px]"
                          title={entry.name}
                        >
                          <img
                            src={`/api/fs/read-file?path=${encodeURIComponent(entry.path)}`}
                            alt=""
                            className="w-4 h-4 rounded object-cover shrink-0 bg-slate-100"
                          />
                          <span className="truncate">{entry.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Angaben */}
                <div className="space-y-2.5 border-t border-slate-100 pt-4">
                  <div className={sectionTitle}>Deine Angaben</div>
                  {textField('name')}
                  {project.profile === 'business' && (
                    <div className="grid grid-cols-2 gap-2">{(['role', 'company'] as const).map(key => textField(key))}</div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    {textField('phone')}
                    {textField('email')}
                  </div>
                  {textField('website')}
                  {textField('address')}
                  {textField('greeting')}

                  <div className="space-y-1.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-2.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Aktions-Button (optional, z. B. „Termin buchen“)</span>
                    <div className="grid grid-cols-2 gap-2">
                      {textField('ctaText')}
                      {textField('ctaUrl')}
                    </div>
                  </div>

                  {textField('social')}
                  {textField('note', true)}
                  {project.profile === 'business' && textField('legal', true)}
                </div>

                <button
                  type="button"
                  onClick={() => setStudioStep('design')}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                >
                  <span>Weiter zu Schritt 2: Design &amp; Feinschliff</span>
                  <ArrowRight size={14} />
                </button>
              </>
            )}

            {/* ==================== SCHRITT 2: DESIGN & FEINSCHLIFF ==================== */}
            {studioStep === 'design' && (
              <>
                <div className="space-y-3">
                  <div className={sectionTitle}>Farben, Schrift &amp; Stil</div>
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-slate-500">Akzentfarbe (Name, Trennstrich, Button &amp; Links)</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {accentSwatches.map(color => (
                        <button key={color} type="button" aria-label={`Akzentfarbe ${color}`} aria-pressed={project.color.toLowerCase() === color.toLowerCase()}
                          className="h-7 w-7 rounded-full border-2 border-white shadow-xs ring-1 ring-slate-200 transition hover:scale-110 aria-pressed:ring-2 aria-pressed:ring-amber-500 cursor-pointer"
                          style={{ backgroundColor: color }} onClick={() => update({ color })} />
                      ))}
                      <input type="color" aria-label="Eigene Akzentfarbe" className="h-7 w-9 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5"
                        value={project.color} onChange={event => update({ color: event.currentTarget.value }, 'color-accent')} />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-500">Schriftart</span>
                      <select className={inputClass} value={project.font} style={{ fontFamily: signatureFonts[project.font] }}
                        onChange={event => update({ font: event.currentTarget.value as SignatureProject['font'] })}>
                        {Object.keys(signatureFonts).map(font => <option key={font}>{font}</option>)}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-500">Abstand</span>
                      <select className={inputClass} value={project.spacing ?? 'normal'}
                        onChange={event => update({ spacing: event.currentTarget.value as SpacingStyle })}>
                        <option value="compact">Kompakt</option>
                        <option value="normal">Standard</option>
                        <option value="relaxed">Luftig</option>
                      </select>
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-500">Kontaktdaten-Kennzeichnung</span>
                    <select className={inputClass} value={project.contactLabels ?? 'text'}
                      onChange={event => update({ contactLabels: event.currentTarget.value as ContactLabelStyle })}>
                      <option value="icon">Moderne Symbole (☎ ✉ 🌐)</option>
                      <option value="text">Ausgeschrieben (Telefon:, E-Mail:)</option>
                      <option value="compact">Kurzform (T:, E:, W:)</option>
                      <option value="none">Minimal (nur Werte)</option>
                    </select>
                  </label>

                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
                    <span className="text-xs font-semibold text-slate-700">Horizontale Trennlinie</span>
                    <button
                      type="button"
                      onClick={() => update({ showDivider: !project.showDivider })}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                        project.showDivider ? 'bg-amber-500 text-white' : 'bg-white border border-slate-200 text-slate-600'
                      }`}
                    >
                      {project.showDivider ? 'Aktiv' : 'Aus'}
                    </button>
                  </div>

                  {hasLogo && (
                    <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Logo-Position &amp; Form</span>
                      {layoutSwitch()}
                      {(signatureLogoPosition(project) === 'left' || signatureLogoPosition(project) === 'right') && columnDividerControls(project)}
                      <div className="grid grid-cols-3 gap-1 pt-1">
                        {([
                          { value: 'square', label: 'Eckig' },
                          { value: 'rounded', label: 'Abgerundet' },
                          { value: 'circle', label: 'Kreis' },
                        ] as const).map(opt => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => update({ imageShape: opt.value })}
                            className={`rounded-lg py-1.5 text-[11px] font-semibold border transition cursor-pointer ${
                              (project.imageShape ?? 'square') === opt.value
                                ? 'border-amber-500 bg-amber-50 text-amber-800'
                                : 'border-slate-200 bg-white text-slate-600'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Frei sortierbare Reihenfolge der Kontaktdaten */}
                  {(() => {
                    const order = signatureContactOrder(project.contactOrder);
                    const hasValue = (k: ContactFieldKey) => {
                      if (k === 'role' || k === 'company') return project.profile === 'business' && Boolean(project[k].trim());
                      if (k === 'cta') return Boolean(project.ctaText.trim());
                      return Boolean(project[k].trim());
                    };
                    const activeKeys = order.filter(hasValue);
                    if (activeKeys.length < 2) return null;
                    return (
                      <div className="space-y-1.5 rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Reihenfolge deiner Daten</span>
                        <div className="space-y-1">
                          {activeKeys.map((key, idx) => (
                            <div key={key} className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-2.5 py-1.5 text-xs">
                              <span className="font-semibold text-slate-700 truncate">{contactFieldLabels[key]}</span>
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => {
                                    const prevKey = activeKeys[idx - 1];
                                    const full = [...order];
                                    const a = full.indexOf(key);
                                    const b = full.indexOf(prevKey);
                                    [full[a], full[b]] = [full[b], full[a]];
                                    update({ contactOrder: full });
                                  }}
                                  className="rounded-lg p-1 text-slate-500 hover:bg-amber-50 hover:text-amber-700 disabled:opacity-25 cursor-pointer"
                                  title="Nach oben"
                                >
                                  <ArrowUp size={13} />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === activeKeys.length - 1}
                                  onClick={() => {
                                    const nextKey = activeKeys[idx + 1];
                                    const full = [...order];
                                    const a = full.indexOf(key);
                                    const b = full.indexOf(nextKey);
                                    [full[a], full[b]] = [full[b], full[a]];
                                    update({ contactOrder: full });
                                  }}
                                  className="rounded-lg p-1 text-slate-500 hover:bg-amber-50 hover:text-amber-700 disabled:opacity-25 cursor-pointer"
                                  title="Nach unten"
                                >
                                  <ArrowDown size={13} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Bausteine & TextArt */}
                <div className="space-y-2 border-t border-slate-100 pt-4">
                  <div className={sectionTitle}>Bausteine &amp; Extras</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {paletteItems.filter(entry => !entry.businessOnly || project.profile === 'business').map(({ item, label, icon: Icon }) => {
                      const used = item === 'logo' ? hasLogo : canvasBlocks.some(block => block.key === item && block.html);
                      return (
                        <button
                          key={item}
                          type="button"
                          draggable
                          onDragStart={(event: DragEvent<HTMLButtonElement>) => {
                            event.dataTransfer.effectAllowed = 'copy';
                            event.dataTransfer.setData(PALETTE_MIME, item);
                            event.dataTransfer.setData('text/plain', label);
                          }}
                          onClick={() => paletteClick(item)}
                          className={`group relative flex cursor-pointer flex-col items-center gap-1 rounded-xl border px-2 py-2 text-[10px] font-semibold transition ${
                            activeSelection === item
                              ? 'border-amber-500 bg-amber-50 text-amber-800'
                              : 'border-slate-200 bg-slate-50/60 text-slate-700 hover:border-amber-300 hover:bg-white'
                          }`}
                        >
                          <Icon size={15} className={used ? 'text-amber-600' : 'text-slate-500'} />
                          <span className="truncate max-w-full">{label}</span>
                          {used && <Check size={10} className="absolute right-1.5 top-1.5 text-emerald-600" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Einzelauswahl-Inspektor (wenn ein Element im Canvas gewählt wurde) */}
                {activeSelection && (
                  <div className="space-y-2.5 border-t border-slate-100 pt-4">
                    <div className={sectionTitle}>Ausgewählt: {selectionLabel}</div>
                    {inspector()}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setStudioStep('setup')}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                >
                  <span>Weiter zu Schritt 3: Im Mailprogramm einrichten</span>
                  <ArrowRight size={14} />
                </button>
              </>
            )}

            {/* ==================== SCHRITT 3: EINRICHTUNGS-ASSISTENT ==================== */}
            {studioStep === 'setup' && (() => {
              const guide = clientGuides[client];
              return (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className={sectionTitle}>1. Welches Mailprogramm nutzt du?</div>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_CLIENTS.map(item => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setClient(item.key)}
                          className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold border transition cursor-pointer ${
                            client === item.key
                              ? 'border-amber-500 bg-amber-500 text-white shadow-xs'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-amber-300 hover:bg-amber-50'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                    <select className={inputClass} aria-label="Alle Mailprogramme & Webmailer" value={client} onChange={event => setClient(event.currentTarget.value as keyof typeof clients)}>
                      {clientGroups.map(group => (
                        <optgroup key={group.group} label={group.group}>
                          {group.items.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
                        </optgroup>
                      ))}
                    </select>
                  </div>

                  {/* 1-Klick-Aktionen */}
                  <div className="space-y-2 rounded-2xl border border-emerald-200/90 bg-emerald-50/50 p-3.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">2. Signatur übernehmen (1 Klick)</div>

                    {client === 'apple' && (
                      <button
                        type="button"
                        disabled={busy || (!output.plain && !hasGraphics)}
                        onClick={() => void openInAppleMail()}
                        className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-700 hover:to-blue-700 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition disabled:opacity-50 cursor-pointer"
                      >
                        <Mail size={15} />
                        <span>Direkt in Apple Mail öffnen (.eml)</span>
                      </button>
                    )}

                    {client === 'thunderbird' && (
                      <button
                        type="button"
                        onClick={() => {
                          downloadSignature(
                            `${fileName}.html`,
                            new Blob([`<!doctype html><html lang="de"><meta charset="utf-8"><title>Signatur</title><body>${output.html}</body></html>`], { type: 'text/html;charset=utf-8' }),
                          );
                          setCheckedSteps(prev => ({ ...prev, ['thunderbird-0']: true }));
                          setStatus('✓ HTML-Signaturdatei heruntergeladen.');
                        }}
                        className="w-full flex items-center justify-center gap-2 rounded-xl bg-sky-600 hover:bg-sky-700 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                      >
                        <Download size={15} />
                        <span>HTML-Signaturdatei laden</span>
                      </button>
                    )}

                    {client !== 'mobile' && (
                      <button
                        type="button"
                        disabled={!output.plain && !hasGraphics}
                        onClick={() => {
                          void copy(true);
                          if (client !== 'apple' && client !== 'thunderbird') {
                            setCheckedSteps(prev => ({ ...prev, [`${client}-0`]: true }));
                          }
                        }}
                        className={`w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition disabled:opacity-50 cursor-pointer ${
                          copiedFlag === 'formatted'
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : client === 'apple' || client === 'thunderbird'
                            ? 'bg-white border border-slate-200 text-slate-800 hover:bg-slate-100'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                        }`}
                      >
                        {copiedFlag === 'formatted' ? <CheckCircle2 size={15} /> : <Copy size={15} />}
                        <span>{copiedFlag === 'formatted' ? 'In Zwischenablage kopiert!' : 'Signatur formatiert kopieren'}</span>
                      </button>
                    )}

                    {wsDesktop && (
                      <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-2.5 space-y-1.5">
                        {wsFolders.signaturesTarget && wsExists.signaturesTarget && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const htmlBlob = new Blob(
                                  [`<!doctype html><html lang="de"><meta charset="utf-8"><title>Signatur</title><body>${output.html}</body></html>`],
                                  { type: 'text/html;charset=utf-8' },
                                );
                                const savedPath = await saveBlobToWorkspaceFolder(
                                  wsFolders.signaturesTarget,
                                  `${fileName}.html`,
                                  htmlBlob,
                                );
                                setStatus(`✓ Signatur gespeichert in: ${savedPath}`);
                              } catch (err) {
                                setStatus(err instanceof Error ? err.message : 'Speichern fehlgeschlagen.');
                              }
                            }}
                            className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3 py-2 text-xs font-semibold text-white transition cursor-pointer"
                          >
                            <FolderOpen size={14} />
                            <span className="truncate">
                              HTML in „{folderBaseName(wsFolders.signaturesTarget)}“ speichern
                            </span>
                          </button>
                        )}
                        <div className="flex items-center justify-between gap-2 px-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const picked = await pickFolderNative('Zielordner für die HTML-Signatur wählen');
                                if (!picked) return;
                                const htmlBlob = new Blob(
                                  [`<!doctype html><html lang="de"><meta charset="utf-8"><title>Signatur</title><body>${output.html}</body></html>`],
                                  { type: 'text/html;charset=utf-8' },
                                );
                                const savedPath = await saveBlobToWorkspaceFolder(picked, `${fileName}.html`, htmlBlob);
                                setStatus(`✓ Signatur gespeichert in: ${savedPath}`);
                              } catch (err) {
                                setStatus(err instanceof Error ? err.message : 'Speichern fehlgeschlagen.');
                              }
                            }}
                            className="font-semibold text-amber-800 hover:underline cursor-pointer"
                          >
                            HTML in anderen Ordner speichern …
                          </button>
                          {wsFolders.signaturesTarget && wsExists.signaturesTarget && (
                            <button
                              type="button"
                              onClick={() => void openFolderInSystem(wsFolders.signaturesTarget)}
                              className="inline-flex items-center gap-0.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                            >
                              Ordner <ExternalLink size={10} />
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {client === 'mobile' && (
                      <button
                        type="button"
                        disabled={!output.plain}
                        onClick={() => {
                          void copy(false);
                          setCheckedSteps(prev => ({ ...prev, ['mobile-0']: true }));
                        }}
                        className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                      >
                        {copiedFlag === 'plain' ? <CheckCircle2 size={15} /> : <Copy size={15} />}
                        <span>{copiedFlag === 'plain' ? 'Kopiert!' : 'Signatur kopieren'}</span>
                      </button>
                    )}

                    {guide.webUrl && (
                      <a
                        href={guide.webUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 transition"
                      >
                        <ExternalLink size={13} />
                        <span>{guide.webLabel || 'Webmail öffnen'}</span>
                      </a>
                    )}
                  </div>

                  {/* Abhakbare Schritt-für-Schritt-Checkliste */}
                  <div className="space-y-2">
                    <div className={sectionTitle}>3. Schritt-für-Schritt (zum Abhaken)</div>
                    <ol className="space-y-2">
                      {guide.steps.map((stepText, idx) => {
                        const key = `${client}-${idx}`;
                        const done = Boolean(checkedSteps[key]);
                        return (
                          <li key={key}>
                            <button
                              type="button"
                              onClick={() => setCheckedSteps(prev => ({ ...prev, [key]: !prev[key] }))}
                              className={`w-full flex items-start gap-2.5 rounded-xl border p-2.5 text-left text-xs leading-relaxed transition cursor-pointer ${
                                done
                                  ? 'border-emerald-200 bg-emerald-50/60 text-slate-500 line-through'
                                  : 'border-slate-200 bg-white text-slate-800 hover:border-amber-300'
                              }`}
                            >
                              <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                                done ? 'bg-emerald-500 text-white' : 'bg-amber-100 text-amber-800'
                              }`}>
                                {done ? <Check size={12} /> : idx + 1}
                              </span>
                              <span>{stepText}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ol>
                  </div>

                  {/* Wichtige Stolperfalle / Tipp */}
                  <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 p-3 text-xs leading-relaxed text-amber-950">
                    <Info size={16} className="mt-0.5 shrink-0 text-amber-600" />
                    <div>
                      <span className="font-bold">Wichtiger Hinweis: </span>
                      {guide.tip}
                    </div>
                  </div>

                  {/* Weitere Export-Optionen (eingeklappt/kompakt) */}
                  <details className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-xs">
                    <summary className="cursor-pointer font-semibold text-slate-600 select-none">Weitere Export-Dateien (HTML, Text, Grafik)</summary>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {client === 'apple' && (
                        <button type="button" className={secondaryClass} disabled={busy} onClick={() => void downloadAppleMail()}>
                          .eml herunterladen
                        </button>
                      )}
                      <button type="button" className={secondaryClass} disabled={!output.plain} onClick={() => void copy(false)}>
                        Klartext kopieren
                      </button>
                      <button type="button" className={secondaryClass} onClick={() => downloadSignature(
                        `${fileName}.html`,
                        new Blob([`<!doctype html><html lang="de"><meta charset="utf-8"><title>Signatur</title><body>${output.html}</body></html>`], { type: 'text/html;charset=utf-8' }),
                      )}>
                        HTML laden
                      </button>
                      <button type="button" className={secondaryClass} disabled={!output.plain} onClick={() => downloadSignature(
                        `${fileName}.txt`, new Blob([output.plain], { type: 'text/plain;charset=utf-8' }),
                      )}>
                        Textdatei laden
                      </button>
                      {project.image && (
                        <button type="button" className={secondaryClass} disabled={busy} onClick={() => void downloadImage()}>
                          Grafik laden ({project.imageWidth} px)
                        </button>
                      )}
                    </div>
                  </details>
                </div>
              );
            })()}
          </div>
        </aside>
      </div>
      {textArtOpen && (
        <TextArtModal isOpen onClose={() => { setTextArtOpen(false); setTextArtBefore(undefined); }}
          onInsert={data => void addTextArt(data)} />
      )}
    </section>
  );
}
