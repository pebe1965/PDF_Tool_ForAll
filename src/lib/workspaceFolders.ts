/**
 * Zentraler Service für dauerhaft konfigurierte Arbeitsordner (Desktop-App).
 *
 * Alle Pfade werden lokal über server.py in ~/.toolbox_folders.json gespeichert
 * und beim Start automatisch freigegeben. In der reinen Browser-Version liefert
 * der Service desktop=false und bleibt unauffällig deaktiviert.
 */

import { useCallback, useEffect, useState } from 'react';

export interface WorkspaceFolders {
  baseDir: string;
  documentsSource: string;
  documentsTarget: string;
  projectsDir: string;
  signaturesSource: string;
  signaturesTarget: string;
  imagesSource: string;
  imagesTarget: string;
  videosSource: string;
  videosTarget: string;
}

export type WorkspaceFolderKey = keyof WorkspaceFolders;

export interface WorkspaceFileEntry {
  path: string;
  name: string;
  dir: string;
  ext: string;
  size: number;
  lastModified: number;
  mediaType: 'document' | 'image' | 'video';
}

export const EMPTY_WORKSPACE_FOLDERS: WorkspaceFolders = {
  baseDir: '',
  documentsSource: '',
  documentsTarget: '',
  projectsDir: '',
  signaturesSource: '',
  signaturesTarget: '',
  imagesSource: '',
  imagesTarget: '',
  videosSource: '',
  videosTarget: '',
};

const FOLDERS_UPDATED_EVENT = 'toolbox-folders-updated';

function emitFoldersUpdated(folders: WorkspaceFolders, exists: Record<string, boolean>) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(FOLDERS_UPDATED_EVENT, { detail: { folders, exists } }),
    );
  }
}

export function folderBaseName(fullPath?: string): string {
  if (!fullPath) return '';
  const parts = fullPath.replace(/[/\\]+$/, '').split(/[/\\]/);
  return parts[parts.length - 1] || fullPath;
}

export async function fetchWorkspaceFolders(): Promise<{
  desktop: boolean;
  folders: WorkspaceFolders;
  exists: Record<string, boolean>;
}> {
  try {
    const resp = await fetch('/api/fs/folders', { cache: 'no-store' });
    if (!resp.ok) {
      return { desktop: false, folders: EMPTY_WORKSPACE_FOLDERS, exists: {} };
    }
    const ctype = resp.headers.get('content-type') || '';
    if (!ctype.includes('application/json')) {
      return { desktop: false, folders: EMPTY_WORKSPACE_FOLDERS, exists: {} };
    }
    const data = await resp.json();
    if (!data?.ok || !data?.folders) {
      return { desktop: false, folders: EMPTY_WORKSPACE_FOLDERS, exists: {} };
    }
    return {
      desktop: true,
      folders: { ...EMPTY_WORKSPACE_FOLDERS, ...data.folders },
      exists: data.exists || {},
    };
  } catch {
    return { desktop: false, folders: EMPTY_WORKSPACE_FOLDERS, exists: {} };
  }
}

export async function saveWorkspaceFolders(folders: WorkspaceFolders): Promise<{
  folders: WorkspaceFolders;
  exists: Record<string, boolean>;
}> {
  const resp = await fetch('/api/fs/folders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folders }),
  });
  const data = await resp.json();
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'Ordner konnten nicht gespeichert werden.');
  }
  const merged = { ...EMPTY_WORKSPACE_FOLDERS, ...data.folders };
  const exists = data.exists || {};
  emitFoldersUpdated(merged, exists);
  return { folders: merged, exists };
}

export async function initWorkspaceSubfolders(baseDir: string): Promise<{
  folders: WorkspaceFolders;
  exists: Record<string, boolean>;
}> {
  const resp = await fetch('/api/fs/init-folders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ baseDir }),
  });
  const data = await resp.json();
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'Unterordner konnten nicht angelegt werden.');
  }
  const merged = { ...EMPTY_WORKSPACE_FOLDERS, ...data.folders };
  const exists = data.exists || {};
  emitFoldersUpdated(merged, exists);
  return { folders: merged, exists };
}

export async function pickFolderNative(prompt: string): Promise<string | null> {
  const resp = await fetch('/api/fs/pick-folder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt }),
  });
  const data = await resp.json();
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'Ordner-Dialog fehlgeschlagen.');
  }
  if (data.cancelled || !data.path) return null;
  return String(data.path);
}

export async function listFolderFiles(
  folderPath: string,
  category: 'documents' | 'projects' | 'images' | 'videos' | 'media' | 'all' = 'all',
  limit = 200,
): Promise<WorkspaceFileEntry[]> {
  const resp = await fetch('/api/fs/list-files', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: folderPath, category, limit }),
  });
  const data = await resp.json();
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'Ordner konnte nicht gelesen werden.');
  }
  return Array.isArray(data.files) ? data.files : [];
}

export async function readLocalFileAsFile(entry: {
  path: string;
  name: string;
  lastModified?: number;
}): Promise<File> {
  const resp = await fetch(`/api/fs/read-file?path=${encodeURIComponent(entry.path)}`);
  if (!resp.ok) {
    throw new Error(`Datei konnte nicht geladen werden: ${entry.name}`);
  }
  const blob = await resp.blob();
  return new File([blob], entry.name, {
    type: blob.type || undefined,
    lastModified: entry.lastModified || Date.now(),
  });
}

export async function saveBlobToWorkspaceFolder(
  targetDir: string,
  fileName: string,
  blob: Blob,
): Promise<string> {
  const resp = await fetch('/api/fs/save-file', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      'X-Target-Dir': encodeURIComponent(targetDir),
      'X-Relative-Path': encodeURIComponent(fileName),
    },
    body: blob,
  });
  const data = await resp.json();
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'Datei konnte nicht im Zielordner gespeichert werden.');
  }
  return String(data.targetPath || '');
}

export async function openFolderInSystem(folderPath: string): Promise<void> {
  await fetch('/api/fs/open-folder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: folderPath }),
  });
}

export function useWorkspaceFolders() {
  const [desktop, setDesktop] = useState(false);
  const [folders, setFolders] = useState<WorkspaceFolders>(EMPTY_WORKSPACE_FOLDERS);
  const [exists, setExists] = useState<Record<string, boolean>>({});
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    const res = await fetchWorkspaceFolders();
    setDesktop(res.desktop);
    setFolders(res.folders);
    setExists(res.exists);
    setLoaded(true);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ folders: WorkspaceFolders; exists: Record<string, boolean> }>).detail;
      if (detail?.folders) {
        setFolders(detail.folders);
        setExists(detail.exists || {});
      }
    };
    window.addEventListener(FOLDERS_UPDATED_EVENT, handler);
    return () => window.removeEventListener(FOLDERS_UPDATED_EVENT, handler);
  }, []);

  return { desktop, folders, exists, loaded, reload };
}
