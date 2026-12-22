import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  ExternalLink,
  Headphones,
  Loader2,
  LocateFixed,
  MapPin,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { SEARCH_ENGINE_URLS } from '../data/catalog';
import { SOUND_CHANNELS, SoundChannelId, ambientAudio } from '../lib/audio';
import {
  WeatherSnapshot,
  detectCurrentLocation,
  fetchWeather,
  formatTemp,
  getWmoLabel,
  searchCityLocation,
} from '../lib/location';
import {
  SearchSuggestion,
  fetchSearchSuggestions,
} from '../lib/searchSuggest';
import { safeUrl } from '../lib/storage';
import {
  BookmarkItem,
  DesktopWidget,
  SearchEngine,
  TaskItem,
  WidgetSize,
} from '../types';
import { SiteFavicon } from './AppIcon';
interface WidgetCardProps {
  widget: DesktopWidget;
  isEditing: boolean;
  snapToGrid: boolean;
  use24HourClock: boolean;
  weatherUnit: 'C' | 'F';
  searchEngine?: SearchEngine;
  tasks: TaskItem[];
  bookmarks: BookmarkItem[];
  onMove: (id: string, x: number, y: number) => void;
  onDragPreview?: (
    id: string,
    x: number,
    y: number,
    originX: number,
    originY: number
  ) => { x: number; y: number } | void;
  onDragCancel?: () => void;
  onUpdateWidget: (id: string, patch: Partial<DesktopWidget>) => void;
  onRemoveWidget: (id: string) => void;
  onAddTask: (text: string) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onAddBookmark: (title: string, url: string) => void;
  onDeleteBookmark: (id: string) => void;
  onOpenUrl?: (url: string) => void;
  onApplyLocation?: (loc: {
    city: string;
    latitude: number;
    longitude: number;
    autoLocation: boolean;
  }) => void;
}

const SIZE_DIMENSIONS: Record<WidgetSize, { width: number; minHeight: number }> = {
  sm: { width: 196, minHeight: 158 },
  md: { width: 244, minHeight: 164 },
  lg: { width: 320, minHeight: 164 },
};

const GRID_STEP = 16;

export function DesktopWidgetCard({
  widget,
  isEditing,
  snapToGrid,
  use24HourClock,
  weatherUnit,
  searchEngine = 'google',
  tasks,
  bookmarks,
  onMove,
  onDragPreview,
  onDragCancel,
  onUpdateWidget,
  onRemoveWidget,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onAddBookmark,
  onDeleteBookmark,
  onOpenUrl,
  onApplyLocation,
}: WidgetCardProps) {
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    lastX: number;
    lastY: number;
  } | null>(null);

  const dims = SIZE_DIMENSIONS[widget.size];
  const isDragging = dragPos !== null;

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button, input, textarea, a')) {
      return;
    }
    if (!isEditing) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragPos({ x: widget.x, y: widget.y });
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: widget.x,
      originY: widget.y,
      lastX: widget.x,
      lastY: widget.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const rawX = Math.max(
      12,
      Math.min(
        Math.max(12, window.innerWidth - dims.width - 12),
        d.originX + (e.clientX - d.startX)
      )
    );
    const rawY = Math.max(
      38,
      Math.min(
        Math.max(38, window.innerHeight - dims.minHeight - 84),
        d.originY + (e.clientY - d.startY)
      )
    );
    const snapped = onDragPreview
      ? onDragPreview(widget.id, rawX, rawY, d.originX, d.originY)
      : undefined;
    let nextX = snapped ? snapped.x : snapToGrid ? Math.round(rawX / GRID_STEP) * GRID_STEP : rawX;
    let nextY = snapped ? snapped.y : snapToGrid ? Math.round(rawY / GRID_STEP) * GRID_STEP : rawY;
    nextX = Math.max(12, Math.min(Math.max(12, window.innerWidth - dims.width - 12), nextX));
    nextY = Math.max(38, Math.min(Math.max(38, window.innerHeight - dims.minHeight - 84), nextY));
    d.lastX = nextX;
    d.lastY = nextY;
    setDragPos({ x: nextX, y: nextY });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (d) {
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      const moved = d.lastX !== d.originX || d.lastY !== d.originY;
      dragRef.current = null;
      setDragPos(null);
      if (moved) {
        onMove(widget.id, d.lastX, d.lastY);
      } else {
        onDragCancel?.();
      }
    }
  };

  const handlePointerCancel = (e: React.PointerEvent) => {
    if (dragRef.current) {
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      dragRef.current = null;
      setDragPos(null);
      onDragCancel?.();
    }
  };

  const cycleSize = () => {
    const order: WidgetSize[] = ['sm', 'md', 'lg'];
    const next = order[(order.indexOf(widget.size) + 1) % order.length];
    onUpdateWidget(widget.id, { size: next });
  };

  return (
    <div
      data-widget-id={widget.id}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      style={{
        left: dragPos ? dragPos.x : widget.x,
        top: dragPos ? dragPos.y : widget.y,
        width: dims.width,
        minHeight: dims.minHeight,
      }}
      className={`os-glass-widget animate-os-widget absolute rounded-[20px] p-4 text-[var(--os-text)] ${
        isDragging
          ? 'z-40 cursor-grabbing ring-2 ring-[var(--os-accent)] shadow-2xl scale-[1.02] opacity-95'
          : isEditing
          ? 'z-20 cursor-grab active:cursor-grabbing ring-2 ring-[var(--os-accent)]/70 transition-[left,top,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]'
          : 'focus-within:z-30 transition-[left,top,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]'
      }`}
    >
      {/* Edit controls */}
      {isEditing && (
        <div className="absolute -top-2.5 -right-2.5 z-10 flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              cycleSize();
            }}
            title="Change widget size"
            className="os-glass-popover flex h-6 items-center justify-center rounded-full px-2 text-[10px] font-semibold uppercase text-[var(--os-text)] shadow"
          >
            {widget.size}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemoveWidget(widget.id);
            }}
            title="Remove widget"
            aria-label={`Remove ${widget.title} widget`}
            className="flex h-6 w-6 items-center justify-center rounded-full bg-rose-500 text-white shadow hover:bg-rose-600"
          >
            <Minus size={12} strokeWidth={2.6} />
          </button>
        </div>
      )}

      {widget.type === 'clock' && (
        <ClockWidget
          widget={widget}
          use24HourClock={use24HourClock}
          onUpdate={(cfg) =>
            onUpdateWidget(widget.id, { config: { ...widget.config, ...cfg } })
          }
        />
      )}

      {widget.type === 'calendar' && <CalendarWidget />}

      {widget.type === 'weather' && (
        <WeatherWidget
          widget={widget}
          unit={weatherUnit}
          onUpdate={(cfg) =>
            onUpdateWidget(widget.id, { config: { ...widget.config, ...cfg } })
          }
          onApplyLocation={onApplyLocation}
        />
      )}

      {widget.type === 'tasks' && (
        <TasksWidget
          tasks={tasks}
          onAdd={onAddTask}
          onToggle={onToggleTask}
          onDelete={onDeleteTask}
        />
      )}

      {widget.type === 'focus' && <FocusTimerWidget />}

      {widget.type === 'notes' && (
        <ScratchpadWidget
          value={widget.config?.quickNote ?? ''}
          onChange={(quickNote) =>
            onUpdateWidget(widget.id, {
              config: { ...widget.config, quickNote },
            })
          }
        />
      )}

      {widget.type === 'bookmarks' && (
        <BookmarksWidget
          bookmarks={bookmarks}
          onAdd={onAddBookmark}
          onDelete={onDeleteBookmark}
          onOpenUrl={onOpenUrl}
        />
      )}

      {widget.type === 'ambient' && <AmbientSoundWidget />}

      {widget.type === 'search' && (
        <SearchBarWidget searchEngine={searchEngine} onOpenUrl={onOpenUrl} />
      )}
    </div>
  );
}

/* ---------------- CLOCK ---------------- */
function ClockWidget({
  widget,
  use24HourClock,
  onUpdate,
}: {
  widget: DesktopWidget;
  use24HourClock: boolean;
  onUpdate: (patch: NonNullable<DesktopWidget['config']>) => void;
}) {
  const [now, setNow] = useState(() => new Date());
  const style = widget.config?.clockStyle ?? 'digital';
  const showSeconds = Boolean(widget.config?.showSeconds);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const secondsAngle = now.getSeconds() * 6;
  const minutesAngle = now.getMinutes() * 6 + now.getSeconds() * 0.1;
  const hoursAngle = ((now.getHours() % 12) + now.getMinutes() / 60) * 30;

  const formattedTime = now.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    second: showSeconds ? '2-digit' : undefined,
    hour12: !use24HourClock,
  });
  const [timeMain, period] = use24HourClock
    ? [formattedTime, '']
    : formattedTime.split(/\s+/);

  return (
    <div className="flex h-full flex-col justify-between gap-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-[var(--os-text-muted)]">
          {now.toLocaleDateString(undefined, { weekday: 'long' })}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              onUpdate({ clockStyle: style === 'digital' ? 'analog' : 'digital' })
            }
            className="rounded px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--os-text-muted)] hover:bg-black/8 dark:hover:bg-white/10"
          >
            {style === 'digital' ? 'Analog' : 'Digital'}
          </button>
          {style === 'digital' && (
            <button
              type="button"
              onClick={() => onUpdate({ showSeconds: !showSeconds })}
              className="rounded px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--os-text-muted)] hover:bg-black/8 dark:hover:bg-white/10"
            >
              {showSeconds ? 'Hide sec' : 'Sec'}
            </button>
          )}
        </div>
      </div>

      {style === 'digital' ? (
        <div className="my-auto py-2">
          <div className="font-mono-num flex items-baseline gap-1.5 leading-none">
            <span
              className={`font-semibold tracking-tight ${
                showSeconds ? 'text-[30px]' : 'text-[38px]'
              }`}
            >
              {timeMain}
            </span>
            {period && (
              <span className="text-[12px] font-medium text-[var(--os-text-muted)]">
                {period}
              </span>
            )}
          </div>
          <div className="mt-2 text-[12.5px] text-[var(--os-text-muted)]">
            {now.toLocaleDateString(undefined, {
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-1">
          <svg viewBox="0 0 100 100" className="h-24 w-24">
            <circle
              cx="50"
              cy="50"
              r="46"
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.18"
              strokeWidth="2"
            />
            {Array.from({ length: 12 }).map((_, i) => {
              const angle = (i * 30 * Math.PI) / 180;
              const x1 = 50 + Math.sin(angle) * 38;
              const y1 = 50 - Math.cos(angle) * 38;
              const x2 = 50 + Math.sin(angle) * 43;
              const y2 = 50 - Math.cos(angle) * 43;
              return (
                <line
                  key={i}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="currentColor"
                  strokeOpacity={i % 3 === 0 ? 0.75 : 0.35}
                  strokeWidth={i % 3 === 0 ? 2 : 1}
                  strokeLinecap="round"
                />
              );
            })}
            <line
              x1="50"
              y1="50"
              x2="50"
              y2="27"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              transform={`rotate(${hoursAngle} 50 50)`}
            />
            <line
              x1="50"
              y1="50"
              x2="50"
              y2="18"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              transform={`rotate(${minutesAngle} 50 50)`}
            />
            <line
              x1="50"
              y1="56"
              x2="50"
              y2="14"
              stroke="var(--os-accent)"
              strokeWidth="1.3"
              strokeLinecap="round"
              transform={`rotate(${secondsAngle} 50 50)`}
            />
            <circle cx="50" cy="50" r="2.8" fill="var(--os-accent)" />
          </svg>
        </div>
      )}
    </div>
  );
}

/* ---------------- CALENDAR ---------------- */
function CalendarWidget() {
  const today = new Date();
  const [viewOffset, setViewOffset] = useState(0);

  const { year, month, label, cells } = useMemo(() => {
    const base = new Date(today.getFullYear(), today.getMonth() + viewOffset, 1);
    const y = base.getFullYear();
    const m = base.getMonth();
    const firstDay = base.getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const arr: (number | null)[] = Array(firstDay).fill(null);
    for (let d = 1; d <= daysInMonth; d++) arr.push(d);
    return {
      year: y,
      month: m,
      label: base.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
      cells: arr,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewOffset]);

  const isCurrentMonth =
    year === today.getFullYear() && month === today.getMonth();

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="font-display text-[13px] font-semibold truncate">
          {label}
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => setViewOffset((o) => o - 1)}
            className="flex h-5 w-5 items-center justify-center rounded hover:bg-black/8 dark:hover:bg-white/10"
          >
            <ChevronLeft size={13} />
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => setViewOffset((o) => o + 1)}
            className="flex h-5 w-5 items-center justify-center rounded hover:bg-black/8 dark:hover:bg-white/10"
          >
            <ChevronRight size={13} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-y-0.5 text-center text-[10px] font-medium text-[var(--os-text-muted)]">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <div key={i}>{d}</div>
        ))}
      </div>

      <div className="font-mono-num grid grid-cols-7 gap-y-1 text-center text-[11px]">
        {cells.map((day, idx) => {
          const isToday = isCurrentMonth && day === today.getDate();
          return (
            <div key={idx} className="flex items-center justify-center">
              {day ? (
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full ${
                    isToday
                      ? 'font-semibold text-white'
                      : 'text-[var(--os-text)] opacity-85'
                  }`}
                  style={isToday ? { backgroundColor: 'var(--os-accent)' } : undefined}
                >
                  {day}
                </span>
              ) : (
                <span className="h-5 w-5" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- WEATHER (LIVE OPEN-METEO + AUTO LOCATION) ---------------- */
function describeWmoIcon(code: number): React.ReactNode {
  if (code === 0) return <Sun size={22} className="text-amber-400" />;
  if (code <= 3) return <Cloud size={22} className="text-slate-300" />;
  if (code <= 48) return <CloudFog size={22} className="text-slate-400" />;
  if (code <= 57) return <CloudDrizzle size={22} className="text-sky-400" />;
  if (code <= 67) return <CloudRain size={22} className="text-sky-400" />;
  if (code <= 77) return <CloudSnow size={22} className="text-sky-200" />;
  if (code <= 82) return <CloudRain size={22} className="text-sky-400" />;
  return <CloudLightning size={22} className="text-amber-400" />;
}

function WeatherWidget({
  widget,
  unit,
  onUpdate,
  onApplyLocation,
}: {
  widget: DesktopWidget;
  unit: 'C' | 'F';
  onUpdate: (patch: NonNullable<DesktopWidget['config']>) => void;
  onApplyLocation?: (loc: {
    city: string;
    latitude: number;
    longitude: number;
    autoLocation: boolean;
  }) => void;
}) {
  const [searching, setSearching] = useState(false);
  const [cityInput, setCityInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState<WeatherSnapshot | null>(null);

  const city = widget.config?.city;
  const lat = widget.config?.latitude;
  const lon = widget.config?.longitude;
  const isAuto = Boolean(widget.config?.autoLocation);

  useEffect(() => {
    if (typeof lat !== 'number' || typeof lon !== 'number' || !city) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchWeather(lat, lon)
      .then((snap) => {
        if (!cancelled) setReading(snap);
      })
      .catch(() => {
        if (!cancelled) setError('Unable to reach weather service');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [city, lat, lon]);

  const applyLoc = (loc: {
    city: string;
    latitude: number;
    longitude: number;
    autoLocation: boolean;
  }) => {
    if (onApplyLocation) {
      onApplyLocation(loc);
    } else {
      onUpdate(loc);
    }
    setSearching(false);
    setCityInput('');
  };

  const handleUseCurrentLocation = async () => {
    setLocating(true);
    setError(null);
    try {
      const result = await detectCurrentLocation();
      applyLoc({
        city: result.city,
        latitude: result.latitude,
        longitude: result.longitude,
        autoLocation: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to detect location');
    } finally {
      setLocating(false);
    }
  };

  const handleCitySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = cityInput.trim();
    if (!q) return;
    setLoading(true);
    setError(null);
    try {
      const first = await searchCityLocation(q);
      if (!first) {
        setError('City not found');
      } else {
        applyLoc({
          city: first.city,
          latitude: first.latitude,
          longitude: first.longitude,
          autoLocation: false,
        });
      }
    } catch {
      setError('Lookup failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-full flex-col justify-between gap-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1 text-[11.5px] font-medium text-[var(--os-text-muted)]">
          {isAuto ? (
            <LocateFixed size={12} className="shrink-0 text-[var(--os-accent)]" />
          ) : (
            <MapPin size={12} className="shrink-0" />
          )}
          <span className="truncate">{city || 'Weather'}</span>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={locating}
            title="Use current location"
            aria-label="Use current location"
            className="flex h-5 w-5 items-center justify-center rounded hover:bg-black/8 dark:hover:bg-white/10 disabled:opacity-50"
          >
            {locating ? <Loader2 size={11.5} className="animate-spin" /> : <LocateFixed size={11.5} />}
          </button>
          <button
            type="button"
            onClick={() => {
              setSearching((s) => !s);
              setError(null);
            }}
            aria-label="Change city"
            className="flex h-5 w-5 items-center justify-center rounded hover:bg-black/8 dark:hover:bg-white/10"
          >
            {searching ? <X size={12} /> : <Search size={12} />}
          </button>
        </div>
      </div>

      {searching || !city ? (
        <form onSubmit={handleCitySearch} className="my-auto flex flex-col gap-2">
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={locating}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-2.5 py-1.5 text-[11.5px] font-medium hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-60"
          >
            {locating ? (
              <Loader2 size={12} className="animate-spin" />
            ) : (
              <LocateFixed size={12} className="text-[var(--os-accent)]" />
            )}
            <span>{locating ? 'Detecting location…' : 'Use current location'}</span>
          </button>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={cityInput}
              onChange={(e) => setCityInput(e.target.value)}
              placeholder="Or search city…"
              className="w-full min-w-0 rounded-lg border border-[var(--os-divider)] bg-black/5 px-2.5 py-1.5 text-[12px] outline-none dark:bg-white/8"
            />
            <button
              type="submit"
              disabled={loading}
              className="shrink-0 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium text-white disabled:opacity-50"
              style={{ backgroundColor: 'var(--os-accent)' }}
            >
              {loading ? '…' : 'Set'}
            </button>
          </div>
          {error && <p className="text-[10.5px] leading-snug text-rose-400">{error}</p>}
        </form>
      ) : loading || locating ? (
        <div className="my-auto py-4 text-[12px] text-[var(--os-text-muted)]">
          {locating ? 'Detecting location…' : 'Loading forecast…'}
        </div>
      ) : error ? (
        <div className="my-auto py-2 text-[11.5px] leading-snug text-rose-400">{error}</div>
      ) : reading ? (
        <div className="my-auto flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="font-mono-num text-[38px] font-semibold leading-none tracking-tight">
              {formatTemp(reading.tempC, unit)}
            </span>
            {describeWmoIcon(reading.code)}
          </div>
          <div className="flex items-center justify-between text-[11.5px] text-[var(--os-text-muted)]">
            <span>{getWmoLabel(reading.code)}</span>
            <span className="font-mono-num">
              H {formatTemp(reading.highC, unit)} · L {formatTemp(reading.lowC, unit)}
            </span>
          </div>
          <div className="font-mono-num text-[11px] text-[var(--os-text-muted)] opacity-80">
            Wind {reading.windKmh} km/h
            {typeof reading.humidity === 'number' ? ` · ${reading.humidity}%` : ''}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ---------------- TASKS / REMINDERS ---------------- */
function TasksWidget({
  tasks,
  onAdd,
  onToggle,
  onDelete,
}: {
  tasks: TaskItem[];
  onAdd: (text: string) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [draft, setDraft] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setDraft('');
  };

  const remaining = tasks.filter((t) => !t.done).length;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="font-display text-[13px] font-semibold">Reminders</span>
        <span className="font-mono-num text-[11px] text-[var(--os-text-muted)]">
          {remaining} left
        </span>
      </div>

      <div className="os-scroll flex max-h-[118px] flex-col gap-1.5 overflow-y-auto pr-0.5">
        {tasks.length === 0 ? (
          <div className="py-2 text-[11.5px] text-[var(--os-text-muted)]">
            All clear. Add a reminder below.
          </div>
        ) : (
          tasks.map((task) => (
            <div key={task.id} className="group flex items-start gap-2 text-[12px]">
              <button
                type="button"
                aria-label={task.done ? 'Mark incomplete' : 'Mark complete'}
                onClick={() => onToggle(task.id)}
                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                  task.done
                    ? 'border-transparent text-white'
                    : 'border-[var(--os-text-muted)]/60 hover:border-[var(--os-accent)]'
                }`}
                style={task.done ? { backgroundColor: 'var(--os-accent)' } : undefined}
              >
                {task.done && <Check size={10} strokeWidth={3} />}
              </button>
              <span
                className={`flex-1 leading-snug break-words ${
                  task.done ? 'line-through opacity-50' : ''
                }`}
              >
                {task.text}
              </span>
              <button
                type="button"
                aria-label="Delete reminder"
                onClick={() => onDelete(task.id)}
                className="opacity-0 group-hover:opacity-70 hover:!opacity-100 text-[var(--os-text-muted)]"
              >
                <Trash2 size={11} />
              </button>
            </div>
          ))
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-1.5 pt-1 border-t border-[var(--os-divider)]">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="New reminder…"
          className="w-full min-w-0 bg-transparent text-[12px] outline-none placeholder:text-[var(--os-text-muted)]"
        />
        <button
          type="submit"
          aria-label="Add reminder"
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-black/10 dark:hover:bg-white/12"
        >
          <Plus size={13} />
        </button>
      </form>
    </div>
  );
}

/* ---------------- FOCUS TIMER ---------------- */
const MODES = [
  { key: 'focus', label: 'Focus', seconds: 25 * 60 },
  { key: 'short', label: 'Break', seconds: 5 * 60 },
  { key: 'long', label: 'Rest', seconds: 15 * 60 },
] as const;

function FocusTimerWidget() {
  const [modeIdx, setModeIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(MODES[0].seconds);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const switchMode = (idx: number) => {
    setModeIdx(idx);
    setSecondsLeft(MODES[idx].seconds);
    setRunning(false);
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="flex h-full flex-col justify-between gap-2.5">
      <div className="flex items-center justify-between gap-1 rounded-lg bg-black/5 p-0.5 dark:bg-white/8">
        {MODES.map((m, idx) => (
          <button
            key={m.key}
            type="button"
            onClick={() => switchMode(idx)}
            className={`flex-1 rounded-md py-0.5 text-[10.5px] font-medium transition-colors ${
              idx === modeIdx
                ? 'bg-[var(--os-glass-bg-strong)] text-[var(--os-text)] shadow-sm'
                : 'text-[var(--os-text-muted)]'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="font-mono-num text-center text-[34px] font-semibold leading-none tracking-tight">
        {mm}:{ss}
      </div>

      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => setRunning((r) => !r)}
          className="flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-[12px] font-medium text-white transition-opacity hover:opacity-90"
          style={{ backgroundColor: 'var(--os-accent)' }}
        >
          {running ? <Pause size={13} /> : <Play size={13} />}
          {running ? 'Pause' : 'Start'}
        </button>
        <button
          type="button"
          aria-label="Reset timer"
          onClick={() => {
            setRunning(false);
            setSecondsLeft(MODES[modeIdx].seconds);
          }}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--os-divider)] hover:bg-black/5 dark:hover:bg-white/10"
        >
          <RotateCcw size={13} />
        </button>
      </div>
    </div>
  );
}

/* ---------------- SCRATCHPAD ---------------- */
function ScratchpadWidget({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div className="flex h-full flex-col gap-2">
      <div className="font-display text-[13px] font-semibold">Scratchpad</div>
      <textarea
        data-gramm="false"
        data-gramm_editor="false"
        data-enable-grammarly="false"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Jot down a quick thought…"
        rows={5}
        className="os-scroll w-full flex-1 resize-none bg-transparent text-[12.5px] leading-relaxed outline-none placeholder:text-[var(--os-text-muted)]"
      />
    </div>
  );
}

/* ---------------- BOOKMARKS ---------------- */
function BookmarksWidget({
  bookmarks,
  onAdd,
  onDelete,
  onOpenUrl,
}: {
  bookmarks: BookmarkItem[];
  onAdd: (title: string, url: string) => void;
  onDelete: (id: string) => void;
  onOpenUrl?: (url: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !url.trim()) return;
    onAdd(title.trim(), safeUrl(url));
    setTitle('');
    setUrl('');
    setAdding(false);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="font-display text-[13px] font-semibold">Quick Links</span>
        <button
          type="button"
          onClick={() => setAdding((a) => !a)}
          aria-label="Add bookmark"
          className="flex h-5 w-5 items-center justify-center rounded hover:bg-black/8 dark:hover:bg-white/10"
        >
          {adding ? <X size={12} /> : <Plus size={12} />}
        </button>
      </div>

      {adding ? (
        <form onSubmit={handleAdd} className="flex flex-col gap-1.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Label"
            className="rounded-md border border-[var(--os-divider)] bg-black/5 px-2 py-1 text-[12px] outline-none dark:bg-white/8"
          />
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com"
            className="rounded-md border border-[var(--os-divider)] bg-black/5 px-2 py-1 text-[12px] outline-none dark:bg-white/8"
          />
          <button
            type="submit"
            className="rounded-md py-1 text-[11.5px] font-medium text-white"
            style={{ backgroundColor: 'var(--os-accent)' }}
          >
            Save Link
          </button>
        </form>
      ) : (
        <div className="grid grid-cols-2 gap-1.5">
          {bookmarks.map((bm) => (
            <div
              key={bm.id}
              className="group relative flex items-center gap-1.5 rounded-lg border border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-2 py-1.5 text-[11.5px]"
            >
              <a
                href={safeUrl(bm.url)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (onOpenUrl && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                    e.preventDefault();
                    onOpenUrl(safeUrl(bm.url));
                  }
                }}
                className="flex min-w-0 flex-1 items-center gap-1.5 hover:text-[var(--os-accent)]"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] bg-white/90 shadow-sm ring-1 ring-black/5">
                  <SiteFavicon
                    url={bm.url}
                    alt={bm.title}
                    size={13}
                    fallbackColor={bm.color}
                  />
                </span>
                <span className="truncate font-medium">{bm.title}</span>
                <ExternalLink size={10} className="shrink-0 opacity-45" />
              </a>
              <button
                type="button"
                aria-label={`Remove ${bm.title}`}
                onClick={() => onDelete(bm.id)}
                className="hidden group-hover:flex h-4 w-4 items-center justify-center rounded text-[var(--os-text-muted)] hover:text-rose-500"
              >
                <X size={10} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------- AMBIENT SOUND (WEB AUDIO) ---------------- */
function AmbientSoundWidget() {
  const [playing, setPlaying] = useState(() => ambientAudio.isPlaying());
  const [volumes, setVolumes] = useState<Record<SoundChannelId, number>>(() =>
    ambientAudio.getVolumes()
  );

  useEffect(() => {
    return ambientAudio.subscribe(() => {
      setPlaying(ambientAudio.isPlaying());
      setVolumes(ambientAudio.getVolumes());
    });
  }, []);

  const togglePlay = async () => {
    await ambientAudio.setPlaying(!playing);
  };

  const changeVol = (id: SoundChannelId, val: number) => {
    ambientAudio.setVolume(id, val);
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Headphones size={13.5} className="text-[var(--os-accent)]" />
          <span className="font-display text-[13px] font-semibold">
            Ambient Sound
          </span>
        </div>
        <button
          type="button"
          onClick={togglePlay}
          className="inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-90"
          style={{ backgroundColor: 'var(--os-accent)' }}
        >
          {playing ? <Pause size={10} /> : <Play size={10} />}
          {playing ? 'Pause' : 'Play'}
        </button>
      </div>

      <div className="space-y-2">
        {SOUND_CHANNELS.map((ch) => (
          <div key={ch.id} className="flex items-center gap-2 text-[11.5px]">
            <span className="w-11 shrink-0 font-medium text-[var(--os-text-muted)]">
              {ch.label}
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volumes[ch.id]}
              aria-label={`${ch.label} volume`}
              onChange={(e) => changeVol(ch.id, Number(e.target.value))}
              className="h-1.5 flex-1 cursor-pointer accent-[var(--os-accent)]"
            />
            <span className="font-mono-num w-7 text-right text-[10.5px] text-[var(--os-text-muted)]">
              {Math.round(volumes[ch.id] * 100)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- WEB SEARCH ---------------- */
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

function SearchBarWidget({
  searchEngine,
  onOpenUrl,
}: {
  searchEngine: SearchEngine;
  onOpenUrl?: (url: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const engine = SEARCH_ENGINE_URLS[searchEngine] ?? SEARCH_ENGINE_URLS.google;
  const containerRef = useRef<HTMLDivElement>(null);

  const trimmed = query.trim();

  useEffect(() => {
    if (!trimmed) {
      setSuggestions([]);
      setActiveIndex(0);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const list = await fetchSearchSuggestions(trimmed, controller.signal);
        if (!controller.signal.aborted) {
          setSuggestions(list);
          setActiveIndex(0);
        }
      } catch {
        // ignore aborted or network errors
      }
    }, 120);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [isOpen]);

  const rows = useMemo<Array<{ text: string; subtitle?: string; isPrimary?: boolean }>>(() => {
    if (!trimmed) return [];
    return [
      { text: trimmed, subtitle: `${engine.label} Search`, isPrimary: true },
      ...suggestions,
    ];
  }, [trimmed, suggestions, engine.label]);

  const runSearch = (term: string) => {
    const q = term.trim();
    if (!q) return;
    const url = engine.url(q);
    if (onOpenUrl) {
      onOpenUrl(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
    setQuery('');
    setSuggestions([]);
    setIsOpen(false);
    setActiveIndex(0);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const picked = isOpen && rows[activeIndex] ? rows[activeIndex].text : trimmed;
    runSearch(picked);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!rows.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIsOpen(true);
      setActiveIndex((prev) => (prev + 1) % rows.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIsOpen(true);
      setActiveIndex((prev) => (prev - 1 + rows.length) % rows.length);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
    }
  };

  const showDropdown = isOpen && rows.length > 0;

  return (
    <div ref={containerRef} className="relative flex h-full flex-col justify-center gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-[13px] font-semibold">Search</span>
        <span className="text-[11px] font-medium text-[var(--os-text-muted)]">
          {engine.label}
        </span>
      </div>
      <div className="relative">
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 rounded-xl border border-[var(--os-divider)] bg-black/5 px-3 py-2.5 dark:bg-white/8"
        >
          <Search size={15} className="shrink-0 text-[var(--os-text-muted)]" />
          <input
            type="text"
            value={query}
            autoComplete="off"
            spellCheck={false}
            onFocus={() => setIsOpen(true)}
            onKeyDown={handleKeyDown}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
              setActiveIndex(0);
            }}
            placeholder={`Search ${engine.label}…`}
            aria-label={`Search ${engine.label}`}
            aria-expanded={showDropdown}
            className="w-full min-w-0 bg-transparent text-[13px] outline-none placeholder:text-[var(--os-text-muted)]"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery('');
                setSuggestions([]);
                setActiveIndex(0);
              }}
              className="text-[var(--os-text-muted)] hover:text-[var(--os-text)]"
            >
              <X size={13} />
            </button>
          )}
        </form>

        {showDropdown && (
          <div
            role="listbox"
            className="absolute right-0 left-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-2xl border border-[var(--os-divider)] bg-white/95 py-1.5 shadow-2xl dark:bg-[#1e2430]/95"
          >
            {rows.map((row, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={`${row.isPrimary ? 'p' : 's'}-${row.text}`}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => runSearch(row.text)}
                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] transition-colors ${
                    isActive
                      ? 'bg-black/8 text-[var(--os-text)] dark:bg-white/12'
                      : 'text-[var(--os-text)] hover:bg-black/5 dark:hover:bg-white/8'
                  }`}
                >
                  <Search
                    size={13.5}
                    className="shrink-0 text-[var(--os-text-muted)]"
                  />
                  <span className="min-w-0 flex-1 truncate">
                    {row.isPrimary
                      ? row.text
                      : renderHighlightedSuggestion(row.text, trimmed)}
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
        )}
      </div>
      <p className="text-[11px] text-[var(--os-text-muted)]">
        Press Enter to open results in a new tab.
      </p>
    </div>
  );
}
