import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  FileText,
  Globe,
  LayoutGrid,
  Palette,
  Search,
} from 'lucide-react';
import { BUILT_IN_APPS, SEARCH_ENGINE_URLS, WIDGET_CATALOG } from '../data/catalog';
import { useAnimatedPresence } from '../lib/useAnimatedPresence';
import {
  BuiltInAppId,
  DesktopTheme,
  InstalledWebApp,
  NoteItem,
  SearchEngine,
  WidgetType,
} from '../types';
import { BuiltInAppIcon, WebAppIcon } from './AppIcon';

interface SpotlightProps {
  open: boolean;
  onClose: () => void;
  installedApps: InstalledWebApp[];
  allThemes: DesktopTheme[];
  notes: NoteItem[];
  searchEngine: SearchEngine;
  onLaunchBuiltIn: (appId: BuiltInAppId) => void;
  onLaunchWebApp: (app: InstalledWebApp) => void;
  onSelectTheme: (themeId: string) => void;
  onAddWidget: (type: WidgetType) => void;
  onOpenUrl?: (url: string) => void;
}

interface ResultItem {
  id: string;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
  action: () => void;
}

// Safe arithmetic parser supporting +, -, *, /, parentheses, decimals
function evaluateSafeMath(input: string): number | null {
  const cleaned = input.replace(/\s+/g, '');
  if (!cleaned || !/^[0-9+\-*/().]+$/.test(cleaned)) return null;
  if (!/[+\-*/]/.test(cleaned)) return null;

  let pos = 0;
  const peek = () => cleaned[pos];
  const consume = () => cleaned[pos++];

  const parseExpr = (): number => {
    let val = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      val = op === '+' ? val + right : val - right;
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parseFactor();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parseFactor();
      if (op === '/') {
        if (right === 0) return NaN;
        val /= right;
      } else {
        val *= right;
      }
    }
    return val;
  };

  const parseFactor = (): number => {
    if (peek() === '+') {
      consume();
      return parseFactor();
    }
    if (peek() === '-') {
      consume();
      return -parseFactor();
    }
    if (peek() === '(') {
      consume();
      const v = parseExpr();
      if (consume() !== ')') throw new Error('unbalanced');
      return v;
    }
    const start = pos;
    while (/[0-9.]/.test(peek() ?? '')) consume();
    const num = Number(cleaned.slice(start, pos));
    if (start === pos || Number.isNaN(num)) throw new Error('nan');
    return num;
  };

  try {
    const result = parseExpr();
    if (pos !== cleaned.length || !Number.isFinite(result)) return null;
    return Math.round(result * 1e8) / 1e8;
  } catch {
    return null;
  }
}

export function Spotlight({
  open,
  onClose,
  installedApps,
  allThemes,
  notes,
  searchEngine,
  onLaunchBuiltIn,
  onLaunchWebApp,
  onSelectTheme,
  onAddWidget,
  onOpenUrl,
}: SpotlightProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const { rendered, exiting } = useAnimatedPresence(open, 160);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const results = useMemo<ResultItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: ResultItem[] = [];

    // Safe math calculation
    const mathVal = evaluateSafeMath(query);
    if (mathVal !== null) {
      list.push({
        id: 'math-result',
        label: `= ${mathVal.toLocaleString()}`,
        subtitle: `Calculation · Copy to clipboard`,
        icon: (
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--os-accent-soft)] text-[var(--os-accent)]">
            <Calculator size={16} />
          </div>
        ),
        action: () => {
          navigator.clipboard?.writeText(String(mathVal)).catch(() => {});
          onClose();
        },
      });
    }

    // Built-in apps
    BUILT_IN_APPS.forEach((app) => {
      if (!q || app.name.toLowerCase().includes(q) || app.description.toLowerCase().includes(q)) {
        list.push({
          id: `app-${app.id}`,
          label: app.name,
          subtitle: 'System App',
          icon: <BuiltInAppIcon appId={app.id} size={32} />,
          action: () => {
            onLaunchBuiltIn(app.id);
            onClose();
          },
        });
      }
    });

    // Installed web apps
    installedApps.forEach((app) => {
      if (
        !q ||
        app.name.toLowerCase().includes(q) ||
        app.category.toLowerCase().includes(q) ||
        app.url.toLowerCase().includes(q)
      ) {
        list.push({
          id: `webapp-${app.id}`,
          label: app.name,
          subtitle: `Web App · ${app.category}`,
          icon: <WebAppIcon app={app} size={32} />,
          action: () => {
            onLaunchWebApp(app);
            onClose();
          },
        });
      }
    });

    if (q) {
      // Notes
      notes.forEach((note) => {
        if (
          note.title.toLowerCase().includes(q) ||
          note.content.toLowerCase().includes(q)
        ) {
          list.push({
            id: `note-${note.id}`,
            label: note.title || 'Untitled Note',
            subtitle: 'Note',
            icon: (
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/20 text-amber-500">
                <FileText size={16} />
              </div>
            ),
            action: () => {
              onLaunchBuiltIn('notes');
              onClose();
            },
          });
        }
      });

      // Themes
      allThemes.forEach((theme) => {
        if (theme.name.toLowerCase().includes(q)) {
          list.push({
            id: `theme-${theme.id}`,
            label: `Apply "${theme.name}"`,
            subtitle: `Theme · ${theme.mode === 'dark' ? 'Dark' : 'Light'}`,
            icon: (
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400">
                <Palette size={16} />
              </div>
            ),
            action: () => {
              onSelectTheme(theme.id);
              onClose();
            },
          });
        }
      });

      // Widgets
      WIDGET_CATALOG.forEach((widget) => {
        if (widget.name.toLowerCase().includes(q) || 'widget'.includes(q)) {
          list.push({
            id: `widget-${widget.type}`,
            label: `Add ${widget.name} widget`,
            subtitle: 'Desktop Widget',
            icon: (
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-500">
                <LayoutGrid size={16} />
              </div>
            ),
            action: () => {
              onAddWidget(widget.type);
              onClose();
            },
          });
        }
      });

      // Web Search fallback
      const engine = SEARCH_ENGINE_URLS[searchEngine];
      list.push({
        id: 'web-search',
        label: `Search ${engine.label} for "${query.trim()}"`,
        subtitle: 'Web Search',
        icon: (
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--os-accent-soft)] text-[var(--os-accent)]">
            <Globe size={16} />
          </div>
        ),
        action: () => {
          const url = engine.url(query.trim());
          if (onOpenUrl) {
            onOpenUrl(url);
          } else {
            window.open(url, '_blank', 'noopener,noreferrer');
          }
          onClose();
        },
      });
    }

    return list.slice(0, 9);
  }, [
    query,
    installedApps,
    allThemes,
    notes,
    searchEngine,
    onLaunchBuiltIn,
    onLaunchWebApp,
    onSelectTheme,
    onAddWidget,
    onClose,
  ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!rendered) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      results[selectedIndex]?.action();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-start justify-center pt-[16vh] px-4"
      onMouseDown={onClose}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 bg-black/25 backdrop-blur-[2px] ${
          exiting ? 'animate-os-backdrop-out' : 'animate-os-backdrop-in'
        }`}
      />
      <div
        role="dialog"
        aria-label="Spotlight Search"
        onMouseDown={(e) => e.stopPropagation()}
        className={`os-glass-popover relative z-10 w-full max-w-[580px] overflow-hidden rounded-2xl text-[var(--os-text)] ${
          exiting ? 'animate-os-modal-out' : 'animate-os-modal-in'
        }`}
      >
        <div className="flex items-center gap-3 border-b border-[var(--os-divider)] px-4 py-3.5">
          <Search size={19} className="shrink-0 text-[var(--os-text-muted)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search apps, notes, themes, widgets, math, or the web…"
            className="w-full bg-transparent text-[16px] outline-none placeholder:text-[var(--os-text-muted)]"
          />
          <kbd className="rounded border border-[var(--os-divider)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--os-text-muted)]">
            ESC
          </kbd>
        </div>

        <div className="os-scroll max-h-[360px] overflow-y-auto p-2">
          {results.map((item, idx) => {
            const active = idx === selectedIndex;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={item.action}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                  active
                    ? 'bg-[var(--os-accent)] text-white'
                    : 'hover:bg-black/5 dark:hover:bg-white/6'
                }`}
              >
                {item.icon}
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-medium truncate">{item.label}</div>
                  <div
                    className={`text-[11.5px] truncate ${
                      active ? 'text-white/80' : 'text-[var(--os-text-muted)]'
                    }`}
                  >
                    {item.subtitle}
                  </div>
                </div>
                {active && <ArrowRight size={14} className="shrink-0 opacity-85" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
