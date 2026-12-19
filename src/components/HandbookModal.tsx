import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Menu, Search, X } from 'lucide-react';
import handbookMarkdown from '../../Handbuch_Toolbox.md?raw';

interface HandbookModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface HandbookSection {
  id: string;
  title: string;
  content: string;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseSections(md: string): { intro: string; sections: HandbookSection[] } {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const introLines: string[] = [];
  const sections: HandbookSection[] = [];
  let current: { id: string; title: string; lines: string[] } | null = null;

  for (const line of lines) {
    const h2Match = /^##\s+(.+)$/.exec(line);
    if (h2Match) {
      if (current) {
        sections.push({
          id: current.id,
          title: current.title,
          content: current.lines.join('\n').trim(),
        });
      }
      const title = h2Match[1].trim();
      current = { id: slugify(title), title, lines: [] };
    } else if (current) {
      current.lines.push(line);
    } else {
      introLines.push(line);
    }
  }

  if (current) {
    sections.push({
      id: current.id,
      title: current.title,
      content: current.lines.join('\n').trim(),
    });
  }

  // Inhaltsverzeichnis-Abschnitt nicht doppelt als Kapitel zeigen, da links die Navigation steht
  const filteredSections = sections.filter(
    (s) => s.title.toLowerCase() !== 'inhaltsverzeichnis'
  );

  return {
    intro: introLines.join('\n').trim(),
    sections: filteredSections,
  };
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Unterstützt: [Link](url), **fett**, *kursiv*, `code`
  const tokenRegex = /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;

    if (token.startsWith('[')) {
      const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (m) {
        const [, label, href] = m;
        const isExternal = /^https?:\/\//i.test(href);
        if (isExternal) {
          nodes.push(
            <a
              key={key}
              href={href}
              target="_blank"
              rel="noreferrer"
              className="text-sky-700 hover:text-sky-900 underline decoration-sky-300 underline-offset-2 font-medium"
            >
              {label}
            </a>
          );
        } else {
          nodes.push(
            <span key={key} className="font-medium text-sky-800">
              {label}
            </span>
          );
        }
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-slate-900">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="px-1.5 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-[12px] font-mono text-slate-800"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*')) {
      nodes.push(
        <em key={key} className="italic text-slate-700">
          {token.slice(1, -1)}
        </em>
      );
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function splitTableRow(row: string): string[] {
  return row
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function renderMarkdownBlock(content: string, keyBase: string): React.ReactNode[] {
  const lines = content.split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      i++;
      continue;
    }

    // Horizontale Trennlinie
    if (/^---+$/.test(line)) {
      elements.push(<hr key={`${keyBase}-hr-${i}`} className="my-5 border-slate-200/80" />);
      i++;
      continue;
    }

    // Überschriften
    const h1 = /^#\s+(.+)$/.exec(line);
    if (h1) {
      elements.push(
        <h1 key={`${keyBase}-h1-${i}`} className="text-2xl font-bold text-slate-900 tracking-tight mb-2">
          {renderInline(h1[1], `${keyBase}-h1i-${i}`)}
        </h1>
      );
      i++;
      continue;
    }

    const h3 = /^###\s+(.+)$/.exec(line);
    if (h3) {
      elements.push(
        <h3
          key={`${keyBase}-h3-${i}`}
          className="text-base font-bold text-slate-900 mt-5 mb-2 flex items-center gap-2"
        >
          {renderInline(h3[1], `${keyBase}-h3i-${i}`)}
        </h3>
      );
      i++;
      continue;
    }

    const h4 = /^####\s+(.+)$/.exec(line);
    if (h4) {
      elements.push(
        <h4 key={`${keyBase}-h4-${i}`} className="text-sm font-bold text-slate-800 mt-4 mb-1.5">
          {renderInline(h4[1], `${keyBase}-h4i-${i}`)}
        </h4>
      );
      i++;
      continue;
    }

    // Blockquote / Hinweisbox
    if (line.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      elements.push(
        <div
          key={`${keyBase}-bq-${i}`}
          className="my-3 px-4 py-3 rounded-xl bg-sky-50/80 border border-sky-200/80 text-sm text-sky-950 leading-relaxed space-y-1"
        >
          {quoteLines.map((ql, qi) => (
            <p key={qi}>{renderInline(ql, `${keyBase}-bqi-${i}-${qi}`)}</p>
          ))}
        </div>
      );
      continue;
    }

    // Tabelle
    if (
      line.startsWith('|') &&
      i + 1 < lines.length &&
      /^\|[\s:|-]+\|/.test(lines[i + 1].trim())
    ) {
      const headers = splitTableRow(line);
      i += 2; // Kopf + Trennzeile überspringen
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      elements.push(
        <div key={`${keyBase}-tbl-${i}`} className="my-3 overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                {headers.map((h, hi) => (
                  <th key={hi} className="px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                    {renderInline(h, `${keyBase}-th-${i}-${hi}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {rows.map((r, ri) => (
                <tr key={ri} className="hover:bg-slate-50/60">
                  {r.map((cell, ci) => (
                    <td key={ci} className="px-3.5 py-2.5 text-slate-700 align-top">
                      {renderInline(cell, `${keyBase}-td-${i}-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Aufzählungsliste (mit einfacher Einrückungs-Unterstützung)
    if (/^[-*]\s+/.test(line)) {
      const items: { text: string; nested: boolean }[] = [];
      while (i < lines.length) {
        const curRaw = lines[i];
        const curTrim = curRaw.trim();
        const match = /^[-*]\s+(.+)$/.exec(curTrim);
        if (!match) break;
        const indent = curRaw.search(/\S/);
        items.push({ text: match[1], nested: indent >= 2 });
        i++;
      }
      elements.push(
        <ul key={`${keyBase}-ul-${i}`} className="my-2.5 space-y-1.5 text-sm text-slate-700 leading-relaxed">
          {items.map((item, li) => (
            <li
              key={li}
              className={`flex items-start gap-2 ${item.nested ? 'ml-6 text-[13px]' : 'ml-1'}`}
            >
              <span
                className={`mt-2 rounded-full shrink-0 ${
                  item.nested ? 'w-1.5 h-1.5 bg-slate-300' : 'w-1.5 h-1.5 bg-sky-500'
                }`}
              />
              <span>{renderInline(item.text, `${keyBase}-uli-${i}-${li}`)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Nummerierte Liste
    if (/^\d+\.\s+/.test(line)) {
      const items: { num: string; text: string; sublines: string[] }[] = [];
      while (i < lines.length) {
        const curRaw = lines[i];
        const curTrim = curRaw.trim();
        const numMatch = /^(\d+)\.\s+(.+)$/.exec(curTrim);
        if (numMatch) {
          items.push({ num: numMatch[1], text: numMatch[2], sublines: [] });
          i++;
        } else if (items.length > 0 && /^[-*]\s+/.test(curTrim) && curRaw.search(/\S/) >= 2) {
          items[items.length - 1].sublines.push(curTrim.replace(/^[-*]\s+/, ''));
          i++;
        } else {
          break;
        }
      }
      elements.push(
        <ol key={`${keyBase}-ol-${i}`} className="my-2.5 space-y-2 text-sm text-slate-700 leading-relaxed">
          {items.map((item, li) => (
            <li key={li} className="flex items-start gap-2.5">
              <span className="mt-0.5 w-5 h-5 rounded-full bg-sky-100 text-sky-800 text-[11px] font-bold flex items-center justify-center shrink-0">
                {item.num}
              </span>
              <div className="space-y-1">
                <div>{renderInline(item.text, `${keyBase}-oli-${i}-${li}`)}</div>
                {item.sublines.length > 0 && (
                  <ul className="space-y-1 text-[13px] text-slate-600 mt-1">
                    {item.sublines.map((sub, si) => (
                      <li key={si} className="flex items-start gap-2">
                        <span className="mt-2 w-1.5 h-1.5 rounded-full bg-slate-300 shrink-0" />
                        <span>{renderInline(sub, `${keyBase}-ols-${i}-${li}-${si}`)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Normaler Absatz
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        !cur ||
        /^---+$/.test(cur) ||
        /^#{1,4}\s+/.test(cur) ||
        cur.startsWith('>') ||
        cur.startsWith('|') ||
        /^[-*]\s+/.test(cur) ||
        /^\d+\.\s+/.test(cur)
      ) {
        break;
      }
      paraLines.push(cur);
      i++;
    }
    elements.push(
      <p key={`${keyBase}-p-${i}`} className="my-2 text-sm text-slate-700 leading-relaxed">
        {renderInline(paraLines.join(' '), `${keyBase}-pi-${i}`)}
      </p>
    );
  }

  return elements;
}

export const HandbookModal: React.FC<HandbookModalProps> = ({ isOpen, onClose }) => {
  const { intro, sections } = useMemo(() => parseSections(handbookMarkdown), []);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeId, setActiveId] = useState<string>(() => sections[0]?.id || '');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sections;
    return sections.filter(
      (s) => s.title.toLowerCase().includes(q) || s.content.toLowerCase().includes(q)
    );
  }, [sections, searchQuery]);

  if (!isOpen) return null;

  const jumpToSection = (id: string) => {
    setActiveId(id);
    setMobileNavOpen(false);
    const el = contentRef.current?.querySelector(`[data-section-id="${id}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-2 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Handbuch Toolbox"
    >
      <div
        className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200/80 w-full max-w-6xl h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Kopfzeile */}
        <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-200/70 transition cursor-pointer"
              title="Kapitelübersicht ein-/ausblenden"
            >
              <Menu size={18} />
            </button>
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-500 text-white flex items-center justify-center shadow-sm shrink-0">
              <BookOpen size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                Handbuch – Toolbox
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Schritt-für-Schritt-Anleitung • 100% lokal &amp; offline verfügbar
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="relative hidden sm:block w-56 md:w-64">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Im Handbuch suchen …"
                className="w-full pl-9 pr-7 py-1.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-sky-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  title="Suche leeren"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 transition cursor-pointer"
              title="Schließen (Esc)"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Mobile Suchleiste */}
        <div className="sm:hidden px-4 py-2 bg-slate-50/70 border-b border-slate-200/70">
          <div className="relative">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Im Handbuch suchen …"
              className="w-full pl-9 pr-7 py-1.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-sky-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                title="Suche leeren"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Hauptbereich */}
        <div className="flex-1 min-h-0 flex relative overflow-hidden">
          {/* Linkes Inhaltsverzeichnis */}
          <aside
            className={`${
              mobileNavOpen ? 'absolute inset-y-0 left-0 z-20 flex shadow-xl' : 'hidden'
            } lg:static lg:flex lg:shadow-none w-72 shrink-0 flex-col bg-slate-50/95 border-r border-slate-200/80 overflow-y-auto p-3 gap-0.5`}
          >
            <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Kapitel ({filteredSections.length})
            </div>
            {filteredSections.map((section) => {
              const isActive = activeId === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => jumpToSection(section.id)}
                  className={`w-full text-left px-2.5 py-2 rounded-xl text-xs transition cursor-pointer ${
                    isActive
                      ? 'bg-white text-sky-700 font-semibold shadow-sm ring-1 ring-sky-200'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70 font-medium'
                  }`}
                >
                  {section.title}
                </button>
              );
            })}
            {filteredSections.length === 0 && (
              <p className="px-2.5 py-4 text-xs text-slate-400">
                Keine Kapitel für „{searchQuery}“ gefunden.
              </p>
            )}
          </aside>

          {/* Inhalt */}
          <div ref={contentRef} className="flex-1 overflow-y-auto px-5 sm:px-8 py-6 bg-white">
            <div className="max-w-3xl mx-auto">
              {!searchQuery.trim() && (
                <div className="mb-6 pb-4 border-b border-slate-200/80">
                  {renderMarkdownBlock(intro, 'intro')}
                </div>
              )}

              {filteredSections.length > 0 ? (
                <div className="space-y-8">
                  {filteredSections.map((section) => (
                    <section
                      key={section.id}
                      data-section-id={section.id}
                      className="scroll-mt-4 pb-6 border-b border-slate-100 last:border-b-0"
                    >
                      <h2 className="text-xl font-bold text-slate-900 tracking-tight mb-3 flex items-center gap-2">
                        <span className="w-1.5 h-5 rounded-full bg-sky-500 shrink-0" />
                        <span>{section.title}</span>
                      </h2>
                      <div>{renderMarkdownBlock(section.content, section.id)}</div>
                    </section>
                  ))}
                </div>
              ) : (
                <div className="py-16 text-center space-y-2">
                  <p className="text-sm font-semibold text-slate-700">
                    Keine Treffer für „{searchQuery}“
                  </p>
                  <p className="text-xs text-slate-500">
                    Versuche ein anderes Stichwort wie „Unterschreiben“, „OCR“, „GPS“ oder „E-Rechnung“.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
