import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BUILT_IN_APPS,
  BUILT_IN_THEMES,
  INITIAL_STATE,
  WIDGET_CATALOG,
} from './data/catalog';
import { detectCurrentLocation } from './lib/location';
import { prefersReducedMotion } from './lib/useAnimatedPresence';
import {
  clearDesktopState,
  hydrateFromChromeStorage,
  loadDesktopStateSync,
  saveDesktopState,
} from './lib/storage';
import {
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
  const [wallpaperFailed, setWallpaperFailed] = useState(false);
  const zCounter = useRef(10);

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

  // Dismiss desktop context menu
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
        if (w.isMaximized && w.prevBounds) {
          return {
            ...w,
            isMaximized: false,
            ...w.prevBounds,
            prevBounds: undefined,
            zIndex: nextZ(),
          };
        }
        return {
          ...w,
          isMaximized: true,
          prevBounds: { x: w.x, y: w.y, width: w.width, height: w.height },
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
    (id: string, width: number, height: number) => {
      setWindows((prev) =>
        prev.map((w) => (w.id === id ? { ...w, width, height } : w))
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
      const idx = prev.widgets.length;
      const x = Math.min(window.innerWidth - 270, 32 + (idx % 3) * 260);
      const y = Math.min(window.innerHeight - 220, 52 + Math.floor(idx / 3) * 184);
      return {
        ...prev,
        widgets: [
          ...prev.widgets,
          {
            id: `w-${type}-${Date.now()}`,
            type,
            title: meta.name,
            x,
            y,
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
        if ((e.target as HTMLElement).closest('[role="dialog"], header, nav')) {
          return;
        }
        e.preventDefault();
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
          referrerPolicy="no-referrer"
          onError={() => setWallpaperFailed(true)}
          style={{ filter: `brightness(${state.settings.brightness ?? 1})` }}
          className="pointer-events-none fixed inset-0 h-full w-full object-cover transition-[filter] duration-150"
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
      />

      {/* Desktop Widgets */}
      <div className="fixed inset-0 z-[10] pointer-events-none">
        {state.widgets.map((widget) => (
          <div key={widget.id} className="pointer-events-auto">
            <DesktopWidgetCard
              widget={widget}
              isEditing={isEditingWidgets}
              snapToGrid={state.settings.snapWidgetsToGrid}
              use24HourClock={state.settings.use24HourClock}
              weatherUnit={state.settings.weatherUnit}
              searchEngine={state.settings.searchEngine}
              tasks={state.tasks}
              bookmarks={state.bookmarks}
              onMove={(id, x, y) =>
                setState((prev) => ({
                  ...prev,
                  widgets: prev.widgets.map((w) =>
                    w.id === id ? { ...w, x, y } : w
                  ),
                }))
              }
              onUpdateWidget={(id, patch) =>
                setState((prev) => ({
                  ...prev,
                  widgets: prev.widgets.map((w) =>
                    w.id === id ? { ...w, ...patch } : w
                  ),
                }))
              }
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
              onApplyLocation={applyLocation}
            />
          </div>
        ))}
      </div>

      {/* Desktop icons (right rail) */}
      {state.settings.showDesktopIcons && (
        <div className="fixed top-12 right-5 z-[5] flex flex-col items-center gap-4">
          <DesktopShortcut
            label="App Store"
            isDark={activeTheme.mode === 'dark'}
            icon={<BuiltInAppIcon appId="appstore" size={50} />}
            onOpen={() => launchBuiltIn('appstore')}
          />
          <DesktopShortcut
            label="Themes"
            isDark={activeTheme.mode === 'dark'}
            icon={<BuiltInAppIcon appId="themes" size={50} />}
            onOpen={() => launchBuiltIn('themes')}
          />
          {desktopWebApps.map((app) => (
            <DesktopShortcut
              key={app.id}
              label={app.name}
              isDark={activeTheme.mode === 'dark'}
              icon={<WebAppIcon app={app} size={50} />}
              onOpen={() => launchWebApp(app)}
            />
          ))}
        </div>
      )}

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

          {typeof win.appId === 'string' &&
            win.appId.startsWith('webapp:') &&
            win.payload?.url && (
              <WebViewerApp
                initialUrl={win.payload.url}
                title={win.payload.name ?? win.title}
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
    </div>
  );
}

function DesktopShortcut({
  label,
  icon,
  isDark,
  onOpen,
}: {
  label: string;
  icon: React.ReactNode;
  isDark: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-20 flex-col items-center gap-1.5 rounded-xl p-1.5 transition-transform active:scale-95"
    >
      <div className="transition-transform group-hover:scale-105">{icon}</div>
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
