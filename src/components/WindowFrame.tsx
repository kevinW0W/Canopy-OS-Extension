import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DesktopWindow } from '../types';

interface WindowFrameProps {
  win: DesktopWindow;
  isActive: boolean;
  windowStyle?: 'macos' | 'windows';
  onFocus: (id: string) => void;
  onClose: (id: string) => void;
  onMinimize: (id: string) => void;
  onToggleMaximize: (id: string) => void;
  onToggleFullScreen?: (id: string) => void;
  onSnapWindow?: (id: string, side: 'left' | 'right') => void;
  onMove: (id: string, x: number, y: number) => void;
  onResize: (id: string, width: number, height: number, x?: number, y?: number) => void;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
}

const MENU_BAR_HEIGHT = 28;
const DOCK_RESERVE = 78;
const EDGE_MARGIN = 4;

type ResizeDir = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

const RESIZE_CURSORS: Record<ResizeDir, string> = {
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  nw: 'nwse-resize',
  se: 'nwse-resize',
};

const RESIZE_HANDLES: Array<{ dir: ResizeDir; className: string; label: string }> = [
  // Edges (extend 5px outside the border and 3px inside so they are easy to grab without covering UI controls)
  { dir: 'n', label: 'Resize top edge', className: 'top-[-5px] left-[8px] right-[8px] h-[8px] cursor-ns-resize z-10' },
  { dir: 's', label: 'Resize bottom edge', className: 'bottom-[-5px] left-[8px] right-[8px] h-[8px] cursor-ns-resize z-10' },
  { dir: 'e', label: 'Resize right edge', className: 'right-[-5px] top-[8px] bottom-[8px] w-[8px] cursor-ew-resize z-10' },
  { dir: 'w', label: 'Resize left edge', className: 'left-[-5px] top-[8px] bottom-[8px] w-[8px] cursor-ew-resize z-10' },
  // Corners (prioritized above edges)
  { dir: 'nw', label: 'Resize top-left corner', className: 'left-[-7px] top-[-7px] h-[14px] w-[14px] cursor-nwse-resize z-20' },
  { dir: 'ne', label: 'Resize top-right corner', className: 'right-[-7px] top-[-7px] h-[14px] w-[14px] cursor-nesw-resize z-20' },
  { dir: 'sw', label: 'Resize bottom-left corner', className: 'left-[-7px] bottom-[-7px] h-[14px] w-[14px] cursor-nesw-resize z-20' },
  { dir: 'se', label: 'Resize bottom-right corner', className: 'right-[-7px] bottom-[-7px] h-[14px] w-[14px] cursor-nwse-resize z-20' },
];

export function WindowFrame({
  win,
  isActive,
  windowStyle = 'macos',
  onFocus,
  onClose,
  onMinimize,
  onToggleMaximize,
  onToggleFullScreen,
  onSnapWindow,
  onMove,
  onResize,
  headerExtra,
  children,
}: WindowFrameProps) {
  const [controlsHovered, setControlsHovered] = useState(false);
  const [snapMenuOpen, setSnapMenuOpen] = useState(false);
  const [activeResizeDir, setActiveResizeDir] = useState<ResizeDir | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const snapTimer = useRef<number | null>(null);
  const dragState = useRef<{
    type: 'move' | 'resize';
    dir?: ResizeDir;
    activated: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    originW: number;
    originH: number;
  } | null>(null);
  const cleanupDragRef = useRef<(() => void) | null>(null);

  const onMoveRef = useRef(onMove);
  const onResizeRef = useRef(onResize);
  onMoveRef.current = onMove;
  onResizeRef.current = onResize;

  useEffect(() => {
    return () => {
      cleanupDragRef.current?.();
    };
  }, []);

  if (win.isMinimized) return null;

  const isWindows = windowStyle === 'windows';

  const openSnapSoon = () => {
    if (!onSnapWindow) return;
    if (snapTimer.current) window.clearTimeout(snapTimer.current);
    snapTimer.current = window.setTimeout(() => setSnapMenuOpen(true), 240);
  };

  const closeSnapSoon = () => {
    if (snapTimer.current) window.clearTimeout(snapTimer.current);
    snapTimer.current = window.setTimeout(() => setSnapMenuOpen(false), 180);
  };

  const startDrag = (e: React.PointerEvent, type: 'move' | 'resize', dir?: ResizeDir) => {
    if (e.button !== 0) return;
    if (win.isMaximized || win.isFullScreen) return;
    if (type === 'move' && (e.target as HTMLElement).closest('button, input, a')) {
      return;
    }
    if (type === 'resize') {
      e.preventDefault();
    }
    e.stopPropagation();
    onFocus(win.id);

    cleanupDragRef.current?.();

    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    const state = {
      type,
      dir,
      activated: type === 'resize',
      startX: e.clientX,
      startY: e.clientY,
      originX: win.x,
      originY: win.y,
      originW: win.width,
      originH: win.height,
    };
    dragState.current = state;

    if (type === 'resize') {
      document.body.style.cursor = dir ? RESIZE_CURSORS[dir] : 'default';
      document.body.style.userSelect = 'none';
      setActiveResizeDir(dir ?? null);
      setIsDragging(true);
    }

    const handleGlobalMove = (ev: PointerEvent) => {
      const s = dragState.current;
      if (!s) return;
      const dx = ev.clientX - s.startX;
      const dy = ev.clientY - s.startY;
      if (s.type === 'move') {
        if (!s.activated) {
          if (Math.hypot(dx, dy) < 3) return;
          s.activated = true;
          document.body.style.userSelect = 'none';
          setIsDragging(true);
        }
        const nextX = Math.max(-s.originW + 120, Math.min(window.innerWidth - 120, s.originX + dx));
        const nextY = Math.max(MENU_BAR_HEIGHT, Math.min(window.innerHeight - 60, s.originY + dy));
        onMoveRef.current(win.id, nextX, nextY);
        return;
      }

      const d = s.dir;
      if (!d) return;
      const startLeft = s.originX;
      const startTop = s.originY;
      const startRight = s.originX + s.originW;
      const startBottom = s.originY + s.originH;

      let nextX = startLeft;
      let nextY = startTop;
      let nextW = s.originW;
      let nextH = s.originH;

      if (d.includes('e')) {
        const maxW = Math.max(win.minWidth, window.innerWidth - startLeft - EDGE_MARGIN);
        nextW = Math.max(win.minWidth, Math.min(maxW, s.originW + dx));
      } else if (d.includes('w')) {
        const maxLeft = startRight - win.minWidth;
        const minLeft = Math.min(EDGE_MARGIN, maxLeft);
        nextX = Math.max(minLeft, Math.min(maxLeft, startLeft + dx));
        nextW = startRight - nextX;
      }

      if (d.includes('s')) {
        const maxH = Math.max(win.minHeight, window.innerHeight - startTop - EDGE_MARGIN);
        nextH = Math.max(win.minHeight, Math.min(maxH, s.originH + dy));
      } else if (d.includes('n')) {
        const maxTop = startBottom - win.minHeight;
        const minTop = Math.min(MENU_BAR_HEIGHT, maxTop);
        nextY = Math.max(minTop, Math.min(maxTop, startTop + dy));
        nextH = startBottom - nextY;
      }

      onResizeRef.current(win.id, Math.round(nextW), Math.round(nextH), Math.round(nextX), Math.round(nextY));
    };

    const cleanup = () => {
      const wasActive = dragState.current?.activated ?? false;
      dragState.current = null;
      cleanupDragRef.current = null;
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
      window.removeEventListener('pointermove', handleGlobalMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      if (wasActive) {
        setActiveResizeDir(null);
        setIsDragging(false);
      }
    };

    cleanupDragRef.current = cleanup;
    window.addEventListener('pointermove', handleGlobalMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
  };

  const isTrueFullScreen = Boolean(win.isFullScreen);

  const frameStyle: React.CSSProperties = isTrueFullScreen
    ? {
        left: 0,
        top: 0,
        width: '100vw',
        height: '100vh',
        borderRadius: 0,
        zIndex: Math.max(win.zIndex, 1000),
      }
    : win.isMaximized
    ? {
        left: 8,
        top: MENU_BAR_HEIGHT + 6,
        width: 'calc(100vw - 16px)',
        height: `calc(100vh - ${MENU_BAR_HEIGHT + DOCK_RESERVE + 10}px)`,
        zIndex: win.zIndex,
      }
    : {
        left: win.x,
        top: win.y,
        width: win.width,
        height: win.height,
        zIndex: win.zIndex,
      };

  const animClass =
    win.animState === 'closing'
      ? 'animate-os-window-close'
      : win.animState === 'minimizing'
      ? 'animate-os-window-minimize'
      : win.animState === 'restoring'
      ? 'animate-os-window-restore'
      : 'animate-os-window';

  return (
    <>
      {isDragging &&
        createPortal(
          <div
            className="fixed inset-0 z-[1200] bg-transparent"
            style={{ cursor: activeResizeDir ? RESIZE_CURSORS[activeResizeDir] : 'default' }}
          />,
          document.body
        )}
      <section
        role="dialog"
        aria-label={win.title}
        onMouseDown={() => onFocus(win.id)}
        style={frameStyle}
        className={`os-glass-window ${animClass} ${
          isDragging ? '' : 'os-window-bounds-transition'
        } fixed flex flex-col text-[var(--os-text)] ${
          isActive ? '' : 'os-glass-window-inactive'
        }`}
      >
        <div className="flex h-full w-full flex-col overflow-hidden rounded-[inherit]">
          {/* Title bar */}
          <div
            onPointerDown={(e) => startDrag(e, 'move')}
            onDoubleClick={(e) => {
              if ((e.target as HTMLElement).closest('button, input, a')) return;
              onToggleMaximize(win.id);
            }}
            className={`relative flex h-10 shrink-0 cursor-default select-none items-center justify-between gap-3 border-b border-[var(--os-divider)] ${
              isWindows ? 'pl-4 pr-0' : 'px-3.5'
            }`}
            style={{ background: 'var(--os-glass-highlight)' }}
          >
        {isWindows ? (
          <>
            {/* Windows style: left-aligned title */}
            <div className="flex min-w-0 flex-1 items-center">
              {headerExtra ? (
                <div className="flex w-full items-center min-w-0">{headerExtra}</div>
              ) : (
                <span
                  className={`font-display text-[13px] font-medium tracking-tight truncate ${
                    isActive ? 'opacity-95' : 'opacity-55'
                  }`}
                >
                  {win.title}
                </span>
              )}
            </div>

            {/* Windows 11 style right-aligned controls */}
            <div className="relative flex h-full items-stretch shrink-0">
              <button
                type="button"
                aria-label="Minimize window"
                title="Minimize"
                onClick={(e) => {
                  e.stopPropagation();
                  onMinimize(win.id);
                }}
                className="flex w-11 items-center justify-center transition-colors hover:bg-black/8 dark:hover:bg-white/12"
              >
                <svg width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.2">
                  <path d="M1 5h8" />
                </svg>
              </button>

              <div
                className="relative flex"
                onMouseEnter={openSnapSoon}
                onMouseLeave={closeSnapSoon}
              >
                <button
                  type="button"
                  aria-label={win.isFullScreen ? 'Exit full screen' : win.isMaximized ? 'Restore window' : 'Maximize window'}
                  title={
                    win.isFullScreen
                      ? 'Exit Full Screen'
                      : win.isMaximized
                      ? 'Restore Down'
                      : 'Maximize (with bar & Dock)'
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    setSnapMenuOpen(false);
                    if (win.isFullScreen && onToggleFullScreen) {
                      onToggleFullScreen(win.id);
                    } else if (e.altKey && onToggleFullScreen) {
                      onToggleFullScreen(win.id);
                    } else {
                      onToggleMaximize(win.id);
                    }
                  }}
                  className="flex w-11 items-center justify-center transition-colors hover:bg-black/8 dark:hover:bg-white/12"
                >
                  {win.isMaximized || win.isFullScreen ? (
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.1">
                      <rect x="1" y="2.8" width="6.2" height="6.2" rx="0.8" />
                      <path d="M3 2.8V1.8a0.8 0.8 0 0 1 0.8-0.8H8.2a0.8 0.8 0 0 1 0.8 0.8v4.4a0.8 0.8 0 0 1-0.8 0.8H7.2" />
                    </svg>
                  ) : (
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.1">
                      <rect x="1.2" y="1.2" width="7.6" height="7.6" rx="0.9" />
                    </svg>
                  )}
                </button>

                {/* Windows 11 Snap Assist popover on hover */}
                {snapMenuOpen && onSnapWindow && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="os-glass-popover animate-os-popover absolute top-10 right-0 z-50 flex items-center gap-1.5 rounded-xl p-2 shadow-xl"
                  >
                    <button
                      type="button"
                      title="Snap left"
                      aria-label="Snap window left"
                      onClick={() => {
                        setSnapMenuOpen(false);
                        onSnapWindow(win.id, 'left');
                      }}
                      className="flex h-9 w-12 overflow-hidden rounded border border-[var(--os-divider)] bg-black/5 p-0.5 hover:border-[var(--os-accent)] dark:bg-white/8"
                    >
                      <span
                        className="h-full w-1/2 rounded-[2px]"
                        style={{ backgroundColor: 'var(--os-accent)' }}
                      />
                    </button>
                    <button
                      type="button"
                      title="Snap right"
                      aria-label="Snap window right"
                      onClick={() => {
                        setSnapMenuOpen(false);
                        onSnapWindow(win.id, 'right');
                      }}
                      className="flex h-9 w-12 justify-end overflow-hidden rounded border border-[var(--os-divider)] bg-black/5 p-0.5 hover:border-[var(--os-accent)] dark:bg-white/8"
                    >
                      <span
                        className="h-full w-1/2 rounded-[2px]"
                        style={{ backgroundColor: 'var(--os-accent)' }}
                      />
                    </button>
                    <button
                      type="button"
                      title="Maximize (keep bar & Dock)"
                      aria-label="Maximize window from snap menu"
                      onClick={() => {
                        setSnapMenuOpen(false);
                        if (win.isFullScreen && onToggleFullScreen) {
                          onToggleFullScreen(win.id);
                        }
                        if (!win.isMaximized) onToggleMaximize(win.id);
                      }}
                      className="flex h-9 w-12 overflow-hidden rounded border border-[var(--os-divider)] bg-black/5 p-0.5 hover:border-[var(--os-accent)] dark:bg-white/8"
                    >
                      <span
                        className="h-full w-full rounded-[2px]"
                        style={{ backgroundColor: 'var(--os-accent)' }}
                      />
                    </button>
                    {onToggleFullScreen && (
                      <button
                        type="button"
                        title="Full Screen (hide bar & Dock)"
                        aria-label="Enter full screen from snap menu"
                        onClick={() => {
                          setSnapMenuOpen(false);
                          onToggleFullScreen(win.id);
                        }}
                        className="flex h-9 w-12 items-center justify-center overflow-hidden rounded border border-[var(--os-divider)] bg-black/5 p-0.5 text-[10px] font-semibold hover:border-[var(--os-accent)] dark:bg-white/8"
                      >
                        <span
                          className="flex h-full w-full items-center justify-center rounded-[2px] text-[9px] text-white"
                          style={{ backgroundColor: 'var(--os-accent)' }}
                        >
                          Full
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                aria-label="Close window"
                title="Close"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose(win.id);
                }}
                className="flex w-11 items-center justify-center transition-colors hover:bg-[#e81123] hover:text-white"
              >
                <svg width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round">
                  <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" />
                </svg>
              </button>
            </div>
          </>
        ) : (
          <>
            {/* macOS style: traffic light buttons */}
            <div
              className="flex items-center gap-2 shrink-0"
              onMouseEnter={() => setControlsHovered(true)}
              onMouseLeave={() => setControlsHovered(false)}
            >
              <button
                type="button"
                aria-label="Close window"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose(win.id);
                }}
                className="flex h-3 w-3 items-center justify-center rounded-full transition-opacity"
                style={{
                  backgroundColor: isActive || controlsHovered ? '#ff5f57' : 'rgba(148,163,184,0.45)',
                  boxShadow: 'inset 0 0 0 0.5px rgba(0,0,0,0.18)',
                }}
              >
                {controlsHovered && (
                  <svg width="7" height="7" viewBox="0 0 10 10" stroke="rgba(76,0,0,0.85)" strokeWidth="1.8" strokeLinecap="round">
                    <path d="M2 2l6 6M8 2L2 8" />
                  </svg>
                )}
              </button>

              <button
                type="button"
                aria-label="Minimize window"
                onClick={(e) => {
                  e.stopPropagation();
                  onMinimize(win.id);
                }}
                className="flex h-3 w-3 items-center justify-center rounded-full transition-opacity"
                style={{
                  backgroundColor: isActive || controlsHovered ? '#febc2e' : 'rgba(148,163,184,0.45)',
                  boxShadow: 'inset 0 0 0 0.5px rgba(0,0,0,0.18)',
                }}
              >
                {controlsHovered && (
                  <svg width="7" height="7" viewBox="0 0 10 10" stroke="rgba(102,60,0,0.85)" strokeWidth="1.8" strokeLinecap="round">
                    <path d="M1.5 5h7" />
                  </svg>
                )}
              </button>

              <button
                type="button"
                aria-label={win.isFullScreen ? 'Exit full screen' : win.isMaximized ? 'Restore window' : 'Maximize window'}
                title={
                  win.isFullScreen
                    ? 'Exit Full Screen'
                    : win.isMaximized
                    ? 'Restore Window'
                    : 'Maximize (with bar & Dock) • Option-click for Full Screen'
                }
                onClick={(e) => {
                  e.stopPropagation();
                  if (win.isFullScreen && onToggleFullScreen) {
                    onToggleFullScreen(win.id);
                  } else if (e.altKey && onToggleFullScreen) {
                    onToggleFullScreen(win.id);
                  } else {
                    onToggleMaximize(win.id);
                  }
                }}
                className="flex h-3 w-3 items-center justify-center rounded-full transition-opacity"
                style={{
                  backgroundColor: isActive || controlsHovered ? '#28c840' : 'rgba(148,163,184,0.45)',
                  boxShadow: 'inset 0 0 0 0.5px rgba(0,0,0,0.18)',
                }}
              >
                {controlsHovered && (
                  <svg width="7" height="7" viewBox="0 0 10 10" fill="rgba(0,68,0,0.8)">
                    <path d="M2 2h4.2L2 6.2V2zm6 6H3.8L8 3.8V8z" />
                  </svg>
                )}
              </button>
            </div>

            {/* Centered title */}
            <div className="flex min-w-0 flex-1 items-center justify-center">
              {headerExtra ? (
                <div className="flex w-full items-center justify-center min-w-0">{headerExtra}</div>
              ) : (
                <span className="font-display text-[13px] font-semibold tracking-tight truncate opacity-90">
                  {win.title}
                </span>
              )}
            </div>

            {/* Symmetry spacer */}
            <div className="w-[52px] shrink-0" />
          </>
        )}
      </div>

      {/* Body */}
      <div className="relative flex-1 min-h-0 overflow-hidden select-none">
        {children}
      </div>

        </div>

        {/* 8-directional resize handles (all edges and corners) */}
        {!win.isMaximized && !win.isFullScreen &&
          RESIZE_HANDLES.map((handle) => (
            <div
              key={handle.dir}
              onPointerDown={(e) => startDrag(e, 'resize', handle.dir)}
              aria-label={handle.label}
              className={`absolute select-none touch-none ${handle.className}`}
            />
          ))}
      </section>
    </>
  );
}
