import React, { useEffect, useRef, useState } from 'react';
import { BUILT_IN_APPS } from '../data/catalog';
import { BuiltInAppId, DesktopWindow, InstalledWebApp } from '../types';
import { BuiltInAppIcon, WebAppIcon } from './AppIcon';

interface DockProps {
  installedApps: InstalledWebApp[];
  windows: DesktopWindow[];
  magnification: boolean;
  autoHide: boolean;
  onLaunchBuiltIn: (appId: BuiltInAppId) => void;
  onLaunchWebApp: (app: InstalledWebApp, forceTab?: boolean) => void;
  onUpdateWebApp: (id: string, patch: Partial<InstalledWebApp>) => void;
  onUninstallWebApp: (id: string) => void;
  onOpenWidgetGallery: () => void;
}

interface DockContext {
  app: InstalledWebApp;
  x: number;
  y: number;
}

export function Dock({
  installedApps,
  windows,
  magnification,
  autoHide,
  onLaunchBuiltIn,
  onLaunchWebApp,
  onUpdateWebApp,
  onUninstallWebApp,
  onOpenWidgetGallery,
}: DockProps) {
  const [pointerX, setPointerX] = useState<number | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<DockContext | null>(null);
  const [bouncingId, setBouncingId] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(!autoHide);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    setRevealed(!autoHide);
  }, [autoHide]);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', close);
    };
  }, [contextMenu]);

  const dockBuiltIns = BUILT_IN_APPS.filter((a) => a.showInDock);
  const pinnedWebApps = installedApps.filter((a) => a.pinnedToDock);

  const getScale = (id: string): number => {
    if (!magnification || pointerX === null) return 1;
    const el = itemRefs.current[id];
    if (!el) return 1;
    const rect = el.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const dist = Math.abs(pointerX - centerX);
    if (dist > 130) return 1;
    const t = 1 - dist / 130;
    return 1 + Math.pow(t, 1.6) * 0.34;
  };

  const triggerBounce = (id: string) => {
    setBouncingId(id);
    window.setTimeout(() => {
      setBouncingId((curr) => (curr === id ? null : curr));
    }, 450);
  };

  const isRunning = (id: string) =>
    windows.some((w) => w.appId === id);

  return (
    <>
      {autoHide && (
        <div
          className="fixed right-0 bottom-0 left-0 z-[940] h-3"
          onMouseEnter={() => setRevealed(true)}
        />
      )}

      <div
        className={`fixed right-0 bottom-3 left-0 z-[950] flex justify-center pointer-events-none transition-transform duration-200 ease-out ${
          autoHide && !revealed && !contextMenu ? 'translate-y-24' : 'translate-y-0'
        }`}
        onMouseLeave={() => {
          setPointerX(null);
          setHoveredId(null);
          if (autoHide) setRevealed(false);
        }}
      >
        <nav
          aria-label="Dock"
          onMouseMove={(e) => setPointerX(e.clientX)}
          className="os-glass-dock pointer-events-auto flex max-w-[calc(100vw-24px)] items-end gap-2 rounded-2xl px-2.5 pt-2 pb-1.5"
        >
          {/* Built-in apps */}
          {dockBuiltIns.map((app) => {
            const scale = getScale(app.id);
            const active = isRunning(app.id);
            return (
              <div key={app.id} className="relative flex flex-col items-center">
                {hoveredId === app.id && (
                  <div className="os-glass-popover pointer-events-none absolute -top-9 rounded-md px-2.5 py-1 text-[11.5px] font-medium text-[var(--os-text)] whitespace-nowrap shadow-lg">
                    {app.name}
                  </div>
                )}
                <button
                  ref={(el) => {
                    itemRefs.current[app.id] = el;
                  }}
                  type="button"
                  aria-label={`Open ${app.name}`}
                  onMouseEnter={() => setHoveredId(app.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => {
                    triggerBounce(app.id);
                    onLaunchBuiltIn(app.id);
                  }}
                  style={{
                    transform: `translateY(${(1 - scale) * 14}px) scale(${scale})`,
                    transformOrigin: 'bottom center',
                    transition:
                      pointerX === null
                        ? 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)'
                        : 'transform 70ms ease-out',
                  }}
                  className={`relative flex items-center justify-center rounded-xl focus-visible:ring-2 focus-visible:ring-[var(--os-accent)] ${
                    bouncingId === app.id ? 'animate-os-bounce' : ''
                  }`}
                >
                  <BuiltInAppIcon appId={app.id} size={46} />
                </button>
                <span
                  className={`mt-1 h-1 w-1 rounded-full transition-opacity ${
                    active
                      ? 'bg-[var(--os-text)] opacity-80'
                      : 'opacity-0'
                  }`}
                />
              </div>
            );
          })}

          {/* Separator + installed web apps */}
          {pinnedWebApps.length > 0 && (
            <div className="mx-0.5 mb-2 h-10 w-px shrink-0 bg-[var(--os-text)] opacity-15" />
          )}

          {pinnedWebApps.map((app) => {
            const dockKey = `webapp:${app.id}`;
            const scale = getScale(dockKey);
            const active = isRunning(dockKey);
            return (
              <div key={dockKey} className="relative flex flex-col items-center">
                {hoveredId === dockKey && (
                  <div className="os-glass-popover pointer-events-none absolute -top-9 rounded-md px-2.5 py-1 text-[11.5px] font-medium text-[var(--os-text)] whitespace-nowrap shadow-lg">
                    {app.name}
                  </div>
                )}
                <button
                  ref={(el) => {
                    itemRefs.current[dockKey] = el;
                  }}
                  type="button"
                  aria-label={`Open ${app.name}`}
                  onMouseEnter={() => setHoveredId(dockKey)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => {
                    triggerBounce(dockKey);
                    onLaunchWebApp(app);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setContextMenu({
                      app,
                      x: Math.min(e.clientX, window.innerWidth - 200),
                      y: Math.max(e.clientY - 170, 40),
                    });
                  }}
                  style={{
                    transform: `translateY(${(1 - scale) * 14}px) scale(${scale})`,
                    transformOrigin: 'bottom center',
                    transition:
                      pointerX === null
                        ? 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)'
                        : 'transform 70ms ease-out',
                  }}
                  className={`relative flex items-center justify-center rounded-xl ${
                    bouncingId === dockKey ? 'animate-os-bounce' : ''
                  }`}
                >
                  <WebAppIcon app={app} size={46} />
                </button>
                <span
                  className={`mt-1 h-1 w-1 rounded-full transition-opacity ${
                    active ? 'bg-[var(--os-text)] opacity-80' : 'opacity-0'
                  }`}
                />
              </div>
            );
          })}

          {/* Separator + Add Widget quick button */}
          <div className="mx-0.5 mb-2 h-10 w-px shrink-0 bg-[var(--os-text)] opacity-15" />
          <div className="relative flex flex-col items-center">
            {hoveredId === 'widgets-btn' && (
              <div className="os-glass-popover pointer-events-none absolute -top-9 rounded-md px-2.5 py-1 text-[11.5px] font-medium text-[var(--os-text)] whitespace-nowrap shadow-lg">
                Widgets
              </div>
            )}
            <button
              ref={(el) => {
                itemRefs.current['widgets-btn'] = el;
              }}
              type="button"
              aria-label="Open Widget Gallery"
              onMouseEnter={() => setHoveredId('widgets-btn')}
              onMouseLeave={() => setHoveredId(null)}
              onClick={onOpenWidgetGallery}
              style={{
                transform: `translateY(${(1 - getScale('widgets-btn')) * 14}px) scale(${getScale('widgets-btn')})`,
                transformOrigin: 'bottom center',
                transition:
                  pointerX === null
                    ? 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)'
                    : 'transform 70ms ease-out',
              }}
              className="flex h-[46px] w-[46px] items-center justify-center rounded-[11px] border border-[var(--os-glass-border)] bg-[var(--os-glass-surface)] text-[var(--os-text)] transition-colors hover:bg-black/10 dark:hover:bg-white/15"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" />
                <path d="M17.5 14v7M14 17.5h7" />
              </svg>
            </button>
            <span className="mt-1 h-1 w-1 rounded-full opacity-0" />
          </div>
        </nav>
      </div>

      {/* Context menu for installed web app */}
      {contextMenu && (
        <div
          className="os-glass-popover animate-os-popover fixed z-[1100] w-48 rounded-lg p-1.5 text-[12.5px] text-[var(--os-text)]"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="px-2.5 py-1 text-[11px] font-semibold text-[var(--os-text-muted)] truncate">
            {contextMenu.app.name}
          </div>
          <div className="my-1 h-px bg-[var(--os-divider)]" />
          <button
            type="button"
            onClick={() => {
              onLaunchWebApp(contextMenu.app, false);
              setContextMenu(null);
            }}
            className="w-full rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--os-accent)] hover:text-white"
          >
            Open
          </button>
          <button
            type="button"
            onClick={() => {
              onLaunchWebApp(contextMenu.app, true);
              setContextMenu(null);
            }}
            className="w-full rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--os-accent)] hover:text-white"
          >
            Open in New Tab
          </button>
          <button
            type="button"
            onClick={() => {
              onUpdateWebApp(contextMenu.app.id, {
                showOnDesktop: !contextMenu.app.showOnDesktop,
              });
              setContextMenu(null);
            }}
            className="w-full rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--os-accent)] hover:text-white"
          >
            {contextMenu.app.showOnDesktop ? 'Hide from Desktop' : 'Add to Desktop'}
          </button>
          <button
            type="button"
            onClick={() => {
              onUpdateWebApp(contextMenu.app.id, { pinnedToDock: false });
              setContextMenu(null);
            }}
            className="w-full rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--os-accent)] hover:text-white"
          >
            Remove from Dock
          </button>
          <div className="my-1 h-px bg-[var(--os-divider)]" />
          <button
            type="button"
            onClick={() => {
              onUninstallWebApp(contextMenu.app.id);
              setContextMenu(null);
            }}
            className="w-full rounded-md px-2.5 py-1.5 text-left text-rose-500 hover:bg-rose-500 hover:text-white"
          >
            Uninstall App
          </button>
        </div>
      )}
    </>
  );
}
