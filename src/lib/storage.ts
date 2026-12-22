import { INITIAL_STATE } from '../data/catalog';
import { DesktopState } from '../types';

const STORAGE_KEY = 'canopy_desktop_state_v1';

interface ChromeStorageArea {
  get: (keys: string[], callback: (result: Record<string, unknown>) => void) => void;
  set: (items: Record<string, unknown>, callback?: () => void) => void;
}

function getChromeStorage(): ChromeStorageArea | null {
  try {
    const g = globalThis as unknown as {
      chrome?: { storage?: { local?: ChromeStorageArea } };
    };
    return g.chrome?.storage?.local ?? null;
  } catch {
    return null;
  }
}

export function isExtensionContext(): boolean {
  return getChromeStorage() !== null;
}

function mergeWithInitial(raw: Partial<DesktopState> | null | undefined): DesktopState {
  if (!raw || typeof raw !== 'object') return INITIAL_STATE;
  return {
    activeThemeId:
      typeof raw.activeThemeId === 'string'
        ? raw.activeThemeId
        : INITIAL_STATE.activeThemeId,
    customThemes: Array.isArray(raw.customThemes) ? raw.customThemes : [],
    installedApps: Array.isArray(raw.installedApps)
      ? raw.installedApps
      : INITIAL_STATE.installedApps,
    widgets: Array.isArray(raw.widgets) ? raw.widgets : INITIAL_STATE.widgets,
    notes: Array.isArray(raw.notes) ? raw.notes : INITIAL_STATE.notes,
    tasks: Array.isArray(raw.tasks) ? raw.tasks : INITIAL_STATE.tasks,
    bookmarks: Array.isArray(raw.bookmarks) ? raw.bookmarks : INITIAL_STATE.bookmarks,
    settings: {
      ...INITIAL_STATE.settings,
      ...(raw.settings ?? {}),
    },
    desktopIconPositions:
      raw.desktopIconPositions && typeof raw.desktopIconPositions === 'object'
        ? raw.desktopIconPositions
        : INITIAL_STATE.desktopIconPositions,
    hasSeenWelcomeHint: Boolean(raw.hasSeenWelcomeHint),
  };
}

export function loadDesktopStateSync(): DesktopState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    return mergeWithInitial(JSON.parse(raw) as Partial<DesktopState>);
  } catch {
    return INITIAL_STATE;
  }
}

export function hydrateFromChromeStorage(
  onHydrate: (state: DesktopState) => void
): void {
  const storage = getChromeStorage();
  if (!storage) return;
  try {
    storage.get([STORAGE_KEY], (res) => {
      const value = res?.[STORAGE_KEY] as Partial<DesktopState> | undefined;
      if (value) {
        onHydrate(mergeWithInitial(value));
      }
    });
  } catch {
    // Fallback silently to localStorage already loaded
  }
}

export function saveDesktopState(state: DesktopState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors (e.g. oversized custom wallpaper data URLs)
  }
  const storage = getChromeStorage();
  if (storage) {
    try {
      storage.set({ [STORAGE_KEY]: state });
    } catch {
      // Ignore extension storage failures
    }
  }
}

export function clearDesktopState(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  const storage = getChromeStorage();
  if (storage) {
    try {
      storage.set({ [STORAGE_KEY]: INITIAL_STATE });
    } catch {
      // ignore
    }
  }
}

export function triggerJsonDownload(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function safeUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function isValidWebUrl(input: string): boolean {
  try {
    const u = new URL(safeUrl(input));
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}
