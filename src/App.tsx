import React, { lazy, Suspense, useState } from 'react';
import { Header, AppTab } from './components/Header';
import { PdfEditorView } from './components/PdfEditorView';
import { PdfMergeView } from './components/PdfMergeView';
import { PdfToolsView, ToolSection } from './components/PdfToolsView';
import { PdfPackageAView, PackageASection } from './components/PdfPackageAView';
import { PdfPackageBView, PackageBSection } from './components/PdfPackageBView';
import { PdfPackageCView, PackageCSection } from './components/PdfPackageCView';
import { SettingsModal } from './components/SettingsModal';
import { PdfWorkspaceMode } from './lib/pdfToolRegistry';

const ImagesHubView = lazy(() => import('./components/ImagesHubView').then(
  module => ({ default: module.ImagesHubView }),
));

const MailSignaturesView = lazy(() => import('./components/MailSignaturesView').then(
  module => ({ default: module.MailSignaturesView }),
));

const HandbookModal = lazy(() => import('./components/HandbookModal').then(
  module => ({ default: module.HandbookModal }),
));

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [pdfWorkspaceMode, setPdfWorkspaceMode] = useState<PdfWorkspaceMode>('editor');
  const [sharedPdfBytes, setSharedPdfBytes] = useState<ArrayBuffer | null>(null);
  const [sharedFileName, setSharedFileName] = useState<string>('Dokument.pdf');
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [isHandbookOpen, setIsHandbookOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  // Bilder-Bereich erst beim ersten Öffnen laden, danach geöffnet lassen (Bild bleibt erhalten)
  const [imagesVisited, setImagesVisited] = useState(false);
  const [pendingMergeFiles, setPendingMergeFiles] = useState<File[] | null>(null);
  const [pendingImageFile, setPendingImageFile] = useState<File | null>(null);
  const [pendingToolFile, setPendingToolFile] = useState<{ file: File; section?: 'einvoice' | 'split' } | null>(null);
  if (activeTab === 'images' && !imagesVisited) setImagesVisited(true);

  const openPdfInMode = (mode: PdfWorkspaceMode) => {
    setPdfWorkspaceMode(mode);
    setActiveTab('pdf');
  };

  // Intelligente Dateierkennung von der Startseite: Mehrere Dateien → Merge, Bild → Bilder, XML → E-Rechnung
  const handleSmartRouteFiles = (files: File[]): boolean => {
    if (files.length === 0) return false;
    if (files.length > 1) {
      setPendingMergeFiles(files);
      openPdfInMode('merge');
      return true;
    }
    const f = files[0];
    const lower = f.name.toLowerCase();
    if (lower.endsWith('.xml')) {
      setPendingToolFile({ file: f, section: 'einvoice' });
      openPdfInMode('einvoice');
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
    setPdfWorkspaceMode('editor');
    setActiveTab('pdf');
  };

  const renderNonEditorPdfView = () => {
    if (pdfWorkspaceMode === 'merge') {
      return (
        <PdfMergeView
          sharedPdfBytes={sharedPdfBytes}
          sharedFileName={sharedFileName}
          onSyncToEditor={handleSyncToEditor}
          onGoHome={() => setActiveTab('home')}
          incomingFiles={pendingMergeFiles}
          onConsumeIncomingFiles={() => setPendingMergeFiles(null)}
          embedded
        />
      );
    }
    if (pdfWorkspaceMode === 'bookmarks_links' || pdfWorkspaceMode === 'batch') {
      return (
        <PdfPackageCView
          section={pdfWorkspaceMode as PackageCSection}
          sharedPdfBytes={sharedPdfBytes}
          sharedFileName={sharedFileName}
          onSyncToEditor={handleSyncToEditor}
        />
      );
    }
    if (pdfWorkspaceMode === 'ocr' || pdfWorkspaceMode === 'export_office') {
      return (
        <PdfPackageBView
          section={pdfWorkspaceMode as PackageBSection}
          sharedPdfBytes={sharedPdfBytes}
          sharedFileName={sharedFileName}
          onSyncToEditor={handleSyncToEditor}
          onSwitchToOcr={() => openPdfInMode('ocr')}
        />
      );
    }
    if (pdfWorkspaceMode === 'protect' || pdfWorkspaceMode === 'page_layout' || pdfWorkspaceMode === 'sanitize') {
      return (
        <PdfPackageAView
          section={pdfWorkspaceMode as PackageASection}
          sharedPdfBytes={sharedPdfBytes}
          sharedFileName={sharedFileName}
          onSyncToEditor={handleSyncToEditor}
        />
      );
    }
    if (pdfWorkspaceMode !== 'editor') {
      return (
        <PdfToolsView
          sharedPdfBytes={sharedPdfBytes}
          sharedFileName={sharedFileName}
          onSyncToEditor={handleSyncToEditor}
          onGoHome={() => setActiveTab('home')}
          incomingFile={pendingToolFile}
          onConsumeIncomingFile={() => setPendingToolFile(null)}
          externalSection={pdfWorkspaceMode as ToolSection}
          embedded
        />
      );
    }
    return null;
  };

  return (
    <div className="min-h-screen flex flex-col aurora-app-bg text-[#1D1D1F]">
      <Header
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
        }}
        hasActiveDocument={Boolean(sharedPdfBytes)}
        activeDocumentName={sharedFileName}
        onOpenAiAssistant={() => {
          setPdfWorkspaceMode('editor');
          setActiveTab('pdf');
          setIsAiModalOpen(true);
        }}
        onOpenHandbook={() => setIsHandbookOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />
      <main className="flex-1 overflow-hidden relative">
        {/* Keep PDF workspace mounted so open document, annotations and undo history stay intact */}
        <div className={`h-full w-full ${activeTab === 'home' || activeTab === 'pdf' ? 'block' : 'hidden'}`}>
          <PdfEditorView
            sharedPdfBytes={sharedPdfBytes}
            sharedFileName={sharedFileName}
            onPdfUpdate={handleEditorPdfUpdate}
            workspaceMode={pdfWorkspaceMode}
            onChangeWorkspaceMode={openPdfInMode}
            nonEditorContent={renderNonEditorPdfView()}
            onOpenMergeTab={() => openPdfInMode('merge')}
            onOpenToolsTab={(section?: ToolSection) => openPdfInMode(section || 'split')}
            onOpenMailSignatures={() => setActiveTab('mail-signatures')}
            onOpenImages={() => setActiveTab('images')}
            onSmartRouteFiles={handleSmartRouteFiles}
            isActive={activeTab === 'home' || activeTab === 'pdf'}
            onGoHome={() => setActiveTab('home')}
            isHomeView={activeTab === 'home'}
            onGoToEditor={() => openPdfInMode('editor')}
            isAiModalOpen={isAiModalOpen}
            onToggleAiModal={setIsAiModalOpen}
          />
        </div>

        {imagesVisited && (
          <div className={activeTab === 'images' ? 'absolute inset-0' : 'hidden'}>
            <Suspense fallback={<p className="p-6">Bilder-Bereich wird geladen …</p>}>
              <ImagesHubView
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

      {/* Global Handbook Modal (lazy-loaded directly from Handbuch_Toolbox.md) */}
      {isHandbookOpen && (
        <Suspense fallback={null}>
          <HandbookModal
            isOpen={isHandbookOpen}
            onClose={() => setIsHandbookOpen(false)}
          />
        </Suspense>
      )}

      {/* Global Settings & Update Check Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />
    </div>
  );
}

export default App;
