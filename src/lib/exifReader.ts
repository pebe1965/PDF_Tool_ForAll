/**
 * EXIF-, GPS- und Metadaten-Parser für Bilder (JPEG, WebP, PNG, HEIC/HEIF)
 * sowie optionales, nutzergesteuertes Reverse Geocoding (OpenStreetMap Nominatim).
 *
 * Läuft komplett lokal im Browser ohne externe Abhängigkeiten.
 * Koordinaten werden niemals automatisch versendet – nur wenn der Nutzer
 * ausdrücklich „Ortsnamen aus GPS abrufen“ anklickt.
 */

export interface GpsCoords {
  lat: number;
  lon: number;
  altitude?: number;
}

export interface GeoLocationInfo {
  city?: string;
  region?: string;
  country?: string;
  countryCode?: string;
  displayName?: string;
}

export interface DetailedImageMeta {
  hasExif: boolean;
  dateTaken?: Date;
  dateSource: 'exif' | 'file';
  dateStringRaw?: string;
  gps?: GpsCoords;
  make?: string;
  model?: string;
  camera?: string;
  lens?: string;
  focalLength?: string;
  fNumber?: string;
  exposureTime?: string;
  iso?: number;
  width?: number;
  height?: number;
  orientation?: number;
}

/* ------------------------------------------------------------------ */
/* EXIF-Parsing (JPEG, WebP, PNG, HEIC/HEIF)                           */
/* ------------------------------------------------------------------ */

export function parseDetailedImageMeta(
  buffer: ArrayBuffer,
  fallbackLastModified?: number,
): DetailedImageMeta {
  const meta: DetailedImageMeta = {
    hasExif: false,
    dateSource: 'file',
  };

  try {
    const view = new DataView(buffer);
    const tiffOffset = findExifTiffOffset(view);
    if (tiffOffset !== null && tiffOffset + 8 <= view.byteLength) {
      meta.hasExif = true;
      parseTiffBlock(view, tiffOffset, meta);
    }
  } catch {
    // Defekte oder ungewöhnliche EXIF-Blöcke werden fehlertolerant ignoriert
  }

  if (!meta.dateTaken && fallbackLastModified && Number.isFinite(fallbackLastModified)) {
    meta.dateTaken = new Date(fallbackLastModified);
    meta.dateSource = 'file';
  }

  return meta;
}

function asciiAt(view: DataView, offset: number, length: number): string {
  if (offset < 0 || offset + length > view.byteLength) return '';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
}

function findExifTiffOffset(view: DataView): number | null {
  if (view.byteLength < 12) return null;

  // 1. JPEG: FF D8
  if (view.getUint16(0) === 0xffd8) {
    let offset = 2;
    while (offset + 4 <= view.byteLength) {
      const marker = view.getUint16(offset);
      if ((marker & 0xff00) !== 0xff00) break;
      if (marker === 0xffda || marker === 0xffd9) break;
      const size = view.getUint16(offset + 2);
      if (size < 2) break;
      if (marker === 0xffe1 && offset + 10 <= view.byteLength) {
        if (asciiAt(view, offset + 4, 4) === 'Exif') {
          return offset + 10;
        }
      }
      offset += 2 + size;
    }
    return null;
  }

  // 2. WebP: RIFF .... WEBP
  if (asciiAt(view, 0, 4) === 'RIFF' && asciiAt(view, 8, 4) === 'WEBP') {
    let offset = 12;
    while (offset + 8 <= view.byteLength) {
      const fourcc = asciiAt(view, offset, 4);
      const chunkSize = view.getUint32(offset + 4, true);
      const dataStart = offset + 8;
      if (fourcc === 'EXIF' && dataStart + 8 <= view.byteLength) {
        if (asciiAt(view, dataStart, 4) === 'Exif') {
          return dataStart + 6;
        }
        if (isTiffHeader(view, dataStart)) {
          return dataStart;
        }
      }
      offset = dataStart + chunkSize + (chunkSize % 2);
    }
    return null;
  }

  // 3. PNG: 89 50 4E 47 0D 0A 1A 0A
  if (view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a) {
    let offset = 8;
    while (offset + 12 <= view.byteLength) {
      const len = view.getUint32(offset, false);
      const type = asciiAt(view, offset + 4, 4);
      const dataStart = offset + 8;
      if (type === 'eXIf' && dataStart + 8 <= view.byteLength) {
        if (isTiffHeader(view, dataStart)) return dataStart;
        if (asciiAt(view, dataStart, 4) === 'Exif') return dataStart + 6;
      }
      if (type === 'IEND') break;
      offset = dataStart + len + 4;
    }
    return null;
  }

  // 4. HEIC / HEIF (ISOBMFF: ftyp)
  if (asciiAt(view, 4, 4) === 'ftyp') {
    return findExifInIsoBmff(view);
  }

  // 5. Direkter TIFF-Header (z. B. TIFF-Dateien)
  if (isTiffHeader(view, 0)) {
    return 0;
  }

  return null;
}

function isTiffHeader(view: DataView, offset: number): boolean {
  if (offset + 4 > view.byteLength) return false;
  const bo = view.getUint16(offset, false);
  if (bo === 0x4949) return view.getUint16(offset + 2, true) === 42;
  if (bo === 0x4d4d) return view.getUint16(offset + 2, false) === 42;
  return false;
}

/**
 * Durchsucht einen HEIC/HEIF-Container (ISOBMFF) nach dem Exif-Item.
 */
function findExifInIsoBmff(view: DataView): number | null {
  const len = view.byteLength;
  let pos = 0;

  while (pos + 8 <= len) {
    let boxSize = view.getUint32(pos, false);
    const boxType = asciiAt(view, pos + 4, 4);
    let headerSize = 8;
    if (boxSize === 1 && pos + 16 <= len) {
      boxSize = Number(view.getBigUint64(pos + 8, false));
      headerSize = 16;
    } else if (boxSize === 0) {
      boxSize = len - pos;
    }
    if (boxSize < headerSize || pos + boxSize > len) break;

    if (boxType === 'meta') {
      // meta ist eine FullBox (+4 Bytes Version/Flags)
      const metaStart = pos + headerSize + 4;
      const metaEnd = pos + boxSize;
      const exifItemId = findExifItemIdInMeta(view, metaStart, metaEnd);
      if (exifItemId !== null) {
        const loc = findItemLocationInMeta(view, metaStart, metaEnd, exifItemId);
        if (loc && loc.offset + 10 <= len) {
          // Die ersten 4 Bytes sind der Offset bis zum TIFF-Header nach diesen 4 Bytes
          const tiffHdrOffset = view.getUint32(loc.offset, false);
          const candidate = loc.offset + 4 + tiffHdrOffset;
          if (isTiffHeader(view, candidate)) return candidate;
          if (asciiAt(view, loc.offset + 4, 4) === 'Exif' && isTiffHeader(view, loc.offset + 10)) {
            return loc.offset + 10;
          }
          if (isTiffHeader(view, loc.offset + 4)) return loc.offset + 4;
        }
      }
      // Fallback: Suche nach "Exif\0\0" gefolgt von TIFF-Header im gesamten Buffer
      break;
    }

    pos += boxSize;
  }

  // Fallback-Scan für HEIC-Varianten mit ungewöhnlicher iloc-Struktur
  const limit = Math.min(len - 12, 512 * 1024);
  for (let i = 0; i < limit; i++) {
    if (
      view.getUint8(i) === 0x45 && // E
      view.getUint8(i + 1) === 0x78 && // x
      view.getUint8(i + 2) === 0x69 && // i
      view.getUint8(i + 3) === 0x66 && // f
      view.getUint8(i + 4) === 0x00 &&
      view.getUint8(i + 5) === 0x00 &&
      isTiffHeader(view, i + 6)
    ) {
      return i + 6;
    }
  }
  return null;
}

function findExifItemIdInMeta(view: DataView, start: number, end: number): number | null {
  let pos = start;
  while (pos + 8 <= end) {
    const size = view.getUint32(pos, false);
    const type = asciiAt(view, pos + 4, 4);
    if (size < 8 || pos + size > end) break;
    if (type === 'iinf') {
      const version = view.getUint8(pos + 8);
      const countOffset = pos + 12;
      const entryCount = version === 0 ? view.getUint16(countOffset, false) : view.getUint32(countOffset, false);
      let entryPos = countOffset + (version === 0 ? 2 : 4);
      const boxEnd = pos + size;
      for (let i = 0; i < entryCount && entryPos + 8 <= boxEnd; i++) {
        const eSize = view.getUint32(entryPos, false);
        const eType = asciiAt(view, entryPos + 4, 4);
        if (eSize < 8 || entryPos + eSize > boxEnd) break;
        if (eType === 'infe') {
          const infeVer = view.getUint8(entryPos + 8);
          if (infeVer === 2 && entryPos + 20 <= boxEnd) {
            const itemId = view.getUint16(entryPos + 12, false);
            const itemType = asciiAt(view, entryPos + 16, 4);
            if (itemType === 'Exif') return itemId;
          } else if (infeVer === 3 && entryPos + 22 <= boxEnd) {
            const itemId = view.getUint32(entryPos + 12, false);
            const itemType = asciiAt(view, entryPos + 18, 4);
            if (itemType === 'Exif') return itemId;
          }
        }
        entryPos += eSize;
      }
    }
    pos += size;
  }
  return null;
}

function readUintN(view: DataView, offset: number, bytes: number): number {
  if (bytes === 0) return 0;
  if (bytes === 4) return view.getUint32(offset, false);
  if (bytes === 8) return Number(view.getBigUint64(offset, false));
  if (bytes === 2) return view.getUint16(offset, false);
  return 0;
}

function findItemLocationInMeta(
  view: DataView,
  start: number,
  end: number,
  targetItemId: number,
): { offset: number; length: number } | null {
  let pos = start;
  while (pos + 8 <= end) {
    const size = view.getUint32(pos, false);
    const type = asciiAt(view, pos + 4, 4);
    if (size < 8 || pos + size > end) break;
    if (type === 'iloc') {
      const version = view.getUint8(pos + 8);
      const b1 = view.getUint8(pos + 12);
      const b2 = view.getUint8(pos + 13);
      const offsetSize = (b1 >> 4) & 0x0f;
      const lengthSize = b1 & 0x0f;
      const baseOffsetSize = (b2 >> 4) & 0x0f;
      const indexSize = version === 1 || version === 2 ? b2 & 0x0f : 0;

      let cursor = pos + 14;
      const itemCount = version < 2 ? view.getUint16(cursor, false) : view.getUint32(cursor, false);
      cursor += version < 2 ? 2 : 4;

      const boxEnd = pos + size;
      for (let i = 0; i < itemCount && cursor < boxEnd; i++) {
        const itemId = version < 2 ? view.getUint16(cursor, false) : view.getUint32(cursor, false);
        cursor += version < 2 ? 2 : 4;
        if (version === 1 || version === 2) {
          cursor += 2; // construction_method
        }
        cursor += 2; // data_reference_index
        const baseOffset = readUintN(view, cursor, baseOffsetSize);
        cursor += baseOffsetSize;
        const extentCount = view.getUint16(cursor, false);
        cursor += 2;

        for (let e = 0; e < extentCount; e++) {
          cursor += indexSize;
          const extentOffset = readUintN(view, cursor, offsetSize);
          cursor += offsetSize;
          const extentLength = readUintN(view, cursor, lengthSize);
          cursor += lengthSize;
          if (itemId === targetItemId && e === 0) {
            return { offset: baseOffset + extentOffset, length: extentLength };
          }
        }
      }
    }
    pos += size;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* TIFF / IFD0 / ExifIFD / GPSInfoIFD                                  */
/* ------------------------------------------------------------------ */

function parseTiffBlock(view: DataView, start: number, meta: DetailedImageMeta) {
  const byteOrder = view.getUint16(start, false);
  const little = byteOrder === 0x4949;
  if (!little && byteOrder !== 0x4d4d) return;

  const u16 = (o: number) => view.getUint16(start + o, little);
  const u32 = (o: number) => view.getUint32(start + o, little);
  const i32 = (o: number) => view.getInt32(start + o, little);

  const inBounds = (o: number, bytes = 1) => start + o >= 0 && start + o + bytes <= view.byteLength;

  const readAscii = (o: number, len: number): string => {
    if (!inBounds(o, len)) return '';
    let s = '';
    for (let i = 0; i < len; i++) {
      const c = view.getUint8(start + o + i);
      if (c === 0) break;
      s += String.fromCharCode(c);
    }
    return s.trim();
  };

  const readRational = (o: number, signed = false): number | null => {
    if (!inBounds(o, 8)) return null;
    const num = signed ? i32(o) : u32(o);
    const den = signed ? i32(o + 4) : u32(o + 4);
    if (!den) return null;
    return num / den;
  };

  const readEntryOffset = (entryPos: number, type: number, count: number): number => {
    const typeSizes: Record<number, number> = {
      1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8,
    };
    const byteSize = (typeSizes[type] || 1) * count;
    return byteSize > 4 ? u32(entryPos + 8) : entryPos + 8;
  };

  const readScalar = (entryPos: number, type: number): number | null => {
    if (type === 3) return u16(entryPos + 8);
    if (type === 4) return u32(entryPos + 8);
    if (type === 1) return view.getUint8(start + entryPos + 8);
    return null;
  };

  const ifd0 = u32(4);
  if (!inBounds(ifd0, 2)) return;
  const count0 = u16(ifd0);

  let exifIfdOffset = 0;
  let gpsIfdOffset = 0;
  let make = '';
  let model = '';
  let modifyDateStr = '';

  for (let i = 0; i < count0; i++) {
    const e = ifd0 + 2 + i * 12;
    if (!inBounds(e, 12)) break;
    const tag = u16(e);
    const type = u16(e + 2);
    const len = u32(e + 4);
    const valOff = readEntryOffset(e, type, len);

    if (tag === 0x010f) make = readAscii(valOff, len);
    else if (tag === 0x0110) model = readAscii(valOff, len);
    else if (tag === 0x0132) modifyDateStr = readAscii(valOff, len);
    else if (tag === 0x0100) meta.width = readScalar(e, type) ?? meta.width;
    else if (tag === 0x0101) meta.height = readScalar(e, type) ?? meta.height;
    else if (tag === 0x0112) meta.orientation = readScalar(e, type) ?? undefined;
    else if (tag === 0x8769) exifIfdOffset = u32(e + 8);
    else if (tag === 0x8825) gpsIfdOffset = u32(e + 8);
  }

  if (make) meta.make = make;
  if (model) meta.model = model;
  const camera = [make, model.toLowerCase().startsWith(make.toLowerCase()) ? model.slice(make.length).trim() : model]
    .filter(Boolean)
    .join(' ')
    .trim();
  if (camera) meta.camera = camera;

  // ExifIFD
  let dateOriginalStr = '';
  let dateDigitizedStr = '';
  if (exifIfdOffset > 0 && inBounds(exifIfdOffset, 2)) {
    const countExif = u16(exifIfdOffset);
    for (let i = 0; i < countExif; i++) {
      const e = exifIfdOffset + 2 + i * 12;
      if (!inBounds(e, 12)) break;
      const tag = u16(e);
      const type = u16(e + 2);
      const len = u32(e + 4);
      const valOff = readEntryOffset(e, type, len);

      if (tag === 0x9003) dateOriginalStr = readAscii(valOff, len);
      else if (tag === 0x9004) dateDigitizedStr = readAscii(valOff, len);
      else if (tag === 0xa434) meta.lens = readAscii(valOff, len);
      else if (tag === 0xa002) meta.width = readScalar(e, type) ?? meta.width;
      else if (tag === 0xa003) meta.height = readScalar(e, type) ?? meta.height;
      else if (tag === 0x8827) meta.iso = readScalar(e, type) ?? undefined;
      else if (tag === 0x829d) {
        const fn = readRational(valOff, false);
        if (fn && fn > 0) meta.fNumber = `f/${Number(fn.toFixed(1))}`;
      } else if (tag === 0x920a) {
        const fl = readRational(valOff, false);
        if (fl && fl > 0) meta.focalLength = `${Math.round(fl)} mm`;
      } else if (tag === 0x829a) {
        const exp = readRational(valOff, false);
        if (exp && exp > 0) {
          meta.exposureTime = exp < 1 ? `1/${Math.round(1 / exp)} s` : `${Number(exp.toFixed(1))} s`;
        }
      }
    }
  }

  const chosenDateStr = dateOriginalStr || dateDigitizedStr || modifyDateStr;
  if (chosenDateStr) {
    meta.dateStringRaw = chosenDateStr;
    const parsed = parseExifDate(chosenDateStr);
    if (parsed) {
      meta.dateTaken = parsed;
      meta.dateSource = 'exif';
    }
  }

  // GPSInfoIFD
  if (gpsIfdOffset > 0 && inBounds(gpsIfdOffset, 2)) {
    const countGps = u16(gpsIfdOffset);
    let latRef = 'N';
    let lonRef = 'E';
    let latDms: [number, number, number] | null = null;
    let lonDms: [number, number, number] | null = null;
    let altRef = 0;
    let altVal: number | null = null;

    for (let i = 0; i < countGps; i++) {
      const e = gpsIfdOffset + 2 + i * 12;
      if (!inBounds(e, 12)) break;
      const tag = u16(e);
      const type = u16(e + 2);
      const len = u32(e + 4);
      const valOff = readEntryOffset(e, type, len);

      if (tag === 0x0001) latRef = readAscii(valOff, len) || 'N';
      else if (tag === 0x0003) lonRef = readAscii(valOff, len) || 'E';
      else if (tag === 0x0002 && len >= 3) {
        const d = readRational(valOff, false);
        const m = readRational(valOff + 8, false);
        const s = readRational(valOff + 16, false);
        if (d !== null && m !== null && s !== null) latDms = [d, m, s];
      } else if (tag === 0x0004 && len >= 3) {
        const d = readRational(valOff, false);
        const m = readRational(valOff + 8, false);
        const s = readRational(valOff + 16, false);
        if (d !== null && m !== null && s !== null) lonDms = [d, m, s];
      } else if (tag === 0x0005) {
        altRef = view.getUint8(start + e + 8);
      } else if (tag === 0x0006) {
        altVal = readRational(valOff, false);
      }
    }

    if (latDms && lonDms) {
      let lat = latDms[0] + latDms[1] / 60 + latDms[2] / 3600;
      let lon = lonDms[0] + lonDms[1] / 60 + lonDms[2] / 3600;
      if (latRef.toUpperCase() === 'S') lat = -lat;
      if (lonRef.toUpperCase() === 'W') lon = -lon;
      if (
        Number.isFinite(lat) &&
        Number.isFinite(lon) &&
        Math.abs(lat) <= 90 &&
        Math.abs(lon) <= 180 &&
        !(lat === 0 && lon === 0)
      ) {
        const gps: GpsCoords = {
          lat: Number(lat.toFixed(6)),
          lon: Number(lon.toFixed(6)),
        };
        if (altVal !== null && Number.isFinite(altVal)) {
          gps.altitude = Math.round(altRef === 1 ? -altVal : altVal);
        }
        meta.gps = gps;
      }
    }
  }
}

export function parseExifDate(raw: string): Date | null {
  // Standard-Format: "YYYY:MM:DD HH:MM:SS"
  const m = raw.match(/^(\d{4})[:\-](\d{2})[:\-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const min = Number(m[5]);
  const sec = Number(m[6]);
  if (year < 1970 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return new Date(year, month - 1, day, hour, min, sec);
}

export function formatGpsShort(gps: GpsCoords): string {
  const ns = gps.lat >= 0 ? 'N' : 'S';
  const ew = gps.lon >= 0 ? 'O' : 'W';
  return `${Math.abs(gps.lat).toFixed(4)}° ${ns}, ${Math.abs(gps.lon).toFixed(4)}° ${ew}`;
}

/* ------------------------------------------------------------------ */
/* Reverse Geocoding (Opt-in über OpenStreetMap Nominatim + Cache)     */
/* ------------------------------------------------------------------ */

const GEO_CACHE_KEY = 'pdf_tool_geo_cache_v1';

function loadGeoCache(): Record<string, GeoLocationInfo> {
  try {
    const raw = localStorage.getItem(GEO_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, GeoLocationInfo>;
  } catch {
    return {};
  }
}

function saveGeoCache(cache: Record<string, GeoLocationInfo>) {
  try {
    // Maximal 500 Orte im Cache halten
    const keys = Object.keys(cache);
    if (keys.length > 500) {
      for (const k of keys.slice(0, keys.length - 500)) {
        delete cache[k];
      }
    }
    localStorage.setItem(GEO_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Speicher voll ignorieren
  }
}

export function gpsCacheKey(gps: GpsCoords): string {
  // Auf 3 Nachkommastellen runden (~110 m Genauigkeit → schont API & Privatsphäre)
  return `${gps.lat.toFixed(3)},${gps.lon.toFixed(3)}`;
}

export function getCachedGeoLocation(gps: GpsCoords): GeoLocationInfo | null {
  const cache = loadGeoCache();
  return cache[gpsCacheKey(gps)] ?? null;
}

/**
 * Löst eine Liste von GPS-Koordinaten per OpenStreetMap Nominatim auf.
 * Duplikate (im ~110m-Raster) werden nur einmal abgefragt.
 */
export async function resolveGpsLocationsBatch(
  coordsList: GpsCoords[],
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<Record<string, GeoLocationInfo>> {
  const cache = loadGeoCache();
  const result: Record<string, GeoLocationInfo> = {};

  // Eindeutige Keys sammeln
  const uniqueMap = new Map<string, GpsCoords>();
  for (const gps of coordsList) {
    const key = gpsCacheKey(gps);
    if (cache[key]) {
      result[key] = cache[key];
    } else if (!uniqueMap.has(key)) {
      uniqueMap.set(key, gps);
    }
  }

  const pending = Array.from(uniqueMap.entries());
  let done = 0;
  onProgress?.(0, pending.length);

  for (let i = 0; i < pending.length; i++) {
    if (signal?.aborted) break;
    const [key, gps] = pending[i];
    const lat = Number(gps.lat.toFixed(3));
    const lon = Number(gps.lon.toFixed(3));

    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&accept-language=de&zoom=14`;
      const resp = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal,
      });
      if (resp.ok) {
        const data = await resp.json();
        const addr = data?.address || {};
        const city =
          addr.city ||
          addr.town ||
          addr.village ||
          addr.municipality ||
          addr.hamlet ||
          addr.suburb ||
          addr.county ||
          undefined;
        const info: GeoLocationInfo = {
          city,
          region: addr.state || addr.region || undefined,
          country: addr.country || undefined,
          countryCode: addr.country_code ? String(addr.country_code).toUpperCase() : undefined,
          displayName: data?.display_name || undefined,
        };
        cache[key] = info;
        result[key] = info;
        saveGeoCache(cache);
      }
    } catch {
      // Einzelner Netzwerkfehler bricht nicht den ganzen Stapel ab
    }

    done += 1;
    onProgress?.(done, pending.length);

    // Nominatim-Policy: max. 1 Anfrage pro Sekunde
    if (i < pending.length - 1 && !signal?.aborted) {
      await new Promise((r) => setTimeout(r, 1100));
    }
  }

  return result;
}
