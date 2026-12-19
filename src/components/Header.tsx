import React from 'react';
import { Home, FileText, ShieldCheck, Sparkles, Settings, Mail, Image as ImageIcon, BookOpen } from 'lucide-react';
import { APP_VERSION } from '../config';
import { UpdateNotification } from './UpdateNotification';

export type AppTab = 'home' | 'pdf' | 'images' | 'mail-signatures';

interface HeaderProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  hasActiveDocument?: boolean;
  activeDocumentName?: string;
  onOpenAiAssistant?: () => void;
  onOpenHandbook?: () => void;
  onOpenSettings?: () => void;
}

const NAV_ITEMS: {
  id: AppTab;
  label: string;
  longSuffix?: string;
  title: string;
  icon: typeof Home;
  dot: string;
  activeText: string;
  activeRing: string;
}[] = [
  {
    id: 'home',
    label: 'Start',
    title: 'Startseite & Schnellzugriff',
    icon: Home,
    dot: 'bg-slate-400',
    activeText: 'text-slate-900',
    activeRing: 'ring-slate-200/80',
  },
  {
    id: 'pdf',
    label: 'PDF',
    longSuffix: ' & Werkzeuge',
    title: 'PDF bearbeiten, unterschreiben, zusammenführen, teilen, komprimieren & schützen',
    icon: FileText,
    dot: 'bg-sky-500',
    activeText: 'text-sky-700',
    activeRing: 'ring-sky-200',
  },
  {
    id: 'images',
    label: 'Bilder',
    longSuffix: ' & Videos',
    title: 'Bilder unkenntlich machen, stapelweise umbenennen & optimieren',
    icon: ImageIcon,
    dot: 'bg-rose-500',
    activeText: 'text-rose-700',
    activeRing: 'ring-rose-200',
  },
  {
    id: 'mail-signatures',
    label: 'Signaturen',
    title: 'E-Mail-Signaturen gestalten',
    icon: Mail,
    dot: 'bg-amber-500',
    activeText: 'text-amber-700',
    activeRing: 'ring-amber-200',
  },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onTabChange,
  hasActiveDocument = false,
  activeDocumentName,
  onOpenAiAssistant,
  onOpenHandbook,
  onOpenSettings,
}) => {
  return (
    <header className="sticky top-0 z-30 select-none bg-white/90 backdrop-blur-md border-b border-slate-200/80">
      {/* Feine Aurora-Farbsequenz am oberen Fensterrand */}
      <div className="h-[3px] w-full aurora-sequence-bar" />

      <div className="min-h-[56px] flex-wrap py-1.5 lg:flex-nowrap px-4 sm:px-5 flex items-center justify-between gap-2">
        {/* Brand Logo & Name */}
        <button
          onClick={() => onTabChange('home')}
          className="flex items-center gap-2.5 flex-shrink-0 group text-left cursor-pointer focus:outline-none transition hover:opacity-90"
          title="Zur Startseite / Hauptmenü"
        >
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-sky-500 via-indigo-500 to-violet-500 text-white flex items-center justify-center shadow-md shadow-indigo-500/20 flex-shrink-0 group-hover:scale-105 transition">
            <FileText size={17} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="font-bold text-base text-slate-900 tracking-tight whitespace-nowrap group-hover:text-sky-600 transition">
                Toolbox
              </h1>
              <span className="hidden 2xl:inline-block text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200/70 px-2 py-0.5 rounded-full whitespace-nowrap">
                PDF, Bilder &amp; mehr
              </span>
            </div>
            <p className="text-[11px] text-slate-500 hidden 2xl:block truncate">
              Lokal • Ohne Cloud • 100% Datenschutz
            </p>
          </div>
        </button>

        {/* Main Mode Switcher Navigation (4 klare Hauptbereiche) */}
        <nav aria-label="Werkzeugbereiche" className="order-last flex w-full min-w-0 flex-wrap items-center lg:order-none lg:w-auto lg:flex-nowrap bg-slate-900/[0.04] p-1 rounded-2xl border border-slate-200/70 gap-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                aria-current={active ? 'page' : undefined}
                title={item.title}
                className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                  active
                    ? `bg-white ${item.activeText} shadow-sm ring-1 ${item.activeRing}`
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <span className={`w-2 h-2 rounded-full flex-shrink-0 ${item.dot} ${active ? 'opacity-100' : 'opacity-65'}`} />
                <Icon size={14} className="flex-shrink-0 hidden sm:inline" />
                <span className="flex items-center gap-1.5">
                  <span>
                    {item.label}
                    {item.longSuffix && <span className="hidden xl:inline">{item.longSuffix}</span>}
                  </span>
                  {item.id === 'pdf' && hasActiveDocument && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-sky-500 inline-block animate-pulse"
                      title={activeDocumentName ? `Aktiv geöffnet: ${activeDocumentName}` : 'Dokument aktiv geöffnet'}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Right: Privacy, AI, Updates & Settings */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
          <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-emerald-500/10 text-emerald-700 text-[11px] font-semibold whitespace-nowrap flex-shrink-0">
            <ShieldCheck size={14} className="text-emerald-600 flex-shrink-0" />
            <span>100% Lokal</span>
          </div>

          {onOpenAiAssistant && (
            <button
              type="button"
              onClick={onOpenAiAssistant}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-fuchsia-600 hover:from-blue-700 hover:to-fuchsia-700 text-white text-xs font-semibold shadow-sm shadow-indigo-500/25 transition hover:scale-[1.03] active:scale-95 whitespace-nowrap flex-shrink-0 cursor-pointer"
              title="Dokument mit Gemini KI analysieren, Rechnungen nach Excel exportieren, übersetzen oder korrigieren"
            >
              <Sparkles size={13} className="flex-shrink-0" />
              <span><span className="hidden sm:inline">Gemini </span>KI</span>
            </button>
          )}

          {onOpenHandbook && (
            <button
              type="button"
              onClick={onOpenHandbook}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100/80 hover:bg-sky-50 text-slate-700 hover:text-sky-700 border border-slate-200/80 hover:border-sky-200 text-xs font-semibold transition whitespace-nowrap flex-shrink-0 cursor-pointer"
              title="Schritt-für-Schritt-Handbuch öffnen"
            >
              <BookOpen size={14} className="flex-shrink-0" />
              <span className="hidden sm:inline">Handbuch</span>
            </button>
          )}

          <UpdateNotification onOpenSettingsUpdates={onOpenSettings} />

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex items-center gap-1.5 px-2 py-1.5 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition flex-shrink-0 cursor-pointer"
              title={`Einstellungen & Updates (v${APP_VERSION})`}
            >
              <Settings size={17} />
              <span className="hidden md:inline text-[11px] font-mono text-slate-500">v{APP_VERSION}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
