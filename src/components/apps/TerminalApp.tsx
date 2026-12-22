import React, { useEffect, useRef, useState } from 'react';
import { ambientAudio } from '../../lib/audio';
import { isExtensionContext } from '../../lib/storage';
import { BUILT_IN_APPS } from '../../data/catalog';
import {
  BuiltInAppId,
  DesktopState,
  DesktopTheme,
  InstalledWebApp,
} from '../../types';

interface TerminalAppProps {
  state: DesktopState;
  activeTheme: DesktopTheme;
  allThemes: DesktopTheme[];
  onSelectTheme: (themeId: string) => void;
  onSetWindowStyle: (style: 'macos' | 'windows') => void;
  onLaunchBuiltIn: (appId: BuiltInAppId) => void;
  onLaunchWebApp: (app: InstalledWebApp) => void;
  onAddTask: (text: string) => void;
  onCreateNoteWithText: (title: string, content: string) => void;
}

interface Entry {
  id: number;
  kind: 'cmd' | 'out' | 'err' | 'neofetch';
  text: string;
  compact?: boolean;
}

const ASCII_CANOPY_LINES: { line: string; color: string }[] = [
  { line: '          .o8888888o.          ', color: 'text-emerald-400' },
  { line: '       .o8888888888888o.       ', color: 'text-emerald-400' },
  { line: '     .888888\'     \'888888.     ', color: 'text-teal-400' },
  { line: '    .8888\'   .o8o.   \'8888.    ', color: 'text-teal-300' },
  { line: '   .888\'   .8888888.   \'888.   ', color: 'text-sky-400' },
  { line: '   888\'   .888\' \'888.   \'888   ', color: 'text-sky-400' },
  { line: '   888    888     888    888   ', color: 'text-blue-400' },
  { line: '   888    888  o  888    888   ', color: 'text-indigo-400' },
  { line: '   `8\'    `8\'     `8\'    `8\'   ', color: 'text-indigo-400' },
];

const ASCII_COMPACT_LINES: { line: string; color: string }[] = [
  { line: '    .o8888o.    ', color: 'text-emerald-400' },
  { line: '  .88\'    \'88.  ', color: 'text-teal-400' },
  { line: ' .88  .oo.  88. ', color: 'text-sky-400' },
  { line: ' 88  8\'  \'8  88 ', color: 'text-blue-400' },
  { line: ' `\'  `\'oo\'`  \'` ', color: 'text-indigo-400' },
];

function detectBrowserPlatform(): { browser: string; platform: string } {
  const ua = navigator.userAgent || '';
  let browser = 'Browser';
  const edgeMatch = ua.match(/Edg\/(\d+)/);
  const chromeMatch = ua.match(/Chrome\/(\d+)/);
  const firefoxMatch = ua.match(/Firefox\/(\d+)/);
  const safariMatch = ua.match(/Version\/(\d+).*Safari/);
  if (edgeMatch) browser = `Edge ${edgeMatch[1]}`;
  else if (chromeMatch) browser = `Chrome ${chromeMatch[1]}`;
  else if (firefoxMatch) browser = `Firefox ${firefoxMatch[1]}`;
  else if (safariMatch) browser = `Safari ${safariMatch[1]}`;

  let platform = 'Web';
  if (/Mac OS X|Macintosh/i.test(ua)) platform = 'macOS';
  else if (/Windows/i.test(ua)) platform = 'Windows';
  else if (/CrOS/i.test(ua)) platform = 'ChromeOS';
  else if (/Linux/i.test(ua)) platform = 'Linux';
  else if (/Android/i.test(ua)) platform = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) platform = 'iOS';

  return { browser, platform };
}

function formatUptime(): string {
  const totalSec = Math.floor(performance.now() / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function getStorageSummary(): string {
  try {
    let bytes = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k) bytes += (k.length + (localStorage.getItem(k)?.length ?? 0)) * 2;
    }
    const kb = bytes / 1024;
    return kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${kb.toFixed(1)} KB`;
  } catch {
    return 'local';
  }
}

function getHeapSummary(): string | null {
  const mem = (performance as unknown as {
    memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
  }).memory;
  if (!mem) return null;
  const usedMb = Math.round(mem.usedJSHeapSize / (1024 * 1024));
  const limitMb = Math.round(mem.jsHeapSizeLimit / (1024 * 1024));
  return `${usedMb} MiB / ${limitMb} MiB`;
}

function safeCalc(input: string): number | null {
  const cleaned = input.replace(/\s+/g, '');
  if (!cleaned || !/^[0-9+\-*/().]+$/.test(cleaned)) return null;
  let pos = 0;
  const peek = () => cleaned[pos];
  const take = () => cleaned[pos++];
  const parseExpr = (): number => {
    let v = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = take();
      const r = parseTerm();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  };
  const parseTerm = (): number => {
    let v = parseFactor();
    while (peek() === '*' || peek() === '/') {
      const op = take();
      const r = parseFactor();
      v = op === '/' ? v / r : v * r;
    }
    return v;
  };
  const parseFactor = (): number => {
    if (peek() === '+') { take(); return parseFactor(); }
    if (peek() === '-') { take(); return -parseFactor(); }
    if (peek() === '(') {
      take();
      const v = parseExpr();
      if (take() !== ')') throw new Error('paren');
      return v;
    }
    const start = pos;
    while (/[0-9.]/.test(peek() ?? '')) take();
    const num = Number(cleaned.slice(start, pos));
    if (start === pos || Number.isNaN(num)) throw new Error('num');
    return num;
  };
  try {
    const res = parseExpr();
    if (pos !== cleaned.length || !Number.isFinite(res)) return null;
    return Math.round(res * 1e8) / 1e8;
  } catch {
    return null;
  }
}

const KNOWN_COMMANDS = [
  'help',
  'neofetch',
  'fastfetch',
  'themes',
  'theme',
  'style',
  'apps',
  'open',
  'tasks',
  'todo',
  'note',
  'sound',
  'calc',
  'date',
  'echo',
  'clear',
];

export function TerminalApp({
  state,
  activeTheme,
  allThemes,
  onSelectTheme,
  onSetWindowStyle,
  onLaunchBuiltIn,
  onLaunchWebApp,
  onAddTask,
  onCreateNoteWithText,
}: TerminalAppProps) {
  const idRef = useRef(1);
  const [entries, setEntries] = useState<Entry[]>([
    {
      id: 0,
      kind: 'out',
      text: 'Canopy Shell — type "help" to list commands or "neofetch" for desktop info.',
    },
  ]);
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [entries]);

  const push = (kind: Entry['kind'], text: string, compact?: boolean) => {
    idRef.current += 1;
    const id = idRef.current;
    setEntries((prev) => [...prev, { id, kind, text, compact }]);
  };

  const runCommand = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    push('cmd', trimmed);
    setHistory((prev) => [trimmed, ...prev.slice(0, 49)]);
    setHistIdx(null);

    const [cmdRaw, ...rest] = trimmed.split(/\s+/);
    const cmd = cmdRaw.toLowerCase();
    const arg = rest.join(' ').trim();

    switch (cmd) {
      case 'clear':
      case 'cls':
        setEntries([]);
        return;

      case 'help':
        push(
          'out',
          [
            'Commands:',
            '  help                Show this command list',
            '  neofetch            Display styled desktop & system summary',
            '  neofetch --compact  Display compact system summary',
            '  themes              List installed themes',
            '  theme <name>        Switch active theme live (e.g. theme nordic)',
            '  style <macos|win>   Switch window button style',
            '  apps                List system and installed web apps',
            '  open <app>          Launch an app by name',
            '  tasks               List current reminders',
            '  todo <text>         Add a new reminder to your desktop widget',
            '  note <text>         Create a new note in Notes',
            '  sound <play|pause>  Control ambient soundscapes',
            '  calc <expr>         Evaluate math (e.g. calc (12+8)*3)',
            '  date                Print current local date and time',
            '  echo <text>         Print text back',
            '  clear               Clear terminal output',
          ].join('\n')
        );
        return;

      case 'neofetch':
      case 'fastfetch': {
        const isCompact = arg.toLowerCase().includes('compact') || arg.toLowerCase() === '-c';
        push('neofetch', '', isCompact);
        return;
      }

      case 'themes':
        push(
          'out',
          allThemes
            .map((t) => `${t.id === activeTheme.id ? '* ' : '  '}${t.name} (${t.mode})`)
            .join('\n')
        );
        return;

      case 'theme': {
        if (!arg) {
          push('err', 'Usage: theme <name>  (run "themes" to see available themes)');
          return;
        }
        const match = allThemes.find(
          (t) =>
            t.id.toLowerCase().includes(arg.toLowerCase()) ||
            t.name.toLowerCase().includes(arg.toLowerCase())
        );
        if (!match) {
          push('err', `Theme not found: "${arg}"`);
          return;
        }
        onSelectTheme(match.id);
        push('out', `Applied theme "${match.name}".`);
        return;
      }

      case 'style': {
        const target = arg.toLowerCase();
        if (target === 'win' || target === 'windows') {
          onSetWindowStyle('windows');
          push('out', 'Switched window controls to Windows style.');
          return;
        }
        if (target === 'mac' || target === 'macos') {
          onSetWindowStyle('macos');
          push('out', 'Switched window controls to macOS style.');
          return;
        }
        push('err', 'Usage: style macos | windows');
        return;
      }

      case 'apps': {
        const sys = BUILT_IN_APPS.filter((a) => a.id !== 'browser').map((a) => `  ${a.name}`);
        const web = state.installedApps.map((a) => `  ${a.name} (${a.category})`);
        push('out', ['System:', ...sys, '', 'Web Apps:', ...(web.length ? web : ['  (none)'])].join('\n'));
        return;
      }

      case 'open': {
        if (!arg) {
          push('err', 'Usage: open <app name>');
          return;
        }
        const q = arg.toLowerCase();
        const sys = BUILT_IN_APPS.find(
          (a) => a.id !== 'browser' && (a.id.toLowerCase().includes(q) || a.name.toLowerCase().includes(q))
        );
        if (sys) {
          onLaunchBuiltIn(sys.id);
          push('out', `Opened ${sys.name}.`);
          return;
        }
        const web = state.installedApps.find((a) => a.name.toLowerCase().includes(q));
        if (web) {
          onLaunchWebApp(web);
          push('out', `Opened ${web.name}.`);
          return;
        }
        push('err', `No app found matching "${arg}".`);
        return;
      }

      case 'tasks':
        if (state.tasks.length === 0) {
          push('out', 'No reminders yet.');
          return;
        }
        push(
          'out',
          state.tasks.map((t) => `${t.done ? '[x]' : '[ ]'} ${t.text}`).join('\n')
        );
        return;

      case 'todo':
        if (!arg) {
          push('err', 'Usage: todo <reminder text>');
          return;
        }
        onAddTask(arg);
        push('out', `Added reminder: "${arg}"`);
        return;

      case 'note':
        if (!arg) {
          push('err', 'Usage: note <text>');
          return;
        }
        onCreateNoteWithText(arg.slice(0, 40), arg);
        push('out', `Saved new note: "${arg.slice(0, 40)}"`);
        return;

      case 'sound':
        if (arg.toLowerCase() === 'play' || arg.toLowerCase() === 'on') {
          await ambientAudio.setPlaying(true);
          push('out', 'Ambient sound playing.');
          return;
        }
        if (arg.toLowerCase() === 'pause' || arg.toLowerCase() === 'stop' || arg.toLowerCase() === 'off') {
          await ambientAudio.setPlaying(false);
          push('out', 'Ambient sound paused.');
          return;
        }
        push('out', `Ambient sound is ${ambientAudio.isPlaying() ? 'playing' : 'paused'}. Usage: sound play | pause`);
        return;

      case 'calc': {
        const res = safeCalc(arg);
        if (res === null) {
          push('err', 'Invalid expression. Example: calc (12 + 8) * 3');
          return;
        }
        push('out', String(res));
        return;
      }

      case 'date':
        push('out', new Date().toString());
        return;

      case 'echo':
        push('out', arg);
        return;

      default:
        push('err', `Unknown command: "${cmd}". Type "help" for available commands.`);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const val = input;
      setInput('');
      void runCommand(val);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length === 0) return;
      const next = histIdx === null ? 0 : Math.min(history.length - 1, histIdx + 1);
      setHistIdx(next);
      setInput(history[next]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (histIdx === null) return;
      const next = histIdx - 1;
      if (next < 0) {
        setHistIdx(null);
        setInput('');
      } else {
        setHistIdx(next);
        setInput(history[next]);
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const partial = input.trim().toLowerCase();
      if (!partial || partial.includes(' ')) return;
      const match = KNOWN_COMMANDS.find((c) => c.startsWith(partial));
      if (match) setInput(match + ' ');
    }
  };

  return (
    <div
      onClick={() => inputRef.current?.focus()}
      className="font-mono-num flex h-full flex-col bg-[#0d1117] p-4 text-[12.5px] leading-relaxed text-slate-200"
    >
      <div className="os-scroll flex-1 overflow-y-auto space-y-2 pr-1">
        {entries.map((entry) =>
          entry.kind === 'neofetch' ? (
            <NeofetchCard
              key={entry.id}
              state={state}
              activeTheme={activeTheme}
              compact={Boolean(entry.compact)}
            />
          ) : (
            <pre
              key={entry.id}
              className={`whitespace-pre-wrap break-words font-mono-num ${
                entry.kind === 'cmd'
                  ? 'text-sky-400'
                  : entry.kind === 'err'
                  ? 'text-rose-400'
                  : 'text-slate-200'
              }`}
            >
              {entry.kind === 'cmd' ? `canopy ~ % ${entry.text}` : entry.text}
            </pre>
          )
        )}
        <div ref={bottomRef} />
      </div>

      <div className="mt-2 flex items-center gap-2 border-t border-white/10 pt-2.5">
        <span className="shrink-0 text-emerald-400">canopy ~ %</span>
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          autoFocus
          spellCheck={false}
          aria-label="Terminal command input"
          className="w-full bg-transparent text-slate-100 outline-none caret-sky-400"
        />
      </div>
    </div>
  );
}

const ANSI_NORMAL = ['#334155', '#ef4444', '#10b981', '#f59e0b', '#3b82f6', '#a855f7', '#06b6d4', '#cbd5e1'];
const ANSI_BRIGHT = ['#64748b', '#f87171', '#34d399', '#fbbf24', '#60a5fa', '#c084fc', '#22d3ee', '#f8fafc'];

function NeofetchCard({
  state,
  activeTheme,
  compact,
}: {
  state: DesktopState;
  activeTheme: DesktopTheme;
  compact: boolean;
}) {
  const { browser, platform } = detectBrowserPlatform();
  const isExt = isExtensionContext();
  const effectiveAccent = state.settings.accentOverride || activeTheme.accentColor;
  const openTasks = state.tasks.filter((t) => !t.done).length;
  const sysApps = BUILT_IN_APPS.filter((a) => a.id !== 'browser').length;
  const dpr = window.devicePixelRatio ? `${window.devicePixelRatio.toFixed(window.devicePixelRatio % 1 === 0 ? 0 : 1)}x` : '1x';
  const heap = getHeapSummary();
  const cores = navigator.hardwareConcurrency;
  const userSlug = (state.settings.userName || 'desktop').toLowerCase().replace(/[^a-z0-9]/g, '') || 'desktop';
  const audioPlaying = ambientAudio.isPlaying();
  const masterPct = Math.round(ambientAudio.getMasterVolume() * 100);
  const widgetSummary =
    state.widgets.length > 0
      ? `${state.widgets.length} (${Array.from(new Set(state.widgets.map((w) => w.type))).slice(0, 4).join(', ')})`
      : '0';

  const rows: { key: string; value: string }[] = compact
    ? [
        { key: 'OS', value: `Canopy OS 1.0 (${isExt ? 'MV3 Ext' : 'Web'})` },
        { key: 'Host', value: `${browser} · ${platform}` },
        { key: 'Theme', value: `${activeTheme.name} [${activeTheme.mode}]` },
        { key: 'Shell', value: 'canopy-sh 1.0' },
        { key: 'Apps', value: `${sysApps} sys · ${state.installedApps.length} web` },
        { key: 'Uptime', value: formatUptime() },
      ]
    : [
        { key: 'OS', value: `Canopy Desktop OS 1.0 (${isExt ? 'Chrome Extension' : 'Web App'})` },
        { key: 'Host', value: `${browser} on ${platform}${cores ? ` (${cores} threads)` : ''}` },
        { key: 'Shell', value: 'canopy-sh 1.0' },
        { key: 'Resolution', value: `${window.innerWidth}×${window.innerHeight} @ ${dpr}` },
        { key: 'Theme', value: `${activeTheme.name} [${activeTheme.mode}]` },
        {
          key: 'DE / WM',
          value: `Canopy Glass (${activeTheme.glassBlur}px blur, ${activeTheme.windowRadius}px radius)`,
        },
        {
          key: 'Controls',
          value: `${state.settings.windowStyle === 'windows' ? 'Windows 11' : 'macOS'} · Dock ${
            state.settings.dockAutoHide ? 'auto-hide' : 'pinned'
          }`,
        },
        { key: 'Packages', value: `${sysApps} system, ${state.installedApps.length} web apps` },
        { key: 'Widgets', value: widgetSummary },
        {
          key: 'Workspace',
          value: `${state.notes.length} notes, ${openTasks}/${state.tasks.length} tasks, ${state.bookmarks.length} links`,
        },
        ...(state.settings.locationCity
          ? [
              {
                key: 'Location',
                value: `${state.settings.locationCity}${state.settings.autoLocation ? ' (auto)' : ''}`,
              },
            ]
          : []),
        { key: 'Audio', value: audioPlaying ? `Playing · ${masterPct}% vol` : 'Paused' },
        { key: 'Storage', value: `${getStorageSummary()} used (${isExt ? 'chrome.storage' : 'localStorage'})` },
        ...(heap ? [{ key: 'Memory', value: heap }] : []),
        { key: 'Uptime', value: formatUptime() },
      ];

  const art = compact ? ASCII_COMPACT_LINES : ASCII_CANOPY_LINES;

  return (
    <div className="my-1.5 flex flex-col gap-4 rounded-xl border border-white/8 bg-white/[0.025] p-3.5 sm:flex-row sm:items-start">
      {/* Shaded ASCII emblem */}
      <div className="shrink-0 select-none leading-[1.15] text-[11px] sm:text-[11.5px]">
        {art.map((row, idx) => (
          <div key={idx} className={`${row.color} whitespace-pre font-semibold`}>
            {row.line}
          </div>
        ))}
      </div>

      {/* Live system info */}
      <div className="min-w-0 flex-1 space-y-0.5 text-[11.5px] leading-[1.45]">
        <div className="font-semibold">
          <span className="text-emerald-400">{userSlug}</span>
          <span className="text-slate-400">@</span>
          <span style={{ color: effectiveAccent }}>canopy</span>
        </div>
        <div className="text-slate-600 select-none">{'─'.repeat(Math.min(34, userSlug.length + 14))}</div>

        {rows.map((row) => (
          <div key={row.key} className="flex gap-2">
            <span className="shrink-0 font-semibold text-sky-400">{row.key}:</span>
            <span className="min-w-0 break-words text-slate-200">{row.value}</span>
          </div>
        ))}

        {/* ANSI palette strip + active accent */}
        <div className="pt-2 space-y-1">
          <div className="flex items-center">
            {ANSI_NORMAL.map((c) => (
              <span key={c} className="h-3 w-5" style={{ backgroundColor: c }} />
            ))}
          </div>
          <div className="flex items-center">
            {ANSI_BRIGHT.map((c) => (
              <span key={c} className="h-3 w-5" style={{ backgroundColor: c }} />
            ))}
            <span
              className="ml-2 h-3 w-5 ring-1 ring-white/30"
              title={`Active accent: ${effectiveAccent}`}
              style={{ backgroundColor: effectiveAccent }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
