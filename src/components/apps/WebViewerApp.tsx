import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  ExternalLink,
  Globe,
  Lock,
  Maximize2,
  Minimize2,
  Plus,
  RotateCw,
  Search,
  Star,
  X,
} from 'lucide-react';
import { SEARCH_ENGINE_URLS } from '../../data/catalog';
import {
  SearchSuggestion,
  fetchSearchSuggestions,
} from '../../lib/searchSuggest';
import { safeUrl } from '../../lib/storage';
import {
  BookmarkItem,
  BrowserTabSeed,
  InstalledWebApp,
  SearchEngine,
} from '../../types';
import { SiteFavicon, WebAppIcon } from '../AppIcon';

interface BrowserTab extends BrowserTabSeed {
  reloadKey: number;
}

interface WebViewerAppProps {
  windowId?: string;
  initialUrl?: string;
  initialTabs?: BrowserTabSeed[];
  incomingTabs?: BrowserTabSeed[];
  onConsumeIncomingTabs?: () => void;
  title: string;
  mode?: 'browser' | 'webapp';
  searchEngine?: SearchEngine;
  bookmarks?: BookmarkItem[];
  installedApps?: InstalledWebApp[];
  isFullScreen?: boolean;
  onToggleFullScreen?: () => void;
  onAddBookmark?: (title: string, url: string) => void;
  onDeleteBookmark?: (id: string) => void;
  onReorderBookmarks?: (next: BookmarkItem[]) => void;
  onReorderInstalledApps?: (next: InstalledWebApp[]) => void;
  onOpenInSafari?: (url: string) => void;
  onDetachTab?: (tab: BrowserTabSeed, clientX: number, clientY: number) => void;
  onMergeTabIntoWindow?: (
    targetWindowId: string,
    tab: BrowserTabSeed,
    shouldCloseSource: boolean
  ) => void;
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function resolveAddressInput(input: string, searchEngine: SearchEngine): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return safeUrl(trimmed);
  }
  const looksLikeUrl =
    !trimmed.includes(' ') &&
    (trimmed.includes('.') || /^localhost(:\d+)?(\/|$)/i.test(trimmed));
  if (looksLikeUrl) {
    const scheme = /^localhost/i.test(trimmed) ? 'http://' : 'https://';
    return safeUrl(`${scheme}${trimmed}`);
  }
  const engine = SEARCH_ENGINE_URLS[searchEngine] ?? SEARCH_ENGINE_URLS.google;
  return engine.url(trimmed);
}

function createTab(initialUrl = '', customTitle?: string): BrowserTab {
  const normalized = initialUrl ? safeUrl(initialUrl) : '';
  return {
    id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    history: [normalized],
    historyIndex: 0,
    reloadKey: 0,
    customTitle,
  };
}

function toTabSeed(tab: BrowserTab): BrowserTabSeed {
  return {
    id: tab.id,
    history: [...tab.history],
    historyIndex: tab.historyIndex,
    customTitle: tab.customTitle,
    pinned: tab.pinned,
  };
}

function renderHighlightedSuggestion(suggestion: string, query: string) {
  const q = query.trim();
  if (!q) return <span>{suggestion}</span>;
  const lowerS = suggestion.toLowerCase();
  const lowerQ = q.toLowerCase();
  if (lowerS.startsWith(lowerQ)) {
    return (
      <>
        <span>{suggestion.slice(0, q.length)}</span>
        <span className="font-semibold">{suggestion.slice(q.length)}</span>
      </>
    );
  }
  return <span className="font-semibold">{suggestion}</span>;
}

function findDropTargetTabBar(
  clientX: number,
  clientY: number,
  excludeWindowId?: string
): string | null {
  const bars = document.querySelectorAll<HTMLElement>('[data-safari-tabbar]');
  for (const bar of bars) {
    const winId = bar.getAttribute('data-safari-tabbar');
    if (!winId || winId === excludeWindowId) continue;
    const rect = bar.getBoundingClientRect();
    const pad = 16;
    if (
      clientX >= rect.left - pad &&
      clientX <= rect.right + pad &&
      clientY >= rect.top - pad &&
      clientY <= rect.bottom + pad
    ) {
      return winId;
    }
  }
  return null;
}

function highlightDropTargetBar(targetWindowId: string | null) {
  const bars = document.querySelectorAll<HTMLElement>('[data-safari-tabbar]');
  for (const bar of bars) {
    const winId = bar.getAttribute('data-safari-tabbar');
    if (targetWindowId && winId === targetWindowId) {
      bar.setAttribute('data-drop-active', 'true');
    } else {
      bar.removeAttribute('data-drop-active');
    }
  }
}

export function WebViewerApp({
  windowId,
  initialUrl = '',
  initialTabs,
  incomingTabs,
  onConsumeIncomingTabs,
  title,
  mode = 'webapp',
  searchEngine = 'google',
  bookmarks = [],
  installedApps = [],
  isFullScreen = false,
  onToggleFullScreen,
  onAddBookmark,
  onDeleteBookmark,
  onReorderBookmarks,
  onReorderInstalledApps,
  onOpenInSafari,
  onDetachTab,
  onMergeTabIntoWindow,
}: WebViewerAppProps) {
  const isSafari = mode === 'browser';

  const [tabs, setTabs] = useState<BrowserTab[]>(() => {
    if (initialTabs && initialTabs.length > 0) {
      return initialTabs.map((s) => ({ ...s, reloadKey: 0 }));
    }
    return [createTab(initialUrl, isSafari ? undefined : title)];
  });
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0]?.id ?? '');
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  const activeUrl = activeTab.history[activeTab.historyIndex] ?? '';

  // Split View state (right pane can display any other tab or its own independent page)
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splitRatio, setSplitRatio] = useState(0.5);
  const [secondaryTabId, setSecondaryTabId] = useState<string | null>(null);
  const [activePane, setActivePane] = useState<'primary' | 'secondary'>('primary');
  const [resizingSplit, setResizingSplit] = useState(false);
  const splitContainerRef = useRef<HTMLDivElement>(null);

  const secondaryTab = useMemo(() => {
    if (!splitEnabled) return null;
    if (secondaryTabId) {
      const found = tabs.find((t) => t.id === secondaryTabId);
      if (found) return found;
    }
    return tabs.find((t) => t.id !== activeTab.id) ?? null;
  }, [splitEnabled, secondaryTabId, tabs, activeTab.id]);

  const focusedTab =
    splitEnabled && activePane === 'secondary' && secondaryTab
      ? secondaryTab
      : activeTab;
  const focusedUrl = focusedTab.history[focusedTab.historyIndex] ?? '';

  const [urlInput, setUrlInput] = useState(focusedUrl);
  const [focusedInput, setFocusedInput] = useState<'toolbar' | 'startpage' | null>(null);
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [activeSuggestIdx, setActiveSuggestIdx] = useState(0);
  const [iframeLoading, setIframeLoading] = useState(Boolean(activeUrl));
  const [secondaryLoading, setSecondaryLoading] = useState(false);
  const [bookmarkCtx, setBookmarkCtx] = useState<{
    id: string;
    title: string;
    x: number;
    y: number;
  } | null>(null);
  const [tabCtx, setTabCtx] = useState<{
    tabId: string;
    x: number;
    y: number;
  } | null>(null);
  const [splitMenu, setSplitMenu] = useState<{
    x: number;
    y: number;
    width: number;
  } | null>(null);

  // Tab reorder / tear-off / merge drag state
  const [draggingTab, setDraggingTab] = useState<{
    tab: BrowserTab;
    startX: number;
    startY: number;
    clientX: number;
    clientY: number;
    grabOffsetX: number;
    translateX: number;
    detached: boolean;
    dropTargetWinId: string | null;
  } | null>(null);

  const [draggingIcon, setDraggingIcon] = useState<{
    kind: 'bookmark' | 'app';
    id: string;
    startX: number;
    startY: number;
    clientX: number;
    clientY: number;
    active: boolean;
  } | null>(null);

  const addressRef = useRef<HTMLDivElement>(null);
  const startSearchRef = useRef<HTMLDivElement>(null);
  const tabBarRef = useRef<HTMLDivElement>(null);
  const tabElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const iframeElsRef = useRef<Map<string, HTMLIFrameElement>>(new Map());
  const tabsRef = useRef<BrowserTab[]>(tabs);
  tabsRef.current = tabs;
  const activeTabIdRef = useRef<string>(activeTabId);
  activeTabIdRef.current = activeTabId;
  const draggingTabRef = useRef(draggingTab);
  draggingTabRef.current = draggingTab;
  const bookmarksRef = useRef(bookmarks);
  bookmarksRef.current = bookmarks;
  const installedAppsRef = useRef(installedApps);
  installedAppsRef.current = installedApps;
  const onReorderBookmarksRef = useRef(onReorderBookmarks);
  onReorderBookmarksRef.current = onReorderBookmarks;
  const onReorderInstalledAppsRef = useRef(onReorderInstalledApps);
  onReorderInstalledAppsRef.current = onReorderInstalledApps;
  const dragIconGridRef = useRef<HTMLDivElement | null>(null);
  const dragIconStateRef = useRef<{
    kind: 'bookmark' | 'app';
    id: string;
    startX: number;
    startY: number;
    active: boolean;
    lastSwapAt: number;
  } | null>(null);
  const cleanupIconDragRef = useRef<(() => void) | null>(null);
  const suppressIconClickRef = useRef(false);
  const inputFocused = focusedInput === 'toolbar';
  const engine = SEARCH_ENGINE_URLS[searchEngine] ?? SEARCH_ENGINE_URLS.google;

  useEffect(() => {
    return () => {
      cleanupIconDragRef.current?.();
    };
  }, []);

  const startStartPageIconDrag = (
    e: React.PointerEvent<HTMLButtonElement>,
    kind: 'bookmark' | 'app',
    id: string
  ) => {
    if (e.button !== 0) return;
    if (kind === 'bookmark' && !onReorderBookmarksRef.current) return;
    if (kind === 'app' && !onReorderInstalledAppsRef.current) return;

    cleanupIconDragRef.current?.();
    dragIconGridRef.current = e.currentTarget.closest('[data-start-grid]') as HTMLDivElement | null;
    dragIconStateRef.current = {
      kind,
      id,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
      lastSwapAt: 0,
    };

    const prevSelect = document.body.style.userSelect;

    const onMove = (ev: PointerEvent) => {
      const s = dragIconStateRef.current;
      if (!s) return;
      if (!s.active) {
        if (Math.hypot(ev.clientX - s.startX, ev.clientY - s.startY) < 5) return;
        s.active = true;
        suppressIconClickRef.current = true;
        document.body.style.userSelect = 'none';
      }

      const grid = dragIconGridRef.current;
      const now = Date.now();
      if (grid && now - s.lastSwapAt > 120) {
        const els = grid.querySelectorAll<HTMLElement>('[data-start-icon-id]');
        let targetId: string | null = null;
        for (const el of els) {
          const r = el.getBoundingClientRect();
          if (
            ev.clientX >= r.left &&
            ev.clientX <= r.right &&
            ev.clientY >= r.top &&
            ev.clientY <= r.bottom
          ) {
            targetId = el.getAttribute('data-start-icon-id');
            break;
          }
        }

        if (targetId && targetId !== s.id) {
          if (s.kind === 'bookmark' && onReorderBookmarksRef.current) {
            const list = bookmarksRef.current;
            const fromIdx = list.findIndex((b) => b.id === s.id);
            const toIdx = list.findIndex((b) => b.id === targetId);
            if (fromIdx !== -1 && toIdx !== -1) {
              const next = [...list];
              const [moved] = next.splice(fromIdx, 1);
              next.splice(toIdx, 0, moved);
              bookmarksRef.current = next;
              s.lastSwapAt = now;
              onReorderBookmarksRef.current(next);
            }
          } else if (s.kind === 'app' && onReorderInstalledAppsRef.current) {
            const list = installedAppsRef.current;
            const fromIdx = list.findIndex((a) => a.id === s.id);
            const toIdx = list.findIndex((a) => a.id === targetId);
            if (fromIdx !== -1 && toIdx !== -1) {
              const next = [...list];
              const [moved] = next.splice(fromIdx, 1);
              next.splice(toIdx, 0, moved);
              installedAppsRef.current = next;
              s.lastSwapAt = now;
              onReorderInstalledAppsRef.current(next);
            }
          }
        }
      }

      setDraggingIcon({
        kind: s.kind,
        id: s.id,
        startX: s.startX,
        startY: s.startY,
        clientX: ev.clientX,
        clientY: ev.clientY,
        active: true,
      });
    };

    const cleanup = () => {
      const wasActive = dragIconStateRef.current?.active ?? false;
      dragIconStateRef.current = null;
      dragIconGridRef.current = null;
      cleanupIconDragRef.current = null;
      document.body.style.userSelect = prevSelect;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      if (wasActive) {
        setDraggingIcon(null);
        window.setTimeout(() => {
          suppressIconClickRef.current = false;
        }, 0);
      }
    };

    cleanupIconDragRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
  };

  // Consume tabs snapped in from another Safari window
  useEffect(() => {
    if (!incomingTabs || incomingTabs.length === 0) return;
    const added: BrowserTab[] = incomingTabs.map((s) => ({
      ...s,
      id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      reloadKey: 0,
    }));
    setTabs((prev) => {
      const merged = [...prev, ...added];
      return [...merged.filter((t) => t.pinned), ...merged.filter((t) => !t.pinned)];
    });
    setActiveTabId(added[added.length - 1].id);
    setActivePane('primary');
    onConsumeIncomingTabs?.();
  }, [incomingTabs, onConsumeIncomingTabs]);

  useEffect(() => {
    setUrlInput(focusedUrl);
  }, [focusedTab.id, focusedUrl]);

  useEffect(() => {
    setIframeLoading(Boolean(activeUrl));
  }, [activeTab.id, activeUrl]);

  // Listen for intercepted target="_blank" / window.open / navigation messages from Safari iframes
  useEffect(() => {
    const isDescendantWindow = (win: Window | null, target: MessageEventSource | null): boolean => {
      if (!win || !target) return false;
      if (win === target) return true;
      try {
        for (let i = 0; i < win.frames.length; i++) {
          if (isDescendantWindow(win.frames[i], target)) return true;
        }
      } catch {
        // cross-origin frame list access may throw in rare sandboxes
      }
      return false;
    };

    const findOwnerTabId = (source: MessageEventSource | null, directOnly: boolean): string | null => {
      if (!source) return null;
      for (const [tabId, iframe] of iframeElsRef.current.entries()) {
        const win = iframe.contentWindow;
        if (!win) continue;
        if (directOnly) {
          if (win === source) return tabId;
        } else if (isDescendantWindow(win, source)) {
          return tabId;
        }
      }
      return null;
    };

    const onMessage = (e: MessageEvent) => {
      const data = e.data;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'canopy-safari-open-tab' && typeof data.url === 'string') {
        const ownerTabId = findOwnerTabId(e.source, false);
        if (!ownerTabId) return;
        const resolved = safeUrl(data.url);
        if (!resolved || (!resolved.startsWith('http://') && !resolved.startsWith('https://'))) {
          return;
        }
        const background = Boolean(data.background);
        if (isSafari) {
          const fresh = createTab(resolved);
          setTabs((prev) => {
            const idx = prev.findIndex((t) => t.id === ownerTabId);
            const next = [...prev];
            next.splice(idx === -1 ? prev.length : idx + 1, 0, fresh);
            return next;
          });
          if (!background) {
            setActiveTabId(fresh.id);
            setActivePane('primary');
            setUrlInput(resolved);
          }
        } else if (onOpenInSafari) {
          onOpenInSafari(resolved);
        } else {
          setTabs((prev) =>
            prev.map((t) => {
              if (t.id !== ownerTabId) return t;
              const nextHistory = [...t.history.slice(0, t.historyIndex + 1), resolved];
              return {
                ...t,
                history: nextHistory,
                historyIndex: nextHistory.length - 1,
                reloadKey: t.reloadKey + 1,
              };
            })
          );
          setUrlInput(resolved);
        }
        return;
      }

      if (data.type === 'canopy-safari-nav' && typeof data.url === 'string') {
        const ownerTabId = findOwnerTabId(e.source, true);
        if (!ownerTabId) return;
        const resolved = safeUrl(data.url);
        if (!resolved || (!resolved.startsWith('http://') && !resolved.startsWith('https://'))) {
          return;
        }
        const nextTitle = typeof data.title === 'string' && data.title.trim()
          ? data.title.trim()
          : undefined;
        setTabs((prev) =>
          prev.map((t) => {
            if (t.id !== ownerTabId) return t;
            const currentUrl = t.history[t.historyIndex] ?? '';
            if (currentUrl === resolved) {
              return nextTitle && isSafari && t.customTitle !== nextTitle
                ? { ...t, customTitle: nextTitle }
                : t;
            }
            const nextHistory = [...t.history.slice(0, t.historyIndex + 1), resolved];
            return {
              ...t,
              history: nextHistory,
              historyIndex: nextHistory.length - 1,
              customTitle: isSafari ? nextTitle : t.customTitle,
            };
          })
        );
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [isSafari, onOpenInSafari]);

  useEffect(() => {
    if (!bookmarkCtx && !tabCtx && !splitMenu) return;
    const close = () => {
      setBookmarkCtx(null);
      setTabCtx(null);
      setSplitMenu(null);
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', close);
    };
  }, [bookmarkCtx, tabCtx, splitMenu]);

  // Split divider resize listeners
  useEffect(() => {
    if (!resizingSplit) return;
    const onMove = (e: PointerEvent) => {
      const box = splitContainerRef.current?.getBoundingClientRect();
      if (!box || box.width <= 0) return;
      const ratio = (e.clientX - box.left) / box.width;
      setSplitRatio(Math.max(0.25, Math.min(0.75, ratio)));
    };
    const onUp = () => setResizingSplit(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [resizingSplit]);

  // Global tab reorder / tear-off / merge drag listeners
  const isDraggingTab = draggingTab !== null;
  useEffect(() => {
    if (!isDraggingTab) return;

    const getBarOutside = (clientX: number, clientY: number) => {
      const barRect = tabBarRef.current?.getBoundingClientRect();
      return (
        !barRect ||
        clientY < barRect.top - 28 ||
        clientY > barRect.bottom + 32 ||
        clientX < barRect.left - 32 ||
        clientX > barRect.right + 32
      );
    };

    const onMove = (e: PointerEvent) => {
      const current = draggingTabRef.current;
      if (!current) return;
      const outsideBar = getBarOutside(e.clientX, e.clientY);
      const dist = Math.hypot(e.clientX - current.startX, e.clientY - current.startY);
      const detached = outsideBar && dist > 24;
      const dropTargetWinId = detached
        ? findDropTargetTabBar(e.clientX, e.clientY, windowId)
        : null;
      highlightDropTargetBar(dropTargetWinId);

      let translateX = 0;

      // Live reorder within the tab bar when not detached
      if (!detached) {
        const list = tabsRef.current;
        const fromIdx = list.findIndex((t) => t.id === current.tab.id);
        if (fromIdx !== -1) {
          const isPinned = Boolean(list[fromIdx].pinned);
          const groupStart = isPinned ? 0 : list.findIndex((t) => !t.pinned);
          const groupEnd = isPinned
            ? list.filter((t) => t.pinned).length - 1
            : list.length - 1;

          // Measure live rects for tabs in the same pinned/unpinned group
          let toIdx = fromIdx;
          const draggedEl = tabElsRef.current.get(current.tab.id);
          const draggedRect = draggedEl?.getBoundingClientRect();
          const draggedVisualLeft = e.clientX - current.grabOffsetX;
          const draggedVisualCenter = draggedRect
            ? draggedVisualLeft + draggedRect.width / 2
            : e.clientX;

          if (groupStart !== -1 && groupEnd >= groupStart) {
            for (let i = groupStart; i <= groupEnd; i++) {
              if (i === fromIdx) continue;
              const el = tabElsRef.current.get(list[i].id);
              if (!el) continue;
              const r = el.getBoundingClientRect();
              const mid = r.left + r.width / 2;
              if (i > fromIdx && draggedVisualCenter > mid + 4) {
                toIdx = i;
              } else if (i < fromIdx && draggedVisualCenter < mid - 4) {
                toIdx = i;
                break;
              }
            }
          }

          if (toIdx !== fromIdx) {
            const reordered = [...list];
            const [moved] = reordered.splice(fromIdx, 1);
            reordered.splice(toIdx, 0, moved);
            tabsRef.current = reordered;
            setTabs(reordered);
            // Adjust translateX relative to the moved tab's new natural slot on next frame
            const nextAnchorEl = tabElsRef.current.get(list[toIdx]?.id ?? '');
            const anchorRect = nextAnchorEl?.getBoundingClientRect();
            if (anchorRect) {
              translateX = draggedVisualLeft - anchorRect.left;
            }
          } else if (draggedRect) {
            // Subtract current CSS transform so translateX tracks pointer without compounding
            const rawNaturalLeft = draggedRect.left - current.translateX;
            const barRect = tabBarRef.current?.getBoundingClientRect();
            const minTx = barRect ? barRect.left + 8 - rawNaturalLeft : -400;
            const maxTx = barRect
              ? barRect.right - 36 - (rawNaturalLeft + draggedRect.width)
              : 400;
            translateX = Math.max(minTx, Math.min(maxTx, draggedVisualLeft - rawNaturalLeft));
          }
        }
      }

      setDraggingTab((prev) =>
        prev
          ? {
              ...prev,
              clientX: e.clientX,
              clientY: e.clientY,
              translateX,
              detached,
              dropTargetWinId,
            }
          : null
      );
    };

    const onUp = (e: PointerEvent) => {
      highlightDropTargetBar(null);
      const current = draggingTabRef.current;
      setDraggingTab(null);
      if (!current) return;

      const outsideBar = getBarOutside(e.clientX, e.clientY);
      const dist = Math.hypot(e.clientX - current.startX, e.clientY - current.startY);
      const detached = outsideBar && dist > 24;
      const targetWinId = detached
        ? findDropTargetTabBar(e.clientX, e.clientY, windowId)
        : null;

      if (!detached) return;

      const currentTabs = tabsRef.current;
      const currentActiveId = activeTabIdRef.current;

      if (targetWinId && onMergeTabIntoWindow) {
        const shouldCloseSource = currentTabs.length <= 1;
        if (!shouldCloseSource) {
          setTabs((prev) => {
            const idx = prev.findIndex((t) => t.id === current.tab.id);
            const next = prev.filter((t) => t.id !== current.tab.id);
            if (currentActiveId === current.tab.id && next.length > 0) {
              setActiveTabId((next[Math.max(0, idx - 1)] ?? next[0]).id);
            }
            return next;
          });
        }
        onMergeTabIntoWindow(targetWinId, toTabSeed(current.tab), shouldCloseSource);
        return;
      }

      if (currentTabs.length > 1 && onDetachTab) {
        setTabs((prev) => {
          const idx = prev.findIndex((t) => t.id === current.tab.id);
          const next = prev.filter((t) => t.id !== current.tab.id);
          if (currentActiveId === current.tab.id && next.length > 0) {
            setActiveTabId((next[Math.max(0, idx - 1)] ?? next[0]).id);
          }
          return next;
        });
        onDetachTab(toTabSeed(current.tab), e.clientX, e.clientY);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      highlightDropTargetBar(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [isDraggingTab, windowId, onDetachTab, onMergeTabIntoWindow]);

  const trimmedInput = urlInput.trim();
  const isPlainSearch =
    trimmedInput.length > 0 &&
    !/^https?:\/\//i.test(trimmedInput) &&
    (!trimmedInput.includes('.') || trimmedInput.includes(' '));

  useEffect(() => {
    if (!focusedInput || !isPlainSearch) {
      setSuggestions([]);
      setActiveSuggestIdx(0);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const list = await fetchSearchSuggestions(trimmedInput, controller.signal);
        if (!controller.signal.aborted) {
          setSuggestions(list);
          setActiveSuggestIdx(0);
        }
      } catch {
        // ignore aborted or network errors
      }
    }, 120);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [focusedInput, isPlainSearch, trimmedInput]);

  useEffect(() => {
    if (!focusedInput) return;
    const onDown = (e: MouseEvent) => {
      const node = e.target as Node;
      const inToolbar = addressRef.current?.contains(node);
      const inStart = startSearchRef.current?.contains(node);
      if (!inToolbar && !inStart) {
        setFocusedInput(null);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [focusedInput]);

  const updateTab = (tabId: string, updater: (t: BrowserTab) => BrowserTab) => {
    setTabs((prev) => prev.map((t) => (t.id === tabId ? updater(t) : t)));
  };

  const navigateTo = (target: string, tabId = focusedTab.id) => {
    const resolved = resolveAddressInput(target, searchEngine);
    setFocusedInput(null);
    setSuggestions([]);
    updateTab(tabId, (t) => {
      const nextHistory = [...t.history.slice(0, t.historyIndex + 1), resolved];
      return {
        ...t,
        history: nextHistory,
        historyIndex: nextHistory.length - 1,
        reloadKey: t.reloadKey + 1,
        customTitle: isSafari ? undefined : t.customTitle,
      };
    });
    setUrlInput(resolved);
    if (tabId === activeTab.id) setIframeLoading(Boolean(resolved));
    if (secondaryTab && tabId === secondaryTab.id) setSecondaryLoading(Boolean(resolved));
  };

  const goBack = () => {
    if (focusedTab.historyIndex <= 0) return;
    updateTab(focusedTab.id, (t) => ({
      ...t,
      historyIndex: Math.max(0, t.historyIndex - 1),
    }));
  };

  const goForward = () => {
    if (focusedTab.historyIndex >= focusedTab.history.length - 1) return;
    updateTab(focusedTab.id, (t) => ({
      ...t,
      historyIndex: Math.min(t.history.length - 1, t.historyIndex + 1),
    }));
  };

  const reload = () => {
    if (!focusedUrl) return;
    if (focusedTab.id === activeTab.id) setIframeLoading(true);
    if (secondaryTab && focusedTab.id === secondaryTab.id) setSecondaryLoading(true);
    updateTab(focusedTab.id, (t) => ({ ...t, reloadKey: t.reloadKey + 1 }));
  };

  const openNewTab = (url = '', sendToSecondary = false, background = false) => {
    const tab = createTab(url);
    setTabs((prev) => [...prev, tab]);
    if (background) return;
    if (sendToSecondary) {
      setSecondaryTabId(tab.id);
      setActivePane('secondary');
    } else {
      setActiveTabId(tab.id);
      setActivePane('primary');
    }
    setUrlInput(url);
  };

  const closeTab = (tabId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setTabs((prev) => {
      if (prev.length === 1) {
        const fresh = createTab('');
        setActiveTabId(fresh.id);
        setSplitEnabled(false);
        setSecondaryTabId(null);
        return [fresh];
      }
      const idx = prev.findIndex((t) => t.id === tabId);
      const next = prev.filter((t) => t.id !== tabId);
      if (activeTabId === tabId) {
        const fallback = next[Math.max(0, idx - 1)] ?? next[0];
        setActiveTabId(fallback.id);
      }
      if (secondaryTabId === tabId) {
        setSecondaryTabId(null);
      }
      return next;
    });
  };

  const openTabToRight = (tabId: string) => {
    const fresh = createTab('');
    setTabs((prev) => {
      const idx = prev.findIndex((t) => t.id === tabId);
      const insertAt = idx === -1 ? prev.length : idx + 1;
      const next = [...prev];
      next.splice(insertAt, 0, fresh);
      return next;
    });
    setActiveTabId(fresh.id);
    setActivePane('primary');
    setUrlInput('');
  };

  const duplicateTab = (tabId: string) => {
    const source = tabs.find((t) => t.id === tabId);
    if (!source) return;
    const copy: BrowserTab = {
      id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      history: [...source.history],
      historyIndex: source.historyIndex,
      reloadKey: 0,
      customTitle: source.customTitle,
      pinned: false,
    };
    setTabs((prev) => {
      const idx = prev.findIndex((t) => t.id === tabId);
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
    setActiveTabId(copy.id);
    setActivePane('primary');
  };

  const togglePinTab = (tabId: string) => {
    setTabs((prev) => {
      const idx = prev.findIndex((t) => t.id === tabId);
      if (idx === -1) return prev;
      const target = { ...prev[idx], pinned: !prev[idx].pinned };
      const rest = prev.filter((t) => t.id !== tabId);
      if (target.pinned) {
        const pinnedCount = rest.filter((t) => t.pinned).length;
        rest.splice(pinnedCount, 0, target);
      } else {
        const firstUnpinned = rest.findIndex((t) => !t.pinned);
        rest.splice(firstUnpinned === -1 ? rest.length : firstUnpinned, 0, target);
      }
      return rest;
    });
  };

  const closeOtherTabs = (tabId: string) => {
    setTabs((prev) => {
      const keep = prev.filter((t) => t.id === tabId || t.pinned);
      if (!keep.some((t) => t.id === activeTabId)) {
        setActiveTabId(tabId);
      }
      if (secondaryTabId && !keep.some((t) => t.id === secondaryTabId)) {
        setSecondaryTabId(null);
      }
      return keep;
    });
  };

  const closeTabsToRight = (tabId: string) => {
    setTabs((prev) => {
      const idx = prev.findIndex((t) => t.id === tabId);
      if (idx === -1) return prev;
      const keep = prev.filter((t, i) => i <= idx || t.pinned);
      if (!keep.some((t) => t.id === activeTabId)) {
        setActiveTabId(tabId);
      }
      if (secondaryTabId && !keep.some((t) => t.id === secondaryTabId)) {
        setSecondaryTabId(null);
      }
      return keep;
    });
  };

  const reloadTabById = (tabId: string) => {
    const t = tabs.find((x) => x.id === tabId);
    if (!t || !(t.history[t.historyIndex] ?? '')) return;
    if (tabId === activeTab.id) setIframeLoading(true);
    if (secondaryTab && tabId === secondaryTab.id) setSecondaryLoading(true);
    updateTab(tabId, (x) => ({ ...x, reloadKey: x.reloadKey + 1 }));
  };

  const detachTabById = (tabId: string) => {
    if (!onDetachTab || tabs.length <= 1) return;
    const target = tabs.find((t) => t.id === tabId);
    if (!target) return;
    setTabs((prev) => {
      const idx = prev.findIndex((t) => t.id === tabId);
      const next = prev.filter((t) => t.id !== tabId);
      if (activeTabId === tabId && next.length > 0) {
        setActiveTabId((next[Math.max(0, idx - 1)] ?? next[0]).id);
      }
      return next;
    });
    const rect = tabBarRef.current?.getBoundingClientRect();
    onDetachTab(
      toTabSeed(target),
      rect ? rect.left + 80 : 160,
      rect ? rect.top + 60 : 120
    );
  };

  const toggleSplitView = () => {
    if (splitEnabled) {
      setSplitEnabled(false);
      setActivePane('primary');
      return;
    }
    const other = tabs.find((t) => t.id !== activeTab.id);
    if (other) {
      setSecondaryTabId(other.id);
    } else {
      const fresh = createTab('');
      setTabs((prev) => [...prev, fresh]);
      setSecondaryTabId(fresh.id);
    }
    setSplitEnabled(true);
    setSplitRatio(0.5);
  };

  const matchingBookmark = useMemo(() => {
    if (!focusedUrl) return undefined;
    return bookmarks.find((b) => safeUrl(b.url) === focusedUrl);
  }, [focusedUrl, bookmarks]);

  const toggleBookmark = () => {
    if (!focusedUrl) return;
    if (matchingBookmark) {
      onDeleteBookmark?.(matchingBookmark.id);
    } else {
      onAddBookmark?.(getHostname(focusedUrl), focusedUrl);
    }
  };

  const dropdownRows = useMemo<
    Array<{ text: string; subtitle?: string; isPrimary?: boolean }>
  >(() => {
    if (!focusedInput || !isPlainSearch) return [];
    return [
      { text: trimmedInput, subtitle: `${engine.label} Search`, isPrimary: true },
      ...suggestions,
    ];
  }, [focusedInput, isPlainSearch, trimmedInput, suggestions, engine.label]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (dropdownRows.length > 0 && dropdownRows[activeSuggestIdx]) {
      navigateTo(dropdownRows[activeSuggestIdx].text);
      return;
    }
    navigateTo(urlInput);
  };

  const handleAddressKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!dropdownRows.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveSuggestIdx((i) => (i + 1) % dropdownRows.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveSuggestIdx((i) => (i - 1 + dropdownRows.length) % dropdownRows.length);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setFocusedInput(null);
    }
  };

  const renderSuggestionDropdown = (roundedClass = 'rounded-xl') => (
    <div
      role="listbox"
      className={`absolute right-0 left-0 top-[calc(100%+6px)] z-50 overflow-hidden ${roundedClass} border border-[var(--os-divider)] bg-white/95 py-1.5 text-left shadow-2xl dark:bg-[#1e2430]/95`}
    >
      {dropdownRows.map((row, idx) => {
        const active = idx === activeSuggestIdx;
        return (
          <button
            key={`${row.isPrimary ? 'p' : 's'}-${row.text}`}
            type="button"
            role="option"
            aria-selected={active}
            onMouseDown={(e) => e.preventDefault()}
            onMouseEnter={() => setActiveSuggestIdx(idx)}
            onClick={() => navigateTo(row.text)}
            className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] transition-colors ${
              active
                ? 'bg-black/8 text-[var(--os-text)] dark:bg-white/12'
                : 'text-[var(--os-text)] hover:bg-black/5 dark:hover:bg-white/8'
            }`}
          >
            <Search size={13.5} className="shrink-0 text-[var(--os-text-muted)]" />
            <span className="min-w-0 flex-1 truncate">
              {row.isPrimary
                ? row.text
                : renderHighlightedSuggestion(row.text, trimmedInput)}
              {row.subtitle && (
                <span className="font-normal text-[var(--os-text-muted)]">
                  {' '}
                  - {row.subtitle}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );

  const renderStartPage = (targetTabId: string, withAutocomplete: boolean) => (
    <div className="os-scroll flex h-full flex-col items-center overflow-y-auto bg-gradient-to-b from-slate-100 to-slate-200/80 px-6 py-8 text-slate-900 dark:from-[#161b26] dark:to-[#0f131a] dark:text-slate-100">
      <div className="w-full max-w-2xl space-y-7">
        <div className="space-y-3 text-center">
          <h1 className="font-display text-[26px] font-semibold tracking-tight">
            Safari
          </h1>
          <div
            ref={withAutocomplete ? startSearchRef : undefined}
            className="relative mx-auto max-w-lg"
          >
            <form
              onSubmit={(e) => {
                if (withAutocomplete) {
                  handleSubmit(e);
                } else {
                  e.preventDefault();
                  const val = (e.currentTarget.elements.namedItem('q') as HTMLInputElement)?.value ?? '';
                  navigateTo(val, targetTabId);
                }
              }}
              className="flex items-center gap-2.5 rounded-2xl border border-black/10 bg-white/85 px-4 py-2.5 shadow-sm dark:border-white/12 dark:bg-white/8"
            >
              <Search size={16} className="shrink-0 text-slate-400" />
              {withAutocomplete ? (
                <>
                  <input
                    type="text"
                    value={urlInput}
                    autoComplete="off"
                    spellCheck={false}
                    onFocus={() => setFocusedInput('startpage')}
                    onKeyDown={handleAddressKeyDown}
                    onChange={(e) => {
                      setUrlInput(e.target.value);
                      setFocusedInput('startpage');
                      setActiveSuggestIdx(0);
                    }}
                    placeholder={`Search ${engine.label} or enter a website URL…`}
                    aria-label="Start page search or URL"
                    className="w-full min-w-0 bg-transparent text-[13.5px] outline-none placeholder:text-slate-400"
                  />
                  {urlInput && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => {
                        setUrlInput('');
                        setSuggestions([]);
                        setActiveSuggestIdx(0);
                      }}
                      className="shrink-0 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      <X size={14} />
                    </button>
                  )}
                </>
              ) : (
                <input
                  name="q"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={`Search ${engine.label} or enter URL…`}
                  className="w-full min-w-0 bg-transparent text-[13.5px] outline-none placeholder:text-slate-400"
                />
              )}
            </form>
            {withAutocomplete &&
              focusedInput === 'startpage' &&
              dropdownRows.length > 0 &&
              renderSuggestionDropdown('rounded-2xl')}
          </div>
        </div>

        {bookmarks.length > 0 && (
          <div className="space-y-3">
            <h2 className="text-[11.5px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
              Favorites
            </h2>
            <div data-start-grid="bookmark" className="grid grid-cols-4 sm:grid-cols-6 gap-3">
              {bookmarks.map((bm) => {
                const isDraggingThis =
                  draggingIcon?.active &&
                  draggingIcon.kind === 'bookmark' &&
                  draggingIcon.id === bm.id;
                return (
                  <button
                    key={bm.id}
                    type="button"
                    data-start-icon-id={bm.id}
                    onPointerDown={(e) => startStartPageIconDrag(e, 'bookmark', bm.id)}
                    onClick={() => {
                      if (suppressIconClickRef.current) return;
                      navigateTo(bm.url, targetTabId);
                    }}
                    onContextMenu={(e) => {
                      if (!onDeleteBookmark) return;
                      e.preventDefault();
                      e.stopPropagation();
                      setTabCtx(null);
                      setSplitMenu(null);
                      setBookmarkCtx({
                        id: bm.id,
                        title: bm.title,
                        x: Math.min(e.clientX, window.innerWidth - 170),
                        y: Math.min(e.clientY, window.innerHeight - 90),
                      });
                    }}
                    className={`group flex flex-col items-center gap-1.5 rounded-xl p-2 select-none transition-all ${
                      onReorderBookmarks ? 'cursor-grab active:cursor-grabbing' : ''
                    } ${
                      isDraggingThis
                        ? 'opacity-25 scale-95 ring-1 ring-dashed ring-[var(--os-accent)]/60'
                        : 'hover:bg-black/5 dark:hover:bg-white/8'
                    }`}
                  >
                    <div className="pointer-events-none flex h-11 w-11 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-black/8 dark:bg-white/10 dark:ring-white/12">
                      <SiteFavicon url={bm.url} alt={bm.title} size={26} />
                    </div>
                    <span className="pointer-events-none max-w-full truncate text-[11px] font-medium">
                      {bm.title}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {installedApps.length > 0 && (
          <div className="space-y-3">
            <h2 className="text-[11.5px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
              Web Apps
            </h2>
            <div data-start-grid="app" className="grid grid-cols-4 sm:grid-cols-6 gap-3">
              {installedApps.map((app) => {
                const isDraggingThis =
                  draggingIcon?.active &&
                  draggingIcon.kind === 'app' &&
                  draggingIcon.id === app.id;
                return (
                  <button
                    key={app.id}
                    type="button"
                    data-start-icon-id={app.id}
                    onPointerDown={(e) => startStartPageIconDrag(e, 'app', app.id)}
                    onClick={() => {
                      if (suppressIconClickRef.current) return;
                      navigateTo(app.url, targetTabId);
                    }}
                    className={`group flex flex-col items-center gap-1.5 rounded-xl p-2 select-none transition-all ${
                      onReorderInstalledApps ? 'cursor-grab active:cursor-grabbing' : ''
                    } ${
                      isDraggingThis
                        ? 'opacity-25 scale-95 ring-1 ring-dashed ring-[var(--os-accent)]/60'
                        : 'hover:bg-black/5 dark:hover:bg-white/8'
                    }`}
                  >
                    <div className="pointer-events-none">
                      <WebAppIcon app={app} size={44} />
                    </div>
                    <span className="pointer-events-none max-w-full truncate text-[11px] font-medium">
                      {app.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
          Drag Favorites or Web Apps to reorder them, or drag a tab out to split it into a new window.
        </p>
      </div>
    </div>
  );

  const renderPane = (
    tab: BrowserTab,
    paneKey: 'primary' | 'secondary',
    loading: boolean,
    setLoading: (v: boolean) => void
  ) => {
    const url = tab.history[tab.historyIndex] ?? '';
    const isFocusedPane = splitEnabled && activePane === paneKey;
    const label = tab.customTitle || (url ? getHostname(url) : 'Start Page');

    return (
      <div
        onMouseDown={() => setActivePane(paneKey)}
        className={`relative flex h-full min-w-0 flex-1 flex-col bg-white dark:bg-[#0f131a] ${
          isFocusedPane ? 'ring-2 ring-inset ring-[var(--os-accent)]/60' : ''
        }`}
      >
        {splitEnabled && (
          <div className="flex h-7 shrink-0 items-center justify-between gap-2 border-b border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-2 text-[11px]">
            <div className="flex min-w-0 items-center gap-1.5">
              {url ? (
                <SiteFavicon url={url} alt={label} size={12} />
              ) : (
                <Globe size={11} className="opacity-60" />
              )}
              {paneKey === 'secondary' && tabs.length > 1 ? (
                <button
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={Boolean(splitMenu)}
                  aria-label="Choose right split pane tab"
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (splitMenu) {
                      setSplitMenu(null);
                      return;
                    }
                    const r = e.currentTarget.getBoundingClientRect();
                    const menuW = Math.max(196, Math.min(260, r.width + 80));
                    const menuH = Math.min(tabs.length * 32 + 12, 260);
                    setSplitMenu({
                      x: Math.max(8, Math.min(r.left, window.innerWidth - menuW - 8)),
                      y: Math.max(8, Math.min(r.bottom + 4, window.innerHeight - menuH - 8)),
                      width: menuW,
                    });
                  }}
                  className="flex max-w-[180px] items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-[var(--os-text)] transition-colors hover:bg-black/8 dark:hover:bg-white/12"
                >
                  <span className="truncate">{label}</span>
                  <ChevronDown
                    size={12}
                    className={`shrink-0 opacity-70 transition-transform ${
                      splitMenu ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              ) : (
                <span className="truncate font-medium">{label}</span>
              )}
            </div>
            {paneKey === 'secondary' && (
              <button
                type="button"
                onClick={() => {
                  setSplitMenu(null);
                  setSplitEnabled(false);
                  setActivePane('primary');
                }}
                aria-label="Close split view"
                className="rounded p-0.5 hover:bg-black/10 dark:hover:bg-white/15"
              >
                <X size={11} />
              </button>
            )}
          </div>
        )}

        <div className="relative flex-1 min-h-0">
          {url ? (
            <>
              {loading && (
                <div className="pointer-events-none absolute top-0 right-0 left-0 z-10 h-0.5 bg-[var(--os-accent)]/70 animate-pulse" />
              )}
              <iframe
                key={`${tab.id}-${tab.reloadKey}`}
                ref={(el) => {
                  if (el) iframeElsRef.current.set(tab.id, el);
                  else iframeElsRef.current.delete(tab.id);
                }}
                src={url}
                title={label}
                onLoad={() => setLoading(false)}
                onError={() => setLoading(false)}
                allow="fullscreen; clipboard-read; clipboard-write; autoplay; encrypted-media; picture-in-picture; camera; microphone; geolocation; payment; display-capture"
                allowFullScreen
                referrerPolicy="no-referrer-when-downgrade"
                className="h-full w-full border-0 bg-white"
              />
            </>
          ) : (
            renderStartPage(tab.id, paneKey === activePane)
          )}
        </div>
      </div>
    );
  };

  const isHttps = focusedUrl.startsWith('https://');
  const draggingLabel = draggingTab
    ? (draggingTab.tab.history[draggingTab.tab.historyIndex]
        ? getHostname(draggingTab.tab.history[draggingTab.tab.historyIndex])
        : 'Start Page')
    : '';

  return (
    <div className="relative flex h-full flex-col bg-[var(--os-glass-surface)]">
      {/* Transparent drag guard so iframes never swallow pointer events during tab or split drag */}
      {(resizingSplit ||
        (draggingTab && (draggingTab.detached || Math.abs(draggingTab.translateX) > 2))) &&
        createPortal(
          <div className="fixed inset-0 z-[1200] cursor-grabbing bg-transparent" />,
          document.body
        )}

      {/* Chrome-style Tab Bar (top) */}
      {isSafari && (
        <div
          ref={tabBarRef}
          data-safari-tabbar={windowId}
          className="flex items-center gap-1 border-b border-[var(--os-divider)] bg-black/[0.04] px-2 pt-1.5 pb-0 transition-shadow dark:bg-white/[0.04] data-[drop-active=true]:ring-2 data-[drop-active=true]:ring-inset data-[drop-active=true]:ring-[var(--os-accent)] data-[drop-active=true]:bg-[var(--os-accent-soft)]"
        >
          <div
            onWheel={(e) => {
              if (e.deltaY !== 0 && e.currentTarget.scrollWidth > e.currentTarget.clientWidth) {
                e.currentTarget.scrollLeft += e.deltaY;
              }
            }}
            className="flex min-w-0 items-center gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {tabs.map((tab) => {
              const url = tab.history[tab.historyIndex] ?? '';
              const label = url ? getHostname(url) : 'Start Page';
              const isCurrent = tab.id === activeTab.id;
              const isDraggedItem = draggingTab?.tab.id === tab.id;
              const isDetached = isDraggedItem && draggingTab.detached;
              const isReordering = isDraggedItem && !draggingTab.detached;
              return (
                <div
                  key={tab.id}
                  ref={(el) => {
                    if (el) tabElsRef.current.set(tab.id, el);
                    else tabElsRef.current.delete(tab.id);
                  }}
                  role="tab"
                  tabIndex={0}
                  title={label}
                  aria-selected={isCurrent}
                  style={
                    isReordering && draggingTab.translateX !== 0
                      ? { transform: `translateX(${draggingTab.translateX}px)` }
                      : undefined
                  }
                  onPointerDown={(e) => {
                    if (e.button === 1) {
                      e.preventDefault();
                      e.stopPropagation();
                      closeTab(tab.id);
                      return;
                    }
                    if (e.button !== 0) return;
                    if ((e.target as HTMLElement).closest('button')) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    setTabCtx(null);
                    setActiveTabId(tab.id);
                    setActivePane('primary');
                    setDraggingTab({
                      tab,
                      startX: e.clientX,
                      startY: e.clientY,
                      clientX: e.clientX,
                      clientY: e.clientY,
                      grabOffsetX: e.clientX - rect.left,
                      translateX: 0,
                      detached: false,
                      dropTargetWinId: null,
                    });
                  }}
                  onAuxClick={(e) => {
                    if (e.button === 1) {
                      e.preventDefault();
                      e.stopPropagation();
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setBookmarkCtx(null);
                    setTabCtx({
                      tabId: tab.id,
                      x: Math.min(e.clientX, window.innerWidth - 205),
                      y: Math.min(e.clientY, window.innerHeight - 280),
                    });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      setActiveTabId(tab.id);
                      setActivePane('primary');
                    }
                  }}
                  className={`group relative flex h-8 select-none items-center gap-1.5 rounded-t-lg text-[11.5px] transition-colors ${
                    tab.pinned
                      ? 'w-9 shrink-0 justify-center px-0'
                      : 'w-[180px] min-w-[96px] shrink px-2.5'
                  } ${
                    isCurrent
                      ? 'border border-[var(--os-divider)] border-b-0 bg-[var(--os-glass-surface)] font-medium text-[var(--os-text)]'
                      : 'border border-transparent text-[var(--os-text-muted)] hover:bg-black/5 dark:hover:bg-white/8'
                  } ${
                    isReordering
                      ? 'z-20 cursor-grabbing shadow-md'
                      : 'cursor-grab'
                  } ${isDetached ? 'opacity-40' : ''}`}
                >
                  {url ? (
                    <SiteFavicon url={url} alt={label} size={13} />
                  ) : (
                    <Globe size={11.5} className="shrink-0 opacity-70" />
                  )}
                  {!tab.pinned && (
                    <>
                      <span className="min-w-0 flex-1 truncate">{label}</span>
                      <button
                        type="button"
                        aria-label={`Close ${label} tab`}
                        onClick={(e) => closeTab(tab.id, e)}
                        className={`ml-auto shrink-0 rounded p-0.5 transition-opacity hover:!opacity-100 hover:bg-black/10 dark:hover:bg-white/15 ${
                          isCurrent ? 'opacity-65' : 'opacity-0 group-hover:opacity-75'
                        }`}
                      >
                        <X size={10} />
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => openNewTab('')}
            aria-label="New tab"
            title="New Tab"
            className="mb-1 ml-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--os-text-muted)] transition-colors hover:bg-black/8 hover:text-[var(--os-text)] dark:hover:bg-white/12"
          >
            <Plus size={13.5} />
          </button>
        </div>
      )}

      {/* Navigation & Address Toolbar */}
      <div className="relative z-20 flex items-center gap-1 border-b border-[var(--os-divider)] px-2.5 py-1.5">
        <button
          type="button"
          onClick={goBack}
          disabled={focusedTab.historyIndex <= 0}
          aria-label="Go back"
          title="Back"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-black/8 disabled:opacity-35 dark:hover:bg-white/12"
        >
          <ChevronLeft size={15} />
        </button>

        <button
          type="button"
          onClick={goForward}
          disabled={focusedTab.historyIndex >= focusedTab.history.length - 1}
          aria-label="Go forward"
          title="Forward"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-black/8 disabled:opacity-35 dark:hover:bg-white/12"
        >
          <ChevronRight size={15} />
        </button>

        <button
          type="button"
          onClick={reload}
          disabled={!focusedUrl}
          aria-label="Reload page"
          title="Reload"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-black/8 disabled:opacity-35 dark:hover:bg-white/12"
        >
          <RotateCw
            size={13}
            className={
              (focusedTab.id === activeTab.id ? iframeLoading : secondaryLoading)
                ? 'animate-spin'
                : ''
            }
          />
        </button>

        {/* Smart omnibox address bar */}
        <div ref={addressRef} className="relative mx-1 flex-1 min-w-0">
          <form
            onSubmit={handleSubmit}
            className="flex h-7 items-center gap-1.5 rounded-full border border-[var(--os-divider)] bg-black/5 px-3 dark:bg-white/8 focus-within:border-[var(--os-accent)]/70"
          >
            {focusedUrl ? (
              isHttps ? (
                <Lock size={11.5} className="shrink-0 text-[var(--os-text-muted)]" />
              ) : (
                <Globe size={11.5} className="shrink-0 text-[var(--os-text-muted)]" />
              )
            ) : (
              <Search size={11.5} className="shrink-0 text-[var(--os-text-muted)]" />
            )}
            <input
              type="text"
              value={inputFocused ? urlInput : focusedUrl ? getHostname(focusedUrl) : ''}
              autoComplete="off"
              spellCheck={false}
              onFocus={(e) => {
                setFocusedInput('toolbar');
                setUrlInput(focusedUrl);
                window.setTimeout(() => e.target.select(), 0);
              }}
              onChange={(e) => {
                setUrlInput(e.target.value);
                setFocusedInput('toolbar');
                setActiveSuggestIdx(0);
              }}
              onKeyDown={handleAddressKeyDown}
              placeholder={`Search ${engine.label} or enter website name`}
              aria-label="Website address or search query"
              className="w-full min-w-0 bg-transparent text-[12px] outline-none placeholder:text-[var(--os-text-muted)]"
            />
            {inputFocused && urlInput && (
              <button
                type="button"
                onClick={() => setUrlInput('')}
                aria-label="Clear address bar"
                className="shrink-0 text-[var(--os-text-muted)] hover:text-[var(--os-text)]"
              >
                <X size={12} />
              </button>
            )}
            {focusedUrl && onAddBookmark && (
              <button
                type="button"
                onClick={toggleBookmark}
                aria-label={matchingBookmark ? 'Remove bookmark' : 'Add bookmark'}
                title={matchingBookmark ? 'Remove Bookmark' : 'Bookmark this tab'}
                className={`shrink-0 rounded p-0.5 hover:bg-black/8 dark:hover:bg-white/12 ${
                  matchingBookmark ? 'text-amber-500' : 'text-[var(--os-text-muted)]'
                }`}
              >
                <Star size={12.5} fill={matchingBookmark ? 'currentColor' : 'none'} />
              </button>
            )}
          </form>

          {focusedInput === 'toolbar' &&
            dropdownRows.length > 0 &&
            renderSuggestionDropdown('rounded-xl')}
        </div>

        {isSafari && (
          <button
            type="button"
            onClick={toggleSplitView}
            aria-label={splitEnabled ? 'Close split view' : 'Split view'}
            title={splitEnabled ? 'Close Split View' : 'Split View'}
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors ${
              splitEnabled
                ? 'bg-[var(--os-accent-soft)] text-[var(--os-accent)]'
                : 'hover:bg-black/8 dark:hover:bg-white/12'
            }`}
          >
            <Columns2 size={14} />
          </button>
        )}

        {onToggleFullScreen && (
          <button
            type="button"
            onClick={onToggleFullScreen}
            aria-label={isFullScreen ? 'Exit full screen' : 'Full screen'}
            title={isFullScreen ? 'Exit Full Screen' : 'Full Screen (hide bar & Dock)'}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-black/8 dark:hover:bg-white/12"
          >
            {isFullScreen ? <Minimize2 size={13.5} /> : <Maximize2 size={13.5} />}
          </button>
        )}

        {focusedUrl && (
          <a
            href={focusedUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Open in Chrome tab (use if a site sign-in blocks embedded cookies)"
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-[var(--os-divider)] px-2 text-[11px] font-medium hover:bg-black/5 dark:hover:bg-white/10 whitespace-nowrap"
          >
            Pop Out
            <ExternalLink size={11} />
          </a>
        )}
      </div>

      {/* Chrome-style Bookmarks Bar right below search/address bar */}
      {isSafari && (
        <div className="flex h-7 shrink-0 items-center gap-1 overflow-x-auto overflow-y-hidden border-b border-[var(--os-divider)] px-2.5 text-[11.5px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {bookmarks.length > 0 ? (
            bookmarks.map((bm) => (
              <button
                key={bm.id}
                type="button"
                onClick={() => navigateTo(bm.url)}
                onContextMenu={(e) => {
                  if (!onDeleteBookmark) return;
                  e.preventDefault();
                  e.stopPropagation();
                  setBookmarkCtx({
                    id: bm.id,
                    title: bm.title,
                    x: Math.min(e.clientX, window.innerWidth - 170),
                    y: Math.min(e.clientY, window.innerHeight - 90),
                  });
                }}
                title={bm.url}
                className="flex h-5 max-w-[160px] shrink-0 items-center gap-1.5 rounded-md px-2 text-[var(--os-text)] transition-colors hover:bg-black/8 dark:hover:bg-white/12"
              >
                <SiteFavicon url={bm.url} alt={bm.title} size={13} />
                <span className="truncate font-medium">{bm.title}</span>
              </button>
            ))
          ) : (
            <span className="px-1 text-[11px] text-[var(--os-text-muted)]">
              Click the star in the address bar to add bookmarks here
            </span>
          )}
        </div>
      )}

      {/* Viewport (single or draggable Split View) */}
      <div
        ref={splitContainerRef}
        className="relative flex flex-1 min-h-0 overflow-hidden"
      >
        <div
          style={splitEnabled ? { width: `${splitRatio * 100}%` } : { width: '100%' }}
          className="flex h-full min-w-0 shrink-0"
        >
          {renderPane(activeTab, 'primary', iframeLoading, setIframeLoading)}
        </div>

        {splitEnabled && secondaryTab && (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize split view"
              onPointerDown={(e) => {
                e.preventDefault();
                setResizingSplit(true);
              }}
              className="group relative z-10 flex w-1.5 shrink-0 cursor-col-resize items-center justify-center bg-[var(--os-divider)] transition-colors hover:bg-[var(--os-accent)]/60"
            >
              <span className="h-8 w-0.5 rounded-full bg-black/25 dark:bg-white/25 group-hover:bg-white" />
            </div>
            <div className="flex h-full min-w-0 flex-1">
              {renderPane(secondaryTab, 'secondary', secondaryLoading, setSecondaryLoading)}
            </div>
          </>
        )}
      </div>

      {/* Floating ghost pill when dragging a tab out (portaled so viewport coordinates are exact) */}
      {draggingTab &&
        draggingTab.detached &&
        createPortal(
          <div
            className="pointer-events-none fixed z-[1300] flex items-center gap-2 rounded-xl border border-[var(--os-accent)]/60 bg-white/95 px-3 py-2 text-[12px] font-medium text-slate-900 shadow-2xl dark:bg-[#1e2430]/95 dark:text-slate-100"
            style={{
              left: draggingTab.clientX,
              top: draggingTab.clientY,
              transform: 'translate(-50%, -50%)',
            }}
          >
            <Globe size={13} className="text-[var(--os-accent)]" />
            <span className="max-w-[160px] truncate">{draggingLabel}</span>
            <span className="rounded bg-[var(--os-accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--os-accent)]">
              {draggingTab.dropTargetWinId ? 'Snap to merge' : 'New window'}
            </span>
          </div>,
          document.body
        )}

      {/* Right-click menu for Chrome-style tab management */}
      {tabCtx && (() => {
        const ctxTab = tabs.find((t) => t.id === tabCtx.tabId);
        if (!ctxTab) return null;
        const ctxIdx = tabs.findIndex((t) => t.id === ctxTab.id);
        const hasUrl = Boolean(ctxTab.history[ctxTab.historyIndex]);
        const hasOthers = tabs.some((t) => t.id !== ctxTab.id && !t.pinned);
        const hasRight = tabs.some((t, i) => i > ctxIdx && !t.pinned);
        return createPortal(
          <div
            className="os-glass-popover fixed z-[1250] w-52 rounded-xl p-1 text-[12px] text-[var(--os-text)] shadow-2xl"
            style={{ left: tabCtx.x, top: tabCtx.y }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                openTabToRight(ctxTab.id);
                setTabCtx(null);
              }}
              className="flex w-full items-center rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--os-accent)] hover:text-white"
            >
              New Tab to the Right
            </button>
            <button
              type="button"
              onClick={() => {
                duplicateTab(ctxTab.id);
                setTabCtx(null);
              }}
              className="flex w-full items-center rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--os-accent)] hover:text-white"
            >
              Duplicate Tab
            </button>
            <button
              type="button"
              disabled={!hasUrl}
              onClick={() => {
                reloadTabById(ctxTab.id);
                setTabCtx(null);
              }}
              className="flex w-full items-center rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--os-accent)] hover:text-white disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-inherit"
            >
              Reload Tab
            </button>
            <button
              type="button"
              onClick={() => {
                togglePinTab(ctxTab.id);
                setTabCtx(null);
              }}
              className="flex w-full items-center rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--os-accent)] hover:text-white"
            >
              {ctxTab.pinned ? 'Unpin Tab' : 'Pin Tab'}
            </button>
            {onDetachTab && tabs.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  detachTabById(ctxTab.id);
                  setTabCtx(null);
                }}
                className="flex w-full items-center rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--os-accent)] hover:text-white"
              >
                Move to New Window
              </button>
            )}
            <div className="my-1 h-px bg-[var(--os-divider)]" />
            <button
              type="button"
              onClick={() => {
                closeTab(ctxTab.id);
                setTabCtx(null);
              }}
              className="flex w-full items-center rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--os-accent)] hover:text-white"
            >
              Close Tab
            </button>
            <button
              type="button"
              disabled={!hasOthers}
              onClick={() => {
                closeOtherTabs(ctxTab.id);
                setTabCtx(null);
              }}
              className="flex w-full items-center rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--os-accent)] hover:text-white disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-inherit"
            >
              Close Other Tabs
            </button>
            <button
              type="button"
              disabled={!hasRight}
              onClick={() => {
                closeTabsToRight(ctxTab.id);
                setTabCtx(null);
              }}
              className="flex w-full items-center rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--os-accent)] hover:text-white disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-inherit"
            >
              Close Tabs to the Right
            </button>
          </div>,
          document.body
        );
      })()}

      {/* Custom Split View right-pane tab dropdown */}
      {splitMenu &&
        splitEnabled &&
        secondaryTab &&
        createPortal(
          <div
            role="listbox"
            aria-label="Split view tabs"
            className="os-glass-popover fixed z-[1260] max-h-64 overflow-y-auto rounded-xl border border-[var(--os-divider)] p-1 text-[12px] text-[var(--os-text)] shadow-2xl"
            style={{
              left: splitMenu.x,
              top: splitMenu.y,
              width: splitMenu.width,
            }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            {tabs.map((t) => {
              const u = t.history[t.historyIndex] ?? '';
              const tLabel = t.customTitle || (u ? getHostname(u) : 'Start Page');
              const selected = t.id === secondaryTab.id;
              const isLeft = t.id === activeTab.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    setSecondaryTabId(t.id);
                    setActivePane('secondary');
                    setSplitMenu(null);
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors ${
                    selected
                      ? 'bg-[var(--os-accent)] font-medium text-white'
                      : 'text-[var(--os-text)] hover:bg-black/8 dark:hover:bg-white/12'
                  }`}
                >
                  {u ? (
                    <SiteFavicon url={u} alt={tLabel} size={13} />
                  ) : (
                    <Globe
                      size={12}
                      className={`shrink-0 ${selected ? 'text-white/90' : 'opacity-65'}`}
                    />
                  )}
                  <span className="min-w-0 flex-1 truncate">{tLabel}</span>
                  {isLeft && !selected && (
                    <span className="shrink-0 rounded bg-black/8 px-1 py-0.5 text-[9.5px] font-medium text-[var(--os-text-muted)] dark:bg-white/12">
                      Left
                    </span>
                  )}
                  {selected && <Check size={12.5} className="shrink-0" />}
                </button>
              );
            })}
          </div>,
          document.body
        )}

      {/* Floating icon preview while reordering Favorites or Web Apps on Start Page */}
      {draggingIcon &&
        draggingIcon.active &&
        (() => {
          const bm =
            draggingIcon.kind === 'bookmark'
              ? bookmarks.find((b) => b.id === draggingIcon.id)
              : undefined;
          const app =
            draggingIcon.kind === 'app'
              ? installedApps.find((a) => a.id === draggingIcon.id)
              : undefined;
          if (!bm && !app) return null;
          return createPortal(
            <div
              className="pointer-events-none fixed z-[1300] flex flex-col items-center gap-1.5 rounded-2xl bg-white/90 p-2.5 shadow-2xl ring-1 ring-[var(--os-accent)]/50 backdrop-blur-md dark:bg-[#1e2430]/90"
              style={{
                left: draggingIcon.clientX,
                top: draggingIcon.clientY,
                transform: 'translate(-50%, -50%) scale(1.06)',
              }}
            >
              {bm ? (
                <>
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-black/8 dark:bg-white/10 dark:ring-white/12">
                    <SiteFavicon url={bm.url} alt={bm.title} size={26} />
                  </div>
                  <span className="max-w-[92px] truncate text-[11px] font-medium text-slate-900 dark:text-slate-100">
                    {bm.title}
                  </span>
                </>
              ) : (
                app && (
                  <>
                    <WebAppIcon app={app} size={44} />
                    <span className="max-w-[92px] truncate text-[11px] font-medium text-slate-900 dark:text-slate-100">
                      {app.name}
                    </span>
                  </>
                )
              )}
            </div>,
            document.body
          );
        })()}

      {/* Right-click menu for bookmark bar item */}
      {bookmarkCtx &&
        onDeleteBookmark &&
        createPortal(
          <div
            className="os-glass-popover fixed z-[1250] w-40 rounded-lg p-1 text-[12px] text-[var(--os-text)] shadow-xl"
            style={{ left: bookmarkCtx.x, top: bookmarkCtx.y }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                onDeleteBookmark(bookmarkCtx.id);
                setBookmarkCtx(null);
              }}
              className="w-full rounded-md px-2.5 py-1.5 text-left text-rose-500 hover:bg-rose-500 hover:text-white"
            >
              Remove “{bookmarkCtx.title}”
            </button>
          </div>,
          document.body
        )}
    </div>
  );
}
