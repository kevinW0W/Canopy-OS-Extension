import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Loader2,
  LocateFixed,
  Monitor,
  Palette,
  Puzzle,
  RotateCcw,
  Search,
  Upload,
} from 'lucide-react';
import { ACCENT_SWATCHES, SEARCH_ENGINE_URLS } from '../../data/catalog';
import { detectCurrentLocation, formatCoords } from '../../lib/location';
import { isExtensionContext, triggerJsonDownload } from '../../lib/storage';
import {
  DesktopSettings,
  DesktopState,
  DesktopTheme,
  SearchEngine,
} from '../../types';

interface SettingsAppProps {
  state: DesktopState;
  activeTheme: DesktopTheme;
  initialTab?: string;
  onUpdateSettings: (patch: Partial<DesktopSettings>) => void;
  onApplyLocation: (loc: {
    city: string;
    latitude: number;
    longitude: number;
    autoLocation: boolean;
  }) => void;
  onSelectTheme: (themeId: string) => void;
  onImportBackup: (nextState: DesktopState) => void;
  onResetDesktop: () => void;
}

type SettingsTab = 'appearance' | 'dock' | 'search' | 'extension' | 'backup';

const MANIFEST_JSON = {
  manifest_version: 3,
  name: 'Canopy — Desktop New Tab OS',
  version: '1.0.0',
  description:
    'Transform your Chrome new tab page into a serene macOS-like desktop with draggable windows, a dock, customizable widgets, web apps, and themes.',
  chrome_url_overrides: {
    newtab: 'index.html',
  },
  permissions: ['storage', 'geolocation', 'declarativeNetRequest'],
  host_permissions: ['https://suggestqueries.google.com/*', '<all_urls>'],
  declarative_net_request: {
    rule_resources: [
      {
        id: 'ignore_iframe_headers',
        enabled: true,
        path: 'rules.json',
      },
    ],
  },
  content_scripts: [
    {
      matches: ['http://*/*', 'https://*/*'],
      js: ['safari-links.js'],
      run_at: 'document_start',
      all_frames: true,
      world: 'MAIN',
    },
  ],
  icons: {
    '16': 'icon.svg',
    '48': 'icon.svg',
    '128': 'icon.svg',
  },
  action: {
    default_title: 'Open Canopy Desktop',
  },
};

export function SettingsApp({
  state,
  activeTheme,
  initialTab,
  onUpdateSettings,
  onApplyLocation,
  onImportBackup,
  onResetDesktop,
}: SettingsAppProps) {
  const [tab, setTab] = useState<SettingsTab>(
    (initialTab as SettingsTab) || 'appearance'
  );
  useEffect(() => {
    if (initialTab) setTab(initialTab as SettingsTab);
  }, [initialTab]);
  const [copied, setCopied] = useState(false);
  const [showManifest, setShowManifest] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const handleDetectLocation = async () => {
    setLocating(true);
    setLocError(null);
    try {
      const res = await detectCurrentLocation();
      onApplyLocation({
        city: res.city,
        latitude: res.latitude,
        longitude: res.longitude,
        autoLocation: true,
      });
      setFeedback(`Location updated to ${res.city}.`);
      window.setTimeout(() => setFeedback(null), 2600);
    } catch (err) {
      setLocError(err instanceof Error ? err.message : 'Unable to detect location');
    } finally {
      setLocating(false);
    }
  };

  const settings = state.settings;
  const effectiveAccent = settings.accentOverride || activeTheme.accentColor;
  const runningAsExt = isExtensionContext();

  const copyManifest = () => {
    navigator.clipboard
      ?.writeText(JSON.stringify(MANIFEST_JSON, null, 2))
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => {});
  };

  const handleExportBackup = () => {
    triggerJsonDownload('canopy-desktop-backup.json', state);
    setFeedback('Exported desktop backup JSON.');
    window.setTimeout(() => setFeedback(null), 2600);
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as DesktopState;
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.widgets)) {
          throw new Error('Invalid backup');
        }
        onImportBackup(parsed);
        setFeedback('Restored desktop layout from backup.');
      } catch {
        setFeedback('Could not import backup — invalid JSON structure.');
      }
      window.setTimeout(() => setFeedback(null), 3000);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      <aside className="flex shrink-0 flex-row md:flex-col gap-0.5 border-b md:border-b-0 md:border-r border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-2.5 md:w-52 overflow-x-auto">
        <SettingNav
          icon={<Palette size={14} />}
          label="Appearance"
          active={tab === 'appearance'}
          onClick={() => setTab('appearance')}
        />
        <SettingNav
          icon={<Monitor size={14} />}
          label="Dock & Desktop"
          active={tab === 'dock'}
          onClick={() => setTab('dock')}
        />
        <SettingNav
          icon={<Search size={14} />}
          label="Search & Units"
          active={tab === 'search'}
          onClick={() => setTab('search')}
        />
        <SettingNav
          icon={<Puzzle size={14} />}
          label="Chrome Extension"
          active={tab === 'extension'}
          onClick={() => setTab('extension')}
        />
        <SettingNav
          icon={<RotateCcw size={14} />}
          label="Backup & Reset"
          active={tab === 'backup'}
          onClick={() => setTab('backup')}
        />
      </aside>

      <div className="os-scroll flex-1 overflow-y-auto p-6">
        {feedback && (
          <div className="mb-4 rounded-lg bg-emerald-500/15 px-3 py-2 text-[12px] font-medium text-emerald-500">
            {feedback}
          </div>
        )}

        {tab === 'appearance' && (
          <div className="max-w-lg space-y-5">
            <div>
              <h2 className="font-display text-[19px] font-semibold">Appearance</h2>
              <p className="text-[12.5px] text-[var(--os-text-muted)]">
                Active theme: {activeTheme.name} ({activeTheme.mode})
              </p>
            </div>

            <div className="rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-4 space-y-3">
              <div className="text-[13px] font-medium">Accent Color Override</div>
              <div className="flex flex-wrap items-center gap-2.5">
                {ACCENT_SWATCHES.map((sw) => {
                  const selected =
                    effectiveAccent.toLowerCase() === sw.value.toLowerCase();
                  return (
                    <button
                      key={sw.value}
                      type="button"
                      onClick={() => onUpdateSettings({ accentOverride: sw.value })}
                      title={sw.name}
                      className={`h-7 w-7 rounded-full transition-transform hover:scale-110 ${
                        selected ? 'ring-2 ring-offset-2 ring-[var(--os-text)]' : ''
                      }`}
                      style={{ backgroundColor: sw.value }}
                    />
                  );
                })}
                {settings.accentOverride && (
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ accentOverride: null })}
                    className="ml-1 text-[11.5px] text-[var(--os-text-muted)] hover:text-[var(--os-text)] underline"
                  >
                    Use theme default
                  </button>
                )}
              </div>
            </div>

            <div className="divide-y divide-[var(--os-divider)] rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-4">
              <div className="py-3.5">
                <SettingToggle
                  title="24-Hour Clock"
                  description="Show time in 24-hour format in the menu bar and Clock widget."
                  checked={settings.use24HourClock}
                  accent={effectiveAccent}
                  onChange={() =>
                    onUpdateSettings({ use24HourClock: !settings.use24HourClock })
                  }
                />
              </div>
              <div className="py-3.5">
                <SettingToggle
                  title="Reduce Motion"
                  description="Minimize window, dock, and modal animations across Canopy."
                  checked={Boolean(settings.reduceMotion)}
                  accent={effectiveAccent}
                  onChange={() =>
                    onUpdateSettings({ reduceMotion: !settings.reduceMotion })
                  }
                />
              </div>
            </div>
          </div>
        )}

        {tab === 'dock' && (
          <div className="max-w-lg space-y-5">
            <div>
              <h2 className="font-display text-[19px] font-semibold">
                Dock & Desktop
              </h2>
              <p className="text-[12.5px] text-[var(--os-text-muted)]">
                Choose your preferred window controls and desktop behavior.
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-[12.5px] font-medium">Window Controls Style</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* macOS card */}
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ windowStyle: 'macos' })}
                  className={`overflow-hidden rounded-xl border text-left transition-colors ${
                    settings.windowStyle !== 'windows'
                      ? 'border-[var(--os-accent)] ring-1 ring-[var(--os-accent)]'
                      : 'border-[var(--os-divider)] hover:border-[var(--os-text-muted)]'
                  } bg-[var(--os-glass-surface)]`}
                >
                  <div className="flex h-10 items-center justify-between border-b border-[var(--os-divider)] bg-black/5 px-3 dark:bg-white/6">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
                    </div>
                    <span className="text-[11px] font-medium opacity-75">Window</span>
                    <span className="w-8" />
                  </div>
                  <div className="p-3">
                    <div className="font-display text-[13px] font-semibold">macOS</div>
                    <div className="text-[11.5px] text-[var(--os-text-muted)]">
                      Left traffic lights · centered title
                    </div>
                  </div>
                </button>

                {/* Windows card */}
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ windowStyle: 'windows' })}
                  className={`overflow-hidden rounded-xl border text-left transition-colors ${
                    settings.windowStyle === 'windows'
                      ? 'border-[var(--os-accent)] ring-1 ring-[var(--os-accent)]'
                      : 'border-[var(--os-divider)] hover:border-[var(--os-text-muted)]'
                  } bg-[var(--os-glass-surface)]`}
                >
                  <div className="flex h-10 items-center justify-between border-b border-[var(--os-divider)] bg-black/5 pl-3 pr-1 dark:bg-white/6">
                    <span className="text-[11px] font-medium opacity-75">Window</span>
                    <div className="flex items-center gap-2.5 px-2 text-[11px] opacity-80">
                      <span>−</span>
                      <span>□</span>
                      <span>×</span>
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="font-display text-[13px] font-semibold">Windows</div>
                    <div className="text-[11.5px] text-[var(--os-text-muted)]">
                      Right controls · Snap Assist menu
                    </div>
                  </div>
                </button>
              </div>
            </div>

            <div className="divide-y divide-[var(--os-divider)] rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-4">
              <div className="py-3.5">
                <SettingToggle
                  title="Dock Magnification"
                  description="Gently enlarge dock icons as your pointer sweeps across them."
                  checked={settings.dockMagnification}
                  accent={effectiveAccent}
                  onChange={() =>
                    onUpdateSettings({
                      dockMagnification: !settings.dockMagnification,
                    })
                  }
                />
              </div>
              <div className="py-3.5">
                <SettingToggle
                  title="Auto-Hide Dock"
                  description="Slide the dock out of view until you hover the bottom edge."
                  checked={settings.dockAutoHide}
                  accent={effectiveAccent}
                  onChange={() =>
                    onUpdateSettings({ dockAutoHide: !settings.dockAutoHide })
                  }
                />
              </div>
              <div className="py-3.5">
                <SettingToggle
                  title="Show Desktop Icons"
                  description="Display shortcuts for desktop-enabled web apps on the right."
                  checked={settings.showDesktopIcons}
                  accent={effectiveAccent}
                  onChange={() =>
                    onUpdateSettings({
                      showDesktopIcons: !settings.showDesktopIcons,
                    })
                  }
                />
              </div>
              <div className="py-3.5">
                <SettingToggle
                  title="Snap Widgets to Grid"
                  description="Align dragged widgets cleanly to a 16-pixel grid."
                  checked={settings.snapWidgetsToGrid}
                  accent={effectiveAccent}
                  onChange={() =>
                    onUpdateSettings({
                      snapWidgetsToGrid: !settings.snapWidgetsToGrid,
                    })
                  }
                />
              </div>
            </div>
          </div>
        )}

        {tab === 'search' && (
          <div className="max-w-lg space-y-5">
            <div>
              <h2 className="font-display text-[19px] font-semibold">
                Search & Units
              </h2>
              <p className="text-[12.5px] text-[var(--os-text-muted)]">
                Choose the default engine used by Spotlight web queries (⌘K).
              </p>
            </div>

            <div className="rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-4 space-y-3">
              <div className="text-[13px] font-medium">Search Engine</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(Object.keys(SEARCH_ENGINE_URLS) as SearchEngine[]).map((key) => {
                  const active = settings.searchEngine === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onUpdateSettings({ searchEngine: key })}
                      className={`rounded-lg border px-3 py-2 text-[12.5px] font-medium transition-colors ${
                        active
                          ? 'border-[var(--os-accent)] bg-[var(--os-accent-soft)] text-[var(--os-accent)]'
                          : 'border-[var(--os-divider)] hover:bg-black/5 dark:hover:bg-white/6'
                      }`}
                    >
                      {SEARCH_ENGINE_URLS[key].label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-4 flex items-center justify-between">
              <div>
                <div className="text-[13px] font-medium">Temperature Unit</div>
                <div className="text-[12px] text-[var(--os-text-muted)]">
                  Used by the live Weather widget and Control Center.
                </div>
              </div>
              <div className="flex rounded-lg bg-black/5 p-0.5 dark:bg-white/8">
                {(['C', 'F'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => onUpdateSettings({ weatherUnit: u })}
                    className={`rounded-md px-3 py-1 text-[12px] font-medium ${
                      settings.weatherUnit === u
                        ? 'bg-[var(--os-glass-bg-strong)] shadow-sm'
                        : 'text-[var(--os-text-muted)]'
                    }`}
                  >
                    °{u}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[13px] font-medium">Location & Auto-Detect</div>
                  <div className="text-[12px] text-[var(--os-text-muted)]">
                    {settings.locationCity &&
                    typeof settings.locationLat === 'number' &&
                    typeof settings.locationLon === 'number'
                      ? `${settings.locationCity} (${formatCoords(
                          settings.locationLat,
                          settings.locationLon
                        )})`
                      : 'No location saved yet.'}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDetectLocation}
                    disabled={locating}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium text-white disabled:opacity-60"
                    style={{ backgroundColor: effectiveAccent }}
                  >
                    {locating ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <LocateFixed size={13} />
                    )}
                    {locating ? 'Locating…' : 'Use Current'}
                  </button>
                  {settings.locationCity && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          autoLocation: false,
                          locationCity: undefined,
                          locationLat: undefined,
                          locationLon: undefined,
                        })
                      }
                      className="rounded-lg border border-[var(--os-divider)] px-2.5 py-1.5 text-[12px] hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              {locError && (
                <p className="text-[11.5px] text-rose-400">{locError}</p>
              )}
              <div className="border-t border-[var(--os-divider)] pt-3">
                <SettingToggle
                  title="Auto-update on launch"
                  description="Refresh your current location silently whenever Canopy opens."
                  checked={Boolean(settings.autoLocation)}
                  accent={effectiveAccent}
                  onChange={() => {
                    if (!settings.autoLocation) {
                      void handleDetectLocation();
                    } else {
                      onUpdateSettings({ autoLocation: false });
                    }
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {tab === 'extension' && (
          <div className="max-w-xl space-y-5">
            <div>
              <h2 className="font-display text-[19px] font-semibold">
                Chrome Extension
              </h2>
              <p className="text-[12.5px] text-[var(--os-text-muted)]">
                {runningAsExt
                  ? 'Canopy is installed and syncing with your Chrome extension storage.'
                  : 'Canopy is already configured with Manifest V3 for your Chrome new tab page.'}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-[13.5px] font-semibold">Manifest V3 Bundle</div>
                  <div className="text-[12px] text-[var(--os-text-muted)]">
                    Includes <code className="font-mono-num text-[11.5px]">manifest.json</code> and <code className="font-mono-num text-[11.5px]">icon.svg</code> for loading unpacked in Chrome.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => triggerJsonDownload('manifest.json', MANIFEST_JSON)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--os-divider)] bg-[var(--os-glass-bg-strong)] px-3 py-1.5 text-[12px] font-medium hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <Download size={13} />
                  Download Manifest
                </button>
              </div>

              <div className="border-t border-[var(--os-divider)] pt-3">
                <SettingToggle
                  title="Ignore Iframe Blocking (Embedded Sites)"
                  description="Removes X-Frame-Options and CSP frame restrictions on embedded iframes when running as a Chrome extension. Some logins still require Pop Out."
                  checked={settings.ignoreIframeHeaders ?? true}
                  accent={effectiveAccent}
                  onChange={() =>
                    onUpdateSettings({
                      ignoreIframeHeaders: !(settings.ignoreIframeHeaders ?? true),
                    })
                  }
                />
              </div>

              <div className="border-t border-[var(--os-divider)] pt-3">
                <button
                  type="button"
                  onClick={() => setShowManifest((s) => !s)}
                  className="text-[12px] font-medium text-[var(--os-accent)] hover:underline"
                >
                  {showManifest ? 'Hide manual install steps & manifest' : 'Show manual install steps & manifest'}
                </button>
              </div>
            </div>

            {showManifest && (
              <div className="space-y-4">
                <ol className="space-y-2 rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-4 text-[12.5px] leading-relaxed list-decimal list-inside">
                  <li>
                    Run <code className="font-mono-num rounded bg-black/10 px-1.5 py-0.5 text-[11.5px] dark:bg-white/10">npm run build</code> to generate the unpacked bundle in <code className="font-mono-num text-[11.5px]">dist/</code>.
                  </li>
                  <li>
                    Open <code className="font-mono-num rounded bg-black/10 px-1.5 py-0.5 text-[11.5px] dark:bg-white/10">chrome://extensions</code> and enable <strong>Developer mode</strong>.
                  </li>
                  <li>
                    Click <strong>Load unpacked</strong> and select the <code className="font-mono-num text-[11.5px]">dist/</code> folder.
                  </li>
                </ol>

                <div className="overflow-hidden rounded-xl border border-[var(--os-divider)] bg-neutral-950 text-neutral-100">
                  <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2">
                    <span className="font-mono-num text-[11.5px] text-neutral-400">
                      public/manifest.json
                    </span>
                    <button
                      type="button"
                      onClick={copyManifest}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] hover:bg-white/10"
                    >
                      {copied ? <Check size={12} /> : <Copy size={12} />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <pre className="font-mono-num os-scroll overflow-x-auto p-3.5 text-[11.5px] leading-relaxed text-neutral-200">
                    {JSON.stringify(MANIFEST_JSON, null, 2)}
                  </pre>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'backup' && (
          <div className="max-w-lg space-y-5">
            <div>
              <h2 className="font-display text-[19px] font-semibold">
                Backup & Reset
              </h2>
              <p className="text-[12.5px] text-[var(--os-text-muted)]">
                Export your widgets, installed web apps, custom themes, notes, and settings as JSON.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleExportBackup}
                className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-[12.5px] font-semibold text-white"
                style={{ backgroundColor: 'var(--os-accent)' }}
              >
                <Download size={14} />
                Export Backup JSON
              </button>

              <input
                ref={importRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportBackup}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => importRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-4 py-2 text-[12.5px] font-medium hover:bg-black/5 dark:hover:bg-white/10"
              >
                <Upload size={14} />
                Import Backup JSON
              </button>
            </div>

            <div className="rounded-xl border border-rose-500/25 bg-rose-500/8 p-4 space-y-2.5">
              <div className="text-[13.5px] font-semibold text-rose-500">
                Reset Desktop
              </div>
              <p className="text-[12px] text-[var(--os-text-muted)]">
                Restore default themes, widgets, sample apps, and settings. Export a backup first if you want to keep your setup.
              </p>
              <button
                type="button"
                onClick={onResetDesktop}
                className="rounded-lg bg-rose-500 px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-rose-600"
              >
                Reset to Defaults
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SettingNav({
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
      className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-left text-[12.5px] font-medium transition-colors whitespace-nowrap ${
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

function SettingToggle({
  title,
  description,
  checked,
  accent,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  accent: string;
  onChange: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <div className="text-[13px] font-medium">{title}</div>
        <div className="text-[12px] text-[var(--os-text-muted)]">{description}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onChange}
        className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
        style={{ backgroundColor: checked ? accent : 'rgba(100,116,139,0.35)' }}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-[18px]' : 'translate-x-0.5'
          }`}
        />
      </button>
    </div>
  );
}
