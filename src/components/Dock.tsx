import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BUILT_IN_APPS } from '../data/catalog';
import { BuiltInAppId, DesktopWindow, InstalledWebApp } from '../types';
import { BuiltInAppIcon, WebAppIcon } from './AppIcon';

interface DockProps {
  installedApps: InstalledWebApp[];
  windows: DesktopWindow[];
  magnification: boolean;
  autoHide: boolean;
  builtInOrder?: string[];
  webAppOrder?: string[];
  onReorderBuiltIns?: (nextIds: string[]) => void;
  onReorderWebApps?: (nextIds: string[]) => void;
  onLaunchBuiltIn: (appId: BuiltInAppId) => void;
  onLaunchWebApp: (app: InstalledWebApp, forceTab?: boolean) => void;
  onOpenNewSafariWindow?: () => void;
  onOpenNewWebAppWindow?: (app: InstalledWebApp) => void;
  onOpenInSafari?: (url: string) => void;
  onUpdateWebApp: (id: string, patch: Partial<InstalledWebApp>) => void;
  onUninstallWebApp: (id: string) => void;
  onOpenWidgetGallery: () => void;
}

type DockContext =
  | { kind: 'webapp'; app: InstalledWebApp; x: number; y: number }
  | { kind: 'safari'; x: number; y: number };

function sortByOrder<T extends { id: string }>(items: T[], order?: string[]): T[] {
  if (!order || order.length === 0) return items;
  const idxMap = new Map(order.map((id, i) => [id, i]));
  return [...items].sort((a, b) => {
    const ai = idxMap.get(a.id);
    const bi = idxMap.get(b.id);
    if (ai !== undefined && bi !== undefined) return ai - bi;
    if (ai !== undefined) return -1;
    if (bi !== undefined) return 1;
    return 0;
  });
}

export function Dock({
  installedApps,
  windows,
  magnification,
  autoHide,
  builtInOrder,
  webAppOrder,
  onReorderBuiltIns,
  onReorderWebApps,
  onLaunchBuiltIn,
  onLaunchWebApp,
  onOpenNewSafariWindow,
  onOpenNewWebAppWindow,
  onOpenInSafari,
  onUpdateWebApp,
  onUninstallWebApp,
  onOpenWidgetGallery,
}: DockProps) {
  const [pointerX, setPointerX] = useState<number | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<DockContext | null>(null);
  const [bouncingId, setBouncingId] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(!autoHide);
  const [dragState, setDragState] = useState<{
    group: 'builtin' | 'webapp';
    id: string;
    clientX: number;
    clientY: number;
  } | null>(null);

  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const navRef = useRef<HTMLElement | null>(null);
  const cleanupDragRef = useRef<(() => void) | null>(null);
  const suppressClickRef = useRef(false);

  const dockBuiltIns = useMemo(
    () => sortByOrder(BUILT_IN_APPS.filter((a) => a.showInDock), builtInOrder),
    [builtInOrder]
  );
  const pinnedWebApps = useMemo(
    () => sortByOrder(installedApps.filter((a) => a.pinnedToDock), webAppOrder),
    [installedApps, webAppOrder]
  );

  const builtInsRef = useRef(dockBuiltIns);
  builtInsRef.current = dockBuiltIns;
  const webAppsRef = useRef(pinnedWebApps);
  webAppsRef.current = pinnedWebApps;
  const onReorderBuiltInsRef = useRef(onReorderBuiltIns);
  onReorderBuiltInsRef.current = onReorderBuiltIns;
  const onReorderWebAppsRef = useRef(onReorderWebApps);
  onReorderWebAppsRef.current = onReorderWebApps;

  useEffect(() => {
    setRevealed(!autoHide);
  }, [autoHide]);

  useEffect(() => {
    return () => {
      cleanupDragRef.current?.();
    };
  }, []);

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

  const startDockDrag = (
    e: React.PointerEvent<HTMLButtonElement>,
    group: 'builtin' | 'webapp',
    id: string
  ) => {
    if (e.button !== 0) return;
    if (group === 'builtin' && !onReorderBuiltInsRef.current) return;
    if (group === 'webapp' && !onReorderWebAppsRef.current) return;

    cleanupDragRef.current?.();
    const startX = e.clientX;
    const startY = e.clientY;
    let active = false;
    let lastSwapAt = 0;
    const prevSelect = document.body.style.userSelect;

    const onMove = (ev: PointerEvent) => {
      if (!active) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 6) return;
        active = true;
        suppressClickRef.current = true;
        setHoveredId(null);
        setContextMenu(null);
        document.body.style.userSelect = 'none';
      }

      const now = Date.now();
      const nav = navRef.current;
      if (nav && now - lastSwapAt > 110) {
        const els = nav.querySelectorAll<HTMLElement>(`[data-dock-group="${group}"]`);
        let targetId: string | null = null;
        for (const el of els) {
          const r = el.getBoundingClientRect();
          if (ev.clientX >= r.left && ev.clientX <= r.right) {
            targetId = el.getAttribute('data-dock-id');
            break;
          }
        }
        if (targetId && targetId !== id) {
          if (group === 'builtin' && onReorderBuiltInsRef.current) {
            const list = builtInsRef.current;
            const fromIdx = list.findIndex((a) => a.id === id);
            const toIdx = list.findIndex((a) => a.id === targetId);
            if (fromIdx !== -1 && toIdx !== -1) {
              const next = [...list];
              const [moved] = next.splice(fromIdx, 1);
              next.splice(toIdx, 0, moved);
              builtInsRef.current = next;
              lastSwapAt = now;
              onReorderBuiltInsRef.current(next.map((a) => a.id));
            }
          } else if (group === 'webapp' && onReorderWebAppsRef.current) {
            const list = webAppsRef.current;
            const fromIdx = list.findIndex((a) => a.id === id);
            const toIdx = list.findIndex((a) => a.id === targetId);
            if (fromIdx !== -1 && toIdx !== -1) {
              const next = [...list];
              const [moved] = next.splice(fromIdx, 1);
              next.splice(toIdx, 0, moved);
              webAppsRef.current = next;
              lastSwapAt = now;
              onReorderWebAppsRef.current(next.map((a) => a.id));
            }
          }
        }
      }

      setDragState({ group, id, clientX: ev.clientX, clientY: ev.clientY });
    };

    const cleanup = () => {
      cleanupDragRef.current = null;
      document.body.style.userSelect = prevSelect;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      if (active) {
        setDragState(null);
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
      }
    };

    cleanupDragRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
  };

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
        className={`fixed right-0 bottom-3 left-0 z-[950] flex justify-center pointer-events-none ${
          autoHide
            ? `transition-transform duration-200 ease-out ${
                !revealed && !contextMenu ? 'translate-y-24' : 'translate-y-0'
              }`
            : ''
        }`}
        onMouseLeave={() => {
          setPointerX(null);
          setHoveredId(null);
          if (autoHide) setRevealed(false);
        }}
      >
        <nav
          ref={navRef}
          aria-label="Dock"
          onMouseMove={(e) => {
            if (!dragState) setPointerX(e.clientX);
          }}
          className="os-glass-dock pointer-events-auto flex max-w-[calc(100vw-24px)] items-end gap-2 rounded-2xl px-2.5 pt-2 pb-1.5"
        >
          {/* Built-in apps */}
          {dockBuiltIns.map((app) => {
            const scale = dragState ? 1 : getScale(app.id);
            const active = isRunning(app.id);
            const isDraggingThis = dragState?.group === 'builtin' && dragState.id === app.id;
            return (
              <div key={app.id} className="relative flex flex-col items-center">
                {hoveredId === app.id && !dragState && (
                  <div
                    className={`os-glass-popover pointer-events-none absolute z-20 rounded-md px-2.5 py-1 text-[11.5px] font-medium text-[var(--os-text)] whitespace-nowrap shadow-lg ${
                      magnification ? 'bottom-[calc(100%+28px)]' : 'bottom-[calc(100%+8px)]'
                    }`}
                  >
                    {app.name}
                  </div>
                )}
                <button
                  ref={(el) => {
                    itemRefs.current[app.id] = el;
                  }}
                  type="button"
                  data-dock-group="builtin"
                  data-dock-id={app.id}
                  draggable={false}
                  onDragStart={(e) => e.preventDefault()}
                  onPointerDown={(e) => startDockDrag(e, 'builtin', app.id)}
                  aria-label={`Open ${app.name}`}
                  onMouseEnter={() => {
                    if (!dragState) setHoveredId(app.id);
                  }}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => {
                    if (suppressClickRef.current) return;
                    triggerBounce(app.id);
                    onLaunchBuiltIn(app.id);
                  }}
                  onContextMenu={
                    app.id === 'browser'
                      ? (e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setContextMenu({
                            kind: 'safari',
                            x: Math.min(e.clientX, window.innerWidth - 200),
                            y: Math.max(e.clientY - 110, 40),
                          });
                        }
                      : undefined
                  }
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
                  } ${isDraggingThis ? 'opacity-25 scale-90' : ''}`}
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
            const scale = dragState ? 1 : getScale(dockKey);
            const active = isRunning(dockKey);
            const isDraggingThis = dragState?.group === 'webapp' && dragState.id === app.id;
            return (
              <div key={dockKey} className="relative flex flex-col items-center">
                {hoveredId === dockKey && !dragState && (
                  <div
                    className={`os-glass-popover pointer-events-none absolute z-20 rounded-md px-2.5 py-1 text-[11.5px] font-medium text-[var(--os-text)] whitespace-nowrap shadow-lg ${
                      magnification ? 'bottom-[calc(100%+28px)]' : 'bottom-[calc(100%+8px)]'
                    }`}
                  >
                    {app.name}
                  </div>
                )}
                <button
                  ref={(el) => {
                    itemRefs.current[dockKey] = el;
                  }}
                  type="button"
                  data-dock-group="webapp"
                  data-dock-id={app.id}
                  draggable={false}
                  onDragStart={(e) => e.preventDefault()}
                  onPointerDown={(e) => startDockDrag(e, 'webapp', app.id)}
                  aria-label={`Open ${app.name}`}
                  onMouseEnter={() => {
                    if (!dragState) setHoveredId(dockKey);
                  }}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => {
                    if (suppressClickRef.current) return;
                    triggerBounce(dockKey);
                    onLaunchWebApp(app);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setContextMenu({
                      kind: 'webapp',
                      app,
                      x: Math.min(e.clientX, window.innerWidth - 210),
                      y: Math.max(e.clientY - 230, 40),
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
                  } ${isDraggingThis ? 'opacity-25 scale-90' : ''}`}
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
              <div
                className={`os-glass-popover pointer-events-none absolute z-20 rounded-md px-2.5 py-1 text-[11.5px] font-medium text-[var(--os-text)] whitespace-nowrap shadow-lg ${
                  magnification ? 'bottom-[calc(100%+28px)]' : 'bottom-[calc(100%+8px)]'
                }`}
              >
                Widgets
              </div>
            )}
            <button
              ref={(el) => {
                itemRefs.current['widgets-btn'] = el;
              }}
              type="button"
              draggable={false}
              onDragStart={(e) => e.preventDefault()}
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

      {/* Context menu for Dock icons */}
      {contextMenu && contextMenu.kind === 'safari' && (
        <div
          className="os-glass-popover animate-os-popover fixed z-[1100] w-48 rounded-lg p-1.5 text-[12.5px] text-[var(--os-text)]"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="px-2.5 py-1 text-[11px] font-semibold text-[var(--os-text-muted)] truncate">
            Safari
          </div>
          <div className="my-1 h-px bg-[var(--os-divider)]" />
          <button
            type="button"
            onClick={() => {
              onLaunchBuiltIn('browser');
              setContextMenu(null);
            }}
            className="w-full rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--os-accent)] hover:text-white"
          >
            Open
          </button>
          {onOpenNewSafariWindow && (
            <button
              type="button"
              onClick={() => {
                onOpenNewSafariWindow();
                setContextMenu(null);
              }}
              className="w-full rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--os-accent)] hover:text-white"
            >
              New Window
            </button>
          )}
        </div>
      )}

      {contextMenu && contextMenu.kind === 'webapp' && (
        <div
          className="os-glass-popover animate-os-popover fixed z-[1100] w-52 rounded-lg p-1.5 text-[12.5px] text-[var(--os-text)]"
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
          {onOpenNewWebAppWindow && (
            <button
              type="button"
              onClick={() => {
                onOpenNewWebAppWindow(contextMenu.app);
                setContextMenu(null);
              }}
              className="w-full rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--os-accent)] hover:text-white"
            >
              Open in New Window
            </button>
          )}
          {onOpenInSafari && (
            <button
              type="button"
              onClick={() => {
                onOpenInSafari(contextMenu.app.url);
                setContextMenu(null);
              }}
              className="w-full rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--os-accent)] hover:text-white"
            >
              Open in Safari
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onLaunchWebApp(contextMenu.app, true);
              setContextMenu(null);
            }}
            className="w-full rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--os-accent)] hover:text-white"
          >
            Open in Chrome Tab
          </button>
          <div className="my-1 h-px bg-[var(--os-divider)]" />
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

      {/* Floating preview while dragging a Dock icon */} 
      {dragState &&
        createPortal(
          <div
            className="pointer-events-none fixed z-[1300] drop-shadow-2xl"
            style={{
              left: dragState.clientX,
              top: dragState.clientY,
              transform: 'translate(-50%, -50%) scale(1.1)',
            }}
          >
            {dragState.group === 'builtin' ? (
              <BuiltInAppIcon appId={dragState.id as BuiltInAppId} size={48} />
            ) : (
              (() => {
                const app = pinnedWebApps.find((a) => a.id === dragState.id);
                return app ? <WebAppIcon app={app} size={48} /> : null;
              })()
            )}
          </div>,
          document.body
        )}
    </>
  );
}
