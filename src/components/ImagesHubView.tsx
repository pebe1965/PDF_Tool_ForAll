import React, { useEffect, useState } from 'react';
import { EyeOff, FolderPen, Minimize2 } from 'lucide-react';
import { ImageEditorView } from './ImageEditorView';
import { ImageBatchRenameView } from './ImageBatchRenameView';
import { ImageCompressView } from './ImageCompressView';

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
    subtitle: 'WebP, JPEG, PNG, AVIF, WebM, MP4 & GIF für Web & WhatsApp',
    icon: Minimize2,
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

        <div className={subTab === 'compress' ? 'h-full w-full overflow-hidden' : 'hidden'}>
          <ImageCompressView />
        </div>
      </div>
    </div>
  );
};
