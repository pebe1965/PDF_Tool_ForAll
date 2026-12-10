// Lizenz der Toolbox: Nutzen darf sie, wer bei NotionaryAtlas ein Konto ab Basic
// oder eine laufende Testphase hat. Nachgewiesen wird das mit dem Zugangscode
// (na_…). Die App antwortet mit einer unterschriebenen „Karte“ (Gerät, gültig
// bis); die prüft das Programm selbst und kommt damit eine Weile ohne Internet aus.
//
// Hier steht nur der ÖFFENTLICHE Schlüssel zum Nachprüfen — er darf jeder kennen.
// Unterschreiben kann nur NotionaryAtlas.
//
// Gespeichert wird über den lokalen Server in einer Datei: Der Speicher des
// Fensters hängt an der Port-Nummer, und die wechselt, wenn 5173 belegt ist.
import { APP_VERSION, getZugangscode, istZugangscode, setZugangscode } from '../config';

const APP = 'https://app.pberthold.com';
const SLUG = 'pdf-tool-forall';
const OEFFENTLICHER_SCHLUESSEL = 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAESYsgEwu6jD2zS3Ves3+A8chnPuepidjQvBTYVPwFEAMH2Oun2GtN6O9zyOWWuDpN8CsNEbzz6vQzp8vo3xmrJA==';
// Nur beim Entwickeln: gegen eine lokale NotionaryAtlas-App testen
const ADRESSE = (import.meta.env.DEV && import.meta.env.VITE_LIZENZ_APP) || APP;
const SPEICHER_KEY = 'toolbox_lizenz';
/** So oft wird still erneuert */
const ERNEUERN_NACH_MS = 60 * 60 * 1000;

export interface Karte {
  slug: string;
  geraet: string;
  name: string | null;
  ausgestellt: string;
  gueltig_bis: string;
}
interface Gespeichert { code?: string; karte?: string; geraet?: string }

export type Ergebnis =
  | { ok: true; karte: Karte }
  /** `endgueltig` false = nur keine Verbindung */
  | { ok: false; nachricht: string; endgueltig: boolean };

function ausBase64(text: string): Uint8Array<ArrayBuffer> {
  const roh = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(roh.length);
  for (let i = 0; i < roh.length; i++) bytes[i] = roh.charCodeAt(i);
  return bytes;
}

/** Nimmt die Karte nur an, wenn die Unterschrift stimmt und sie zu diesem Gerät gehört. */
async function pruefe(text: string | undefined, geraet: string): Promise<Karte | null> {
  if (!text || !crypto?.subtle) return null;
  try {
    const [inhalt, unterschrift] = text.split('.');
    const art = { name: 'ECDSA', namedCurve: 'P-256' };
    const schluessel = await crypto.subtle.importKey('spki', ausBase64(OEFFENTLICHER_SCHLUESSEL), art, false, ['verify']);
    const echt = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, schluessel, ausBase64(unterschrift), new TextEncoder().encode(inhalt));
    if (!echt) return null;
    const karte = JSON.parse(new TextDecoder().decode(ausBase64(inhalt))) as Karte;
    return karte.slug === SLUG && karte.geraet === geraet ? karte : null;
  } catch {
    return null;
  }
}

const laeuftNoch = (k: Karte | null): k is Karte => !!k && Date.parse(k.gueltig_bis) > Date.now();

async function lies(): Promise<Gespeichert> {
  try {
    const r = await fetch('/api/lizenz', { cache: 'no-store' });
    if (r.ok && r.headers.get('content-type')?.includes('json')) {
      const d = await r.json();
      if (d?.ok) return d.lizenz ?? {};
    }
  } catch { /* Browser-Version: kein lokaler Server */ }
  try { return JSON.parse(localStorage.getItem(SPEICHER_KEY) || '{}'); } catch { return {}; }
}

async function schreib(stand: Gespeichert): Promise<void> {
  try {
    const r = await fetch('/api/lizenz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(stand) });
    if (r.ok && r.headers.get('content-type')?.includes('json')) return;
  } catch { /* siehe oben */ }
  try { localStorage.setItem(SPEICHER_KEY, JSON.stringify(stand)); } catch { /* privater Modus */ }
}

function plattform(): { plattform: string; name: string } {
  const ua = navigator.userAgent;
  if (/macintosh|mac os x/i.test(ua)) return navigator.maxTouchPoints > 1 ? { plattform: 'ipad', name: 'iPad' } : { plattform: 'macos', name: 'Mac' };
  if (/windows/i.test(ua)) return { plattform: 'windows', name: 'Windows-PC' };
  return { plattform: 'browser', name: 'Browser' };
}

async function hole(code: string, geraet: string, anmelden: boolean): Promise<{ text: string; karte: Karte } | Extract<Ergebnis, { ok: false }>> {
  let antwort: Response;
  try {
    antwort = await fetch(`${ADRESSE}/api/desktop/lizenz`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${code}` },
      body: JSON.stringify({ geraet, ...plattform(), version: APP_VERSION, anmelden }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return { ok: false, endgueltig: false, nachricht: 'NotionaryAtlas ist nicht erreichbar. Besteht eine Internetverbindung?' };
  }
  const d = await antwort.json().catch(() => null);
  if (antwort.ok && d?.karte) {
    const karte = await pruefe(d.karte, geraet);
    if (karte) return { text: d.karte, karte };
    return { ok: false, endgueltig: false, nachricht: 'Die Antwort von NotionaryAtlas passt nicht zu dieser Programmversion. Bitte die neueste Version laden.' };
  }
  // Nur ein klares Nein (401/403) nimmt die Lizenz; Störungen nicht.
  const endgueltig = (antwort.status === 401 || antwort.status === 403) && !!d?.code;
  return { ok: false, endgueltig, nachricht: d?.nachricht || `NotionaryAtlas antwortet gerade nicht (Fehler ${antwort.status}).` };
}

/** Beim Start: gespeicherte Karte prüfen, bei Bedarf erneuern. */
export async function startPruefung(): Promise<Ergebnis> {
  const stand = await lies();
  const code = stand.code || getZugangscode();
  if (!istZugangscode(code)) return { ok: false, endgueltig: true, nachricht: '' };
  if (!getZugangscode()) setZugangscode(code); // neuer Port: die KI kennt den Code sonst nicht

  const geraet = stand.geraet || crypto.randomUUID();
  const karte = await pruefe(stand.karte, geraet);
  if (laeuftNoch(karte)) {
    if (Date.now() - Date.parse(karte.ausgestellt) > ERNEUERN_NACH_MS) void erneuere(code, geraet);
    return { ok: true, karte };
  }
  const neu = await hole(code, geraet, !stand.karte);
  if ('karte' in neu) {
    await schreib({ code, karte: neu.text, geraet });
    return { ok: true, karte: neu.karte };
  }
  return neu;
}

// Im Hintergrund, ohne zu stören. Sagt die App klar Nein, gilt das ab dem
// nächsten Start — niemand fliegt mitten aus der Arbeit.
async function erneuere(code: string, geraet: string): Promise<void> {
  const neu = await hole(code, geraet, false);
  if ('karte' in neu) await schreib({ code, karte: neu.text, geraet });
  else if (neu.endgueltig) await schreib({ code, karte: 'abgelaufen', geraet });
}

/** Code eingegeben: dieses Gerät anmelden. */
export async function anmelden(eingabe: string): Promise<Ergebnis> {
  const code = eingabe.trim();
  if (!istZugangscode(code)) return { ok: false, endgueltig: true, nachricht: 'Das ist kein Zugangscode. Er beginnt mit „na_“ und hat 35 Zeichen.' };
  const geraet = (await lies()).geraet || crypto.randomUUID();
  const neu = await hole(code, geraet, true);
  if (!('karte' in neu)) return neu;
  setZugangscode(code);
  await schreib({ code, karte: neu.text, geraet });
  return { ok: true, karte: neu.karte };
}

/** Für die Einstellungen. */
export async function aktuelleKarte(): Promise<Karte | null> {
  const s = await lies();
  return s.geraet ? pruefe(s.karte, s.geraet) : null;
}
