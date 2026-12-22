import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Columns2,
  EyeOff,
  Headphones,
  Layers,
  LayoutGrid,
  Loader2,
  LocateFixed,
  MapPin,
  Monitor,
  Moon,
  Pause,
  Play,
  Search,
  Sliders,
  Sun,
  Terminal,
  Volume2,
} from 'lucide-react';
import { ACCENT_SWATCHES } from '../data/catalog';
import { SOUND_CHANNELS, SoundChannelId, ambientAudio } from '../lib/audio';
import {
  WeatherSnapshot,
  detectCurrentLocation,
  fetchWeather,
  formatTemp,
  getWmoLabel,
} from '../lib/location';
import { BuiltInAppId, DesktopSettings, DesktopTheme } from '../types';

interface ControlCenterProps {
  activeTheme: DesktopTheme;
  allThemes: DesktopTheme[];
  settings: DesktopSettings;
  isEditingWidgets: boolean;
  onClose: () => void;
  onSelectTheme: (themeId: string) => void;
  onCycleWallpaper: () => void;
  onUpdateSettings: (patch: Partial<DesktopSettings>) => void;
  onApplyLocation: (loc: {
    city: string;
    latitude: number;
    longitude: number;
    autoLocation: boolean;
  }) => void;
  onToggleEditWidgets: () => void;
  onOpenMissionControl: () => void;
  onOpenSpotlight: () => void;
  onOpenApp: (appId: BuiltInAppId, payload?: { settingsTab?: string }) => void;
  onArrangeWindows: (mode: 'cascade' | 'tile' | 'snapLeft' | 'snapRight' | 'minimizeAll' | 'closeAll') => void;
}

function WeatherGlyph({ code, size = 18 }: { code: number; size?: number }) {
  if (code === 0) return <Sun size={size} className="text-amber-400" />;
  if (code <= 3) return <Cloud size={size} className="text-slate-300" />;
  if (code <= 48) return <CloudFog size={size} className="text-slate-400" />;
  if (code <= 57) return <CloudDrizzle size={size} className="text-sky-400" />;
  if (code <= 67) return <CloudRain size={size} className="text-sky-400" />;
  if (code <= 77) return <CloudSnow size={size} className="text-sky-200" />;
  if (code <= 82) return <CloudRain size={size} className="text-sky-400" />;
  return <CloudLightning size={size} className="text-amber-400" />;
}

export function ControlCenter({
  activeTheme,
  allThemes,
  settings,
  isEditingWidgets,
  onClose,
  onSelectTheme,
  onCycleWallpaper,
  onUpdateSettings,
  onApplyLocation,
  onToggleEditWidgets,
  onOpenMissionControl,
  onOpenSpotlight,
  onOpenApp,
  onArrangeWindows,
}: ControlCenterProps) {
  const [ambientPlaying, setAmbientPlaying] = useState(() => ambientAudio.isPlaying());
  const [masterVolume, setMasterVolume] = useState(() => ambientAudio.getMasterVolume());
  const [ambientVolumes, setAmbientVolumes] = useState<Record<SoundChannelId, number>>(() =>
    ambientAudio.getVolumes()
  );
  const [mixerExpanded, setMixerExpanded] = useState(false);

  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  const effectiveAccent = settings.accentOverride || activeTheme.accentColor;
  const brightness = settings.brightness ?? 1;

  // Keep ambient audio UI live-synced with MenuBar, Widget, and Terminal
  useEffect(() => {
    return ambientAudio.subscribe(() => {
      setAmbientPlaying(ambientAudio.isPlaying());
      setMasterVolume(ambientAudio.getMasterVolume());
      setAmbientVolumes(ambientAudio.getVolumes());
    });
  }, []);

  // Fetch live weather whenever saved location coords are present
  useEffect(() => {
    if (
      typeof settings.locationLat !== 'number' ||
      typeof settings.locationLon !== 'number'
    ) {
      setWeather(null);
      return;
    }
    let cancelled = false;
    setWeatherLoading(true);
    fetchWeather(settings.locationLat, settings.locationLon)
      .then((snap) => {
        if (!cancelled) setWeather(snap);
      })
      .catch(() => {
        if (!cancelled) setWeather(null);
      })
      .finally(() => {
        if (!cancelled) setWeatherLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [settings.locationLat, settings.locationLon]);

  const toggleLightDark = () => {
    const targetMode = activeTheme.mode === 'dark' ? 'light' : 'dark';
    const match = allThemes.find((t) => t.mode === targetMode);
    if (match) onSelectTheme(match.id);
  };

  const handleAutoLocate = async () => {
    setLocating(true);
    setLocError(null);
    try {
      const result = await detectCurrentLocation();
      onApplyLocation({
        city: result.city,
        latitude: result.latitude,
        longitude: result.longitude,
        autoLocation: true,
      });
    } catch (err) {
      setLocError(err instanceof Error ? err.message : 'Unable to detect location');
    } finally {
      setLocating(false);
    }
  };

  const run = (fn: () => void) => {
    onClose();
    fn();
  };

  const isImgWallpaper =
    activeTheme.wallpaper.startsWith('/') ||
    activeTheme.wallpaper.startsWith('http') ||
    activeTheme.wallpaper.startsWith('data:');

  return (
    <div
      role="dialog"
      aria-label="Control Center"
      className="os-glass-popover animate-os-popover absolute top-8 right-0 w-[332px] max-w-[calc(100vw-20px)] rounded-2xl p-3 text-[var(--os-text)]"
    >
      {/* Header */}
      <div className="mb-2.5 flex items-center justify-between px-0.5">
        <span className="font-display text-[13px] font-semibold tracking-tight">
          Control Center
        </span>
        <button
          type="button"
          onClick={() => run(() => onOpenApp('settings', { settingsTab: 'appearance' }))}
          className="flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium text-[var(--os-text-muted)] transition-colors hover:bg-black/6 hover:text-[var(--os-text)] dark:hover:bg-white/10"
        >
          Settings
          <ChevronRight size={12} />
        </button>
      </div>

      {/* Top bento: 2x2 Quick Toggles + Display/Wallpaper Card */}
      <div className="mb-2.5 grid grid-cols-2 gap-2">
        {/* Left: 4 quick toggles */}
        <div className="rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-2 space-y-1.5">
          <QuickTileRow
            icon={
              activeTheme.mode === 'dark' ? <Moon size={13} /> : <Sun size={13} />
            }
            label={activeTheme.mode === 'dark' ? 'Dark' : 'Light'}
            sub="Appearance"
            active={activeTheme.mode === 'dark'}
            accent={effectiveAccent}
            onClick={toggleLightDark}
          />
          <QuickTileRow
            icon={<Monitor size={13} />}
            label={settings.windowStyle === 'windows' ? 'Windows' : 'macOS'}
            sub="Controls"
            active={settings.windowStyle === 'windows'}
            accent={effectiveAccent}
            onClick={() =>
              onUpdateSettings({
                windowStyle: settings.windowStyle === 'windows' ? 'macos' : 'windows',
              })
            }
          />
          <QuickTileRow
            icon={<EyeOff size={13} />}
            label="Dock Auto-Hide"
            sub={settings.dockAutoHide ? 'On' : 'Off'}
            active={settings.dockAutoHide}
            accent={effectiveAccent}
            onClick={() =>
              onUpdateSettings({ dockAutoHide: !settings.dockAutoHide })
            }
          />
          <QuickTileRow
            icon={<LayoutGrid size={13} />}
            label="Desktop Icons"
            sub={settings.showDesktopIcons ? 'Shown' : 'Hidden'}
            active={settings.showDesktopIcons}
            accent={effectiveAccent}
            onClick={() =>
              onUpdateSettings({ showDesktopIcons: !settings.showDesktopIcons })
            }
          />
        </div>

        {/* Right: Wallpaper switcher + Accent colors */}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onCycleWallpaper}
            className="group relative flex h-[84px] w-full flex-col justify-end overflow-hidden rounded-xl border border-[var(--os-divider)] p-2.5 text-left"
            style={{
              backgroundImage: isImgWallpaper
                ? `url("${activeTheme.wallpaper}")`
                : activeTheme.wallpaper,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent transition-opacity group-hover:from-black/80" />
            <div className="relative z-10 flex items-end justify-between gap-1 text-white">
              <div className="min-w-0">
                <div className="text-[11.5px] font-semibold leading-tight truncate">
                  {activeTheme.name}
                </div>
                <div className="text-[10px] opacity-80">Tap to switch</div>
              </div>
              <ChevronRight size={13} className="shrink-0 opacity-85" />
            </div>
          </button>

          <div className="flex flex-1 flex-col justify-center rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-2.5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[10.5px] font-medium text-[var(--os-text-muted)]">
                Accent
              </span>
              {settings.accentOverride && (
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ accentOverride: null })}
                  className="text-[10px] text-[var(--os-text-muted)] hover:text-[var(--os-text)] underline"
                >
                  Reset
                </button>
              )}
            </div>
            <div className="grid grid-cols-6 gap-1">
              {ACCENT_SWATCHES.map((sw) => {
                const selected =
                  effectiveAccent.toLowerCase() === sw.value.toLowerCase();
                return (
                  <button
                    key={sw.value}
                    type="button"
                    title={sw.name}
                    aria-label={`Accent ${sw.name}`}
                    onClick={() => onUpdateSettings({ accentOverride: sw.value })}
                    className={`h-5 w-5 rounded-full transition-transform hover:scale-110 ${
                      selected
                        ? 'ring-2 ring-offset-1 ring-offset-transparent ring-[var(--os-text)]'
                        : ''
                    }`}
                    style={{ backgroundColor: sw.value }}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Live Location & Weather */}
      <div className="mb-2.5 rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {weather ? (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black/5 dark:bg-white/8">
                <WeatherGlyph code={weather.code} size={17} />
              </div>
            ) : (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black/5 text-[var(--os-text-muted)] dark:bg-white/8">
                <MapPin size={15} />
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[12px] font-semibold truncate">
                  {settings.locationCity || 'Local Weather'}
                </span>
                {weather && (
                  <span className="font-mono-num text-[12px] font-semibold">
                    {formatTemp(weather.tempC, settings.weatherUnit)}
                  </span>
                )}
              </div>
              <div className="text-[10.5px] text-[var(--os-text-muted)] truncate">
                {locating
                  ? 'Detecting location…'
                  : weatherLoading
                  ? 'Updating forecast…'
                  : weather
                  ? `${getWmoLabel(weather.code)} · H ${formatTemp(
                      weather.highC,
                      settings.weatherUnit
                    )} L ${formatTemp(weather.lowC, settings.weatherUnit)}`
                  : settings.locationCity
                  ? 'Forecast unavailable'
                  : 'Use current location for weather'}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {weather && (
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    weatherUnit: settings.weatherUnit === 'C' ? 'F' : 'C',
                  })
                }
                title="Toggle temperature unit"
                className="font-mono-num h-7 rounded-lg bg-black/5 px-2 text-[11px] font-semibold hover:bg-black/10 dark:bg-white/8 dark:hover:bg-white/14"
              >
                °{settings.weatherUnit}
              </button>
            )}
            <button
              type="button"
              onClick={handleAutoLocate}
              disabled={locating}
              title="Use current location"
              aria-label="Use current location"
              className={`inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium transition-colors ${
                settings.autoLocation
                  ? 'text-white'
                  : 'bg-black/6 text-[var(--os-text)] hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/16'
              } disabled:opacity-60`}
              style={
                settings.autoLocation ? { backgroundColor: effectiveAccent } : undefined
              }
            >
              {locating ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <LocateFixed size={12} />
              )}
              <span>{settings.autoLocation && settings.locationCity ? 'Auto' : 'Locate'}</span>
            </button>
          </div>
        </div>
        {locError && (
          <p className="mt-1.5 text-[10.5px] leading-snug text-rose-400">
            {locError}
          </p>
        )}
      </div>

      {/* Display Brightness Slider */}
      <div className="mb-2.5 rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-2.5">
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="flex items-center gap-1.5 font-medium text-[var(--os-text-muted)]">
            <Sun size={12} />
            Display
          </span>
          <span className="font-mono-num text-[10.5px] text-[var(--os-text-muted)]">
            {Math.round(brightness * 100)}%
          </span>
        </div>
        <input
          type="range"
          min={0.6}
          max={1.15}
          step={0.01}
          value={brightness}
          aria-label="Display brightness"
          onChange={(e) => onUpdateSettings({ brightness: Number(e.target.value) })}
          className="h-2 w-full cursor-pointer appearance-none rounded-full bg-black/12 accent-[var(--os-accent)] dark:bg-white/15"
        />
      </div>

      {/* Sound / Ambient Mixer */}
      <div className="mb-2.5 rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void ambientAudio.setPlaying(!ambientPlaying)}
            aria-label={ambientPlaying ? 'Pause ambient sound' : 'Play ambient sound'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white transition-transform active:scale-95"
            style={{ backgroundColor: effectiveAccent }}
          >
            {ambientPlaying ? <Pause size={13} /> : <Play size={13} className="translate-x-[0.5px]" />}
          </button>

          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1 font-medium">
                <Headphones size={11.5} className="text-[var(--os-text-muted)]" />
                Ambient Sound
              </span>
              <span className="font-mono-num text-[10.5px] text-[var(--os-text-muted)]">
                {Math.round(masterVolume * 100)}%
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Volume2 size={11} className="shrink-0 text-[var(--os-text-muted)]" />
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={masterVolume}
                aria-label="Master ambient volume"
                onChange={(e) => ambientAudio.setMasterVolume(Number(e.target.value))}
                className="h-1.5 flex-1 cursor-pointer accent-[var(--os-accent)]"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMixerExpanded((v) => !v)}
            aria-label={mixerExpanded ? 'Hide mixer channels' : 'Show mixer channels'}
            title="Mix channels"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-black/6 dark:hover:bg-white/10"
          >
            <ChevronDown
              size={14}
              className={`text-[var(--os-text-muted)] transition-transform ${
                mixerExpanded ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        {mixerExpanded && (
          <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-[var(--os-divider)] pt-2.5">
            {SOUND_CHANNELS.map((ch) => (
              <label key={ch.id} className="flex flex-col gap-0.5">
                <span className="flex items-center justify-between text-[10.5px] text-[var(--os-text-muted)]">
                  <span>{ch.label}</span>
                  <span className="font-mono-num">{Math.round(ambientVolumes[ch.id] * 100)}</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={ambientVolumes[ch.id]}
                  onChange={(e) => ambientAudio.setVolume(ch.id, Number(e.target.value))}
                  className="h-1.5 w-full cursor-pointer accent-[var(--os-accent)]"
                />
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Bottom quick actions bar */}
      <div className="grid grid-cols-5 gap-1 border-t border-[var(--os-divider)] pt-2.5">
        <BottomAction
          icon={<Layers size={14} />}
          label="Spaces"
          onClick={() => run(onOpenMissionControl)}
        />
        <BottomAction
          icon={<Sliders size={14} />}
          label={isEditingWidgets ? 'Lock' : 'Widgets'}
          active={isEditingWidgets}
          accent={effectiveAccent}
          onClick={() => run(onToggleEditWidgets)}
        />
        <BottomAction
          icon={<Columns2 size={14} />}
          label="Tile"
          onClick={() => run(() => onArrangeWindows('tile'))}
        />
        <BottomAction
          icon={<Search size={14} />}
          label="Search"
          onClick={() => run(onOpenSpotlight)}
        />
        <BottomAction
          icon={<Terminal size={14} />}
          label="Shell"
          onClick={() => run(() => onOpenApp('terminal'))}
        />
      </div>
    </div>
  );
}

function QuickTileRow({
  icon,
  label,
  sub,
  active,
  accent,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  sub: string;
  active: boolean;
  accent: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded-lg p-1 text-left transition-colors hover:bg-black/5 dark:hover:bg-white/8"
    >
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors ${
          active ? 'text-white' : 'bg-black/8 text-[var(--os-text)] dark:bg-white/12'
        }`}
        style={active ? { backgroundColor: accent } : undefined}
      >
        {icon}
      </span>
      <div className="min-w-0 leading-tight">
        <div className="text-[11.5px] font-semibold truncate">{label}</div>
        <div className="text-[10px] text-[var(--os-text-muted)] truncate">{sub}</div>
      </div>
    </button>
  );
}

function BottomAction({
  icon,
  label,
  active,
  accent,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  accent?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-1 rounded-lg py-1.5 text-[10px] font-medium text-[var(--os-text-muted)] transition-colors hover:bg-black/6 hover:text-[var(--os-text)] dark:hover:bg-white/10"
      style={active && accent ? { color: accent } : undefined}
    >
      {icon}
      <span className="truncate">{label}</span>
    </button>
  );
}
