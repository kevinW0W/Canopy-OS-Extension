export type BuiltInAppId =
  | 'finder'
  | 'appstore'
  | 'themes'
  | 'notes'
  | 'calculator'
  | 'terminal'
  | 'settings'
  | 'browser';

export type AppCategory = 'Productivity' | 'Design' | 'Development' | 'Media' | 'Reference';

export interface InstalledWebApp {
  id: string;
  name: string;
  url: string;
  description: string;
  category: AppCategory;
  iconBg: string;
  iconGlyph: string; // lucide key or single/double letter monogram
  iconUrl?: string;
  useSiteIcon?: boolean;
  openMode: 'window' | 'tab';
  pinnedToDock: boolean;
  showOnDesktop: boolean;
  isBuiltInCatalog?: boolean;
  installedAt: string;
}

export interface BrowserTabSeed {
  id: string;
  history: string[];
  historyIndex: number;
  customTitle?: string;
  pinned?: boolean;
}

export interface DesktopWindow {
  id: string;
  appId: BuiltInAppId | `webapp:${string}`;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  zIndex: number;
  isMinimized: boolean;
  isMaximized: boolean;
  isFullScreen?: boolean;
  animState?: 'opening' | 'closing' | 'minimizing' | 'restoring';
  prevBounds?: { x: number; y: number; width: number; height: number };
  payload?: {
    url?: string;
    name?: string;
    webAppId?: string;
    settingsTab?: string;
    finderSection?: string;
    initialTabs?: BrowserTabSeed[];
  };
}

export type WidgetType =
  | 'clock'
  | 'calendar'
  | 'notes'
  | 'tasks'
  | 'focus'
  | 'bookmarks'
  | 'weather'
  | 'ambient'
  | 'search';

export type WidgetSize = 'sm' | 'md' | 'lg';

export interface DesktopWidget {
  id: string;
  type: WidgetType;
  title: string;
  x: number;
  y: number;
  size: WidgetSize;
  config?: {
    clockStyle?: 'digital' | 'analog';
    showSeconds?: boolean;
    city?: string;
    latitude?: number;
    longitude?: number;
    autoLocation?: boolean;
    quickNote?: string;
  };
}

export interface DesktopTheme {
  id: string;
  name: string;
  description: string;
  author: string;
  mode: 'light' | 'dark';
  wallpaper: string; // image URL/path or CSS gradient starting with linear-gradient/radial-gradient
  accentColor: string;
  glassBlur: number; // px
  windowRadius: number; // px
  dockStyle: 'frosted' | 'tinted' | 'clear';
  isCustom?: boolean;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  updatedAt: string;
}

export interface TaskItem {
  id: string;
  text: string;
  done: boolean;
}

export interface BookmarkItem {
  id: string;
  title: string;
  url: string;
  color: string;
}

export type SearchEngine = 'google' | 'duckduckgo' | 'bing' | 'brave' | 'perplexity';

export interface DesktopSettings {
  windowStyle: 'macos' | 'windows';
  use24HourClock: boolean;
  showDesktopIcons: boolean;
  dockMagnification: boolean;
  dockAutoHide: boolean;
  snapWidgetsToGrid: boolean;
  searchEngine: SearchEngine;
  weatherUnit: 'C' | 'F';
  userName: string;
  accentOverride: string | null;
  brightness?: number;
  reduceMotion?: boolean;
  autoLocation?: boolean;
  locationCity?: string;
  locationLat?: number;
  locationLon?: number;
  ignoreIframeHeaders?: boolean;
}

export interface DesktopState {
  activeThemeId: string;
  customThemes: DesktopTheme[];
  installedApps: InstalledWebApp[];
  widgets: DesktopWidget[];
  notes: NoteItem[];
  tasks: TaskItem[];
  bookmarks: BookmarkItem[];
  settings: DesktopSettings;
  desktopIconPositions?: Record<string, { x: number; y: number }>;
  startPageAppOrder?: string[];
  dockBuiltInOrder?: string[];
  dockWebAppOrder?: string[];
  hasSeenWelcomeHint: boolean;
}
