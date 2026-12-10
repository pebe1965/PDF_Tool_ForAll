import { APP_MARKETPLACE_URL, APP_VERSION, APP_VERSION_URL } from '../config';

export interface UpdateInfo {
  updateAvailable: boolean;
  latestVersion: string;
  currentVersion: string;
  releaseName: string;
  releaseNotes: string;
  htmlUrl: string;
  checkedAt: string;
  error?: string;
}

/**
 * Compare semantic versions: returns true if latest is strictly newer than current
 */
export function isVersionNewer(latestStr: string, currentStr: string): boolean {
  const parse = (v: string) => {
    const parts = v.replace(/^v/, '').match(/\d+/g);
    return parts ? parts.map(Number) : [0];
  };

  const latest = parse(latestStr);
  const current = parse(currentStr);

  for (let i = 0; i < Math.max(latest.length, current.length); i++) {
    const l = latest[i] || 0;
    const c = current[i] || 0;
    if (l > c) return true;
    if (l < c) return false;
  }
  return false;
}

/**
 * Fragt NotionaryAtlas nach der neuesten Version. Heruntergeladen wird im
 * Marketplace (dort wird geprüft, wer darf) oder per 1-Klick-Update.
 */
export async function checkForUpdate(): Promise<UpdateInfo> {
  const info: UpdateInfo = {
    updateAvailable: false,
    latestVersion: APP_VERSION,
    currentVersion: APP_VERSION,
    releaseName: '',
    releaseNotes: '',
    htmlUrl: APP_MARKETPLACE_URL,
    checkedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
  try {
    const res = await fetch(APP_VERSION_URL);
    if (!res.ok) throw new Error(`Fehler ${res.status}`);
    const r = await res.json();
    return {
      ...info,
      updateAvailable: isVersionNewer(r.version, APP_VERSION),
      latestVersion: r.version,
      releaseName: r.titel || `Version ${r.version}`,
      releaseNotes: r.hinweise || '',
    };
  } catch {
    return { ...info, error: 'NotionaryAtlas ist nicht erreichbar. Besteht eine Internetverbindung?' };
  }
}
