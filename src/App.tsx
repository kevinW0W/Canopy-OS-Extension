import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BUILT_IN_APPS,
  BUILT_IN_THEMES,
  INITIAL_STATE,
  WIDGET_CATALOG,
} from './data/catalog';
import {
  ICON_DIMS,
  LayoutBounds,
  LayoutRect,
  MovableItem,
  WIDGET_SIZE_DIMS,
  findNearestFreePosition,
  getWidgetRect,
  reflowItemsPreferRight,
  snapPositionToSiblings,
} from './lib/layout';
import { detectCurrentLocation } from './lib/location';
import { prefersReducedMotion } from './lib/useAnimatedPresence';
import {
  clearDesktopState,
  hydrateFromChromeStorage,
  loadDesktopStateSync,
  safeUrl,
  saveDesktopState,
} from './lib/storage';
import {
  BrowserTabSeed,
  BuiltInAppId,
  DesktopSettings,
  DesktopState,
  DesktopTheme,
  DesktopWindow,
  InstalledWebApp,
  WidgetType,
} from './types';
import { AboutModal } from './components/AboutModal';
import { BuiltInAppIcon, WebAppIcon } from './components/AppIcon';
import { DesktopWidgetCard } from './components/DesktopWidgetCard';
import { Dock } from './components/Dock';
import { MenuBar } from './components/MenuBar';
import { MissionControl } from './components/MissionControl';
import { Spotlight } from './components/Spotlight';
import { WidgetGallery } from './components/WidgetGallery';
import { WindowFrame } from './components/WindowFrame';
import { AppStoreApp } from './components/apps/AppStoreApp';
import { CalculatorApp } from './components/apps/CalculatorApp';
import { FinderApp } from './components/apps/FinderApp';
import { NotesApp } from './components/apps/NotesApp';
import { SettingsApp } from './components/apps/SettingsApp';
import { TerminalApp } from './components/apps/TerminalApp';
import { ThemeStoreApp } from './components/apps/ThemeStoreApp';
import { WebViewerApp } from './components/apps/WebViewerApp';

interface ContextMenuState {
  x: number;
  y: number;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(59, 130, 246, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export default function App() {
  const [state, setState] = useState<DesktopState>(() => loadDesktopStateSync());
  const [windows, setWindows] = useState<DesktopWindow[]>([]);
  const [missionControlOpen, setMissionControlOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [widgetGalleryOpen, setWidgetGalleryOpen] = useState(false);
  const [isEditingWidgets, setIsEditingWidgets] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [iconContextMenu, setIconContextMenu] = useState<
    | { kind: 'safari'; x: number; y: number }
    | { kind: 'builtin'; appId: BuiltInAppId; label: string; x: number; y: number }
    | { kind: 'webapp'; app: InstalledWebApp; x: number; y: number }
    | null
  >(null);
  const [pendingTabMerges, setPendingTabMerges] = useState<
    Record<string, BrowserTabSeed[]>
  >({});
  const [wallpaperFailed, setWallpaperFailed] = useState(false);
  const [dragPreviewMoves, setDragPreviewMoves] = useState<
    Record<string, { x: number; y: number }>
  >({});
  const [viewport, setViewport] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));
  const zCounter = useRef(10);

  useEffect(() => {
    const onResize = () =>
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Hydrate from chrome.storage.local when running as an actual extension
  useEffect(() => {
    hydrateFromChromeStorage((hydrated) => {
      setState(hydrated);
    });
  }, []);

  // Persist changes
  useEffect(() => {
    saveDesktopState(state);
  }, [state]);

  const allThemes = useMemo(
    () => [...BUILT_IN_THEMES, ...state.customThemes],
    [state.customThemes]
  );

  const activeTheme = useMemo<DesktopTheme>(
    () =>
      allThemes.find((t) => t.id === state.activeThemeId) ?? BUILT_IN_THEMES[0],
    [allThemes, state.activeThemeId]
  );

  useEffect(() => {
    setWallpaperFailed(false);
  }, [activeTheme.wallpaper]);

  // Apply theme polarity & CSS custom properties to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (activeTheme.mode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const accent = state.settings.accentOverride || activeTheme.accentColor;
    root.style.setProperty('--os-accent', accent);
    root.style.setProperty(
      '--os-accent-soft',
      hexToRgba(accent, activeTheme.mode === 'dark' ? 0.22 : 0.14)
    );
    root.style.setProperty('--os-glass-blur', `${activeTheme.glassBlur}px`);
    root.style.setProperty('--os-window-radius', `${activeTheme.windowRadius}px`);
    if (state.settings.reduceMotion) {
      root.classList.add('os-reduce-motion');
    } else {
      root.classList.remove('os-reduce-motion');
    }
  }, [activeTheme, state.settings.accentOverride, state.settings.reduceMotion]);

  // Keyboard shortcuts (Cmd/Ctrl+K for Spotlight, Cmd/Ctrl+, for Settings, F3 / Alt+M for Mission Control)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setMissionControlOpen(false);
        setSpotlightOpen((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault();
        setMissionControlOpen(false);
        launchBuiltIn('settings', { settingsTab: 'appearance' });
      } else if (e.key === 'F3' || (e.altKey && e.key.toLowerCase() === 'm')) {
        e.preventDefault();
        setSpotlightOpen(false);
        setMissionControlOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Dismiss desktop & icon context menus
  useEffect(() => {
    if (!contextMenu && !iconContextMenu) return;
    const close = () => {
      setContextMenu(null);
      setIconContextMenu(null);
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', close);
    };
  }, [contextMenu, iconContextMenu]);

  const nextZ = () => {
    zCounter.current += 1;
    return zCounter.current;
  };

  const launchBuiltIn = useCallback(
    (
      appId: BuiltInAppId,
      payload?: DesktopWindow['payload']
    ) => {
      const meta = BUILT_IN_APPS.find((a) => a.id === appId);
      if (!meta) return;

      setWindows((prev) => {
        const existing = prev.find((w) => w.appId === appId);
        if (existing) {
          const wasMinimized = existing.isMinimized || existing.animState === 'minimizing';
          if (wasMinimized && !prefersReducedMotion()) {
            window.setTimeout(() => {
              setWindows((curr) =>
                curr.map((cw) =>
                  cw.id === existing.id && cw.animState === 'restoring'
                    ? { ...cw, animState: undefined }
                    : cw
                )
              );
            }, 280);
          }
          return prev.map((w) =>
            w.id === existing.id
              ? {
                  ...w,
                  isMinimized: false,
                  animState: wasMinimized ? 'restoring' : undefined,
                  zIndex: nextZ(),
                  payload: payload ?? w.payload,
                }
              : w
          );
        }
        const offset = (prev.length % 6) * 28;
        const w = Math.min(meta.defaultSize.width, window.innerWidth - 36);
        const h = Math.min(meta.defaultSize.height, window.innerHeight - 130);
        const x = Math.max(
          20,
          Math.round((window.innerWidth - w) / 2) + offset - 32
        );
        const y = Math.max(
          42,
          Math.round((window.innerHeight - h - 70) / 2) + offset - 20
        );
        return [
          ...prev,
          {
            id: `win-${appId}-${Date.now()}`,
            appId,
            title: meta.name,
            x,
            y,
            width: w,
            height: h,
            minWidth: meta.defaultSize.minWidth,
            minHeight: meta.defaultSize.minHeight,
            zIndex: nextZ(),
            isMinimized: false,
            isMaximized: false,
            payload,
          },
        ];
      });
    },
    []
  );

  const launchWebApp = useCallback(
    (app: InstalledWebApp, forceTab?: boolean) => {
      if (forceTab || app.openMode === 'tab') {
        window.open(app.url, '_blank', 'noopener,noreferrer');
        return;
      }
      const key = `webapp:${app.id}` as const;
      setWindows((prev) => {
        const existing = prev.find((w) => w.appId === key);
        if (existing) {
          const wasMinimized = existing.isMinimized || existing.animState === 'minimizing';
          if (wasMinimized && !prefersReducedMotion()) {
            window.setTimeout(() => {
              setWindows((curr) =>
                curr.map((cw) =>
                  cw.id === existing.id && cw.animState === 'restoring'
                    ? { ...cw, animState: undefined }
                    : cw
                )
              );
            }, 280);
          }
          return prev.map((w) =>
            w.id === existing.id
              ? {
                  ...w,
                  isMinimized: false,
                  animState: wasMinimized ? 'restoring' : undefined,
                  zIndex: nextZ(),
                }
              : w
          );
        }
        const offset = (prev.length % 5) * 26;
        const width = Math.min(920, window.innerWidth - 40);
        const height = Math.min(580, window.innerHeight - 130);
        return [
          ...prev,
          {
            id: `win-web-${app.id}-${Date.now()}`,
            appId: key,
            title: app.name,
            x: Math.max(20, Math.round((window.innerWidth - width) / 2) + offset),
            y: Math.max(42, Math.round((window.innerHeight - height - 60) / 2) + offset),
            width,
            height,
            minWidth: 460,
            minHeight: 340,
            zIndex: nextZ(),
            isMinimized: false,
            isMaximized: false,
            payload: { url: app.url, name: app.name, webAppId: app.id },
          },
        ];
      });
    },
    []
  );

  const openNewSafariWindow = useCallback(
    (
      initialUrl = '',
      dropX?: number,
      dropY?: number,
      initialTabs?: BrowserTabSeed[]
    ) => {
      const meta = BUILT_IN_APPS.find((a) => a.id === 'browser');
      if (!meta) return;
      setWindows((prev) => {
        const offset = (prev.length % 6) * 28;
        const w = Math.min(meta.defaultSize.width, window.innerWidth - 36);
        const h = Math.min(meta.defaultSize.height, window.innerHeight - 130);
        const defaultX = Math.max(
          20,
          Math.round((window.innerWidth - w) / 2) + offset - 20
        );
        const defaultY = Math.max(
          42,
          Math.round((window.innerHeight - h - 70) / 2) + offset - 12
        );
        const x =
          dropX !== undefined
            ? Math.max(12, Math.min(window.innerWidth - w - 12, Math.round(dropX - 180)))
            : defaultX;
        const y =
          dropY !== undefined
            ? Math.max(36, Math.min(window.innerHeight - h - 82, Math.round(dropY - 24)))
            : defaultY;
        return [
          ...prev,
          {
            id: `win-browser-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            appId: 'browser',
            title: meta.name,
            x,
            y,
            width: w,
            height: h,
            minWidth: meta.defaultSize.minWidth,
            minHeight: meta.defaultSize.minHeight,
            zIndex: nextZ(),
            isMinimized: false,
            isMaximized: false,
            payload: { url: initialUrl, initialTabs },
          },
        ];
      });
    },
    []
  );

  const windowsRef = useRef(windows);
  windowsRef.current = windows;

  const openUrlInSafari = useCallback(
    (url: string) => {
      const normalized = safeUrl(url);
      if (!normalized) return;
      const safariWins = windowsRef.current
        .filter((w) => w.appId === 'browser')
        .sort((a, b) => b.zIndex - a.zIndex);
      const target = safariWins[0];
      if (!target) {
        openNewSafariWindow(normalized);
        return;
      }
      const tabSeed: BrowserTabSeed = {
        id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        history: [normalized],
        historyIndex: 0,
      };
      setPendingTabMerges((prev) => ({
        ...prev,
        [target.id]: [...(prev[target.id] ?? []), tabSeed],
      }));
      setWindows((prev) =>
        prev.map((w) =>
          w.id === target.id
            ? {
                ...w,
                zIndex: nextZ(),
                ...(w.isMinimized ? { isMinimized: false, animState: 'restoring' as const } : {}),
              }
            : w
        )
      );
    },
    [openNewSafariWindow]
  );

  const openNewWebAppWindow = useCallback((app: InstalledWebApp) => {
    setWindows((prev) => {
      const offset = (prev.length % 6) * 28;
      const width = Math.min(920, window.innerWidth - 40);
      const height = Math.min(580, window.innerHeight - 130);
      return [
        ...prev,
        {
          id: `win-web-${app.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          appId: `webapp:${app.id}` as const,
          title: app.name,
          x: Math.max(20, Math.round((window.innerWidth - width) / 2) + offset),
          y: Math.max(42, Math.round((window.innerHeight - height - 60) / 2) + offset),
          width,
          height,
          minWidth: 460,
          minHeight: 340,
          zIndex: nextZ(),
          isMinimized: false,
          isMaximized: false,
          payload: { url: app.url, name: app.name, webAppId: app.id },
        },
      ];
    });
  }, []);

  const mergeTabIntoWindow = useCallback(
    (
      sourceWindowId: string,
      targetWindowId: string,
      tab: BrowserTabSeed,
      shouldCloseSource: boolean
    ) => {
      setPendingTabMerges((prev) => ({
        ...prev,
        [targetWindowId]: [...(prev[targetWindowId] ?? []), tab],
      }));
      setWindows((prev) => {
        const next = shouldCloseSource
          ? prev.filter((w) => w.id !== sourceWindowId)
          : prev;
        return next.map((w) =>
          w.id === targetWindowId
            ? { ...w, isMinimized: false, zIndex: nextZ() }
            : w
        );
      });
    },
    []
  );

  const consumeIncomingTabs = useCallback((winId: string) => {
    setPendingTabMerges((prev) => {
      if (!prev[winId]) return prev;
      const next = { ...prev };
      delete next[winId];
      return next;
    });
  }, []);

  const focusWindow = useCallback((id: string) => {
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, zIndex: nextZ() } : w))
    );
  }, []);

  const closeWindow = useCallback((id: string) => {
    if (prefersReducedMotion()) {
      setWindows((prev) => prev.filter((w) => w.id !== id));
      return;
    }
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, animState: 'closing' } : w))
    );
    window.setTimeout(() => {
      setWindows((prev) =>
        prev.filter((w) => !(w.id === id && w.animState === 'closing'))
      );
    }, 190);
  }, []);

  const minimizeWindow = useCallback((id: string) => {
    if (prefersReducedMotion()) {
      setWindows((prev) =>
        prev.map((w) => (w.id === id ? { ...w, isMinimized: true, animState: undefined } : w))
      );
      return;
    }
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, animState: 'minimizing' } : w))
    );
    window.setTimeout(() => {
      setWindows((prev) =>
        prev.map((w) =>
          w.id === id && w.animState === 'minimizing'
            ? { ...w, isMinimized: true, animState: undefined }
            : w
        )
      );
    }, 250);
  }, []);

  const restoreWindow = useCallback((id: string) => {
    setWindows((prev) =>
      prev.map((w) => {
        if (w.id !== id) return w;
        const wasMin = w.isMinimized || w.animState === 'minimizing';
        return {
          ...w,
          isMinimized: false,
          animState: wasMin ? 'restoring' : undefined,
          zIndex: nextZ(),
        };
      })
    );
    if (!prefersReducedMotion()) {
      window.setTimeout(() => {
        setWindows((prev) =>
          prev.map((w) =>
            w.id === id && w.animState === 'restoring'
              ? { ...w, animState: undefined }
              : w
          )
        );
      }, 280);
    }
  }, []);

  const toggleMaximizeWindow = useCallback((id: string) => {
    setWindows((prev) =>
      prev.map((w) => {
        if (w.id !== id) return w;
        if (w.isFullScreen) {
          // Switching from true full screen to normal maximized (with bar & Dock)
          return {
            ...w,
            isFullScreen: false,
            isMaximized: true,
            zIndex: nextZ(),
          };
        }
        if (w.isMaximized && w.prevBounds) {
          return {
            ...w,
            isMaximized: false,
            isFullScreen: false,
            ...w.prevBounds,
            prevBounds: undefined,
            zIndex: nextZ(),
          };
        }
        return {
          ...w,
          isMaximized: true,
          isFullScreen: false,
          prevBounds: { x: w.x, y: w.y, width: w.width, height: w.height },
          zIndex: nextZ(),
        };
      })
    );
  }, []);

  const toggleFullScreenWindow = useCallback((id: string) => {
    setWindows((prev) =>
      prev.map((w) => {
        if (w.id !== id) return w;
        if (w.isFullScreen) {
          // Return to maximized (with bar & Dock) if it was maximized, else restore bounds
          if (w.isMaximized) {
            return { ...w, isFullScreen: false, zIndex: nextZ() };
          }
          if (w.prevBounds) {
            return {
              ...w,
              isFullScreen: false,
              isMaximized: false,
              ...w.prevBounds,
              prevBounds: undefined,
              zIndex: nextZ(),
            };
          }
          return { ...w, isFullScreen: false, zIndex: nextZ() };
        }
        return {
          ...w,
          isFullScreen: true,
          prevBounds: w.prevBounds ?? {
            x: w.x,
            y: w.y,
            width: w.width,
            height: w.height,
          },
          zIndex: nextZ(),
        };
      })
    );
  }, []);

  const moveWindow = useCallback((id: string, x: number, y: number) => {
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, x, y } : w))
    );
  }, []);

  const resizeWindow = useCallback(
    (id: string, width: number, height: number, x?: number, y?: number) => {
      setWindows((prev) =>
        prev.map((w) =>
          w.id === id
            ? {
                ...w,
                width,
                height,
                ...(x !== undefined ? { x } : {}),
                ...(y !== undefined ? { y } : {}),
              }
            : w
        )
      );
    },
    []
  );

  const snapWindow = useCallback((id: string, side: 'left' | 'right') => {
    const pad = 10;
    const top = 34;
    const usableH = window.innerHeight - top - 82;
    const halfW = Math.floor((window.innerWidth - pad * 3) / 2);
    setWindows((prev) =>
      prev.map((w) =>
        w.id === id
          ? {
              ...w,
              isMaximized: false,
              isMinimized: false,
              x: side === 'left' ? pad : pad * 2 + halfW,
              y: top,
              width: Math.max(w.minWidth, halfW),
              height: Math.max(w.minHeight, usableH),
              zIndex: nextZ(),
            }
          : w
      )
    );
  }, []);

  const arrangeWindows = useCallback(
    (mode: 'cascade' | 'tile' | 'snapLeft' | 'snapRight' | 'minimizeAll' | 'closeAll') => {
      if (mode === 'closeAll') {
        if (prefersReducedMotion()) {
          setWindows([]);
          return;
        }
        setWindows((prev) => prev.map((w) => ({ ...w, animState: 'closing' })));
        window.setTimeout(() => {
          setWindows((prev) => prev.filter((w) => w.animState !== 'closing'));
        }, 190);
        return;
      }
      if (mode === 'minimizeAll') {
        if (prefersReducedMotion()) {
          setWindows((prev) => prev.map((w) => ({ ...w, isMinimized: true, animState: undefined })));
          return;
        }
        setWindows((prev) =>
          prev.map((w) => (w.isMinimized ? w : { ...w, animState: 'minimizing' }))
        );
        window.setTimeout(() => {
          setWindows((prev) =>
            prev.map((w) =>
              w.animState === 'minimizing'
                ? { ...w, isMinimized: true, animState: undefined }
                : w
            )
          );
        }, 250);
        return;
      }
      if (mode === 'snapLeft' || mode === 'snapRight') {
        setWindows((prev) => {
          const visible = prev.filter((w) => !w.isMinimized);
          if (visible.length === 0) return prev;
          const topWin = visible.reduce((top, curr) =>
            curr.zIndex > top.zIndex ? curr : top
          );
          const pad = 10;
          const top = 34;
          const usableH = window.innerHeight - top - 82;
          const halfW = Math.floor((window.innerWidth - pad * 3) / 2);
          return prev.map((w) =>
            w.id === topWin.id
              ? {
                  ...w,
                  isMaximized: false,
                  x: mode === 'snapLeft' ? pad : pad * 2 + halfW,
                  y: top,
                  width: Math.max(w.minWidth, halfW),
                  height: Math.max(w.minHeight, usableH),
                  zIndex: nextZ(),
                }
              : w
          );
        });
        return;
      }
      setWindows((prev) => {
        const visible = prev.filter((w) => !w.isMinimized);
        if (visible.length === 0) return prev;
        if (mode === 'cascade') {
          return prev.map((w) => {
            const idx = visible.findIndex((v) => v.id === w.id);
            if (idx === -1) return w;
            return {
              ...w,
              isMaximized: false,
              x: 48 + idx * 36,
              y: 52 + idx * 32,
              zIndex: nextZ(),
            };
          });
        }
        // tile side by side
        const usableW = window.innerWidth - 24;
        const usableH = window.innerHeight - 118;
        const cols = Math.ceil(Math.sqrt(visible.length));
        const rows = Math.ceil(visible.length / cols);
        const cellW = Math.floor(usableW / cols) - 8;
        const cellH = Math.floor(usableH / rows) - 8;
        return prev.map((w) => {
          const idx = visible.findIndex((v) => v.id === w.id);
          if (idx === -1) return w;
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          return {
            ...w,
            isMaximized: false,
            x: 16 + col * (cellW + 8),
            y: 38 + row * (cellH + 8),
            width: Math.max(w.minWidth, cellW),
            height: Math.max(w.minHeight, cellH),
          };
        });
      });
    },
    []
  );

  // State mutations
  const updateSettings = (patch: Partial<DesktopSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
    if (typeof patch.ignoreIframeHeaders === 'boolean') {
      const g = globalThis as unknown as {
        chrome?: {
          declarativeNetRequest?: {
            updateEnabledRulesets?: (opts: {
              enableRulesetIds?: string[];
              disableRulesetIds?: string[];
            }) => Promise<void>;
          };
        };
      };
      const dnr = g.chrome?.declarativeNetRequest;
      if (dnr?.updateEnabledRulesets) {
        dnr
          .updateEnabledRulesets(
            patch.ignoreIframeHeaders
              ? { enableRulesetIds: ['ignore_iframe_headers'] }
              : { disableRulesetIds: ['ignore_iframe_headers'] }
          )
          .catch(() => {});
      }
    }
  };

  const applyLocation = useCallback(
    (loc: {
      city: string;
      latitude: number;
      longitude: number;
      autoLocation: boolean;
    }) => {
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          autoLocation: loc.autoLocation,
          locationCity: loc.city,
          locationLat: loc.latitude,
          locationLon: loc.longitude,
        },
        widgets: prev.widgets.map((w) =>
          w.type === 'weather'
            ? {
                ...w,
                config: {
                  ...w.config,
                  city: loc.city,
                  latitude: loc.latitude,
                  longitude: loc.longitude,
                  autoLocation: loc.autoLocation,
                },
              }
            : w
        ),
      }));
    },
    []
  );

  // Refresh saved auto-location silently on launch
  const didAutoLocateRef = useRef(false);
  useEffect(() => {
    if (didAutoLocateRef.current) return;
    if (!state.settings.autoLocation) return;
    didAutoLocateRef.current = true;
    detectCurrentLocation()
      .then((res) => {
        applyLocation({
          city: res.city,
          latitude: res.latitude,
          longitude: res.longitude,
          autoLocation: true,
        });
      })
      .catch(() => {
        // Silently ignore if permission was revoked or unavailable on launch
      });
  }, [state.settings.autoLocation, applyLocation]);

  const selectTheme = (themeId: string) => {
    setState((prev) => ({
      ...prev,
      activeThemeId: themeId,
      settings: { ...prev.settings, accentOverride: null },
    }));
  };

  const cycleWallpaper = () => {
    const idx = allThemes.findIndex((t) => t.id === activeTheme.id);
    const next = allThemes[(idx + 1) % allThemes.length];
    if (next) selectTheme(next.id);
  };

  const installCustomTheme = (theme: DesktopTheme) => {
    setState((prev) => ({
      ...prev,
      customThemes: [...prev.customThemes, theme],
      activeThemeId: theme.id,
      settings: { ...prev.settings, accentOverride: null },
    }));
  };

  const deleteCustomTheme = (themeId: string) => {
    setState((prev) => ({
      ...prev,
      customThemes: prev.customThemes.filter((t) => t.id !== themeId),
      activeThemeId:
        prev.activeThemeId === themeId
          ? BUILT_IN_THEMES[0].id
          : prev.activeThemeId,
    }));
  };

  const installWebApp = (app: Omit<InstalledWebApp, 'installedAt'>) => {
    setState((prev) => {
      if (prev.installedApps.some((a) => a.id === app.id)) return prev;
      return {
        ...prev,
        installedApps: [
          ...prev.installedApps,
          { ...app, installedAt: new Date().toISOString() },
        ],
      };
    });
  };

  const updateWebApp = (id: string, patch: Partial<InstalledWebApp>) => {
    setState((prev) => ({
      ...prev,
      installedApps: prev.installedApps.map((a) =>
        a.id === id ? { ...a, ...patch } : a
      ),
    }));
  };

  const uninstallWebApp = (id: string) => {
    setState((prev) => ({
      ...prev,
      installedApps: prev.installedApps.filter((a) => a.id !== id),
    }));
    setWindows((prev) => prev.filter((w) => w.appId !== `webapp:${id}`));
  };

  const addWidget = (type: WidgetType) => {
    const meta = WIDGET_CATALOG.find((c) => c.type === type);
    if (!meta) return;
    setState((prev) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const dims = WIDGET_SIZE_DIMS[meta.defaultSize];
      const idx = prev.widgets.length;
      const idealX = 32 + (idx % 3) * 260;
      const idealY = 52 + Math.floor(idx / 3) * 184;
      const widgetObstacles = prev.widgets.map((w) => getWidgetRect(w));
      const iconObstacles: LayoutRect[] = prev.settings.showDesktopIcons
        ? [
            'builtin:browser',
            'builtin:appstore',
            'builtin:themes',
            ...prev.installedApps.filter((a) => a.showOnDesktop).map((a) => `webapp:${a.id}`),
          ].map((iconId, iconIdx) => {
            const p = prev.desktopIconPositions?.[iconId] ?? {
              x: Math.max(8, vw - 100),
              y: 48 + iconIdx * 96,
            };
            return { x: p.x, y: p.y, w: ICON_DIMS.w, h: ICON_DIMS.h };
          })
        : [];
      const pos = findNearestFreePosition(
        idealX,
        idealY,
        dims.w,
        dims.h,
        [...widgetObstacles, ...iconObstacles],
        {
          minX: 12,
          minY: 38,
          maxX: Math.max(12, vw - dims.w - 12),
          maxY: Math.max(38, vh - dims.h - 84),
        },
        12,
        prev.settings.snapWidgetsToGrid
      );
      return {
        ...prev,
        widgets: [
          ...prev.widgets,
          {
            id: `w-${type}-${Date.now()}`,
            type,
            title: meta.name,
            x: pos.x,
            y: pos.y,
            size: meta.defaultSize,
            config:
              type === 'clock'
                ? { clockStyle: 'digital', showSeconds: false }
                : type === 'weather'
                ? prev.settings.locationCity
                  ? {
                      city: prev.settings.locationCity,
                      latitude: prev.settings.locationLat,
                      longitude: prev.settings.locationLon,
                      autoLocation: Boolean(prev.settings.autoLocation),
                    }
                  : { city: '' }
                : undefined,
          },
        ],
      };
    });
  };

  const createNote = (): string => {
    const id = `note-${Date.now()}`;
    setState((prev) => ({
      ...prev,
      notes: [
        {
          id,
          title: 'Untitled Note',
          content: '',
          updatedAt: new Date().toISOString(),
        },
        ...prev.notes,
      ],
    }));
    return id;
  };

  const resetDesktop = () => {
    clearDesktopState();
    setState(INITIAL_STATE);
    setWindows([]);
    setIsEditingWidgets(false);
  };

  const activeWindow = useMemo(() => {
    const visible = windows.filter(
      (w) => !w.isMinimized && w.animState !== 'closing' && w.animState !== 'minimizing'
    );
    if (visible.length === 0) return null;
    return visible.reduce((top, curr) =>
      curr.zIndex > top.zIndex ? curr : top
    );
  }, [windows]);

  const desktopWebApps = state.installedApps.filter((a) => a.showOnDesktop);

  const desktopIconMeta = useMemo(
    () => [
      { id: 'builtin:browser', label: 'Safari' },
      { id: 'builtin:appstore', label: 'App Store' },
      { id: 'builtin:themes', label: 'Themes' },
      ...desktopWebApps.map((app) => ({ id: `webapp:${app.id}`, label: app.name })),
    ],
    [desktopWebApps]
  );

  // Resolve non-overlapping desktop icon positions against all widgets and sibling icons
  const resolvedIconPositions = useMemo(() => {
    const bounds = {
      minX: 8,
      minY: 36,
      maxX: Math.max(8, viewport.width - ICON_DIMS.w - 8),
      maxY: Math.max(36, viewport.height - 104),
    };
    const widgetRects = state.widgets.map((w) => getWidgetRect(w));
    const placedIcons: LayoutRect[] = [];
    const map: Record<string, { x: number; y: number }> = {};

    desktopIconMeta.forEach((item, idx) => {
      const defaultX = Math.max(8, viewport.width - 100);
      const defaultY = 48 + idx * 96;
      const saved = state.desktopIconPositions?.[item.id];
      const desiredX = saved ? saved.x : defaultX;
      const desiredY = saved ? saved.y : defaultY;
      const resolved = findNearestFreePosition(
        desiredX,
        desiredY,
        ICON_DIMS.w,
        ICON_DIMS.h,
        [...widgetRects, ...placedIcons],
        bounds,
        0,
        false
      );
      map[item.id] = resolved;
      placedIcons.push({ x: resolved.x, y: resolved.y, w: ICON_DIMS.w, h: ICON_DIMS.h });
    });

    return map;
  }, [desktopIconMeta, state.desktopIconPositions, state.widgets, viewport]);

  const getAllMovableItems = (
    prev: DesktopState,
    vw: number,
    excludeId: string
  ): { items: MovableItem[]; iconDefaultMap: Record<string, { x: number; y: number }> } => {
    const items: MovableItem[] = [];
    const iconDefaultMap: Record<string, { x: number; y: number }> = {};

    for (const w of prev.widgets) {
      if (w.id === excludeId) continue;
      const r = getWidgetRect(w);
      items.push({ id: w.id, x: r.x, y: r.y, w: r.w, h: r.h, kind: 'widget' });
    }

    if (prev.settings.showDesktopIcons) {
      const iconIds = [
        'builtin:browser',
        'builtin:appstore',
        'builtin:themes',
        ...prev.installedApps.filter((a) => a.showOnDesktop).map((a) => `webapp:${a.id}`),
      ];
      iconIds.forEach((iconId, idx) => {
        const fallback = { x: Math.max(8, vw - 100), y: 48 + idx * 96 };
        iconDefaultMap[iconId] = fallback;
        if (iconId === excludeId) return;
        const p = prev.desktopIconPositions?.[iconId] ?? fallback;
        items.push({ id: iconId, x: p.x, y: p.y, w: ICON_DIMS.w, h: ICON_DIMS.h, kind: 'icon' });
      });
    }

    return { items, iconDefaultMap };
  };

  const applyReflowMoves = (
    prev: DesktopState,
    moved: Record<string, { x: number; y: number }>,
    nextWidgets: DesktopState['widgets'],
    nextIcons: Record<string, { x: number; y: number }>
  ): DesktopState => {
    const finalWidgets = nextWidgets.map((w) =>
      moved[w.id] ? { ...w, x: moved[w.id].x, y: moved[w.id].y } : w
    );
    const finalIcons = { ...nextIcons };
    for (const [key, pos] of Object.entries(moved)) {
      if (key.startsWith('builtin:') || key.startsWith('webapp:')) {
        finalIcons[key] = pos;
      }
    }
    return {
      ...prev,
      widgets: finalWidgets,
      desktopIconPositions: finalIcons,
    };
  };

  const sameMoveMap = (
    a: Record<string, { x: number; y: number }>,
    b: Record<string, { x: number; y: number }>
  ): boolean => {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    for (const k of keysA) {
      if (!b[k] || a[k].x !== b[k].x || a[k].y !== b[k].y) return false;
    }
    return true;
  };

  const previewReflow = (
    id: string,
    kind: 'widget' | 'icon',
    rawX: number,
    rawY: number,
    originXOverride?: number,
    originYOverride?: number
  ): { x: number; y: number } => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let w = ICON_DIMS.w;
    let h = ICON_DIMS.h;
    let originX = originXOverride ?? rawX;
    let originY = originYOverride ?? rawY;
    let bounds: LayoutBounds;

    if (kind === 'widget') {
      const self = state.widgets.find((item) => item.id === id);
      if (!self) return { x: rawX, y: rawY };
      originX = originXOverride ?? self.x;
      originY = originYOverride ?? self.y;
      const r = getWidgetRect(self);
      w = r.w;
      h = r.h;
      bounds = {
        minX: 12,
        minY: 38,
        maxX: Math.max(12, vw - w - 12),
        maxY: Math.max(38, vh - h - 84),
      };
    } else {
      originX =
        originXOverride ??
        state.desktopIconPositions?.[id]?.x ??
        resolvedIconPositions[id]?.x ??
        Math.max(8, vw - 100);
      originY =
        originYOverride ??
        state.desktopIconPositions?.[id]?.y ??
        resolvedIconPositions[id]?.y ??
        48;
      bounds = {
        minX: 8,
        minY: 36,
        maxX: Math.max(8, vw - w - 8),
        maxY: Math.max(36, vh - 104),
      };
    }

    const { items } = getAllMovableItems(state, vw, id);
    const snapTargets: LayoutRect[] = items
      .filter((item) => item.kind === kind)
      .map((item) => ({ x: item.x, y: item.y, w: item.w, h: item.h }));

    const snapped = snapPositionToSiblings(
      rawX,
      rawY,
      w,
      h,
      originX,
      originY,
      snapTargets,
      bounds,
      state.settings.snapWidgetsToGrid,
      kind === 'widget' ? 12 : 8,
      12
    );

    const anchor: LayoutRect = { x: snapped.x, y: snapped.y, w, h };
    const pushDir: 'left' | 'right' = snapped.x > originX ? 'left' : 'right';
    const moved = reflowItemsPreferRight(
      anchor,
      items,
      vw,
      vh,
      state.settings.snapWidgetsToGrid,
      pushDir
    );
    setDragPreviewMoves((prev) => (sameMoveMap(prev, moved) ? prev : moved));
    return { x: snapped.x, y: snapped.y };
  };

  const clearDragPreview = () => {
    setDragPreviewMoves((prev) => (Object.keys(prev).length === 0 ? prev : {}));
  };

  const moveWidgetSafely = (id: string, targetX: number, targetY: number) => {
    clearDragPreview();
    setState((prev) => {
      const self = prev.widgets.find((w) => w.id === id);
      if (!self) return prev;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const selfRect = getWidgetRect(self);
      const x = Math.max(12, Math.min(Math.max(12, vw - selfRect.w - 12), targetX));
      const y = Math.max(38, Math.min(Math.max(38, vh - selfRect.h - 84), targetY));
      const anchor: LayoutRect = { x, y, w: selfRect.w, h: selfRect.h };
      const pushDir: 'left' | 'right' = x > self.x ? 'left' : 'right';
      const { items } = getAllMovableItems(prev, vw, id);
      const moved = reflowItemsPreferRight(
        anchor,
        items,
        vw,
        vh,
        prev.settings.snapWidgetsToGrid,
        pushDir
      );
      const nextWidgets = prev.widgets.map((w) =>
        w.id === id ? { ...w, x, y } : w
      );
      return applyReflowMoves(prev, moved, nextWidgets, prev.desktopIconPositions ?? {});
    });
  };

  const updateWidgetSafely = (
    id: string,
    patch: Partial<DesktopState['widgets'][number]>
  ) => {
    setState((prev) => {
      const self = prev.widgets.find((w) => w.id === id);
      if (!self) return prev;
      const updated = { ...self, ...patch };
      const nextWidgets = prev.widgets.map((w) => (w.id === id ? updated : w));

      if (patch.size && patch.size !== self.size) {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const rect = getWidgetRect(updated, patch.size);
        const clampedX = Math.max(12, Math.min(Math.max(12, vw - rect.w - 12), updated.x));
        const clampedY = Math.max(38, Math.min(Math.max(38, vh - rect.h - 84), updated.y));
        const anchor: LayoutRect = { x: clampedX, y: clampedY, w: rect.w, h: rect.h };
        const { items } = getAllMovableItems(prev, vw, id);
        const moved = reflowItemsPreferRight(
          anchor,
          items,
          vw,
          vh,
          prev.settings.snapWidgetsToGrid
        );
        const placedWidgets = nextWidgets.map((w) =>
          w.id === id ? { ...updated, x: clampedX, y: clampedY } : w
        );
        return applyReflowMoves(prev, moved, placedWidgets, prev.desktopIconPositions ?? {});
      }

      return { ...prev, widgets: nextWidgets };
    });
  };

  const moveDesktopIconSafely = (id: string, targetX: number, targetY: number) => {
    clearDragPreview();
    setState((prev) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const x = Math.max(8, Math.min(Math.max(8, vw - ICON_DIMS.w - 8), targetX));
      const y = Math.max(36, Math.min(Math.max(36, vh - 104), targetY));
      const originX = prev.desktopIconPositions?.[id]?.x ?? Math.max(8, vw - 100);
      const pushDir: 'left' | 'right' = x > originX ? 'left' : 'right';
      const anchor: LayoutRect = { x, y, w: ICON_DIMS.w, h: ICON_DIMS.h };
      const { items } = getAllMovableItems(prev, vw, id);
      const moved = reflowItemsPreferRight(
        anchor,
        items,
        vw,
        vh,
        prev.settings.snapWidgetsToGrid,
        pushDir
      );
      const nextIcons = {
        ...(prev.desktopIconPositions ?? {}),
        [id]: { x, y },
      };
      return applyReflowMoves(prev, moved, prev.widgets, nextIcons);
    });
  };

  const isImageWallpaper =
    activeTheme.wallpaper.startsWith('/') ||
    activeTheme.wallpaper.startsWith('http') ||
    activeTheme.wallpaper.startsWith('data:');

  return (
    <div
      className="relative h-screen w-screen overflow-hidden select-none"
      style={{
        background:
          !isImageWallpaper || wallpaperFailed
            ? isImageWallpaper
              ? 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)'
              : activeTheme.wallpaper
            : '#0f172a',
      }}
      onContextMenu={(e) => {
        const target = e.target as HTMLElement;
        if (target.closest('input, textarea, [contenteditable="true"]')) {
          return;
        }
        e.preventDefault();
        if (target.closest('[role="dialog"], header, nav')) {
          return;
        }
        setContextMenu({
          x: Math.min(e.clientX, window.innerWidth - 210),
          y: Math.min(e.clientY, window.innerHeight - 280),
        });
      }}
      onMouseDown={(e) => {
        if (
          isEditingWidgets &&
          e.target === e.currentTarget
        ) {
          setIsEditingWidgets(false);
        }
      }}
    >
      {/* High-res wallpaper layer with graceful fallback */}
      {isImageWallpaper && !wallpaperFailed && (
        <img
          src={activeTheme.wallpaper}
          alt={activeTheme.name}
          draggable={false}
          referrerPolicy="no-referrer"
          onError={() => setWallpaperFailed(true)}
          style={
            (state.settings.brightness ?? 1) > 1
              ? { filter: `brightness(${state.settings.brightness})` }
              : undefined
          }
          className="pointer-events-none fixed inset-0 h-full w-full object-cover"
        />
      )}

      {/* Lightweight dimming layer avoids running a CSS filter pass under backdrop-filter surfaces */}
      {(state.settings.brightness ?? 1) < 1 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 bg-black transition-opacity duration-150"
          style={{ opacity: Math.max(0, 1 - (state.settings.brightness ?? 1)) }}
        />
      )}

      {/* Subtle atmospheric contrast veil so widgets & desktop labels stay legible */}
      <div
        className={`pointer-events-none fixed inset-0 ${
          activeTheme.mode === 'dark' ? 'bg-black/15' : 'bg-white/8'
        }`}
      />

      {/* Top menu bar */}
      <MenuBar
        activeWindowTitle={activeWindow?.title ?? 'Canopy'}
        activeTheme={activeTheme}
        allThemes={allThemes}
        settings={state.settings}
        isEditingWidgets={isEditingWidgets}
        onToggleEditWidgets={() => setIsEditingWidgets((e) => !e)}
        onOpenMissionControl={() => setMissionControlOpen((v) => !v)}
        onOpenAbout={() => setAboutOpen(true)}
        onOpenSpotlight={() => setSpotlightOpen(true)}
        onOpenApp={launchBuiltIn}
        onCreateNote={() => {
          createNote();
          launchBuiltIn('notes');
        }}
        onSelectTheme={selectTheme}
        onCycleWallpaper={cycleWallpaper}
        onUpdateSettings={updateSettings}
        onApplyLocation={applyLocation}
        onArrangeWindows={arrangeWindows}
        onOpenWidgetGallery={() => setWidgetGalleryOpen(true)}
        onResetDesktop={resetDesktop}
        tasks={state.tasks}
        onAddTask={(text) =>
          setState((prev) => ({
            ...prev,
            tasks: [...prev.tasks, { id: `t-${Date.now()}`, text, done: false }],
          }))
        }
        onToggleTask={(id) =>
          setState((prev) => ({
            ...prev,
            tasks: prev.tasks.map((t) =>
              t.id === id ? { ...t, done: !t.done } : t
            ),
          }))
        }
        onDeleteTask={(id) =>
          setState((prev) => ({
            ...prev,
            tasks: prev.tasks.filter((t) => t.id !== id),
          }))
        }
      />

      {/* Desktop Widgets */}
      <div className="fixed inset-0 z-[10] pointer-events-none">
        {state.widgets.map((widget) => {
          const preview = dragPreviewMoves[widget.id];
          const displayWidget = preview
            ? { ...widget, x: preview.x, y: preview.y }
            : widget;
          return (
          <div key={widget.id} className="pointer-events-auto">
            <DesktopWidgetCard
              widget={displayWidget}
              isEditing={isEditingWidgets}
              snapToGrid={state.settings.snapWidgetsToGrid}
              use24HourClock={state.settings.use24HourClock}
              weatherUnit={state.settings.weatherUnit}
              searchEngine={state.settings.searchEngine}
              tasks={state.tasks}
              bookmarks={state.bookmarks}
              onMove={moveWidgetSafely}
              onDragPreview={(id, nx, ny, ox, oy) =>
                previewReflow(id, 'widget', nx, ny, ox, oy)
              }
              onDragCancel={clearDragPreview}
              onUpdateWidget={updateWidgetSafely}
              onRemoveWidget={(id) =>
                setState((prev) => ({
                  ...prev,
                  widgets: prev.widgets.filter((w) => w.id !== id),
                }))
              }
              onAddTask={(text) =>
                setState((prev) => ({
                  ...prev,
                  tasks: [
                    ...prev.tasks,
                    { id: `t-${Date.now()}`, text, done: false },
                  ],
                }))
              }
              onToggleTask={(id) =>
                setState((prev) => ({
                  ...prev,
                  tasks: prev.tasks.map((t) =>
                    t.id === id ? { ...t, done: !t.done } : t
                  ),
                }))
              }
              onDeleteTask={(id) =>
                setState((prev) => ({
                  ...prev,
                  tasks: prev.tasks.filter((t) => t.id !== id),
                }))
              }
              onAddBookmark={(title, url) =>
                setState((prev) => ({
                  ...prev,
                  bookmarks: [
                    ...prev.bookmarks,
                    { id: `b-${Date.now()}`, title, url, color: '#2563eb' },
                  ],
                }))
              }
              onDeleteBookmark={(id) =>
                setState((prev) => ({
                  ...prev,
                  bookmarks: prev.bookmarks.filter((b) => b.id !== id),
                }))
              }
              onOpenUrl={openUrlInSafari}
              onApplyLocation={applyLocation}
            />
          </div>
          );
        })}
      </div>

      {/* Desktop icons (default right rail, freely draggable) */}
      {state.settings.showDesktopIcons &&
        [
          {
            id: 'builtin:browser',
            label: 'Safari',
            icon: <BuiltInAppIcon appId="browser" size={50} />,
            onOpen: () => launchBuiltIn('browser'),
            onContextMenu: (e: React.MouseEvent) => {
              e.preventDefault();
              e.stopPropagation();
              setContextMenu(null);
              setIconContextMenu({
                kind: 'safari',
                x: Math.min(e.clientX, window.innerWidth - 210),
                y: Math.min(e.clientY, window.innerHeight - 130),
              });
            },
          },
          {
            id: 'builtin:appstore',
            label: 'App Store',
            icon: <BuiltInAppIcon appId="appstore" size={50} />,
            onOpen: () => launchBuiltIn('appstore'),
            onContextMenu: (e: React.MouseEvent) => {
              e.preventDefault();
              e.stopPropagation();
              setContextMenu(null);
              setIconContextMenu({
                kind: 'builtin',
                appId: 'appstore',
                label: 'App Store',
                x: Math.min(e.clientX, window.innerWidth - 210),
                y: Math.min(e.clientY, window.innerHeight - 110),
              });
            },
          },
          {
            id: 'builtin:themes',
            label: 'Themes',
            icon: <BuiltInAppIcon appId="themes" size={50} />,
            onOpen: () => launchBuiltIn('themes'),
            onContextMenu: (e: React.MouseEvent) => {
              e.preventDefault();
              e.stopPropagation();
              setContextMenu(null);
              setIconContextMenu({
                kind: 'builtin',
                appId: 'themes',
                label: 'Themes',
                x: Math.min(e.clientX, window.innerWidth - 210),
                y: Math.min(e.clientY, window.innerHeight - 110),
              });
            },
          },
          ...desktopWebApps.map((app) => ({
            id: `webapp:${app.id}`,
            label: app.name,
            icon: <WebAppIcon app={app} size={50} />,
            onOpen: () => launchWebApp(app),
            onContextMenu: (e: React.MouseEvent) => {
              e.preventDefault();
              e.stopPropagation();
              setContextMenu(null);
              setIconContextMenu({
                kind: 'webapp',
                app,
                x: Math.min(e.clientX, window.innerWidth - 215),
                y: Math.min(e.clientY, window.innerHeight - 230),
              });
            },
          })),
        ].map((item, idx) => {
          const fallbackX = Math.max(8, viewport.width - 100);
          const fallbackY = 48 + idx * 96;
          const basePos = resolvedIconPositions[item.id] ?? { x: fallbackX, y: fallbackY };
          const pos = dragPreviewMoves[item.id] ?? basePos;
          return (
            <DesktopShortcut
              key={item.id}
              label={item.label}
              isDark={activeTheme.mode === 'dark'}
              icon={item.icon}
              x={pos.x}
              y={pos.y}
              viewport={viewport}
              snapToGrid={state.settings.snapWidgetsToGrid}
              onMove={(nx, ny) => moveDesktopIconSafely(item.id, nx, ny)}
              onDragPreview={(nx, ny, ox, oy) =>
                previewReflow(item.id, 'icon', nx, ny, ox, oy)
              }
              onDragCancel={clearDragPreview}
              onContextMenu={item.onContextMenu}
              onOpen={item.onOpen}
            />
          );
        })}

      {/* Draggable windows */}
      {windows.map((win) => (
        <WindowFrame
          key={win.id}
          win={win}
          isActive={activeWindow?.id === win.id}
          windowStyle={state.settings.windowStyle}
          onFocus={focusWindow}
          onClose={closeWindow}
          onMinimize={minimizeWindow}
          onToggleMaximize={toggleMaximizeWindow}
          onToggleFullScreen={toggleFullScreenWindow}
          onSnapWindow={snapWindow}
          onMove={moveWindow}
          onResize={resizeWindow}
        >
          {win.appId === 'finder' && (
            <FinderApp
              installedApps={state.installedApps}
              widgets={state.widgets}
              themes={allThemes}
              bookmarks={state.bookmarks}
              activeThemeId={state.activeThemeId}
              initialSection={win.payload?.finderSection}
              onLaunchBuiltIn={launchBuiltIn}
              onLaunchWebApp={launchWebApp}
              onSelectTheme={selectTheme}
              onOpenWidgetGallery={() => setWidgetGalleryOpen(true)}
              onOpenUrl={openUrlInSafari}
            />
          )}

          {win.appId === 'appstore' && (
            <AppStoreApp
              installedApps={state.installedApps}
              onInstallApp={installWebApp}
              onUninstallApp={uninstallWebApp}
              onUpdateApp={updateWebApp}
              onLaunchWebApp={launchWebApp}
            />
          )}

          {win.appId === 'themes' && (
            <ThemeStoreApp
              activeThemeId={state.activeThemeId}
              allThemes={allThemes}
              onSelectTheme={selectTheme}
              onInstallCustomTheme={installCustomTheme}
              onDeleteCustomTheme={deleteCustomTheme}
            />
          )}

          {win.appId === 'notes' && (
            <NotesApp
              notes={state.notes}
              onCreateNote={createNote}
              onUpdateNote={(id, patch) =>
                setState((prev) => ({
                  ...prev,
                  notes: prev.notes.map((n) =>
                    n.id === id
                      ? { ...n, ...patch, updatedAt: new Date().toISOString() }
                      : n
                  ),
                }))
              }
              onDeleteNote={(id) =>
                setState((prev) => ({
                  ...prev,
                  notes: prev.notes.filter((n) => n.id !== id),
                }))
              }
            />
          )}

          {win.appId === 'calculator' && <CalculatorApp />}

          {win.appId === 'terminal' && (
            <TerminalApp
              state={state}
              activeTheme={activeTheme}
              allThemes={allThemes}
              onSelectTheme={selectTheme}
              onSetWindowStyle={(windowStyle) => updateSettings({ windowStyle })}
              onLaunchBuiltIn={launchBuiltIn}
              onLaunchWebApp={launchWebApp}
              onAddTask={(text) =>
                setState((prev) => ({
                  ...prev,
                  tasks: [
                    ...prev.tasks,
                    { id: `t-${Date.now()}`, text, done: false },
                  ],
                }))
              }
              onCreateNoteWithText={(title, content) =>
                setState((prev) => ({
                  ...prev,
                  notes: [
                    {
                      id: `note-${Date.now()}`,
                      title,
                      content,
                      updatedAt: new Date().toISOString(),
                    },
                    ...prev.notes,
                  ],
                }))
              }
            />
          )}

          {win.appId === 'settings' && (
            <SettingsApp
              state={state}
              activeTheme={activeTheme}
              initialTab={win.payload?.settingsTab}
              onUpdateSettings={updateSettings}
              onApplyLocation={applyLocation}
              onSelectTheme={selectTheme}
              onImportBackup={(next) => setState(next)}
              onResetDesktop={resetDesktop}
            />
          )}

          {win.appId === 'browser' && (
            <WebViewerApp
              windowId={win.id}
              mode="browser"
              initialUrl={win.payload?.url ?? ''}
              initialTabs={win.payload?.initialTabs}
              incomingTabs={pendingTabMerges[win.id]}
              onConsumeIncomingTabs={() => consumeIncomingTabs(win.id)}
              title="Safari"
              searchEngine={state.settings.searchEngine}
              bookmarks={state.bookmarks}
              installedApps={state.installedApps}
              isFullScreen={Boolean(win.isFullScreen)}
              onToggleFullScreen={() => toggleFullScreenWindow(win.id)}
              onDetachTab={(tab, clientX, clientY) =>
                openNewSafariWindow('', clientX, clientY, [tab])
              }
              onMergeTabIntoWindow={(targetWinId, tab, shouldCloseSource) =>
                mergeTabIntoWindow(win.id, targetWinId, tab, shouldCloseSource)
              }
              onAddBookmark={(title, url) =>
                setState((prev) => ({
                  ...prev,
                  bookmarks: [
                    ...prev.bookmarks,
                    { id: `b-${Date.now()}`, title, url, color: '#2563eb' },
                  ],
                }))
              }
              onDeleteBookmark={(id) =>
                setState((prev) => ({
                  ...prev,
                  bookmarks: prev.bookmarks.filter((b) => b.id !== id),
                }))
              }
              onReorderBookmarks={(nextBookmarks) =>
                setState((prev) => ({
                  ...prev,
                  bookmarks: nextBookmarks,
                }))
              }
              onReorderInstalledApps={(nextApps) =>
                setState((prev) => ({
                  ...prev,
                  installedApps: nextApps,
                }))
              }
            />
          )}

          {typeof win.appId === 'string' &&
            win.appId.startsWith('webapp:') &&
            win.payload?.url && (
              <WebViewerApp
                windowId={win.id}
                mode="webapp"
                initialUrl={win.payload.url}
                title={win.payload.name ?? win.title}
                searchEngine={state.settings.searchEngine}
                bookmarks={state.bookmarks}
                installedApps={state.installedApps}
                isFullScreen={Boolean(win.isFullScreen)}
                onToggleFullScreen={() => toggleFullScreenWindow(win.id)}
                onAddBookmark={(title, url) =>
                  setState((prev) => ({
                    ...prev,
                    bookmarks: [
                      ...prev.bookmarks,
                      { id: `b-${Date.now()}`, title, url, color: '#2563eb' },
                    ],
                  }))
                }
                onDeleteBookmark={(id) =>
                  setState((prev) => ({
                    ...prev,
                    bookmarks: prev.bookmarks.filter((b) => b.id !== id),
                  }))
                }
                onOpenInSafari={openUrlInSafari}
              />
            )}
        </WindowFrame>
      ))}

      {/* Bottom Dock */}
      <Dock
        installedApps={state.installedApps}
        windows={windows}
        magnification={state.settings.dockMagnification}
        autoHide={state.settings.dockAutoHide}
        onLaunchBuiltIn={launchBuiltIn}
        onLaunchWebApp={launchWebApp}
        onOpenNewSafariWindow={() => openNewSafariWindow('')}
        onOpenNewWebAppWindow={openNewWebAppWindow}
        onOpenInSafari={(url) => openNewSafariWindow(url)}
        onUpdateWebApp={updateWebApp}
        onUninstallWebApp={uninstallWebApp}
        onOpenWidgetGallery={() => setWidgetGalleryOpen(true)}
      />

      {/* Spotlight Search */}
      <Spotlight
        open={spotlightOpen}
        onClose={() => setSpotlightOpen(false)}
        installedApps={state.installedApps}
        allThemes={allThemes}
        notes={state.notes}
        searchEngine={state.settings.searchEngine}
        onLaunchBuiltIn={launchBuiltIn}
        onLaunchWebApp={launchWebApp}
        onSelectTheme={selectTheme}
        onAddWidget={addWidget}
        onOpenUrl={openUrlInSafari}
      />

      {/* Widget Gallery */}
      <WidgetGallery
        open={widgetGalleryOpen}
        onClose={() => setWidgetGalleryOpen(false)}
        activeWidgets={state.widgets}
        isEditing={isEditingWidgets}
        onToggleEdit={() => {
          setIsEditingWidgets((e) => !e);
          setWidgetGalleryOpen(false);
        }}
        onAddWidget={addWidget}
        onRemoveWidget={(id) =>
          setState((prev) => ({
            ...prev,
            widgets: prev.widgets.filter((w) => w.id !== id),
          }))
        }
      />

      {/* Mission Control */}
      <MissionControl
        open={missionControlOpen}
        onClose={() => setMissionControlOpen(false)}
        windows={windows}
        themes={allThemes}
        activeThemeId={state.activeThemeId}
        installedApps={state.installedApps}
        onFocusWindow={restoreWindow}
        onCloseWindow={closeWindow}
        onSelectTheme={selectTheme}
        onLaunchBuiltIn={launchBuiltIn}
        onOpenWidgetGallery={() => setWidgetGalleryOpen(true)}
      />

      {/* About Canopy */}
      <AboutModal
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        state={state}
        activeTheme={activeTheme}
        onOpenSettings={() => launchBuiltIn('settings', { settingsTab: 'appearance' })}
      />

      {/* Right-click desktop context menu */}
      {contextMenu && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="os-glass-popover animate-os-popover fixed z-[1120] w-52 rounded-lg p-1.5 text-[12.5px] text-[var(--os-text)]"
        >
          <CtxItem
            label="Mission Control"
            onClick={() => {
              setMissionControlOpen(true);
              setContextMenu(null);
            }}
          />
          <CtxItem
            label="New Note"
            onClick={() => {
              createNote();
              launchBuiltIn('notes');
              setContextMenu(null);
            }}
          />
          <CtxItem
            label="Add Widget…"
            onClick={() => {
              setWidgetGalleryOpen(true);
              setContextMenu(null);
            }}
          />
          <CtxItem
            label={isEditingWidgets ? 'Lock Widgets' : 'Edit Widgets'}
            onClick={() => {
              setIsEditingWidgets((e) => !e);
              setContextMenu(null);
            }}
          />
          {Object.keys(state.desktopIconPositions ?? {}).length > 0 && (
            <CtxItem
              label="Reset Icon Positions"
              onClick={() => {
                setState((prev) => ({ ...prev, desktopIconPositions: {} }));
                setContextMenu(null);
              }}
            />
          )}
          <div className="my-1 h-px bg-[var(--os-divider)]" />
          <CtxItem
            label="Change Wallpaper…"
            onClick={() => {
              launchBuiltIn('themes');
              setContextMenu(null);
            }}
          />
          <CtxItem
            label="Install Web App…"
            onClick={() => {
              launchBuiltIn('appstore');
              setContextMenu(null);
            }}
          />
          <div className="my-1 h-px bg-[var(--os-divider)]" />
          <CtxItem
            label="Tile Windows"
            onClick={() => {
              arrangeWindows('tile');
              setContextMenu(null);
            }}
          />
          <CtxItem
            label="Cascade Windows"
            onClick={() => {
              arrangeWindows('cascade');
              setContextMenu(null);
            }}
          />
          <CtxItem
            label={
              state.settings.showDesktopIcons
                ? 'Hide Desktop Icons'
                : 'Show Desktop Icons'
            }
            onClick={() => {
              updateSettings({
                showDesktopIcons: !state.settings.showDesktopIcons,
              });
              setContextMenu(null);
            }}
          />
          <div className="my-1 h-px bg-[var(--os-divider)]" />
          <CtxItem
            label="Settings…"
            onClick={() => {
              launchBuiltIn('settings');
              setContextMenu(null);
            }}
          />
        </div>
      )}

      {/* Desktop App Icon context menu */}
      {iconContextMenu && (
        <div
          className="os-glass-popover animate-os-popover fixed z-[1100] w-52 rounded-lg p-1.5 text-[12.5px] text-[var(--os-text)]"
          style={{ left: iconContextMenu.x, top: iconContextMenu.y }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="px-2.5 py-1 text-[11px] font-semibold text-[var(--os-text-muted)] truncate">
            {iconContextMenu.kind === 'safari'
              ? 'Safari'
              : iconContextMenu.kind === 'builtin'
              ? iconContextMenu.label
              : iconContextMenu.app.name}
          </div>
          <div className="my-1 h-px bg-[var(--os-divider)]" />

          {iconContextMenu.kind === 'safari' && (
            <>
              <CtxItem
                label="Open"
                onClick={() => {
                  launchBuiltIn('browser');
                  setIconContextMenu(null);
                }}
              />
              <CtxItem
                label="New Safari Window"
                onClick={() => {
                  openNewSafariWindow('');
                  setIconContextMenu(null);
                }}
              />
            </>
          )}

          {iconContextMenu.kind === 'builtin' && (
            <CtxItem
              label="Open"
              onClick={() => {
                launchBuiltIn(iconContextMenu.appId);
                setIconContextMenu(null);
              }}
            />
          )}

          {iconContextMenu.kind === 'webapp' && (
            <>
              <CtxItem
                label="Open"
                onClick={() => {
                  launchWebApp(iconContextMenu.app, false);
                  setIconContextMenu(null);
                }}
              />
              <CtxItem
                label="Open in New Window"
                onClick={() => {
                  openNewWebAppWindow(iconContextMenu.app);
                  setIconContextMenu(null);
                }}
              />
              <CtxItem
                label="Open in Safari"
                onClick={() => {
                  openNewSafariWindow(iconContextMenu.app.url);
                  setIconContextMenu(null);
                }}
              />
              <CtxItem
                label="Open in Chrome Tab"
                onClick={() => {
                  launchWebApp(iconContextMenu.app, true);
                  setIconContextMenu(null);
                }}
              />
              <div className="my-1 h-px bg-[var(--os-divider)]" />
              <CtxItem
                label={
                  iconContextMenu.app.pinnedToDock
                    ? 'Remove from Dock'
                    : 'Pin to Dock'
                }
                onClick={() => {
                  updateWebApp(iconContextMenu.app.id, {
                    pinnedToDock: !iconContextMenu.app.pinnedToDock,
                  });
                  setIconContextMenu(null);
                }}
              />
              <CtxItem
                label="Hide from Desktop"
                onClick={() => {
                  updateWebApp(iconContextMenu.app.id, {
                    showOnDesktop: false,
                  });
                  setIconContextMenu(null);
                }}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}

function DesktopShortcut({
  label,
  icon,
  isDark,
  x,
  y,
  viewport,
  snapToGrid,
  onMove,
  onDragPreview,
  onDragCancel,
  onContextMenu,
  onOpen,
}: {
  label: string;
  icon: React.ReactNode;
  isDark: boolean;
  x: number;
  y: number;
  viewport: { width: number; height: number };
  snapToGrid: boolean;
  onMove: (x: number, y: number) => void;
  onDragPreview?: (
    x: number,
    y: number,
    originX: number,
    originY: number
  ) => { x: number; y: number } | void;
  onDragCancel?: () => void;
  onContextMenu?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onOpen: () => void;
}) {
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  } | null>(null);
  const isDragging = dragPos !== null;

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: x,
      originY: y,
      lastX: x,
      lastY: y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    const rawX = Math.max(
      8,
      Math.min(Math.max(8, viewport.width - 88), drag.originX + dx)
    );
    const rawY = Math.max(
      36,
      Math.min(Math.max(36, viewport.height - 104), drag.originY + dy)
    );
    const snapped = onDragPreview
      ? onDragPreview(rawX, rawY, drag.originX, drag.originY)
      : undefined;
    let nextX = snapped ? snapped.x : snapToGrid ? Math.round(rawX / 16) * 16 : rawX;
    let nextY = snapped ? snapped.y : snapToGrid ? Math.round(rawY / 16) * 16 : rawY;
    nextX = Math.max(8, Math.min(Math.max(8, viewport.width - 88), nextX));
    nextY = Math.max(36, Math.min(Math.max(36, viewport.height - 104), nextY));
    drag.lastX = nextX;
    drag.lastY = nextY;
    setDragPos({ x: nextX, y: nextY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    const wasDrag = drag.moved;
    const finalX = drag.lastX;
    const finalY = drag.lastY;
    dragRef.current = null;
    setDragPos(null);
    if (wasDrag) {
      onMove(finalX, finalY);
    } else {
      onDragCancel?.();
      onOpen();
    }
  };

  return (
    <button
      type="button"
      draggable={false}
      onDragStart={(e) => e.preventDefault()}
      onContextMenu={onContextMenu}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={(e) => {
        if (dragRef.current?.pointerId === e.pointerId) {
          dragRef.current = null;
          setDragPos(null);
          onDragCancel?.();
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      style={{ left: dragPos ? dragPos.x : x, top: dragPos ? dragPos.y : y }}
      className={`group fixed flex w-20 flex-col items-center gap-1.5 rounded-xl p-1.5 ${
        isDragging
          ? 'z-[40] cursor-grabbing opacity-95 scale-[1.06] drop-shadow-xl'
          : 'z-[5] cursor-default transition-[left,top,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95'
      }`}
    >
      <div className={isDragging ? '' : 'transition-transform group-hover:scale-105'}>
        {icon}
      </div>
      <span
        className={`rounded px-1.5 py-0.5 text-[11.5px] font-medium leading-tight max-w-full truncate ${
          isDark ? 'text-white' : 'text-slate-900 bg-white/45 backdrop-blur-sm'
        }`}
        style={
          isDark ? { textShadow: 'var(--os-desktop-label-shadow)' } : undefined
        }
      >
        {label}
      </span>
    </button>
  );
}

function CtxItem({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full rounded-md px-2.5 py-1.5 text-left transition-colors hover:bg-[var(--os-accent)] hover:text-white whitespace-nowrap"
    >
      {label}
    </button>
  );
}
