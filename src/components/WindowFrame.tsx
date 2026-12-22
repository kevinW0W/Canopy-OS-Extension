import React, { useRef, useState } from 'react';
import { DesktopWindow } from '../types';

interface WindowFrameProps {
  win: DesktopWindow;
  isActive: boolean;
  windowStyle?: 'macos' | 'windows';
  onFocus: (id: string) => void;
  onClose: (id: string) => void;
  onMinimize: (id: string) => void;
  onToggleMaximize: (id: string) => void;
  onSnapWindow?: (id: string, side: 'left' | 'right') => void;
  onMove: (id: string, x: number, y: number) => void;
  onResize: (id: string, width: number, height: number) => void;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
}

const MENU_BAR_HEIGHT = 28;
const DOCK_RESERVE = 78;

export function WindowFrame({
  win,
  isActive,
  windowStyle = 'macos',
  onFocus,
  onClose,
  onMinimize,
  onToggleMaximize,
  onSnapWindow,
  onMove,
  onResize,
  headerExtra,
  children,
}: WindowFrameProps) {
  const [controlsHovered, setControlsHovered] = useState(false);
  const [snapMenuOpen, setSnapMenuOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const snapTimer = useRef<number | null>(null);
  const dragState = useRef<{
    type: 'move' | 'resize';
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    originW: number;
    originH: number;
  } | null>(null);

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

  const startDrag = (e: React.PointerEvent, type: 'move' | 'resize') => {
    if (e.button !== 0) return;
    if (type === 'move' && win.isMaximized) return;
    if (type === 'move' && (e.target as HTMLElement).closest('button, input, a')) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    onFocus(win.id);
    setIsDragging(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragState.current = {
      type,
      startX: e.clientX,
      startY: e.clientY,
      originX: win.x,
      originY: win.y,
      originW: win.width,
      originH: win.height,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const state = dragState.current;
    if (!state) return;
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    if (state.type === 'move') {
      const nextX = Math.max(-win.width + 120, Math.min(window.innerWidth - 120, state.originX + dx));
      const nextY = Math.max(MENU_BAR_HEIGHT, Math.min(window.innerHeight - 60, state.originY + dy));
      onMove(win.id, nextX, nextY);
    } else {
      const maxW = window.innerWidth - win.x - 8;
      const maxH = window.innerHeight - win.y - 8;
      const nextW = Math.max(win.minWidth, Math.min(maxW, state.originW + dx));
      const nextH = Math.max(win.minHeight, Math.min(maxH, state.originH + dy));
      onResize(win.id, nextW, nextH);
    }
  };

  const endDrag = (e: React.PointerEvent) => {
    if (dragState.current) {
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
      dragState.current = null;
      setIsDragging(false);
    }
  };

  const frameStyle: React.CSSProperties = win.isMaximized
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
    <section
      role="dialog"
      aria-label={win.title}
      onMouseDown={() => onFocus(win.id)}
      style={frameStyle}
      className={`os-glass-window ${animClass} ${
        isDragging ? '' : 'os-window-bounds-transition'
      } fixed flex flex-col overflow-hidden text-[var(--os-text)] ${
        isActive ? '' : 'os-glass-window-inactive'
      }`}
    >
      {/* Title bar */}
      <div
        onPointerDown={(e) => startDrag(e, 'move')}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={() => onToggleMaximize(win.id)}
        className={`relative flex h-10 shrink-0 cursor-default items-center justify-between gap-3 border-b border-[var(--os-divider)] ${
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
                  aria-label={win.isMaximized ? 'Restore window' : 'Maximize window'}
                  title={win.isMaximized ? 'Restore Down' : 'Maximize'}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSnapMenuOpen(false);
                    onToggleMaximize(win.id);
                  }}
                  className="flex w-11 items-center justify-center transition-colors hover:bg-black/8 dark:hover:bg-white/12"
                >
                  {win.isMaximized ? (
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
                      title="Maximize"
                      aria-label="Maximize window from snap menu"
                      onClick={() => {
                        setSnapMenuOpen(false);
                        if (!win.isMaximized) onToggleMaximize(win.id);
                      }}
                      className="flex h-9 w-12 overflow-hidden rounded border border-[var(--os-divider)] bg-black/5 p-0.5 hover:border-[var(--os-accent)] dark:bg-white/8"
                    >
                      <span
                        className="h-full w-full rounded-[2px]"
                        style={{ backgroundColor: 'var(--os-accent)' }}
                      />
                    </button>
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
                aria-label={win.isMaximized ? 'Restore window' : 'Maximize window'}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleMaximize(win.id);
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

      {/* Corner resize handle */}
      {!win.isMaximized && (
        <div
          onPointerDown={(e) => startDrag(e, 'resize')}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          aria-label="Resize window"
          className="absolute right-0 bottom-0 h-4 w-4 cursor-nwse-resize"
        />
      )}
    </section>
  );
}
