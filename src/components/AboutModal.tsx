import React, { useEffect } from 'react';
import { isExtensionContext } from '../lib/storage';
import { useAnimatedPresence } from '../lib/useAnimatedPresence';
import { DesktopState, DesktopTheme } from '../types';

interface AboutModalProps {
  open: boolean;
  onClose: () => void;
  state: DesktopState;
  activeTheme: DesktopTheme;
  onOpenSettings: () => void;
}

export function AboutModal({
  open,
  onClose,
  state,
  activeTheme,
  onOpenSettings,
}: AboutModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const { rendered, exiting } = useAnimatedPresence(open, 160);

  if (!rendered) return null;

  const openTasks = state.tasks.filter((t) => !t.done).length;
  const runningAsExt = isExtensionContext();
  const displaySize = `${window.innerWidth} × ${window.innerHeight}`;
  const isWindows = state.settings.windowStyle === 'windows';

  const rows: [string, string][] = [
    ['Theme', `${activeTheme.name} · ${activeTheme.mode === 'dark' ? 'Dark' : 'Light'}`],
    ['Installed Apps', `${state.installedApps.length} web apps`],
    ['Widgets', `${state.widgets.length} active`],
    ['Notes & Tasks', `${state.notes.length} notes · ${openTasks} open`],
    ['Display', displaySize],
    ['Storage', runningAsExt ? 'Chrome extension storage' : 'Local browser storage'],
  ];

  return (
    <div
      className="fixed inset-0 z-[1220] flex items-center justify-center p-4"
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
        aria-label="About Canopy"
        onMouseDown={(e) => e.stopPropagation()}
        className={`os-glass-popover relative z-10 w-full max-w-[360px] overflow-hidden rounded-2xl text-[var(--os-text)] ${
          exiting ? 'animate-os-modal-out' : 'animate-os-modal-in'
        }`}
      >
        {/* Adaptive title bar close control */}
        {isWindows ? (
          <div className="flex items-center justify-end">
            <button
              type="button"
              aria-label="Close About Canopy"
              onClick={onClose}
              className="flex h-9 w-11 items-center justify-center transition-colors hover:bg-[#e81123] hover:text-white"
            >
              <svg width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round">
                <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" />
              </svg>
            </button>
          </div>
        ) : (
          <div className="flex items-center px-4 pt-3.5">
            <button
              type="button"
              aria-label="Close About Canopy"
              onClick={onClose}
              className="flex h-3 w-3 items-center justify-center rounded-full bg-[#ff5f57] hover:brightness-95"
              style={{ boxShadow: 'inset 0 0 0 0.5px rgba(0,0,0,0.18)' }}
            />
          </div>
        )}

        {/* Hero emblem & title */}
        <div className="flex flex-col items-center px-6 pt-3 pb-5 text-center">
          <div
            className="mb-3.5 flex h-[76px] w-[76px] items-center justify-center rounded-[20px]"
            style={{
              background: 'linear-gradient(155deg, #1e293b 0%, #0f172a 100%)',
              boxShadow:
                'inset 0 1px 0 rgba(255,255,255,0.22), 0 14px 28px -8px rgba(0,0,0,0.45)',
            }}
          >
            <svg width="46" height="46" viewBox="0 0 128 128" fill="none" aria-hidden="true">
              <path
                d="M28 84C28 60.804 44.118 42 64 42C83.882 42 100 60.804 100 84"
                stroke="url(#canopy_about_grad)"
                strokeWidth="12"
                strokeLinecap="round"
              />
              <path
                d="M44 84C44 70.745 52.954 60 64 60C75.046 60 84 70.745 84 84"
                stroke="#F8FAFC"
                strokeOpacity="0.9"
                strokeWidth="10"
                strokeLinecap="round"
              />
              <circle cx="64" cy="84" r="7.5" fill="#38BDF8" />
              <defs>
                <linearGradient
                  id="canopy_about_grad"
                  x1="28"
                  y1="42"
                  x2="100"
                  y2="84"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop stopColor="#60A5FA" />
                  <stop offset="1" stopColor="#A78BFA" />
                </linearGradient>
              </defs>
            </svg>
          </div>

          <h2 className="font-display text-[22px] font-semibold tracking-tight leading-tight">
            Canopy
          </h2>
          <p className="mt-0.5 text-[12px] text-[var(--os-text-muted)]">
            Version 1.0 · New Tab Desktop
          </p>
        </div>

        {/* Spec rows */}
        <div className="space-y-1.5 border-y border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-6 py-4 text-[12.5px]">
          {rows.map(([label, value]) => (
            <div key={label} className="grid grid-cols-[110px_1fr] gap-3">
              <span className="text-right font-medium text-[var(--os-text-muted)]">
                {label}
              </span>
              <span className="font-mono-num truncate text-[var(--os-text)]">
                {value}
              </span>
            </div>
          ))}
        </div>

        {/* Shortcuts */}
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-6 pt-3.5 text-[11px] text-[var(--os-text-muted)]">
          <span>
            <kbd className="font-mono-num font-semibold text-[var(--os-text)]">
              {isWindows ? 'Ctrl+K' : '⌘K'}
            </kbd>{' '}
            Spotlight
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <kbd className="font-mono-num font-semibold text-[var(--os-text)]">
              {isWindows ? 'Alt+M' : 'F3'}
            </kbd>{' '}
            Mission Control
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <kbd className="font-mono-num font-semibold text-[var(--os-text)]">
              {isWindows ? 'Ctrl+,' : '⌘,'}
            </kbd>{' '}
            Settings
          </span>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-center gap-2.5 px-6 pt-4 pb-5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSettings();
            }}
            className="rounded-lg border border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-4 py-1.5 text-[12.5px] font-medium hover:bg-black/5 dark:hover:bg-white/10"
          >
            Settings…
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-1.5 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--os-accent)' }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
