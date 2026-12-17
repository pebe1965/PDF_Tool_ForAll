import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  PanelTop,
  PanelBottom,
  Upload,
  Trash2,
  Save,
  Copy,
  Download,
  FileUp,
  Sparkles,
  Check,
  Palette,
  Image as ImageIcon,
  Sun,
  Moon,
  Plus,
} from 'lucide-react';
import {
  HeaderFooterConfig,
  HeaderFooterDivider,
  HeaderFooterLogoPosition,
  HeaderFooterPageNumFormat,
  HeaderFooterPageRange,
  HeaderFooterStyle,
} from '../types/pdf';
import {
  BUILT_IN_HEADER_FOOTER_TEMPLATES,
  HeaderFooterTemplate,
  SavedLogoItem,
  deleteLogoFromLibrary,
  deleteUserHeaderFooterTemplate,
  exportTemplatesJson,
  formatHeaderFooterPageNum,
  importTemplatesJson,
  loadAllHeaderFooterTemplates,
  loadSavedLogos,
  optimizeLogoFileToDataUrl,
  resolveHeaderFooterPlaceholders,
  resolveTargetPages,
  saveLogoToLibrary,
  saveUserHeaderFooterTemplate,
} from '../lib/headerFooterStorage';

interface HeaderFooterModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialConfig?: HeaderFooterConfig | null;
  initialTemplateId?: string;
  initialTemplateName?: string;
  currentPage: number;
  numPages: number;
  documentTitle?: string;
  pageIsDark?: boolean;
  hasExistingHeaderFooter?: boolean;
  onApply: (config: HeaderFooterConfig, templateMeta?: { id?: string; name?: string }) => void;
  onRemoveAll?: () => void;
  onTemplatesChanged?: () => void;
}

const ACCENT_PRESETS = ['#0071E3', '#F59E0B', '#0F172A', '#10B981', '#8B5CF6', '#E11D48'];

const PLACEHOLDER_CHIPS = [
  { token: '{titel}', label: 'Titel' },
  { token: '{datum}', label: 'Datum' },
  { token: '{seite}', label: 'Seite' },
  { token: '{gesamt}', label: 'Gesamt' },
];

export const HeaderFooterModal: React.FC<HeaderFooterModalProps> = ({
  isOpen,
  onClose,
  initialConfig,
  initialTemplateId,
  initialTemplateName,
  currentPage,
  numPages,
  documentTitle,
  pageIsDark = false,
  hasExistingHeaderFooter = false,
  onApply,
  onRemoveAll,
  onTemplatesChanged,
}) => {
  const [templates, setTemplates] = useState<HeaderFooterTemplate[]>(() =>
    loadAllHeaderFooterTemplates()
  );
  const [logos, setLogos] = useState<SavedLogoItem[]>(() => loadSavedLogos());
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    initialTemplateId || BUILT_IN_HEADER_FOOTER_TEMPLATES[0].id
  );
  const [templateNameInput, setTemplateNameInput] = useState<string>(
    initialTemplateName || ''
  );
  const [config, setConfig] = useState<HeaderFooterConfig>(
    () =>
      initialConfig ||
      (pageIsDark
        ? BUILT_IN_HEADER_FOOTER_TEMPLATES[1].config
        : BUILT_IN_HEADER_FOOTER_TEMPLATES[0].config)
  );
  const [activeTab, setActiveTab] = useState<'header' | 'footer' | 'design'>('header');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTemplates(loadAllHeaderFooterTemplates());
    setLogos(loadSavedLogos());
    if (initialConfig) {
      setConfig({ ...initialConfig });
      setSelectedTemplateId(initialTemplateId || '');
      setTemplateNameInput(initialTemplateName || '');
    } else {
      const defTpl = pageIsDark
        ? BUILT_IN_HEADER_FOOTER_TEMPLATES[1]
        : BUILT_IN_HEADER_FOOTER_TEMPLATES[0];
      setConfig({ ...defTpl.config });
      setSelectedTemplateId(defTpl.id);
      setTemplateNameInput('');
    }
    setActiveTab('header');
  }, [isOpen, initialConfig, initialTemplateId, initialTemplateName, pageIsDark]);

  if (!isOpen) return null;

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 2600);
  };

  const update = <K extends keyof HeaderFooterConfig>(key: K, val: HeaderFooterConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: val }));
  };

  const handleLoadTemplate = (tpl: HeaderFooterTemplate) => {
    setSelectedTemplateId(tpl.id);
    setTemplateNameInput(tpl.isBuiltIn ? '' : tpl.name);
    setConfig({ ...tpl.config });
    showToast(`Vorlage „${tpl.name}“ geladen`);
  };

  const handleSaveAsNewTemplate = () => {
    const cleanName = templateNameInput.trim() || `Vorlage ${new Date().toLocaleDateString('de-DE')}`;
    const newId = `hft_${Date.now()}`;
    saveUserHeaderFooterTemplate({
      id: newId,
      name: cleanName,
      config: { ...config },
      updatedAt: Date.now(),
    });
    setTemplates(loadAllHeaderFooterTemplates());
    setSelectedTemplateId(newId);
    setTemplateNameInput(cleanName);
    onTemplatesChanged?.();
    showToast(`Vorlage „${cleanName}“ gespeichert`);
  };

  const handleOverwriteCurrentTemplate = () => {
    const active = templates.find((t) => t.id === selectedTemplateId && !t.isBuiltIn);
    if (!active) {
      handleSaveAsNewTemplate();
      return;
    }
    const nextName = templateNameInput.trim() || active.name;
    saveUserHeaderFooterTemplate({
      id: active.id,
      name: nextName,
      config: { ...config },
      updatedAt: Date.now(),
    });
    setTemplates(loadAllHeaderFooterTemplates());
    setTemplateNameInput(nextName);
    onTemplatesChanged?.();
    showToast(`Vorlage „${nextName}“ aktualisiert`);
  };

  const handleDeleteTemplate = (tpl: HeaderFooterTemplate, e: React.MouseEvent) => {
    e.stopPropagation();
    if (tpl.isBuiltIn) return;
    deleteUserHeaderFooterTemplate(tpl.id);
    setTemplates(loadAllHeaderFooterTemplates());
    if (selectedTemplateId === tpl.id) {
      setSelectedTemplateId('');
      setTemplateNameInput('');
    }
    onTemplatesChanged?.();
    showToast(`Vorlage „${tpl.name}“ gelöscht`);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await optimizeLogoFileToDataUrl(file);
      const nextLogos = saveLogoToLibrary(file.name, dataUrl);
      setLogos(nextLogos);
      setConfig((prev) => ({
        ...prev,
        logoDataUrl: dataUrl,
        logoPosition: prev.logoPosition === 'none' ? 'left' : prev.logoPosition,
      }));
      showToast('Logo hochgeladen & in Bibliothek gespeichert');
    } catch (err) {
      console.error(err);
      showToast('Logo konnte nicht geladen werden');
    }
  };

  const handleExportJson = () => {
    const json = exportTemplatesJson(templates, logos);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'toolbox-kopf-fusszeilen-vorlagen.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Vorlagen & Logos exportiert');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const { addedTemplates, addedLogos } = importTemplatesJson(text);
      setTemplates(loadAllHeaderFooterTemplates());
      setLogos(loadSavedLogos());
      onTemplatesChanged?.();
      showToast(`${addedTemplates} Vorlage(n) & ${addedLogos} Logo(s) importiert`);
    } catch {
      showToast('Import fehlgeschlagen – ungültige JSON-Datei');
    }
  };

  const targetPages = resolveTargetPages(
    config.pageRange,
    currentPage,
    numPages,
    config.customPageRange
  );
  const previewPageNum = targetPages[0] || currentPage;
  const r = (t?: string) =>
    resolveHeaderFooterPlaceholders(t, previewPageNum, numPages, documentTitle);
  const previewPageStr = formatHeaderFooterPageNum(config.pageNumFormat, previewPageNum, numPages);

  const isBanner = config.style === 'banner';
  const isDark = config.theme === 'dark';
  const isEditorial = config.style === 'editorial';
  const accent = config.accentColor || '#0071E3';
  const activeUserTpl = templates.find((t) => t.id === selectedTemplateId && !t.isBuiltIn);

  const previewDividerBorder =
    config.dividerStyle === 'none'
      ? 'none'
      : config.dividerStyle === 'accent'
        ? `2px solid ${accent}`
        : config.dividerStyle === 'double'
          ? `3px double ${accent}`
          : `1px solid ${isDark ? 'rgba(148,163,184,0.35)' : 'rgba(15,23,42,0.18)'}`;

  const appendToken = (
    field: 'headerLeft' | 'headerCenter' | 'headerRight' | 'footerLeft' | 'footerCenter' | 'footerRight',
    token: string
  ) => {
    const cur = config[field] || '';
    update(field, cur ? `${cur} ${token}` : token);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-3 sm:p-5">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] overflow-hidden border border-slate-200 flex flex-col">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-600/10 text-sky-700 flex items-center justify-center shrink-0">
              <PanelTop size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                Kopf- &amp; Fußzeilen-Studio (Vorlagen &amp; Logo)
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Flexibel gestalten, als Vorlage speichern &amp; auf {targetPages.length} von {numPages} Seite(n) anwenden
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportJson}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-600 hover:bg-slate-200/70 flex items-center gap-1 transition cursor-pointer"
              title="Eigene Vorlagen & Logos als JSON-Datei sichern"
            >
              <Download size={13} /> Export
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-600 hover:bg-slate-200/70 flex items-center gap-1 transition cursor-pointer"
              title="Vorlagen & Logos aus JSON-Datei importieren"
            >
              <FileUp size={13} /> Import
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportJson}
              className="hidden"
            />
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-slate-200 text-slate-500 hover:text-slate-800 transition cursor-pointer ml-1"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Saved Templates Strip */}
        <div className="px-5 py-2.5 border-b border-slate-200 bg-slate-50/70 flex items-center gap-2 overflow-x-auto">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0 mr-1">
            Vorlagen:
          </span>
          {templates.map((tpl) => {
            const isSelected = selectedTemplateId === tpl.id;
            return (
              <div
                key={tpl.id}
                onClick={() => handleLoadTemplate(tpl)}
                className={`group flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer shrink-0 transition ${
                  isSelected
                    ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-sky-300 hover:bg-sky-50'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/40"
                  style={{ backgroundColor: tpl.config.accentColor }}
                />
                <span className="max-w-[140px] truncate">{tpl.name}</span>
                {!tpl.isBuiltIn && (
                  <button
                    type="button"
                    onClick={(e) => handleDeleteTemplate(tpl, e)}
                    className={`p-0.5 rounded hover:bg-red-500 hover:text-white transition ${
                      isSelected ? 'text-white/80' : 'text-slate-400 opacity-0 group-hover:opacity-100'
                    }`}
                    title="Vorlage löschen"
                  >
                    <Trash2 size={11} />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Main Content: Left Live Preview + Right Controls */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          {/* Left: Live WYSIWYG Preview */}
          <div className="lg:col-span-5 p-5 bg-slate-100/80 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Live-Vorschau (Seite {previewPageNum} von {numPages})
                </span>
                <button
                  type="button"
                  onClick={() => update('theme', isDark ? 'light' : 'dark')}
                  className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
                >
                  {isDark ? <Moon size={12} /> : <Sun size={12} />}
                  {isDark ? 'Dunkel' : 'Hell'}
                </button>
              </div>

              {/* Simulated Page Card */}
              <div
                className="rounded-xl shadow-md border overflow-hidden flex flex-col justify-between transition-colors"
                style={{
                  minHeight: 330,
                  backgroundColor: isDark ? '#0B1626' : '#FFFFFF',
                  borderColor: isDark ? '#1E293B' : '#CBD5E1',
                }}
              >
                {/* Header Preview */}
                {config.enableHeader ? (
                  <div
                    className="transition-all"
                    style={{
                      backgroundColor: isBanner ? accent : 'transparent',
                      padding: isBanner ? '10px 16px' : '12px 16px 8px 16px',
                      borderBottom: isBanner ? 'none' : previewDividerBorder,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 min-h-[26px]">
                      {/* Left zone */}
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {config.logoDataUrl && config.logoPosition === 'left' && (
                          <img
                            src={config.logoDataUrl}
                            alt="Logo"
                            style={{
                              height: Math.min(34, Math.max(14, Math.round(config.logoHeightPx * 0.78))),
                              borderRadius: config.logoRounded ? 5 : 0,
                            }}
                            className="w-auto object-contain shrink-0"
                          />
                        )}
                        <div className="min-w-0 leading-tight">
                          {r(config.headerLeft) && (
                            <div
                              className={`truncate ${
                                isEditorial ? 'uppercase tracking-wider font-bold' : 'font-bold'
                              }`}
                              style={{
                                fontSize: Math.max(9, config.fontSize + 0.5),
                                color: isBanner
                                  ? '#FFFFFF'
                                  : isEditorial
                                    ? accent
                                    : isDark
                                      ? '#F8FAFC'
                                      : '#0F172A',
                              }}
                            >
                              {r(config.headerLeft)}
                            </div>
                          )}
                          {r(config.headerSubtitle) && (
                            <div
                              className="truncate"
                              style={{
                                fontSize: Math.max(7.5, config.fontSize - 1.5),
                                color: isBanner
                                  ? 'rgba(255,255,255,0.82)'
                                  : isDark
                                    ? '#94A3B8'
                                    : '#64748B',
                              }}
                            >
                              {r(config.headerSubtitle)}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Center zone */}
                      <div className="flex items-center justify-center shrink-0 max-w-[34%]">
                        {config.logoDataUrl && config.logoPosition === 'center' ? (
                          <img
                            src={config.logoDataUrl}
                            alt="Logo"
                            style={{
                              height: Math.min(34, Math.max(14, Math.round(config.logoHeightPx * 0.78))),
                              borderRadius: config.logoRounded ? 5 : 0,
                            }}
                            className="w-auto object-contain"
                          />
                        ) : (
                          r(config.headerCenter) && (
                            <span
                              className={`truncate ${isEditorial ? 'uppercase tracking-wider' : ''}`}
                              style={{
                                fontSize: Math.max(8, config.fontSize - 0.5),
                                color: isBanner
                                  ? 'rgba(255,255,255,0.85)'
                                  : isDark
                                    ? '#94A3B8'
                                    : '#64748B',
                              }}
                            >
                              {r(config.headerCenter)}
                            </span>
                          )
                        )}
                      </div>

                      {/* Right zone */}
                      <div className="flex items-center justify-end gap-2 min-w-0 flex-1">
                        {r(config.headerRight) && (
                          <span
                            className={`truncate ${isEditorial ? 'uppercase tracking-wider' : ''}`}
                            style={{
                              fontSize: Math.max(8, config.fontSize - 0.5),
                              color: isBanner
                                ? 'rgba(255,255,255,0.88)'
                                : isDark
                                  ? '#94A3B8'
                                  : '#64748B',
                            }}
                          >
                            {r(config.headerRight)}
                          </span>
                        )}
                        {config.logoDataUrl && config.logoPosition === 'right' && (
                          <img
                            src={config.logoDataUrl}
                            alt="Logo"
                            style={{
                              height: Math.min(34, Math.max(14, Math.round(config.logoHeightPx * 0.78))),
                              borderRadius: config.logoRounded ? 5 : 0,
                            }}
                            className="w-auto object-contain shrink-0"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="px-4 py-2 text-[10px] italic text-slate-400 text-center">
                    Kopfzeile deaktiviert
                  </div>
                )}

                {/* Middle Page Skeleton */}
                <div className="px-5 py-6 space-y-2.5 flex-1 flex flex-col justify-center opacity-35">
                  <div
                    className="h-3 rounded w-2/5"
                    style={{ backgroundColor: isDark ? '#475569' : '#CBD5E1' }}
                  />
                  <div
                    className="h-2 rounded w-full"
                    style={{ backgroundColor: isDark ? '#334155' : '#E2E8F0' }}
                  />
                  <div
                    className="h-2 rounded w-11/12"
                    style={{ backgroundColor: isDark ? '#334155' : '#E2E8F0' }}
                  />
                  <div
                    className="h-2 rounded w-4/5"
                    style={{ backgroundColor: isDark ? '#334155' : '#E2E8F0' }}
                  />
                  <div className="pt-2 space-y-2">
                    <div
                      className="h-2 rounded w-full"
                      style={{ backgroundColor: isDark ? '#334155' : '#E2E8F0' }}
                    />
                    <div
                      className="h-2 rounded w-3/4"
                      style={{ backgroundColor: isDark ? '#334155' : '#E2E8F0' }}
                    />
                  </div>
                </div>

                {/* Footer Preview */}
                {config.enableFooter ? (
                  <div
                    className="px-4 py-2.5"
                    style={{
                      borderTop: previewDividerBorder,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 min-h-[18px]">
                      {/* Left */}
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        {config.showFooterLogo && config.logoDataUrl && (
                          <img
                            src={config.logoDataUrl}
                            alt="Logo"
                            className="h-3.5 w-auto object-contain shrink-0"
                            style={{ borderRadius: config.logoRounded ? 3 : 0 }}
                          />
                        )}
                        {config.pageNumPosition === 'left' && previewPageStr && (
                          <span
                            className="font-bold shrink-0"
                            style={{
                              fontSize: Math.max(8, config.fontSize - 0.5),
                              color: isEditorial || config.style === 'business' ? accent : isDark ? '#F8FAFC' : '#0F172A',
                            }}
                          >
                            {previewPageStr}
                          </span>
                        )}
                        {r(config.footerLeft) && (
                          <span
                            className="truncate"
                            style={{
                              fontSize: Math.max(7.5, config.fontSize - 1),
                              color: isDark ? '#94A3B8' : '#64748B',
                            }}
                          >
                            {r(config.footerLeft)}
                          </span>
                        )}
                      </div>

                      {/* Center */}
                      <div className="flex items-center justify-center gap-1.5 shrink-0 max-w-[36%]">
                        {r(config.footerCenter) && (
                          <span
                            className="truncate"
                            style={{
                              fontSize: Math.max(7.5, config.fontSize - 1),
                              color: isDark ? '#94A3B8' : '#64748B',
                            }}
                          >
                            {r(config.footerCenter)}
                          </span>
                        )}
                        {config.pageNumPosition === 'center' && previewPageStr && (
                          <span
                            className="font-bold shrink-0"
                            style={{
                              fontSize: Math.max(8, config.fontSize - 0.5),
                              color: isEditorial || config.style === 'business' ? accent : isDark ? '#F8FAFC' : '#0F172A',
                            }}
                          >
                            {r(config.footerCenter) ? `· ${previewPageStr}` : previewPageStr}
                          </span>
                        )}
                      </div>

                      {/* Right */}
                      <div className="flex items-center justify-end gap-2 min-w-0 flex-1">
                        {r(config.footerRight) && (
                          <span
                            className="truncate"
                            style={{
                              fontSize: Math.max(7.5, config.fontSize - 1),
                              color: isDark ? '#94A3B8' : '#64748B',
                            }}
                          >
                            {r(config.footerRight)}
                          </span>
                        )}
                        {config.pageNumPosition === 'right' && previewPageStr && (
                          <span
                            className="font-bold shrink-0"
                            style={{
                              fontSize: Math.max(8, config.fontSize - 0.5),
                              color: isEditorial || config.style === 'business' ? accent : isDark ? '#F8FAFC' : '#0F172A',
                            }}
                          >
                            {previewPageStr}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="px-4 py-2 text-[10px] italic text-slate-400 text-center">
                    Fußzeile deaktiviert
                  </div>
                )}
              </div>
            </div>

            {/* Save Template Box */}
            <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
              <div className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                <Save size={13} className="text-sky-600" />
                Als eigene Vorlage speichern
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={templateNameInput}
                  onChange={(e) => setTemplateNameInput(e.target.value)}
                  placeholder="z. B. Firma Angebot, Anleitung..."
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                />
                {activeUserTpl && (
                  <button
                    type="button"
                    onClick={handleOverwriteCurrentTemplate}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer shrink-0"
                    title="Aktuelle Vorlage aktualisieren"
                  >
                    Überschreiben
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveAsNewTemplate}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white transition cursor-pointer shrink-0 flex items-center gap-1"
                  title="Als neue Vorlage speichern"
                >
                  <Plus size={13} /> Neu
                </button>
              </div>
              {toastMsg && (
                <div className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1 flex items-center gap-1.5">
                  <Check size={12} /> {toastMsg}
                </div>
              )}
            </div>
          </div>

          {/* Right: Configuration Tabs */}
          <div className="lg:col-span-7 p-5 flex flex-col gap-4">
            {/* Tab Bar */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100">
              <button
                type="button"
                onClick={() => setActiveTab('header')}
                className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  activeTab === 'header'
                    ? 'bg-white text-sky-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <PanelTop size={14} /> Kopfzeile &amp; Logo
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('footer')}
                className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  activeTab === 'footer'
                    ? 'bg-white text-sky-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <PanelBottom size={14} /> Fußzeile &amp; Zahl
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('design')}
                className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  activeTab === 'design'
                    ? 'bg-white text-sky-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Palette size={14} /> Design &amp; Seiten
              </button>
            </div>

            {/* TAB 1: HEADER & LOGO */}
            {activeTab === 'header' && (
              <div className="space-y-4">
                <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                  <span className="text-xs font-bold text-slate-800">Kopfzeile anzeigen</span>
                  <input
                    type="checkbox"
                    checked={config.enableHeader}
                    onChange={(e) => update('enableHeader', e.target.checked)}
                    className="w-4 h-4 rounded text-sky-600"
                  />
                </label>

                {config.enableHeader && (
                  <>
                    {/* Logo Library & Settings */}
                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <ImageIcon size={14} className="text-sky-600" />
                          Logo-Anbindung (frei wählbar)
                        </span>
                        <div className="flex items-center gap-1.5">
                          {config.logoDataUrl && (
                            <button
                              type="button"
                              onClick={() => update('logoDataUrl', '')}
                              className="px-2 py-1 rounded-lg text-[11px] font-semibold text-red-600 hover:bg-red-50 transition cursor-pointer"
                            >
                              Entfernen
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => logoInputRef.current?.click()}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-sky-600 hover:bg-sky-700 text-white flex items-center gap-1 transition cursor-pointer"
                          >
                            <Upload size={12} /> Logo hochladen
                          </button>
                          <input
                            ref={logoInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/svg+xml"
                            onChange={handleLogoUpload}
                            className="hidden"
                          />
                        </div>
                      </div>

                      {/* Saved Logos Strip */}
                      {logos.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10px] font-semibold text-slate-500">
                            Gespeicherte Logos (1-Klick):
                          </div>
                          <div className="flex items-center gap-2 overflow-x-auto pb-1">
                            {logos.map((item) => {
                              const active = config.logoDataUrl === item.dataUrl;
                              return (
                                <div
                                  key={item.id}
                                  onClick={() =>
                                    setConfig((prev) => ({
                                      ...prev,
                                      logoDataUrl: item.dataUrl,
                                      logoPosition:
                                        prev.logoPosition === 'none' ? 'left' : prev.logoPosition,
                                    }))
                                  }
                                  className={`relative group p-1.5 rounded-lg border cursor-pointer shrink-0 bg-white transition ${
                                    active
                                      ? 'border-sky-500 ring-2 ring-sky-500/30'
                                      : 'border-slate-200 hover:border-sky-300'
                                  }`}
                                  title={item.name}
                                >
                                  <img
                                    src={item.dataUrl}
                                    alt={item.name}
                                    className="h-7 max-w-[72px] object-contain"
                                  />
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setLogos(deleteLogoFromLibrary(item.id));
                                      if (config.logoDataUrl === item.dataUrl) {
                                        update('logoDataUrl', '');
                                      }
                                    }}
                                    className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-red-500 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition"
                                    title="Aus Bibliothek löschen"
                                  >
                                    <X size={10} />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Logo Position & Size */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Logo-Position
                          </label>
                          <div className="grid grid-cols-4 gap-1">
                            {(
                              [
                                ['left', 'Links'],
                                ['center', 'Mitte'],
                                ['right', 'Rechts'],
                                ['none', 'Aus'],
                              ] as [HeaderFooterLogoPosition, string][]
                            ).map(([pos, label]) => (
                              <button
                                key={pos}
                                type="button"
                                onClick={() => update('logoPosition', pos)}
                                className={`py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                                  config.logoPosition === pos
                                    ? 'bg-sky-600 text-white border-sky-600'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[11px] font-semibold text-slate-600">
                              Logo-Höhe: {config.logoHeightPx} px
                            </label>
                            <label className="flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(config.logoRounded)}
                                onChange={(e) => update('logoRounded', e.target.checked)}
                                className="rounded text-sky-600"
                              />
                              Abgerundet
                            </label>
                          </div>
                          <input
                            type="range"
                            min={16}
                            max={48}
                            value={config.logoHeightPx}
                            onChange={(e) => update('logoHeightPx', Number(e.target.value))}
                            className="w-full accent-sky-600"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Header Text Fields */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Kopfzeile links (Titel / Firma)
                        </label>
                        <input
                          type="text"
                          value={config.headerLeft}
                          onChange={(e) => update('headerLeft', e.target.value)}
                          placeholder="z. B. Musterfirma GmbH"
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-300 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Unterzeile links (optional)
                        </label>
                        <input
                          type="text"
                          value={config.headerSubtitle || ''}
                          onChange={(e) => update('headerSubtitle', e.target.value)}
                          placeholder="z. B. Abteilung oder Slogan"
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-300 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Kopfzeile Mitte
                        </label>
                        <input
                          type="text"
                          value={config.headerCenter}
                          onChange={(e) => update('headerCenter', e.target.value)}
                          placeholder="z. B. Aktenzeichen"
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-300 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Kopfzeile rechts
                        </label>
                        <input
                          type="text"
                          value={config.headerRight}
                          onChange={(e) => update('headerRight', e.target.value)}
                          placeholder="z. B. Stand: {datum}"
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-300 text-xs"
                        />
                      </div>
                    </div>

                    {/* Placeholder Chips */}
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      <span className="font-semibold">Platzhalter (rechts einfügen):</span>
                      {PLACEHOLDER_CHIPS.map((chip) => (
                        <button
                          key={chip.token}
                          type="button"
                          onClick={() => appendToken('headerRight', chip.token)}
                          className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-sky-100 text-slate-700 hover:text-sky-800 font-mono text-[10px] transition cursor-pointer"
                        >
                          {chip.token}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* TAB 2: FOOTER & PAGE NUMBERS */}
            {activeTab === 'footer' && (
              <div className="space-y-4">
                <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                  <span className="text-xs font-bold text-slate-800">Fußzeile anzeigen</span>
                  <input
                    type="checkbox"
                    checked={config.enableFooter}
                    onChange={(e) => update('enableFooter', e.target.checked)}
                    className="w-4 h-4 rounded text-sky-600"
                  />
                </label>

                {config.enableFooter && (
                  <>
                    <div className="space-y-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Fußzeile links
                        </label>
                        <input
                          type="text"
                          value={config.footerLeft}
                          onChange={(e) => update('footerLeft', e.target.value)}
                          placeholder="z. B. Musterfirma GmbH · Musterstraße 1 · 80331 München"
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-300 text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Fußzeile Mitte
                          </label>
                          <input
                            type="text"
                            value={config.footerCenter}
                            onChange={(e) => update('footerCenter', e.target.value)}
                            placeholder="z. B. www.musterfirma.de"
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-300 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Fußzeile rechts (vor Seitenzahl)
                          </label>
                          <input
                            type="text"
                            value={config.footerRight}
                            onChange={(e) => update('footerRight', e.target.value)}
                            placeholder="z. B. {titel}"
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-300 text-xs"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Automatische Seitenzahl
                          </label>
                          <select
                            value={config.pageNumFormat}
                            onChange={(e) =>
                              update('pageNumFormat', e.target.value as HeaderFooterPageNumFormat)
                            }
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-medium"
                          >
                            <option value="page_x_of_y">Seite 1 von {numPages}</option>
                            <option value="x_slash_y">1 / {numPages}</option>
                            <option value="two_digit">Zweistellig (01, 02, ...)</option>
                            <option value="only_x">Nur Zahl (1, 2, ...)</option>
                            <option value="none">Keine Seitenzahl</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Position der Seitenzahl
                          </label>
                          <div className="grid grid-cols-3 gap-1">
                            {(
                              [
                                ['left', 'Links'],
                                ['center', 'Mitte'],
                                ['right', 'Rechts'],
                              ] as ['left' | 'center' | 'right', string][]
                            ).map(([pos, label]) => (
                              <button
                                key={pos}
                                type="button"
                                onClick={() => update('pageNumPosition', pos)}
                                className={`py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                                  config.pageNumPosition === pos
                                    ? 'bg-sky-600 text-white border-sky-600'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {config.logoDataUrl && (
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                          <input
                            type="checkbox"
                            checked={Boolean(config.showFooterLogo)}
                            onChange={(e) => update('showFooterLogo', e.target.checked)}
                            className="rounded text-sky-600"
                          />
                          <span>Mini-Logo auch links in der Fußzeile anzeigen</span>
                        </label>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* TAB 3: DESIGN & PAGES */}
            {activeTab === 'design' && (
              <div className="space-y-4">
                {/* Style Presets */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                    Layout-Stil
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        ['business', 'Business', 'Klarer Briefkopf'],
                        ['editorial', 'Editorial', 'Magazin & Guide'],
                        ['minimal', 'Minimal', 'Dezent & leicht'],
                        ['banner', 'Banner', 'Farbbalken oben'],
                      ] as [HeaderFooterStyle, string, string][]
                    ).map(([st, label, sub]) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => update('style', st)}
                        className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                          config.style === st
                            ? 'bg-sky-50 border-sky-500 ring-1 ring-sky-500'
                            : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-800">{label}</div>
                        <div className="text-[10px] text-slate-500">{sub}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Colors & Divider */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                      Akzentfarbe
                    </label>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {ACCENT_PRESETS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => update('accentColor', hex)}
                          className={`w-6 h-6 rounded-full border-2 transition cursor-pointer ${
                            config.accentColor === hex ? 'border-slate-900 scale-110' : 'border-white shadow'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                      <input
                        type="color"
                        value={config.accentColor}
                        onChange={(e) => update('accentColor', e.target.value)}
                        className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                        title="Eigene Akzentfarbe"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                      Trennlinie
                    </label>
                    <div className="grid grid-cols-4 gap-1">
                      {(
                        [
                          ['none', 'Aus'],
                          ['thin', 'Fein'],
                          ['accent', 'Akzent'],
                          ['double', 'Doppelt'],
                        ] as [HeaderFooterDivider, string][]
                      ).map(([div, label]) => (
                        <button
                          key={div}
                          type="button"
                          onClick={() => update('dividerStyle', div)}
                          className={`py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                            config.dividerStyle === div
                              ? 'bg-sky-600 text-white border-sky-600'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Font Size */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Schriftgröße: {config.fontSize} pt
                  </label>
                  <input
                    type="range"
                    min={7}
                    max={12}
                    step={0.5}
                    value={config.fontSize}
                    onChange={(e) => update('fontSize', Number(e.target.value))}
                    className="w-full accent-sky-600"
                  />
                </div>

                {/* Page Range */}
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                  <label className="block text-[11px] font-bold text-slate-700">
                    Auf welche Seiten anwenden?
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {(
                      [
                        ['all', `Alle (${numPages})`],
                        ['skip-first', 'Ohne Seite 1'],
                        ['current', `Nur Seite ${currentPage}`],
                        ['custom', 'Eigener Bereich'],
                      ] as [HeaderFooterPageRange, string][]
                    ).map(([range, label]) => (
                      <button
                        key={range}
                        type="button"
                        onClick={() => update('pageRange', range)}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                          config.pageRange === range
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {config.pageRange === 'custom' && (
                    <input
                      type="text"
                      value={config.customPageRange || ''}
                      onChange={(e) => update('customPageRange', e.target.value)}
                      placeholder="z. B. 2-6 oder 1, 3, 5-8"
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs"
                    />
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div>
            {hasExistingHeaderFooter && onRemoveAll && (
              <button
                type="button"
                onClick={() => {
                  onRemoveAll();
                  onClose();
                }}
                className="px-3 py-2 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 border border-red-200 transition cursor-pointer flex items-center gap-1.5"
              >
                <Trash2 size={14} /> Alle Kopf-/Fußzeilen entfernen
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200 transition cursor-pointer"
            >
              Abbrechen
            </button>
            <button
              type="button"
              disabled={!config.enableHeader && !config.enableFooter}
              onClick={() => {
                const matched = templates.find((t) => t.id === selectedTemplateId);
                onApply(
                  { ...config },
                  {
                    id: matched?.id,
                    name: templateNameInput.trim() || matched?.name || 'Kopf-/Fußzeile',
                  }
                );
                onClose();
              }}
              className="px-5 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white shadow-sm transition cursor-pointer flex items-center gap-1.5"
            >
              <Sparkles size={14} />
              Auf {targetPages.length} Seite(n) anwenden
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
