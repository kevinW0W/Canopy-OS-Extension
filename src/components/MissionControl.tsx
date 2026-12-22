import React, { useEffect } from 'react';
import { LayoutGrid, Plus, X } from 'lucide-react';
import { useAnimatedPresence } from '../lib/useAnimatedPresence';
import { BuiltInAppId, DesktopTheme, DesktopWindow, InstalledWebApp } from '../types';
import { BuiltInAppIcon, WebAppIcon } from './AppIcon';

interface MissionControlProps {
  open: boolean;
  onClose: () => void;
  windows: DesktopWindow[];
  themes: DesktopTheme[];
  activeThemeId: string;
  installedApps: InstalledWebApp[];
  onFocusWindow: (id: string) => void;
  onCloseWindow: (id: string) => void;
  onSelectTheme: (themeId: string) => void;
  onLaunchBuiltIn: (appId: BuiltInAppId) => void;
  onOpenWidgetGallery: () => void;
}

function themeThumbStyle(wallpaper: string): React.CSSProperties {
  const isImage =
    wallpaper.startsWith('/') ||
    wallpaper.startsWith('http') ||
    wallpaper.startsWith('data:');
  return isImage
    ? {
        backgroundImage: `url("${wallpaper}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }
    : { background: wallpaper };
}

export function MissionControl({
  open,
  onClose,
  windows,
  themes,
  activeThemeId,
  installedApps,
  onFocusWindow,
  onCloseWindow,
  onSelectTheme,
  onLaunchBuiltIn,
  onOpenWidgetGallery,
}: MissionControlProps) {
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

  const { rendered, exiting } = useAnimatedPresence(open, 170);

  if (!rendered) return null;

  return (
    <div
      role="dialog"
      aria-label="Mission Control"
      onMouseDown={onClose}
      className="fixed inset-0 z-[1180] flex flex-col text-white"
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 -z-10 bg-slate-950/55 backdrop-blur-xl ${
          exiting ? 'animate-os-backdrop-out' : 'animate-os-backdrop-in'
        }`}
      />
      {/* Spaces / Theme Strip across the top */}
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className={`flex flex-col items-center border-b border-white/10 bg-black/25 px-6 pt-10 pb-5 ${
          exiting ? 'animate-os-backdrop-out' : 'animate-os-backdrop-in'
        }`}
      >
        <div className="mb-3 flex w-full max-w-5xl items-center justify-between">
          <span className="font-display text-[13px] font-semibold text-white/90">
            Desktop Spaces
          </span>
          <span className="text-[11.5px] text-white/55">
            Click a space to switch theme · Esc to exit
          </span>
        </div>

        <div className="os-scroll flex w-full max-w-5xl items-center gap-3 overflow-x-auto pb-1">
          {themes.map((theme) => {
            const active = theme.id === activeThemeId;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => onSelectTheme(theme.id)}
                className="group flex shrink-0 flex-col items-center gap-1.5"
              >
                <div
                  style={themeThumbStyle(theme.wallpaper)}
                  className={`h-[68px] w-[116px] rounded-lg transition-transform duration-150 group-hover:scale-[1.04] ${
                    active
                      ? 'ring-2 ring-white ring-offset-2 ring-offset-black/40 shadow-lg'
                      : 'opacity-80 ring-1 ring-white/20 group-hover:opacity-100'
                  }`}
                />
                <span
                  className={`max-w-[116px] truncate text-[11px] font-medium ${
                    active ? 'text-white' : 'text-white/65 group-hover:text-white'
                  }`}
                >
                  {theme.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Open windows Exposé grid */}
      <div
        className={`os-scroll flex flex-1 flex-col items-center justify-center overflow-y-auto px-8 py-10 ${
          exiting ? 'animate-os-backdrop-out' : 'animate-os-backdrop-in'
        }`}
      >
        {windows.length === 0 ? (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="flex flex-col items-center gap-4 text-center"
          >
            <div className="font-display text-[22px] font-semibold tracking-tight text-white">
              Clean Desktop
            </div>
            <p className="max-w-sm text-[13px] text-white/65">
              No windows are currently open. Jump straight into an app or customize your widgets.
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLaunchBuiltIn('appstore');
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-white/15 px-4 py-2 text-[12.5px] font-medium text-white transition-colors hover:bg-white/25"
              >
                <Plus size={14} />
                Install Web App
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenWidgetGallery();
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-white/15 px-4 py-2 text-[12.5px] font-medium text-white transition-colors hover:bg-white/25"
              >
                <LayoutGrid size={14} />
                Add Widgets
              </button>
            </div>
          </div>
        ) : (
          <div className="grid w-full max-w-5xl grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {windows.map((win) => {
              const webApp =
                typeof win.appId === 'string' && win.appId.startsWith('webapp:')
                  ? installedApps.find((a) => `webapp:${a.id}` === win.appId)
                  : undefined;

              return (
                <div
                  key={win.id}
                  onMouseDown={(e) => e.stopPropagation()}
                  className="group relative flex flex-col items-center gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onFocusWindow(win.id);
                      onClose();
                    }}
                    className="flex h-44 w-full flex-col items-center justify-center gap-3 rounded-2xl border border-white/20 bg-white/12 p-5 shadow-2xl transition-all duration-150 group-hover:scale-[1.03] group-hover:border-white/45 group-hover:bg-white/18"
                  >
                    {webApp ? (
                      <WebAppIcon app={webApp} size={56} />
                    ) : (
                      <BuiltInAppIcon
                        appId={
                          (typeof win.appId === 'string' && !win.appId.startsWith('webapp:')
                            ? win.appId
                            : 'browser') as BuiltInAppId
                        }
                        size={56}
                      />
                    )}
                    <div className="min-w-0 text-center">
                      <div className="font-display text-[14px] font-semibold text-white truncate max-w-[200px]">
                        {win.title}
                      </div>
                      <div className="text-[11px] text-white/60">
                        {win.isMinimized ? 'Minimized · Click to restore' : 'Open · Click to focus'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-label={`Close ${win.title}`}
                    onClick={() => onCloseWindow(win.id)}
                    className="absolute top-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white/80 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-rose-500 hover:text-white"
                  >
                    <X size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
