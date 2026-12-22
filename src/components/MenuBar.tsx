import React, { useEffect, useRef, useState } from 'react';
import {
  Headphones,
  Layers,
  LayoutGrid,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { ambientAudio } from '../lib/audio';
import { BuiltInAppId, DesktopSettings, DesktopTheme, TaskItem } from '../types';
import { CalendarPopover } from './CalendarPopover';
import { ControlCenter } from './ControlCenter';

interface MenuBarProps {
  activeWindowTitle: string;
  activeTheme: DesktopTheme;
  allThemes: DesktopTheme[];
  settings: DesktopSettings;
  isEditingWidgets: boolean;
  onToggleEditWidgets: () => void;
  onOpenMissionControl: () => void;
  onOpenAbout: () => void;
  onOpenSpotlight: () => void;
  onOpenApp: (appId: BuiltInAppId, payload?: { settingsTab?: string; finderSection?: string }) => void;
  onCreateNote: () => void;
  onSelectTheme: (themeId: string) => void;
  onCycleWallpaper: () => void;
  onUpdateSettings: (patch: Partial<DesktopSettings>) => void;
  onApplyLocation: (loc: {
    city: string;
    latitude: number;
    longitude: number;
    autoLocation: boolean;
  }) => void;
  onArrangeWindows: (mode: 'cascade' | 'tile' | 'snapLeft' | 'snapRight' | 'minimizeAll' | 'closeAll') => void;
  onOpenWidgetGallery: () => void;
  onResetDesktop: () => void;
  tasks: TaskItem[];
  onAddTask: (text: string) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
}

type OpenMenu = 'canopy' | 'file' | 'view' | 'window' | 'control' | 'calendar' | null;

export function MenuBar({
  activeWindowTitle,
  activeTheme,
  allThemes,
  settings,
  isEditingWidgets,
  onToggleEditWidgets,
  onOpenMissionControl,
  onOpenAbout,
  onOpenSpotlight,
  onOpenApp,
  onCreateNote,
  onSelectTheme,
  onCycleWallpaper,
  onUpdateSettings,
  onApplyLocation,
  onArrangeWindows,
  onOpenWidgetGallery,
  onResetDesktop,
  tasks,
  onAddTask,
  onToggleTask,
  onDeleteTask,
}: MenuBarProps) {
  const [ambientPlaying, setAmbientPlaying] = useState(() => ambientAudio.isPlaying());

  useEffect(() => {
    return ambientAudio.subscribe(() => {
      setAmbientPlaying(ambientAudio.isPlaying());
    });
  }, []);

  const toggleAmbient = async () => {
    await ambientAudio.setPlaying(!ambientPlaying);
  };

  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [now, setNow] = useState(() => new Date());
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!openMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [openMenu]);

  const dateLabel = now.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const timeLabel = now.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: !settings.use24HourClock,
  });

  const toggleMenu = (menu: OpenMenu) =>
    setOpenMenu((prev) => (prev === menu ? null : menu));

  const runAction = (fn: () => void) => {
    setOpenMenu(null);
    fn();
  };

  const toggleLightDark = () => {
    const targetMode = activeTheme.mode === 'dark' ? 'light' : 'dark';
    const match = allThemes.find((t) => t.mode === targetMode);
    if (match) onSelectTheme(match.id);
  };

  const effectiveAccent = settings.accentOverride || activeTheme.accentColor;

  return (
    <header
      ref={barRef}
      className="os-glass-menubar fixed top-0 right-0 left-0 z-[1000] flex h-7 items-center justify-between px-3 text-[12.5px] font-medium"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Left menus */}
      <div className="flex items-center gap-0.5 min-w-0">
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleMenu('canopy')}
            aria-label="Canopy menu"
            className={`flex h-6 items-center gap-1.5 rounded px-2 transition-colors whitespace-nowrap shrink-0 ${
              openMenu === 'canopy' ? 'bg-black/10 dark:bg-white/15' : 'hover:bg-black/8 dark:hover:bg-white/12'
            }`}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M4 17C4 11.477 7.582 7 12 7C16.418 7 20 11.477 20 17"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path
                d="M8 17C8 13.686 9.79 11 12 11C14.21 11 16 13.686 16 17"
                stroke="currentColor"
                strokeOpacity="0.65"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <circle cx="12" cy="17" r="1.6" fill="currentColor" />
            </svg>
          </button>

          {openMenu === 'canopy' && (
            <div className="os-glass-popover animate-os-popover absolute top-7 left-0 w-56 rounded-lg p-1.5 text-[12.5px] text-[var(--os-text)]">
              <MenuItem
                label="About Canopy"
                onClick={() => runAction(onOpenAbout)}
              />
              <MenuDivider />
              <MenuItem
                label="Settings…"
                shortcut={settings.windowStyle === 'windows' ? 'Ctrl+,' : '⌘,'}
                onClick={() =>
                  runAction(() => onOpenApp('settings', { settingsTab: 'appearance' }))
                }
              />
              <MenuItem
                label="App Store…"
                onClick={() => runAction(() => onOpenApp('appstore'))}
              />
              <MenuItem
                label="Themes…"
                onClick={() => runAction(() => onOpenApp('themes'))}
              />
              <MenuDivider />
              <MenuItem
                label="Reset Desktop Layout"
                onClick={() => runAction(onResetDesktop)}
              />
            </div>
          )}
        </div>

        <span className="font-display px-2 font-semibold whitespace-nowrap shrink-0 truncate max-w-[160px]">
          {activeWindowTitle}
        </span>

        {/* File */}
        <div className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => toggleMenu('file')}
            className={`h-6 rounded px-2 transition-colors whitespace-nowrap shrink-0 ${
              openMenu === 'file' ? 'bg-black/10 dark:bg-white/15' : 'hover:bg-black/8 dark:hover:bg-white/12'
            }`}
          >
            File
          </button>
          {openMenu === 'file' && (
            <div className="os-glass-popover animate-os-popover absolute top-7 left-0 w-52 rounded-lg p-1.5 text-[var(--os-text)]">
              <MenuItem
                label="New Finder Window"
                onClick={() => runAction(() => onOpenApp('finder'))}
              />
              <MenuItem
                label="New Note"
                onClick={() => runAction(onCreateNote)}
              />
              <MenuDivider />
              <MenuItem
                label="Install Web App…"
                onClick={() => runAction(() => onOpenApp('appstore'))}
              />
              <MenuItem
                label="Add Widget…"
                onClick={() => runAction(onOpenWidgetGallery)}
              />
            </div>
          )}
        </div>

        {/* View */}
        <div className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => toggleMenu('view')}
            className={`h-6 rounded px-2 transition-colors whitespace-nowrap shrink-0 ${
              openMenu === 'view' ? 'bg-black/10 dark:bg-white/15' : 'hover:bg-black/8 dark:hover:bg-white/12'
            }`}
          >
            View
          </button>
          {openMenu === 'view' && (
            <div className="os-glass-popover animate-os-popover absolute top-7 left-0 w-56 rounded-lg p-1.5 text-[var(--os-text)]">
              <MenuItem
                label={isEditingWidgets ? 'Lock Widgets' : 'Edit Widgets'}
                onClick={() => runAction(onToggleEditWidgets)}
              />
              <MenuItem
                label={settings.showDesktopIcons ? 'Hide Desktop Icons' : 'Show Desktop Icons'}
                onClick={() =>
                  runAction(() =>
                    onUpdateSettings({ showDesktopIcons: !settings.showDesktopIcons })
                  )
                }
              />
              <MenuItem
                label={settings.dockAutoHide ? 'Keep Dock Visible' : 'Auto-Hide Dock'}
                onClick={() =>
                  runAction(() =>
                    onUpdateSettings({ dockAutoHide: !settings.dockAutoHide })
                  )
                }
              />
              <MenuDivider />
              <MenuItem
                label={`Switch to ${activeTheme.mode === 'dark' ? 'Light' : 'Dark'} Mode`}
                onClick={() => runAction(toggleLightDark)}
              />
              <MenuItem
                label="Next Wallpaper"
                onClick={() => runAction(onCycleWallpaper)}
              />
            </div>
          )}
        </div>

        {/* Window */}
        <div className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => toggleMenu('window')}
            className={`h-6 rounded px-2 transition-colors whitespace-nowrap shrink-0 ${
              openMenu === 'window' ? 'bg-black/10 dark:bg-white/15' : 'hover:bg-black/8 dark:hover:bg-white/12'
            }`}
          >
            Window
          </button>
          {openMenu === 'window' && (
            <div className="os-glass-popover animate-os-popover absolute top-7 left-0 w-52 rounded-lg p-1.5 text-[var(--os-text)]">
              <MenuItem
                label="Snap Left"
                onClick={() => runAction(() => onArrangeWindows('snapLeft'))}
              />
              <MenuItem
                label="Snap Right"
                onClick={() => runAction(() => onArrangeWindows('snapRight'))}
              />
              <MenuDivider />
              <MenuItem
                label="Tile Side by Side"
                onClick={() => runAction(() => onArrangeWindows('tile'))}
              />
              <MenuItem
                label="Cascade Windows"
                onClick={() => runAction(() => onArrangeWindows('cascade'))}
              />
              <MenuDivider />
              <MenuItem
                label="Minimize All"
                onClick={() => runAction(() => onArrangeWindows('minimizeAll'))}
              />
              <MenuItem
                label="Close All Windows"
                onClick={() => runAction(() => onArrangeWindows('closeAll'))}
              />
            </div>
          )}
        </div>
      </div>

      {/* Right utility controls */}
      <div className="flex items-center gap-1 shrink-0">
        {isEditingWidgets && (
          <button
            type="button"
            onClick={onToggleEditWidgets}
            className="h-5 rounded px-2 text-[11px] font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
            style={{ background: effectiveAccent }}
          >
            Done Editing
          </button>
        )}

        <button
          type="button"
          onClick={toggleAmbient}
          title={ambientPlaying ? 'Pause Ambient Sound' : 'Play Ambient Sound'}
          aria-label={ambientPlaying ? 'Pause Ambient Sound' : 'Play Ambient Sound'}
          className={`flex h-6 w-6 items-center justify-center rounded transition-colors ${
            ambientPlaying
              ? 'bg-[var(--os-accent-soft)] text-[var(--os-accent)]'
              : 'hover:bg-black/8 dark:hover:bg-white/12'
          }`}
        >
          <Headphones size={13.5} strokeWidth={2} />
        </button>

        <button
          type="button"
          onClick={onOpenMissionControl}
          title="Mission Control (F3 / Alt+M)"
          aria-label="Mission Control"
          className="flex h-6 w-6 items-center justify-center rounded transition-colors hover:bg-black/8 dark:hover:bg-white/12"
        >
          <Layers size={13.5} strokeWidth={2} />
        </button>

        <button
          type="button"
          onClick={onOpenWidgetGallery}
          title="Add widgets"
          aria-label="Add widgets"
          className="flex h-6 w-6 items-center justify-center rounded transition-colors hover:bg-black/8 dark:hover:bg-white/12"
        >
          <LayoutGrid size={13.5} strokeWidth={2} />
        </button>

        <button
          type="button"
          onClick={onOpenSpotlight}
          title="Spotlight Search (⌘K)"
          aria-label="Spotlight Search"
          className="flex h-6 w-6 items-center justify-center rounded transition-colors hover:bg-black/8 dark:hover:bg-white/12"
        >
          <Search size={13.5} strokeWidth={2} />
        </button>
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleMenu('control')}
            title="Control Center"
            aria-label="Control Center"
            className={`flex h-6 w-6 items-center justify-center rounded transition-colors ${
              openMenu === 'control' ? 'bg-black/10 dark:bg-white/15' : 'hover:bg-black/8 dark:hover:bg-white/12'
            }`}
          >
            <SlidersHorizontal size={13.5} strokeWidth={2} />
          </button>

          {openMenu === 'control' && (
            <ControlCenter
              activeTheme={activeTheme}
              allThemes={allThemes}
              settings={settings}
              isEditingWidgets={isEditingWidgets}
              onClose={() => setOpenMenu(null)}
              onSelectTheme={onSelectTheme}
              onCycleWallpaper={onCycleWallpaper}
              onUpdateSettings={onUpdateSettings}
              onApplyLocation={onApplyLocation}
              onToggleEditWidgets={onToggleEditWidgets}
              onOpenMissionControl={onOpenMissionControl}
              onOpenSpotlight={onOpenSpotlight}
              onOpenApp={onOpenApp}
              onArrangeWindows={onArrangeWindows}
            />
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => toggleMenu('calendar')}
            aria-label="Open calendar"
            aria-expanded={openMenu === 'calendar'}
            className={`font-mono-num flex h-6 items-center gap-1.5 rounded px-2 text-[12px] whitespace-nowrap shrink-0 transition-colors ${
              openMenu === 'calendar'
                ? 'bg-black/10 dark:bg-white/15'
                : 'hover:bg-black/8 dark:hover:bg-white/12'
            }`}
          >
            <span className="hidden sm:inline">{dateLabel}</span>
            <span>{timeLabel}</span>
          </button>

          {openMenu === 'calendar' && (
            <CalendarPopover
              use24HourClock={settings.use24HourClock}
              accentColor={effectiveAccent}
              tasks={tasks}
              onAddTask={onAddTask}
              onToggleTask={onToggleTask}
              onDeleteTask={onDeleteTask}
            />
          )}
        </div>
      </div>
    </header>
  );
}

function MenuItem({
  label,
  shortcut,
  onClick,
}: {
  label: string;
  shortcut?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[12.5px] transition-colors hover:bg-[var(--os-accent)] hover:text-white whitespace-nowrap"
    >
      <span>{label}</span>
      {shortcut && <span className="ml-4 text-[11px] opacity-65">{shortcut}</span>}
    </button>
  );
}

function MenuDivider() {
  return <div className="my-1 h-px bg-[var(--os-divider)]" />;
}
