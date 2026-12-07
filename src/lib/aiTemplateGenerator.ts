import { callGeminiApi } from './geminiService';
import {
  LINE_ART_SYMBOLS,
  type BackdropStyle,
  type Motif,
  type PageDesign,
  type PaperTexture,
} from './pageDesign';
import type { CardFrameStyle } from './cardTemplates';
import type {
  Annotation,
  ShapeAnnotation,
  ShapeType,
  TableAnnotation,
  TextAnnotation,
  TextArtAnnotation,
} from '../types/pdf';

export interface AiTemplateBlueprint {
  title: string;
  summary: string;
  orientation: 'portrait' | 'landscape';
  pageDesign: PageDesign;
  shapes: Omit<ShapeAnnotation, 'id' | 'type' | 'pageNumber'>[];
  tables: Omit<TableAnnotation, 'id' | 'type' | 'pageNumber'>[];
  texts: Omit<TextAnnotation, 'id' | 'type' | 'pageNumber'>[];
  textArts: Omit<TextArtAnnotation, 'id' | 'type' | 'pageNumber'>[];
}

export const AI_TEMPLATE_EXAMPLES: {
  label: string;
  orientation: 'portrait' | 'landscape';
  prompt: string;
}[] = [
  {
    label: 'Getränkekarte (Café)',
    orientation: 'portrait',
    prompt:
      'Elegante Getränkekarte in warmem Kaffeebraun & Creme mit 2 Bereichen für Kaffee-Spezialitäten und Milchshakes, abgerundeten Karten, Trennlinien und Kaffeetassen-Line-Art.',
  },
  {
    label: 'Wochenplaner (Salbei)',
    orientation: 'landscape',
    prompt:
      'Moderner Wochenplaner im Querformat in Salbeigrün & Weiß mit editierbarer Mo–So Tabelle, unten links Einkaufsliste und unten rechts 3 Wochenziele.',
  },
  {
    label: '4-Tipps Infografik',
    orientation: 'portrait',
    prompt:
      '4-Schritte-Infografik „4 Tipps für mehr Energie“ in modernem Blau & Weiß mit großem Kopfbalken und 4 abwechselnden Halb-Kapsel-Karten.',
  },
  {
    label: 'Einladung (Art-Déco)',
    orientation: 'portrait',
    prompt:
      'Festliche Einladung zum 60. Geburtstag in tiefem Nachtblau & Gold mit Art-Déco-Rahmen, edler Serifenschrift, Datum/Ort/Uhrzeit-Block und Sternen-Ornament.',
  },
];

const VALID_TEXTURES = new Set<PaperTexture>(['none', 'kraft', 'linen', 'chalkboard', 'watercolor']);
const VALID_BACKDROPS = new Set<BackdropStyle>([
  'none',
  'arch',
  'split-left',
  'split-top',
  'waves',
  'diagonal-left',
]);
const VALID_FRAMES = new Set<CardFrameStyle>([
  'none',
  'thin',
  'double',
  'rounded',
  'dashed',
  'art-deco',
  'corner-stars',
  'crossed',
  'gala',
  'color-ribbon',
]);
const VALID_SHAPES = new Set<ShapeType>([
  'rect',
  'circle',
  'triangle',
  'arrow',
  'line',
  'pill',
  'pill-right',
  'pill-left',
  'arch',
  'callout',
  'parallelogram',
  'diamond',
  'hexagon',
  'star',
  'badge',
  'heart',
]);
const VALID_FONTS = new Set<string>([
  'Helvetica',
  'Times',
  'Courier',
  'Playfair Display',
  'Dancing Script',
  'Caveat',
  'Cinzel',
  'Montserrat',
  'Impact',
  'Arial Black',
]);

const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

function cleanHex(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (HEX_RE.test(trimmed)) return trimmed;
  if (/^#[0-9A-Fa-f]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

const SYSTEM_INSTRUCTION = `Du bist ein erfahrener Grafikdesigner für die Desktop-App „Toolbox – PDF, Bilder & mehr“.
Du entwirfst hochwertige, druckfertige A4-Vorlagen (Karten, Menüs, Planer, Infografiken, Flyer, Urkunden, Briefköpfe) ausschließlich mit den eingebauten, frei bearbeitbaren Werkzeugen der App.

ANTWORTE AUSSCHLIESSLICH MIT EINEM GÜLTIGEN JSON-OBJEKT (kein Markdown, keine Erklärungen außerhalb des JSON).

Koordinatensystem:
- Alle Positionen (x, y) und Größen (width, height) sind normalisiert von 0.0 bis 1.0 relativ zur A4-Seite.
- (0, 0) ist links oben, (1, 1) ist rechts unten.
- Halte saubere Seitenränder ein (Inhalte typisch zwischen x=0.05..0.95 und y=0.05..0.95, außer volle Kopfbalken).
- Sorge für hohen Kontrast zwischen Textfarbe und Hintergrund/Formfarbe!
- Vermeide Textüberlappungen: berechne y-Positionen und Box-Höhen realistisch.
- Schreibe realistische, ansprechende deutsche Beispieltexte (niemals „Lorem ipsum“).

Verfügbare Bausteine im JSON-Schema:
{
  "title": "Kurzer Dokumenttitel (z. B. Getraenkekarte_Cafe)",
  "summary": "1 kurzer Satz auf Deutsch, was erstellt oder geändert wurde",
  "orientation": "portrait" | "landscape",
  "pageDesign": {
    "start": "#FFFFFF",
    "end": "#F8FAFC",
    "gradient": false,
    "opacity": 100,
    "intensity": 100,
    "texture": "none" | "kraft" | "linen" | "chalkboard" | "watercolor",
    "backdropStyle": "none" | "arch" | "split-left" | "split-top" | "waves" | "diagonal-left",
    "backdropColor": "#E2E8F0",
    "cardFrame": "none" | "thin" | "double" | "rounded" | "dashed" | "art-deco" | "corner-stars" | "crossed" | "gala" | "color-ribbon",
    "cardFrameColor": "#C9A25B",
    "motifs": [
      {
        "symbol": "line-eucalyptus" | "line-vine" | "line-floral-corner" | "line-laurel" | "line-divider-star" | "line-divider-diamond" | "line-wave" | "line-sparkles" | "line-artdeco-corner" | "line-coffee" | "line-wine" | "line-cutlery" | "line-cocktail" | "line-cake-slice",
        "x": 0.5,
        "y": 0.12,
        "size": 0.14,
        "style": "silhouette",
        "color": "#C9A25B",
        "opacity": 85,
        "rotation": 0
      }
    ]
  },
  "shapes": [
    {
      "shapeType": "rect" | "circle" | "triangle" | "arrow" | "line" | "pill" | "pill-right" | "pill-left" | "arch" | "callout" | "parallelogram" | "diamond" | "hexagon" | "star" | "badge" | "heart",
      "x": 0.08,
      "y": 0.22,
      "width": 0.84,
      "height": 0.16,
      "color": "#1E3A8A",
      "strokeWidth": 0,
      "isFilled": true,
      "fillColor": "#EFF6FF",
      "fillType": "solid" | "gradient",
      "fillColorEnd": "#DBEAFE",
      "fillGradientAngle": 135,
      "fillOpacity": 100,
      "borderRadius": 12,
      "hasShadow": false,
      "rotation": 0,
      "lineStyle": "solid" | "dashed" | "dotted"
    }
  ],
  "tables": [
    {
      "x": 0.06,
      "y": 0.18,
      "width": 0.88,
      "height": 0.68,
      "rows": 5,
      "cols": 4,
      "showColHeaders": true,
      "colHeaders": ["Spalte 1", "Spalte 2", "Spalte 3", "Spalte 4"],
      "showRowHeaders": false,
      "rowHeaders": [],
      "rotateRowHeaders": false,
      "cells": { "0-0": "Inhalt" },
      "headerBgColor": "#CFE0D4",
      "headerTextColor": "#1E293B",
      "cellBgColor": "#FFFFFF",
      "borderColor": "#94A3B8",
      "borderWidth": 1,
      "fontSize": 10
    }
  ],
  "texts": [
    {
      "x": 0.1,
      "y": 0.07,
      "width": 0.8,
      "text": "Überschrift",
      "fontSize": 28,
      "color": "#1E293B",
      "fontFamily": "Playfair Display" | "Dancing Script" | "Cinzel" | "Montserrat" | "Caveat" | "Helvetica" | "Times" | "Courier",
      "isBold": true,
      "isItalic": false,
      "textAlign": "left" | "center" | "right",
      "letterSpacing": 2,
      "lineHeight": 1.35,
      "rotation": 0,
      "backgroundColor": "transparent"
    }
  ],
  "textArts": []
}

Wichtige Design-Tipps:
- Nutze für Planer/Kalender/Tabellen immer echte "tables" (niemals Linien aus einzelnen Rechtecken zusammenstückeln).
- Nutze für Deko-Trenner "shapeType": "line" (height: 0.015) oder Line-Art-Motive wie "line-divider-star" / "line-divider-diamond".
- Nutze für moderne Infografiken & Menüs die Design-Formen ("pill", "pill-right", "pill-left", "arch", "callout", "badge", "parallelogram") kombiniert mit cleanen Texten.
- Platziere Text-Boxen exakt innerhalb ihrer zugehörigen Karten-Formen (mit ca. 0.02..0.03 Innenabstand) und achte auf ausreichend width.`;

function extractJsonObject(raw: string): any {
  const cleaned = raw
    .replace(/^\s*```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('Die KI-Antwort enthielt kein gültiges Vorlagen-Format. Bitte versuche es noch einmal.');
  }
}

function sanitizeBlueprint(
  rawObj: any,
  fallbackOrientation: 'portrait' | 'landscape'
): AiTemplateBlueprint {
  const orientation: 'portrait' | 'landscape' =
    rawObj?.orientation === 'landscape' || rawObj?.orientation === 'portrait'
      ? rawObj.orientation
      : fallbackOrientation;

  const title =
    typeof rawObj?.title === 'string' && rawObj.title.trim()
      ? rawObj.title.trim().slice(0, 60)
      : 'KI_Vorlage';

  const summary =
    typeof rawObj?.summary === 'string' && rawObj.summary.trim()
      ? rawObj.summary.trim().slice(0, 240)
      : 'Vorlage wurde mit bearbeitbaren Formen, Tabellen und Texten erstellt.';

  const rawDesign = rawObj?.pageDesign || {};
  const rawMotifs: Motif[] = Array.isArray(rawDesign.motifs)
    ? rawDesign.motifs
        .slice(0, 14)
        .filter((m: any) => m && typeof m.symbol === 'string' && LINE_ART_SYMBOLS.has(m.symbol))
        .map((m: any): Motif => ({
          symbol: m.symbol,
          x: clamp(m.x, 0.03, 0.97, 0.5),
          y: clamp(m.y, 0.03, 0.97, 0.5),
          size: clamp(m.size, 0.04, 0.45, 0.14),
          style: 'silhouette',
          color: cleanHex(m.color, '#94A3B8'),
          opacity: clamp(m.opacity, 10, 100, 85),
          rotation: Math.round(clamp(m.rotation, 0, 359, 0)),
        }))
    : [];

  const pageDesign: PageDesign = {
    start: cleanHex(rawDesign.start, '#FFFFFF'),
    end: cleanHex(rawDesign.end, '#FFFFFF'),
    gradient: Boolean(rawDesign.gradient),
    opacity: clamp(rawDesign.opacity, 10, 100, 100),
    intensity: clamp(rawDesign.intensity, 10, 100, 100),
    texture: VALID_TEXTURES.has(rawDesign.texture) ? rawDesign.texture : 'none',
    backdropStyle: VALID_BACKDROPS.has(rawDesign.backdropStyle) ? rawDesign.backdropStyle : 'none',
    backdropColor: cleanHex(rawDesign.backdropColor, '#E2E8F0'),
    cardLayout: 'none',
    cardFrame: VALID_FRAMES.has(rawDesign.cardFrame) ? rawDesign.cardFrame : 'none',
    cardFrameColor: cleanHex(rawDesign.cardFrameColor, '#CBD5E1'),
    motifs: rawMotifs,
    locked: false,
  };

  const shapes: AiTemplateBlueprint['shapes'] = Array.isArray(rawObj?.shapes)
    ? rawObj.shapes
        .slice(0, 30)
        .filter((s: any) => s && VALID_SHAPES.has(s.shapeType))
        .map((s: any) => {
          const shapeType = s.shapeType as ShapeType;
          const isLine = shapeType === 'line';
          const isArrow = shapeType === 'arrow';
          const x = clamp(s.x, 0, 0.96, 0.1);
          const y = clamp(s.y, 0, 0.96, 0.1);
          const width = clamp(s.width, 0.02, Math.max(0.02, 1 - x), 0.3);
          const height = clamp(s.height, isLine ? 0.01 : 0.02, Math.max(0.02, 1 - y), isLine ? 0.02 : 0.12);
          return {
            shapeType,
            x,
            y,
            width,
            height,
            color: cleanHex(s.color, '#334155'),
            strokeWidth: clamp(s.strokeWidth, 0, 16, isLine || isArrow ? 2 : 0),
            isFilled: isLine || isArrow ? false : s.isFilled !== false,
            fillColor: cleanHex(s.fillColor, cleanHex(s.color, '#E2E8F0')),
            fillType: s.fillType === 'gradient' ? 'gradient' : 'solid',
            fillColorEnd: s.fillType === 'gradient' ? cleanHex(s.fillColorEnd, '#FFFFFF') : undefined,
            fillGradientAngle: s.fillType === 'gradient' ? clamp(s.fillGradientAngle, 0, 360, 135) : undefined,
            fillOpacity: clamp(s.fillOpacity, 10, 100, 100),
            borderRadius: shapeType === 'rect' ? clamp(s.borderRadius, 0, 60, 0) : 0,
            hasShadow: Boolean(s.hasShadow) && !isLine && !isArrow,
            rotation: Math.round(clamp(s.rotation, -180, 180, 0)),
            lineStyle:
              isLine && (s.lineStyle === 'dashed' || s.lineStyle === 'dotted' || s.lineStyle === 'solid')
                ? s.lineStyle
                : isLine
                  ? 'solid'
                  : undefined,
          };
        })
    : [];

  const tables: AiTemplateBlueprint['tables'] = Array.isArray(rawObj?.tables)
    ? rawObj.tables.slice(0, 6).map((t: any) => {
        const rows = Math.round(clamp(t.rows, 1, 14, 5));
        const cols = Math.round(clamp(t.cols, 1, 12, 4));
        const x = clamp(t.x, 0.01, 0.9, 0.06);
        const y = clamp(t.y, 0.01, 0.9, 0.16);
        const width = clamp(t.width, 0.12, Math.max(0.12, 1 - x), 0.88);
        const height = clamp(t.height, 0.08, Math.max(0.08, 1 - y), 0.5);
        const colHeaders = Array.isArray(t.colHeaders)
          ? t.colHeaders.slice(0, cols).map((v: any) => String(v ?? ''))
          : [];
        const rowHeaders = Array.isArray(t.rowHeaders)
          ? t.rowHeaders.slice(0, rows).map((v: any) => String(v ?? ''))
          : [];
        const cells: Record<string, string> = {};
        if (t.cells && typeof t.cells === 'object') {
          for (const [k, v] of Object.entries(t.cells)) {
            if (/^\d+-\d+$/.test(k) && typeof v === 'string' && v.trim()) {
              cells[k] = v.slice(0, 200);
            }
          }
        }
        return {
          x,
          y,
          width,
          height,
          rows,
          cols,
          showColHeaders: Boolean(t.showColHeaders),
          colHeaders,
          showRowHeaders: Boolean(t.showRowHeaders),
          rowHeaders,
          rotateRowHeaders: Boolean(t.rotateRowHeaders),
          cells,
          headerBgColor: cleanHex(t.headerBgColor, '#E2E8F0'),
          headerTextColor: cleanHex(t.headerTextColor, '#1E293B'),
          cellBgColor:
            t.cellBgColor === 'transparent' ? 'transparent' : cleanHex(t.cellBgColor, '#FFFFFF'),
          borderColor: cleanHex(t.borderColor, '#94A3B8'),
          borderWidth: clamp(t.borderWidth, 0.5, 4, 1),
          fontSize: clamp(t.fontSize, 7, 18, 10),
        };
      })
    : [];

  const texts: AiTemplateBlueprint['texts'] = Array.isArray(rawObj?.texts)
    ? rawObj.texts
        .slice(0, 40)
        .filter((t: any) => t && typeof t.text === 'string' && t.text.trim().length > 0)
        .map((t: any) => {
          const x = clamp(t.x, 0.01, 0.92, 0.08);
          const y = clamp(t.y, 0.01, 0.95, 0.08);
          const width = clamp(t.width, 0.08, Math.max(0.08, 0.98 - x), 0.84);
          return {
            x,
            y,
            width,
            text: String(t.text).slice(0, 1200),
            fontSize: clamp(t.fontSize, 7, 64, 13),
            color: cleanHex(t.color, '#1E293B'),
            fontFamily: VALID_FONTS.has(t.fontFamily) ? t.fontFamily : 'Montserrat',
            isBold: Boolean(t.isBold),
            isItalic: Boolean(t.isItalic),
            textAlign:
              t.textAlign === 'left' || t.textAlign === 'right' || t.textAlign === 'center'
                ? t.textAlign
                : 'left',
            letterSpacing: clamp(t.letterSpacing, 0, 12, 0),
            lineHeight: clamp(t.lineHeight, 1.0, 2.2, 1.35),
            rotation: Math.round(clamp(t.rotation, -180, 180, 0)),
            backgroundColor:
              t.backgroundColor && t.backgroundColor !== 'transparent'
                ? cleanHex(t.backgroundColor, 'transparent')
                : 'transparent',
          };
        })
    : [];

  const textArts: AiTemplateBlueprint['textArts'] = Array.isArray(rawObj?.textArts)
    ? rawObj.textArts
        .slice(0, 4)
        .filter((a: any) => a && typeof a.text === 'string' && a.text.trim().length > 0)
        .map((a: any) => ({
          x: clamp(a.x, 0.02, 0.9, 0.1),
          y: clamp(a.y, 0.02, 0.9, 0.05),
          width: clamp(a.width, 0.15, 0.96, 0.8),
          height: clamp(a.height, 0.05, 0.25, 0.1),
          text: String(a.text).slice(0, 80),
          fontFamily: VALID_FONTS.has(a.fontFamily) ? a.fontFamily : 'Playfair Display',
          bend: clamp(a.bend, -100, 100, 0),
          curveType:
            a.curveType === 'arc-up' ||
            a.curveType === 'arc-down' ||
            a.curveType === 'wave' ||
            a.curveType === 'flat'
              ? a.curveType
              : 'flat',
          fillMode: a.fillMode === 'gradient' ? 'gradient' : 'color',
          color: cleanHex(a.color, '#1E293B'),
          gradientPreset:
            a.gradientPreset === 'gold' ||
            a.gradientPreset === 'sunset' ||
            a.gradientPreset === 'neon' ||
            a.gradientPreset === 'silver' ||
            a.gradientPreset === 'ocean'
              ? a.gradientPreset
              : 'gold',
          has3dShadow: Boolean(a.has3dShadow),
          textAlign:
            a.textAlign === 'left' || a.textAlign === 'right' || a.textAlign === 'center'
              ? a.textAlign
              : 'center',
          stretchToFit: false,
        }))
    : [];

  return {
    title,
    summary,
    orientation,
    pageDesign,
    shapes,
    tables,
    texts,
    textArts,
  };
}

/**
 * Erzeugt eine neue, vollständig bearbeitbare Vorlage über NotionaryAtlas / Gemini.
 */
export async function generateAiTemplate({
  prompt,
  orientation,
}: {
  prompt: string;
  orientation: 'portrait' | 'landscape';
}): Promise<AiTemplateBlueprint> {
  const userPrompt = [
    `Erstelle eine hochwertige, fertig gestaltete A4-Vorlage im Format: ${
      orientation === 'landscape' ? 'QUERFORMAT (landscape, 297×210 mm)' : 'HOCHFORMAT (portrait, 210×297 mm)'
    }.`,
    `Wunsch des Nutzers: ${prompt.trim()}`,
    `Gib ausschließlich das fertige JSON-Objekt zurück.`,
  ].join('\n\n');

  const raw = await callGeminiApi({
    prompt: userPrompt,
    systemInstruction: SYSTEM_INSTRUCTION,
    temperature: 0.45,
    maxOutputTokens: 8192,
  });

  const parsed = extractJsonObject(raw);
  return sanitizeBlueprint(parsed, orientation);
}

/**
 * Überarbeitet eine bestehende Vorlage (inkl. eventueller manueller Änderungen des Nutzers).
 */
export async function refineAiTemplate({
  currentBlueprint,
  instruction,
}: {
  currentBlueprint: AiTemplateBlueprint;
  instruction: string;
}): Promise<AiTemplateBlueprint> {
  const userPrompt = [
    `Hier ist der aktuelle Entwurf der Seite als JSON:`,
    JSON.stringify(currentBlueprint),
    `Änderungswunsch des Nutzers (Nachbessern): ${instruction.trim()}`,
    `Setze genau diesen Wunsch um und behalte alles andere sauber bei (es sei denn, der Wunsch erfordert eine Umstrukturierung). Gib ausschließlich das vollständige, aktualisierte JSON-Objekt zurück.`,
  ].join('\n\n');

  const raw = await callGeminiApi({
    prompt: userPrompt,
    systemInstruction: SYSTEM_INSTRUCTION,
    temperature: 0.35,
    maxOutputTokens: 8192,
  });

  const parsed = extractJsonObject(raw);
  return sanitizeBlueprint(parsed, currentBlueprint.orientation);
}

/**
 * Wandelt den aktuellen Zustand einer Editor-Seite in ein AiTemplateBlueprint um,
 * damit „Nachbessern“ auch manuelle Verschiebungen/Farbänderungen des Nutzers berücksichtigt.
 */
export function serializePageToBlueprint(
  title: string,
  isLandscape: boolean,
  design: PageDesign,
  pageAnnotations: Annotation[]
): AiTemplateBlueprint {
  const shapes: AiTemplateBlueprint['shapes'] = [];
  const tables: AiTemplateBlueprint['tables'] = [];
  const texts: AiTemplateBlueprint['texts'] = [];
  const textArts: AiTemplateBlueprint['textArts'] = [];

  for (const ann of pageAnnotations) {
    if (ann.type === 'shape') {
      const { id: _id, type: _t, pageNumber: _p, ...rest } = ann;
      shapes.push(rest);
    } else if (ann.type === 'table') {
      const { id: _id, type: _t, pageNumber: _p, ...rest } = ann;
      tables.push(rest);
    } else if (ann.type === 'text') {
      const { id: _id, type: _t, pageNumber: _p, ...rest } = ann;
      texts.push(rest);
    } else if (ann.type === 'textart') {
      const { id: _id, type: _t, pageNumber: _p, ...rest } = ann;
      textArts.push(rest);
    }
  }

  return {
    title: title || 'Vorlage',
    summary: 'Aktuelle Seite',
    orientation: isLandscape ? 'landscape' : 'portrait',
    pageDesign: {
      ...design,
      motifs: (design.motifs || []).map((m) => ({ ...m })),
    },
    shapes,
    tables,
    texts,
    textArts,
  };
}

/**
 * Konvertiert ein AiTemplateBlueprint in echte, editierbare Editor-Annotations
 * in sauberer Z-Reihenfolge (Formen → Tabellen → Linien → Texte & WordArt).
 */
export function blueprintToAnnotations(
  blueprint: AiTemplateBlueprint,
  pageNumber: number
): Annotation[] {
  const stamp = Date.now();
  const bgShapes: ShapeAnnotation[] = [];
  const lineShapes: ShapeAnnotation[] = [];

  blueprint.shapes.forEach((s, idx) => {
    const ann: ShapeAnnotation = {
      ...s,
      id: `ai_shape_${stamp}_${idx}`,
      type: 'shape',
      pageNumber,
    };
    if (s.shapeType === 'line' || s.shapeType === 'arrow') {
      lineShapes.push(ann);
    } else {
      bgShapes.push(ann);
    }
  });

  const tableAnns: TableAnnotation[] = blueprint.tables.map((t, idx) => ({
    ...t,
    id: `ai_table_${stamp}_${idx}`,
    type: 'table',
    pageNumber,
    colHeaders: [...(t.colHeaders || [])],
    rowHeaders: [...(t.rowHeaders || [])],
    cells: { ...(t.cells || {}) },
  }));

  const textAnns: TextAnnotation[] = blueprint.texts.map((t, idx) => ({
    ...t,
    id: `ai_text_${stamp}_${idx}`,
    type: 'text',
    pageNumber,
  }));

  const artAnns: TextArtAnnotation[] = blueprint.textArts.map((a, idx) => ({
    ...a,
    id: `ai_art_${stamp}_${idx}`,
    type: 'textart',
    pageNumber,
  }));

  return [...bgShapes, ...tableAnns, ...lineShapes, ...textAnns, ...artAnns];
}
