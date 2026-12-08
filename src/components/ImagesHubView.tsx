import React, { useEffect, useState } from 'react';
import { EyeOff, FolderPen, Minimize2, Film, Sparkles } from 'lucide-react';
import { ImageEditorView } from './ImageEditorView';
import { ImageBatchRenameView } from './ImageBatchRenameView';

export type ImageSubTab = 'redact' | 'rename' | 'compress';

interface ImagesHubViewProps {
  isActive: boolean;
  onGoHome: () => void;
  onSendToEditor: (bytes: ArrayBuffer, fileName: string) => void;
  incomingFile?: File | null;
  onConsumeIncomingFile?: () => void;
}

const SUB_TABS: {
  id: ImageSubTab;
  label: string;
  subtitle: string;
  icon: typeof EyeOff;
  badge?: string;
}[] = [
  {
    id: 'redact',
    label: 'Unkenntlich machen & Bearbeiten',
    subtitle: 'Verpixeln, schwärzen, zuschneiden',
    icon: EyeOff,
  },
  {
    id: 'rename',
    label: 'Stapel-Umbenennen',
    subtitle: 'GPS-Standort, Aufnahmedatum & Schema-Baukasten',
    icon: FolderPen,
  },
  {
    id: 'compress',
    label: 'Komprimieren & Konvertieren',
    subtitle: 'WebP & WebM für Web & WhatsApp',
    icon: Minimize2,
    badge: 'Bald',
  },
];

export const ImagesHubView: React.FC<ImagesHubViewProps> = ({
  isActive,
  onGoHome,
  onSendToEditor,
  incomingFile,
  onConsumeIncomingFile,
}) => {
  const [subTab, setSubTab] = useState<ImageSubTab>('redact');

  // Wenn ein einzelnes Bild über die Startseite hereinkommt, direkt in den Editor wechseln
  useEffect(() => {
    if (incomingFile) {
      setSubTab('redact');
    }
  }, [incomingFile]);

  return (
    <div className="h-full w-full flex flex-col overflow-hidden bg-slate-50/60">
      {/* Sub-Navigation für alle Bild- & Medien-Werkzeuge */}
      <div className="shrink-0 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 py-2 flex items-center justify-between gap-3 flex-wrap">
        <div
          role="tablist"
          aria-label="Bilder-Werkzeuge"
          className="inline-flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/70 flex-wrap"
        >
          {SUB_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                title={tab.subtitle}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-white text-rose-700 shadow-sm ring-1 ring-rose-200'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <Icon size={14} className={active ? 'text-rose-600' : 'text-slate-400'} />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-slate-200/80 text-slate-600">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <p className="hidden xl:block text-[11px] text-slate-500">
          {SUB_TABS.find((t) => t.id === subTab)?.subtitle}
        </p>
      </div>

      {/* Inhalt: Module bleiben gemountet, damit offene Bilder/Stapel erhalten bleiben */}
      <div className="flex-1 min-h-0 relative overflow-hidden">
        <div className={subTab === 'redact' ? 'h-full w-full' : 'hidden'}>
          <ImageEditorView
            isActive={isActive && subTab === 'redact'}
            onGoHome={onGoHome}
            onSendToEditor={onSendToEditor}
            incomingFile={incomingFile}
            onConsumeIncomingFile={onConsumeIncomingFile}
          />
        </div>

        <div className={subTab === 'rename' ? 'h-full w-full overflow-hidden' : 'hidden'}>
          <ImageBatchRenameView />
        </div>

        {subTab === 'compress' && (
          <div className="h-full w-full overflow-y-auto p-6 sm:p-10 flex items-center justify-center">
            <div className="max-w-xl w-full bg-white rounded-2xl border border-slate-200/80 shadow-sm p-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-rose-500 to-amber-500 text-white mx-auto flex items-center justify-center shadow-md shadow-rose-500/20">
                <Film size={26} />
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 text-rose-700 text-xs font-semibold border border-rose-200/70">
                <Sparkles size={12} />
                <span>Nächster Ausbauschritt</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900">
                Bilder &amp; Videos komprimieren und konvertieren
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Dieser Bereich wird als Nächstes ausgebaut: Stapel-Komprimierung für Homepage,
                E-Mail und schnellen Versand (z. B. WhatsApp) – inklusive moderner Formate wie{' '}
                <strong>WebP</strong> für Bilder und <strong>WebM</strong> für Videos.
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500">
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 font-medium">WebP / JPEG / PNG</span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 font-medium">WebM / MP4 Video</span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 font-medium">Presets: Homepage &amp; WhatsApp</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
