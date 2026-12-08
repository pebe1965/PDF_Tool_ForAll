import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ExternalLink,
  FileText,
  FolderOpen,
  Layers,
  Loader2,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  folderBaseName,
  listFolderFiles,
  openFolderInSystem,
  readLocalFileAsFile,
  useWorkspaceFolders,
  WorkspaceFileEntry,
} from '../lib/workspaceFolders';
import { formatBytes } from '../lib/imageEngine';

interface WorkspaceQuickFilesProps {
  onOpenFile: (file: File) => void;
}

function formatShortDate(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const WorkspaceQuickFiles: React.FC<WorkspaceQuickFilesProps> = ({ onOpenFile }) => {
  const { desktop, folders, exists } = useWorkspaceFolders();
  const hasDocs = Boolean(folders.documentsSource && exists.documentsSource);
  const hasProjects = Boolean(folders.projectsDir && exists.projectsDir);

  const [tab, setTab] = useState<'docs' | 'projects'>('docs');
  const [files, setFiles] = useState<WorkspaceFileEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [openingPath, setOpeningPath] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!hasDocs && hasProjects) setTab('projects');
    else if (hasDocs && !hasProjects) setTab('docs');
  }, [hasDocs, hasProjects]);

  const activeDir = tab === 'docs' ? folders.documentsSource : folders.projectsDir;
  const activeCategory = tab === 'docs' ? 'documents' : 'projects';

  const loadList = useCallback(async () => {
    if (!desktop || !activeDir) {
      setFiles([]);
      return;
    }
    setLoading(true);
    try {
      const list = await listFolderFiles(activeDir, activeCategory, 100);
      setFiles(list);
    } catch {
      setFiles([]);
    } finally {
      setLoading(false);
    }
  }, [desktop, activeDir, activeCategory]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return files.slice(0, 12);
    return files.filter((f) => f.name.toLowerCase().includes(q)).slice(0, 20);
  }, [files, query]);

  if (!desktop || (!hasDocs && !hasProjects)) {
    return null;
  }

  const handleOpen = async (entry: WorkspaceFileEntry) => {
    setOpeningPath(entry.path);
    try {
      const file = await readLocalFileAsFile(entry);
      onOpenFile(file);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Datei konnte nicht geöffnet werden.');
    } finally {
      setOpeningPath(null);
    }
  };

  return (
    <div className="bg-white/95 rounded-3xl border border-slate-200/90 shadow-sm p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
            <FolderOpen size={16} />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-900">
              Schnellzugriff aus deinen Arbeitsordnern
            </h3>
            <p className="text-[11px] text-slate-500 font-mono truncate max-w-[260px] sm:max-w-[380px]">
              {folderBaseName(activeDir)} ({files.length} Datei{files.length === 1 ? '' : 'en'})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {hasDocs && hasProjects && (
            <div className="inline-flex bg-slate-100 p-0.5 rounded-xl text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setTab('docs')}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  tab === 'docs' ? 'bg-white text-sky-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Dokumente
              </button>
              <button
                type="button"
                onClick={() => setTab('projects')}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  tab === 'projects' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Projekte (.pdftool)
              </button>
            </div>
          )}

          <div className="relative">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Suchen …"
              className="pl-7 pr-2.5 py-1 rounded-lg border border-slate-200 text-xs bg-slate-50 focus:bg-white w-36 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
          </div>

          <button
            type="button"
            onClick={() => void loadList()}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            title="Ordner neu einlesen"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>

          {activeDir && (
            <button
              type="button"
              onClick={() => void openFolderInSystem(activeDir)}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
              title="Ordner im Finder / Explorer öffnen"
            >
              <ExternalLink size={13} />
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="text-xs text-slate-400 py-3 text-center">
          {loading
            ? 'Lese Ordner …'
            : query
              ? 'Keine passenden Dateien gefunden.'
              : 'Noch keine Dateien in diesem Ordner. Lege dort PDFs oder .pdftool-Dateien ab und klicke auf Aktualisieren.'}
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {filtered.map((entry) => {
            const isProj = entry.ext === '.pdftool';
            const isOpening = openingPath === entry.path;
            return (
              <button
                key={entry.path}
                type="button"
                disabled={Boolean(openingPath)}
                onClick={() => void handleOpen(entry)}
                className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200/80 hover:border-sky-300 bg-slate-50/50 hover:bg-sky-50/50 text-left transition cursor-pointer group disabled:opacity-50"
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    isProj ? 'bg-indigo-100 text-indigo-700' : 'bg-sky-100 text-sky-700'
                  }`}
                >
                  {isOpening ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : isProj ? (
                    <Layers size={14} />
                  ) : (
                    <FileText size={14} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-800 group-hover:text-sky-700 truncate" title={entry.name}>
                    {entry.name}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {formatBytes(entry.size)} · {formatShortDate(entry.lastModified)}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
