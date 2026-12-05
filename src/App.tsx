import React, { lazy, Suspense, useState } from 'react';
import { Header, AppTab } from './components/Header';
import { PdfEditorView } from './components/PdfEditorView';
import { PdfMergeView } from './components/PdfMergeView';
import { PdfToolsView } from './components/PdfToolsView';
import { SettingsModal } from './components/SettingsModal';

const ImageEditorView = lazy(() => import('./components/ImageEditorView').then(
  module => ({ default: module.ImageEditorView }),
));

const MailSignaturesView = lazy(() => import('./components/MailSignaturesView').then(
  module => ({ default: module.MailSignaturesView }),
));

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [sharedPdfBytes, setSharedPdfBytes] = useState<ArrayBuffer | null>(null);
  const [sharedFileName, setSharedFileName] = useState<string>('Dokument.pdf');
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  // Bilder-Bereich erst beim ersten Öffnen laden, danach geöffnet lassen (Bild bleibt erhalten)
  const [imagesVisited, setImagesVisited] = useState(false);
  const [pendingMergeFiles, setPendingMergeFiles] = useState<File[] | null>(null);
  const [pendingImageFile, setPendingImageFile] = useState<File | null>(null);
  const [pendingToolFile, setPendingToolFile] = useState<{ file: File; section?: 'einvoice' | 'split' } | null>(null);
  if (activeTab === 'images' && !imagesVisited) setImagesVisited(true);

  // Intelligente Dateierkennung von der Startseite: Mehrere Dateien → Merge, Bild → Bilder, XML → E-Rechnung
  const handleSmartRouteFiles = (files: File[]): boolean => {
    if (files.length === 0) return false;
    if (files.length > 1) {
      setPendingMergeFiles(files);
      setActiveTab('merge');
      return true;
    }
    const f = files[0];
    const lower = f.name.toLowerCase();
    if (lower.endsWith('.xml')) {
      setPendingToolFile({ file: f, section: 'einvoice' });
      setActiveTab('tools');
      return true;
    }
    if (f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|heic|heif)$/i.test(lower)) {
      setImagesVisited(true);
      setPendingImageFile(f);
      setActiveTab('images');
      return true;
    }
    return false;
  };

  // When Editor updates its working document
  const handleEditorPdfUpdate = (bytes: ArrayBuffer, fileName: string) => {
    setSharedPdfBytes(bytes);
    setSharedFileName(fileName);
  };

  // When Merge/Organizer or Tools view updates or finishes organizing pages
  const handleSyncToEditor = (bytes: ArrayBuffer, fileName: string) => {
    setSharedPdfBytes(bytes);
    setSharedFileName(fileName);
    setActiveTab('editor');
  };

  return (
    <div className="min-h-screen flex flex-col aurora-app-bg text-[#1D1D1F]">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        hasActiveDocument={Boolean(sharedPdfBytes)}
        onOpenAiAssistant={() => {
          setActiveTab('editor');
          setIsAiModalOpen(true);
        }}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />
      <main className="flex-1 overflow-hidden relative">
        {/* Keep views mounted and toggle visibility so no user state or uploads are lost */}
        <div className={`h-full w-full ${activeTab === 'home' || activeTab === 'editor' ? 'block' : 'hidden'}`}>
          <PdfEditorView
            sharedPdfBytes={sharedPdfBytes}
            sharedFileName={sharedFileName}
            onPdfUpdate={handleEditorPdfUpdate}
            onOpenMergeTab={() => setActiveTab('merge')}
            onOpenToolsTab={() => setActiveTab('tools')}
            onOpenMailSignatures={() => setActiveTab('mail-signatures')}
            onOpenImages={() => setActiveTab('images')}
            onSmartRouteFiles={handleSmartRouteFiles}
            isActive={activeTab === 'home' || activeTab === 'editor'}
            onGoHome={() => setActiveTab('home')}
            isHomeView={activeTab === 'home'}
            onGoToEditor={() => setActiveTab('editor')}
            isAiModalOpen={isAiModalOpen}
            onToggleAiModal={setIsAiModalOpen}
          />
        </div>

        <div className={`h-full w-full ${activeTab === 'merge' ? 'block' : 'hidden'}`}>
          <PdfMergeView
            sharedPdfBytes={sharedPdfBytes}
            sharedFileName={sharedFileName}
            onSyncToEditor={handleSyncToEditor}
            onGoHome={() => setActiveTab('home')}
            incomingFiles={pendingMergeFiles}
            onConsumeIncomingFiles={() => setPendingMergeFiles(null)}
          />
        </div>

        <div className={`h-full w-full ${activeTab === 'tools' ? 'block' : 'hidden'}`}>
          <PdfToolsView
            sharedPdfBytes={sharedPdfBytes}
            sharedFileName={sharedFileName}
            onSyncToEditor={handleSyncToEditor}
            onGoHome={() => setActiveTab('home')}
            incomingFile={pendingToolFile}
            onConsumeIncomingFile={() => setPendingToolFile(null)}
          />
        </div>
        {imagesVisited && (
          <div className={activeTab === 'images' ? 'absolute inset-0' : 'hidden'}>
            <Suspense fallback={<p className="p-6">Bilder-Bereich wird geladen …</p>}>
              <ImageEditorView
                isActive={activeTab === 'images'}
                onGoHome={() => setActiveTab('home')}
                onSendToEditor={handleSyncToEditor}
                incomingFile={pendingImageFile}
                onConsumeIncomingFile={() => setPendingImageFile(null)}
              />
            </Suspense>
          </div>
        )}
        {activeTab === 'mail-signatures' && (
          <Suspense fallback={<p className="p-6">Signaturbereich wird geladen …</p>}>
            <MailSignaturesView />
          </Suspense>
        )}
      </main>

      {/* Global Settings & Update Check Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />
    </div>
  );
}

export default App;
