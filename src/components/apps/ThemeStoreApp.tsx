import React, { useRef, useState } from 'react';
import { Check, Download, Plus, Trash2, Upload } from 'lucide-react';
import { ACCENT_SWATCHES } from '../../data/catalog';
import { triggerJsonDownload } from '../../lib/storage';
import { DesktopTheme } from '../../types';

interface ThemeStoreAppProps {
  activeThemeId: string;
  allThemes: DesktopTheme[];
  onSelectTheme: (themeId: string) => void;
  onInstallCustomTheme: (theme: DesktopTheme) => void;
  onDeleteCustomTheme: (themeId: string) => void;
}

function wallpaperCss(wallpaper: string): React.CSSProperties {
  const isImage =
    wallpaper.startsWith('/') ||
    wallpaper.startsWith('http') ||
    wallpaper.startsWith('data:');
  return isImage
    ? { backgroundImage: `url("${wallpaper}")`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : { background: wallpaper };
}

export function ThemeStoreApp({
  activeThemeId,
  allThemes,
  onSelectTheme,
  onInstallCustomTheme,
  onDeleteCustomTheme,
}: ThemeStoreAppProps) {
  const [tab, setTab] = useState<'gallery' | 'create'>('gallery');
  const [name, setName] = useState('');
  const [mode, setMode] = useState<'dark' | 'light'>('dark');
  const [wallpaper, setWallpaper] = useState(
    'linear-gradient(135deg, #1e293b 0%, #334155 48%, #0f172a 100%)'
  );
  const [accentColor, setAccentColor] = useState('#3b82f6');
  const [glassBlur, setGlassBlur] = useState(26);
  const [windowRadius, setWindowRadius] = useState(14);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const handleUploadWallpaper = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2.5 * 1024 * 1024) {
      setErrorMsg('Please choose an image smaller than 2.5 MB for local storage.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setWallpaper(reader.result);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateTheme = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!name.trim()) {
      setErrorMsg('Give your theme a name.');
      return;
    }
    const newTheme: DesktopTheme = {
      id: `theme-${Date.now()}`,
      name: name.trim(),
      description: 'Custom installed theme.',
      author: 'You',
      mode,
      wallpaper: wallpaper.trim(),
      accentColor,
      glassBlur,
      windowRadius,
      dockStyle: 'frosted',
      isCustom: true,
    };
    onInstallCustomTheme(newTheme);
    setStatusMsg(`Installed and applied "${newTheme.name}".`);
    setName('');
    window.setTimeout(() => setStatusMsg(null), 3000);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<DesktopTheme>;
        if (!parsed.name || !parsed.wallpaper || !parsed.mode) {
          throw new Error('Missing required fields');
        }
        const imported: DesktopTheme = {
          id: `theme-${Date.now()}`,
          name: parsed.name,
          description: parsed.description || 'Imported theme package.',
          author: parsed.author || 'Community',
          mode: parsed.mode === 'light' ? 'light' : 'dark',
          wallpaper: parsed.wallpaper,
          accentColor: parsed.accentColor || '#3b82f6',
          glassBlur: Number(parsed.glassBlur) || 26,
          windowRadius: Number(parsed.windowRadius) || 14,
          dockStyle: parsed.dockStyle || 'frosted',
          isCustom: true,
        };
        onInstallCustomTheme(imported);
        setStatusMsg(`Imported "${imported.name}".`);
        setErrorMsg(null);
      } catch {
        setErrorMsg('Invalid theme JSON file. Required: name, mode, wallpaper.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const exportTheme = (theme: DesktopTheme) => {
    const { isCustom: _c, ...payload } = theme;
    void _c;
    triggerJsonDownload(`${theme.id}.canopy-theme.json`, payload);
  };

  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      <aside className="flex shrink-0 flex-row md:flex-col gap-1 border-b md:border-b-0 md:border-r border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-2.5 md:w-48">
        <button
          type="button"
          onClick={() => setTab('gallery')}
          className={`rounded-lg px-3 py-1.5 text-left text-[12.5px] font-medium whitespace-nowrap ${
            tab === 'gallery'
              ? 'bg-[var(--os-accent)] text-white'
              : 'hover:bg-black/5 dark:hover:bg-white/8'
          }`}
        >
          Theme Gallery
        </button>
        <button
          type="button"
          onClick={() => setTab('create')}
          className={`rounded-lg px-3 py-1.5 text-left text-[12.5px] font-medium whitespace-nowrap ${
            tab === 'create'
              ? 'bg-[var(--os-accent)] text-white'
              : 'hover:bg-black/5 dark:hover:bg-white/8'
          }`}
        >
          Create Theme
        </button>

        <div className="md:mt-auto md:pt-3 md:border-t border-[var(--os-divider)]">
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportJson}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="flex w-full items-center gap-1.5 rounded-lg border border-[var(--os-divider)] px-3 py-1.5 text-[12px] font-medium hover:bg-black/5 dark:hover:bg-white/8 whitespace-nowrap"
          >
            <Upload size={13} />
            Import JSON
          </button>
        </div>
      </aside>

      <div className="os-scroll flex-1 overflow-y-auto p-5">
        {statusMsg && (
          <div className="mb-3 rounded-lg bg-emerald-500/15 px-3 py-2 text-[12px] font-medium text-emerald-500">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="mb-3 rounded-lg bg-rose-500/15 px-3 py-2 text-[12px] font-medium text-rose-500">
            {errorMsg}
          </div>
        )}

        {tab === 'gallery' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-[19px] font-semibold">
                  Themes & Wallpapers
                </h2>
                <p className="text-[12.5px] text-[var(--os-text-muted)]">
                  Switch appearance instantly or import community theme JSON files.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('create')}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium text-white"
                style={{ backgroundColor: 'var(--os-accent)' }}
              >
                <Plus size={13} />
                New Theme
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {allThemes.map((theme) => {
                const active = theme.id === activeThemeId;
                return (
                  <div
                    key={theme.id}
                    className={`group overflow-hidden rounded-xl border transition-colors ${
                      active
                        ? 'border-[var(--os-accent)] ring-1 ring-[var(--os-accent)]'
                        : 'border-[var(--os-divider)]'
                    } bg-[var(--os-glass-surface)]`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectTheme(theme.id)}
                      className="relative block h-32 w-full overflow-hidden text-left"
                      style={wallpaperCss(theme.wallpaper)}
                    >
                      {/* Mini desktop preview window inside thumbnail */}
                      <div
                        className="absolute right-4 bottom-4 left-4 h-14 rounded-lg border backdrop-blur-md p-2 flex items-start justify-between"
                        style={{
                          background:
                            theme.mode === 'dark'
                              ? 'rgba(18,22,30,0.68)'
                              : 'rgba(255,255,255,0.74)',
                          borderColor:
                            theme.mode === 'dark'
                              ? 'rgba(255,255,255,0.16)'
                              : 'rgba(15,23,42,0.12)',
                        }}
                      >
                        <div className="flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-[#ff5f57]" />
                          <span className="h-2 w-2 rounded-full bg-[#febc2e]" />
                          <span className="h-2 w-2 rounded-full bg-[#28c840]" />
                        </div>
                        <span
                          className="h-2.5 w-10 rounded-full"
                          style={{ backgroundColor: theme.accentColor }}
                        />
                      </div>

                      {active && (
                        <span
                          className="absolute top-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-full text-white shadow"
                          style={{ backgroundColor: theme.accentColor }}
                        >
                          <Check size={13} strokeWidth={2.6} />
                        </span>
                      )}
                    </button>

                    <div className="flex items-center justify-between gap-2 p-3">
                      <div className="min-w-0">
                        <div className="font-display text-[13.5px] font-semibold truncate">
                          {theme.name}
                        </div>
                        <div className="text-[11px] text-[var(--os-text-muted)]">
                          {theme.mode === 'dark' ? 'Dark' : 'Light'} · {theme.author}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          title="Export theme JSON"
                          onClick={() => exportTheme(theme)}
                          className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--os-divider)] hover:bg-black/5 dark:hover:bg-white/10"
                        >
                          <Download size={12.5} />
                        </button>
                        {theme.isCustom && (
                          <button
                            type="button"
                            title="Delete custom theme"
                            onClick={() => onDeleteCustomTheme(theme.id)}
                            className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--os-divider)] text-rose-500 hover:bg-rose-500/10"
                          >
                            <Trash2 size={12.5} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'create' && (
          <form onSubmit={handleCreateTheme} className="max-w-xl space-y-4">
            <div>
              <h2 className="font-display text-[19px] font-semibold">
                Create Custom Theme
              </h2>
              <p className="text-[12.5px] text-[var(--os-text-muted)]">
                Design a theme with a custom wallpaper URL, local image, or CSS gradient.
              </p>
            </div>

            <div
              className="relative h-36 overflow-hidden rounded-xl border border-[var(--os-divider)]"
              style={wallpaperCss(wallpaper)}
            >
              <div
                className="absolute inset-x-8 bottom-4 h-16 border p-3 backdrop-blur-md"
                style={{
                  borderRadius: windowRadius,
                  background:
                    mode === 'dark' ? 'rgba(20,24,32,0.74)' : 'rgba(255,255,255,0.78)',
                  borderColor:
                    mode === 'dark'
                      ? 'rgba(255,255,255,0.16)'
                      : 'rgba(15,23,42,0.14)',
                }}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="text-[12px] font-semibold"
                    style={{ color: mode === 'dark' ? '#f8fafc' : '#0f172a' }}
                  >
                    {name || 'Theme Preview'}
                  </span>
                  <span
                    className="rounded-md px-2 py-0.5 text-[10.5px] font-medium text-white"
                    style={{ backgroundColor: accentColor }}
                  >
                    Button
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[12px] font-medium">Theme Name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Midnight Cedar"
                  className="w-full rounded-lg border border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-3 py-2 text-[13px] outline-none"
                />
              </label>

              <div className="space-y-1">
                <span className="text-[12px] font-medium">Window Polarity</span>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-black/5 p-1 dark:bg-white/8">
                  <button
                    type="button"
                    onClick={() => setMode('dark')}
                    className={`rounded-md py-1.5 text-[12px] font-medium ${
                      mode === 'dark' ? 'bg-[var(--os-glass-bg-strong)] shadow-sm' : 'text-[var(--os-text-muted)]'
                    }`}
                  >
                    Dark
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('light')}
                    className={`rounded-md py-1.5 text-[12px] font-medium ${
                      mode === 'light' ? 'bg-[var(--os-glass-bg-strong)] shadow-sm' : 'text-[var(--os-text-muted)]'
                    }`}
                  >
                    Light
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium">
                  Wallpaper (Image URL or CSS Gradient)
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadWallpaper}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-[11.5px] font-medium text-[var(--os-accent)] hover:underline"
                >
                  Upload Image
                </button>
              </div>
              <input
                type="text"
                value={wallpaper}
                onChange={(e) => setWallpaper(e.target.value)}
                placeholder="https://... or linear-gradient(...)"
                className="w-full rounded-lg border border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-3 py-2 text-[12.5px] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <span className="text-[12px] font-medium">Accent Color</span>
              <div className="flex items-center gap-2">
                {ACCENT_SWATCHES.map((sw) => (
                  <button
                    key={sw.value}
                    type="button"
                    onClick={() => setAccentColor(sw.value)}
                    className={`h-7 w-7 rounded-full ${
                      accentColor === sw.value ? 'ring-2 ring-offset-2 ring-[var(--os-text)]' : ''
                    }`}
                    style={{ backgroundColor: sw.value }}
                    title={sw.name}
                  />
                ))}
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  aria-label="Custom accent color"
                  className="h-7 w-8 cursor-pointer rounded border border-[var(--os-divider)] bg-transparent"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <label className="space-y-1">
                <div className="flex justify-between text-[12px]">
                  <span>Glass Blur</span>
                  <span className="font-mono-num text-[var(--os-text-muted)]">
                    {glassBlur}px
                  </span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={44}
                  value={glassBlur}
                  onChange={(e) => setGlassBlur(Number(e.target.value))}
                  className="w-full accent-[var(--os-accent)]"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[12px]">
                  <span>Corner Radius</span>
                  <span className="font-mono-num text-[var(--os-text-muted)]">
                    {windowRadius}px
                  </span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={22}
                  value={windowRadius}
                  onChange={(e) => setWindowRadius(Number(e.target.value))}
                  className="w-full accent-[var(--os-accent)]"
                />
              </label>
            </div>

            <button
              type="submit"
              className="rounded-lg px-4 py-2 text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: 'var(--os-accent)' }}
            >
              Install & Apply Theme
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
