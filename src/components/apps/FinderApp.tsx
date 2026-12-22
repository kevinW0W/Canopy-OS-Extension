import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  ExternalLink,
  Folder,
  LayoutGrid,
  Palette,
  Puzzle,
} from 'lucide-react';
import { BUILT_IN_APPS } from '../../data/catalog';
import { safeUrl } from '../../lib/storage';
import {
  BookmarkItem,
  BuiltInAppId,
  DesktopTheme,
  DesktopWidget,
  InstalledWebApp,
} from '../../types';
import { BuiltInAppIcon, SiteFavicon, WebAppIcon } from '../AppIcon';

interface FinderAppProps {
  installedApps: InstalledWebApp[];
  widgets: DesktopWidget[];
  themes: DesktopTheme[];
  bookmarks: BookmarkItem[];
  activeThemeId: string;
  initialSection?: string;
  onLaunchBuiltIn: (appId: BuiltInAppId, payload?: { settingsTab?: string }) => void;
  onLaunchWebApp: (app: InstalledWebApp) => void;
  onSelectTheme: (id: string) => void;
  onOpenWidgetGallery: () => void;
  onOpenUrl?: (url: string) => void;
}

type Section = 'apps' | 'widgets' | 'themes' | 'bookmarks';

export function FinderApp({
  installedApps,
  widgets,
  themes,
  bookmarks,
  activeThemeId,
  initialSection,
  onLaunchBuiltIn,
  onLaunchWebApp,
  onSelectTheme,
  onOpenWidgetGallery,
  onOpenUrl,
}: FinderAppProps) {
  const [section, setSection] = useState<Section>(
    (initialSection as Section) || 'apps'
  );
  useEffect(() => {
    if (initialSection) setSection(initialSection as Section);
  }, [initialSection]);

  return (
    <div className="flex h-full min-h-0">
      <aside className="flex w-44 shrink-0 flex-col gap-0.5 border-r border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-2.5 text-[12.5px]">
        <div className="px-2 pb-1 text-[10.5px] font-semibold text-[var(--os-text-muted)]">
          Favorites
        </div>
        <NavRow
          icon={<Folder size={14} />}
          label="Applications"
          active={section === 'apps'}
          onClick={() => setSection('apps')}
        />
        <NavRow
          icon={<LayoutGrid size={14} />}
          label="Widgets"
          active={section === 'widgets'}
          onClick={() => setSection('widgets')}
        />
        <NavRow
          icon={<Palette size={14} />}
          label="Themes"
          active={section === 'themes'}
          onClick={() => setSection('themes')}
        />
        <NavRow
          icon={<Bookmark size={14} />}
          label="Bookmarks"
          active={section === 'bookmarks'}
          onClick={() => setSection('bookmarks')}
        />

        <div className="mt-4 px-2 pb-1 text-[10.5px] font-semibold text-[var(--os-text-muted)]">
          System
        </div>
        <NavRow
          icon={<Puzzle size={14} />}
          label="Extension"
          active={false}
          onClick={() => onLaunchBuiltIn('settings', { settingsTab: 'extension' })}
        />
      </aside>

      <div className="os-scroll flex-1 overflow-y-auto p-5">
        {section === 'apps' && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display mb-3 text-[15px] font-semibold">
                System Apps
              </h2>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                {BUILT_IN_APPS.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => onLaunchBuiltIn(app.id)}
                    className="flex flex-col items-center gap-2 rounded-xl p-3 transition-colors hover:bg-black/5 dark:hover:bg-white/8"
                  >
                    <BuiltInAppIcon appId={app.id} size={48} />
                    <span className="text-[12px] font-medium truncate max-w-full">
                      {app.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[var(--os-divider)] pt-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-[15px] font-semibold">
                  Installed Web Apps
                </h2>
                <button
                  type="button"
                  onClick={() => onLaunchBuiltIn('appstore')}
                  className="text-[12px] font-medium text-[var(--os-accent)] hover:underline"
                >
                  Open App Store
                </button>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                {installedApps.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => onLaunchWebApp(app)}
                    className="flex flex-col items-center gap-2 rounded-xl p-3 transition-colors hover:bg-black/5 dark:hover:bg-white/8"
                  >
                    <WebAppIcon app={app} size={48} />
                    <span className="text-[12px] font-medium truncate max-w-full">
                      {app.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {section === 'widgets' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[16px] font-semibold">
                Active Desktop Widgets ({widgets.length})
              </h2>
              <button
                type="button"
                onClick={onOpenWidgetGallery}
                className="rounded-lg px-3 py-1.5 text-[12px] font-medium text-white"
                style={{ backgroundColor: 'var(--os-accent)' }}
              >
                Manage Widgets
              </button>
            </div>
            <div className="divide-y divide-[var(--os-divider)] rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)]">
              {widgets.map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between px-4 py-2.5 text-[13px]"
                >
                  <span className="font-medium">{w.title}</span>
                  <span className="font-mono-num text-[11.5px] text-[var(--os-text-muted)]">
                    Size {w.size.toUpperCase()} · ({w.x}, {w.y})
                  </span>
                </div>
              ))}
              {widgets.length === 0 && (
                <div className="px-4 py-8 text-center text-[12.5px] text-[var(--os-text-muted)]">
                  No widgets on your desktop.
                </div>
              )}
            </div>
          </div>
        )}

        {section === 'themes' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[16px] font-semibold">
                Installed Themes ({themes.length})
              </h2>
              <button
                type="button"
                onClick={() => onLaunchBuiltIn('themes')}
                className="text-[12px] font-medium text-[var(--os-accent)] hover:underline"
              >
                Open Theme Studio
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {themes.map((theme) => {
                const isImg =
                  theme.wallpaper.startsWith('/') ||
                  theme.wallpaper.startsWith('http') ||
                  theme.wallpaper.startsWith('data:');
                const active = theme.id === activeThemeId;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onSelectTheme(theme.id)}
                    className={`overflow-hidden rounded-xl border text-left transition-colors ${
                      active ? 'border-[var(--os-accent)] ring-1 ring-[var(--os-accent)]' : 'border-[var(--os-divider)]'
                    }`}
                  >
                    <div
                      className="h-20 w-full bg-cover bg-center"
                      style={
                        isImg
                          ? { backgroundImage: `url("${theme.wallpaper}")` }
                          : { background: theme.wallpaper }
                      }
                    />
                    <div className="bg-[var(--os-glass-surface)] px-2.5 py-2">
                      <div className="text-[12px] font-semibold truncate">{theme.name}</div>
                      <div className="text-[10.5px] text-[var(--os-text-muted)]">
                        {active ? 'Active' : theme.mode}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {section === 'bookmarks' && (
          <div className="space-y-3">
            <h2 className="font-display text-[16px] font-semibold">
              Bookmarks ({bookmarks.length})
            </h2>
            <div className="divide-y divide-[var(--os-divider)] rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)]">
              {bookmarks.map((bm) => (
                <a
                  key={bm.id}
                  href={safeUrl(bm.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    if (onOpenUrl && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                      e.preventDefault();
                      onOpenUrl(safeUrl(bm.url));
                    }
                  }}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px] hover:bg-black/5 dark:hover:bg-white/6"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/95 shadow-sm ring-1 ring-black/5">
                      <SiteFavicon
                        url={bm.url}
                        alt={bm.title}
                        size={15}
                        fallbackColor={bm.color}
                      />
                    </span>
                    <span className="font-medium truncate">{bm.title}</span>
                    <span className="text-[11.5px] text-[var(--os-text-muted)] truncate">
                      {bm.url}
                    </span>
                  </div>
                  <ExternalLink size={13} className="shrink-0 opacity-60" />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function NavRow({
  icon,
  label,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-medium transition-colors whitespace-nowrap ${
        active
          ? 'bg-[var(--os-accent)] text-white'
          : 'text-[var(--os-text)] hover:bg-black/5 dark:hover:bg-white/8'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
