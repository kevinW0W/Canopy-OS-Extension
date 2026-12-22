import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { WEB_APP_CATALOG } from '../../data/catalog';
import { isValidWebUrl, safeUrl } from '../../lib/storage';
import { AppCategory, InstalledWebApp } from '../../types';
import { WebAppIcon } from '../AppIcon';

interface AppStoreAppProps {
  installedApps: InstalledWebApp[];
  onInstallApp: (app: Omit<InstalledWebApp, 'installedAt'>) => void;
  onUninstallApp: (id: string) => void;
  onUpdateApp: (id: string, patch: Partial<InstalledWebApp>) => void;
  onLaunchWebApp: (app: InstalledWebApp, forceTab?: boolean) => void;
}

const CATEGORIES: ('All' | AppCategory)[] = [
  'All',
  'Productivity',
  'Design',
  'Development',
  'Media',
  'Reference',
];

const ICON_GRADIENTS = [
  'linear-gradient(145deg, #2563eb 0%, #1d4ed8 100%)',
  'linear-gradient(145deg, #4f46e5 0%, #312e81 100%)',
  'linear-gradient(145deg, #0d9488 0%, #115e59 100%)',
  'linear-gradient(145deg, #d97706 0%, #b45309 100%)',
  'linear-gradient(145deg, #e11d48 0%, #9f1239 100%)',
  'linear-gradient(145deg, #334155 0%, #0f172a 100%)',
];

export function AppStoreApp({
  installedApps,
  onInstallApp,
  onUninstallApp,
  onUpdateApp,
  onLaunchWebApp,
}: AppStoreAppProps) {
  const [tab, setTab] = useState<'discover' | 'installed' | 'custom'>('discover');
  const [category, setCategory] = useState<'All' | AppCategory>('All');
  const [search, setSearch] = useState('');

  // Custom app form state
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [customCategory, setCustomCategory] = useState<AppCategory>('Productivity');
  const [openMode, setOpenMode] = useState<'window' | 'tab'>('tab');
  const [selectedBg, setSelectedBg] = useState(ICON_GRADIENTS[0]);
  const [useFavicon, setUseFavicon] = useState(true);
  const [customIconUrl, setCustomIconUrl] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const iconFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPreviewUrl(isValidWebUrl(url) ? safeUrl(url) : '');
    }, 300);
    return () => window.clearTimeout(timer);
  }, [url]);

  const handleUploadCustomIcon = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      setFormError('Icon image must be smaller than 1 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomIconUrl(reader.result);
        setUseFavicon(true);
        setFormError(null);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const installedIds = useMemo(
    () => new Set(installedApps.map((a) => a.id)),
    [installedApps]
  );

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return WEB_APP_CATALOG.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.description.toLowerCase().includes(q) &&
        !item.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [category, search]);

  const handleInstallCustom = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError('Enter an app name.');
      return;
    }
    if (!isValidWebUrl(url)) {
      setFormError('Enter a valid web address (e.g. https://example.com).');
      return;
    }
    const normalized = safeUrl(url);
    const domain = new URL(normalized).hostname;
    const id = `custom-${Date.now()}`;
    onInstallApp({
      id,
      name: name.trim(),
      url: normalized,
      description: description.trim() || `Custom web app for ${domain}`,
      category: customCategory,
      iconBg: selectedBg,
      iconGlyph: name.trim().slice(0, 2),
      iconUrl: customIconUrl.trim() || undefined,
      useSiteIcon: useFavicon,
      openMode,
      pinnedToDock: true,
      showOnDesktop: false,
      isBuiltInCatalog: false,
    });
    setJustAdded(name.trim());
    setName('');
    setUrl('');
    setDescription('');
    setCustomIconUrl('');
    window.setTimeout(() => setJustAdded(null), 2800);
  };

  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="flex shrink-0 flex-row md:flex-col gap-1 border-b md:border-b-0 md:border-r border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-2.5 md:w-48">
        <SidebarTab
          label="Discover"
          active={tab === 'discover'}
          onClick={() => setTab('discover')}
        />
        <SidebarTab
          label={`Installed (${installedApps.length})`}
          active={tab === 'installed'}
          onClick={() => setTab('installed')}
        />
        <SidebarTab
          label="Add Custom URL"
          active={tab === 'custom'}
          onClick={() => setTab('custom')}
        />
      </aside>

      {/* Main content */}
      <div className="os-scroll flex-1 overflow-y-auto p-5">
        {tab === 'discover' && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-[19px] font-semibold">
                  Web App Store
                </h2>
                <p className="text-[12.5px] text-[var(--os-text-muted)]">
                  Install web apps to your dock and desktop.
                </p>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-2.5 py-1.5 w-full sm:w-52">
                <Search size={14} className="shrink-0 text-[var(--os-text-muted)]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search web apps…"
                  className="w-full bg-transparent text-[12.5px] outline-none placeholder:text-[var(--os-text-muted)]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-black/5 p-1 dark:bg-white/6">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors whitespace-nowrap ${
                    category === cat
                      ? 'bg-[var(--os-glass-bg-strong)] text-[var(--os-text)] shadow-sm'
                      : 'text-[var(--os-text-muted)] hover:text-[var(--os-text)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredCatalog.map((item) => {
                const isInstalled = installedIds.has(item.id);
                const installedObj = installedApps.find((a) => a.id === item.id);
                return (
                  <div
                    key={item.id}
                    className="flex items-start gap-3 rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-3.5"
                  >
                    <WebAppIcon app={item} size={46} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-[13.5px] font-semibold truncate">
                          {item.name}
                        </h3>
                        {isInstalled && installedObj ? (
                          <button
                            type="button"
                            onClick={() => onLaunchWebApp(installedObj)}
                            className="shrink-0 rounded-full border border-[var(--os-divider)] bg-[var(--os-glass-bg-strong)] px-3 py-1 text-[11.5px] font-semibold hover:bg-black/5 dark:hover:bg-white/10"
                          >
                            Open
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onInstallApp(item)}
                            className="shrink-0 rounded-full px-3 py-1 text-[11.5px] font-semibold text-white transition-opacity hover:opacity-90"
                            style={{ backgroundColor: 'var(--os-accent)' }}
                          >
                            Install
                          </button>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--os-text-muted)]">
                        {item.category} · {item.openMode === 'window' ? 'In-window' : 'Browser tab'}
                      </div>
                      <p className="mt-1 text-[12px] leading-snug text-[var(--os-text-muted)] line-clamp-2">
                        {item.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'installed' && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-[19px] font-semibold">
                  Installed Web Apps
                </h2>
                <p className="text-[12.5px] text-[var(--os-text-muted)]">
                  Manage dock pinning, desktop shortcuts, and launch mode.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('custom')}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium text-white whitespace-nowrap"
                style={{ backgroundColor: 'var(--os-accent)' }}
              >
                <Plus size={13} />
                Add URL
              </button>
            </div>

            {installedApps.length === 0 ? (
              <div className="rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-8 text-center">
                <p className="text-[13px] text-[var(--os-text-muted)]">
                  No web apps installed yet.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('discover')}
                  className="mt-3 rounded-lg px-3.5 py-1.5 text-[12px] font-medium text-white"
                  style={{ backgroundColor: 'var(--os-accent)' }}
                >
                  Browse App Store
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[var(--os-divider)] rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)]">
                {installedApps.map((app) => (
                  <div
                    key={app.id}
                    className="flex flex-wrap items-center gap-3 p-3.5"
                  >
                    <WebAppIcon app={app} size={40} />
                    <div className="min-w-0 flex-1">
                      <div className="font-display text-[13.5px] font-semibold truncate">
                        {app.name}
                      </div>
                      <div className="text-[11.5px] text-[var(--os-text-muted)] truncate">
                        {app.url}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateApp(app.id, { pinnedToDock: !app.pinnedToDock })
                        }
                        className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                          app.pinnedToDock
                            ? 'border-[var(--os-accent)] bg-[var(--os-accent-soft)] text-[var(--os-accent)]'
                            : 'border-[var(--os-divider)] text-[var(--os-text-muted)]'
                        }`}
                      >
                        Dock
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateApp(app.id, { showOnDesktop: !app.showOnDesktop })
                        }
                        className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                          app.showOnDesktop
                            ? 'border-[var(--os-accent)] bg-[var(--os-accent-soft)] text-[var(--os-accent)]'
                            : 'border-[var(--os-divider)] text-[var(--os-text-muted)]'
                        }`}
                      >
                        Desktop
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateApp(app.id, {
                            useSiteIcon: app.useSiteIcon === false ? true : false,
                          })
                        }
                        title="Toggle website favicon sync"
                        className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                          app.useSiteIcon !== false
                            ? 'border-[var(--os-accent)] bg-[var(--os-accent-soft)] text-[var(--os-accent)]'
                            : 'border-[var(--os-divider)] text-[var(--os-text-muted)]'
                        }`}
                      >
                        {app.useSiteIcon !== false ? 'Site Icon' : 'Badge'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateApp(app.id, {
                            openMode: app.openMode === 'window' ? 'tab' : 'window',
                          })
                        }
                        title="Toggle launch mode"
                        className="rounded-md border border-[var(--os-divider)] px-2 py-1 text-[11px] font-medium text-[var(--os-text-muted)] hover:text-[var(--os-text)]"
                      >
                        {app.openMode === 'window' ? 'Window' : 'Tab'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Open ${app.name}`}
                        onClick={() => onLaunchWebApp(app)}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--os-divider)] hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <ExternalLink size={13} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Uninstall ${app.name}`}
                        onClick={() => onUninstallApp(app.id)}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--os-divider)] text-rose-500 hover:bg-rose-500/10"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'custom' && (
          <form onSubmit={handleInstallCustom} className="max-w-lg space-y-4">
            <div>
              <h2 className="font-display text-[19px] font-semibold">
                Install Custom Web App
              </h2>
              <p className="text-[12.5px] text-[var(--os-text-muted)]">
                Turn any website or local web app into a dock shortcut or desktop window.
              </p>
            </div>

            <div className="flex items-center gap-4 rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-4">
              <WebAppIcon
                app={{
                  name: name || 'App',
                  url: previewUrl,
                  iconUrl: customIconUrl.trim() || undefined,
                  iconBg: selectedBg,
                  iconGlyph: (name || 'WA').slice(0, 2),
                  useSiteIcon: useFavicon,
                }}
                size={54}
              />
              <div>
                <div className="font-display text-[14px] font-semibold">
                  {name || 'Preview App'}
                </div>
                <div className="text-[12px] text-[var(--os-text-muted)]">
                  {url || 'https://example.com'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[12px] font-medium">App Name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="My Workspace"
                  className="w-full rounded-lg border border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-3 py-2 text-[13px] outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[12px] font-medium">Category</span>
                <select
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value as AppCategory)}
                  className="w-full rounded-lg border border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-3 py-2 text-[13px] outline-none"
                >
                  {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                    <option key={c} value={c} className="bg-slate-900 text-white">
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[12px] font-medium">Website URL</span>
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://app.example.com"
                className="w-full rounded-lg border border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-3 py-2 text-[13px] outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[12px] font-medium">Description (optional)</span>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short label shown in App Store"
                className="w-full rounded-lg border border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-3 py-2 text-[13px] outline-none"
              />
            </label>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium">
                  Custom Icon URL or Upload (optional)
                </span>
                <input
                  ref={iconFileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadCustomIcon}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => iconFileRef.current?.click()}
                  className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--os-accent)] hover:underline"
                >
                  <Upload size={11.5} />
                  Upload Icon
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={customIconUrl.startsWith('data:') ? '' : customIconUrl}
                  onChange={(e) => setCustomIconUrl(e.target.value)}
                  placeholder={
                    customIconUrl.startsWith('data:')
                      ? 'Uploaded image attached'
                      : 'Leave blank to auto-sync website icon'
                  }
                  className="w-full rounded-lg border border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-3 py-2 text-[12.5px] outline-none"
                />
                {customIconUrl && (
                  <button
                    type="button"
                    onClick={() => setCustomIconUrl('')}
                    className="shrink-0 rounded-lg border border-[var(--os-divider)] px-2.5 py-2 text-[11.5px] font-medium hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[12px] font-medium">
                {useFavicon ? 'Fallback Badge Color' : 'Icon Style'}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {ICON_GRADIENTS.map((bg) => (
                  <button
                    key={bg}
                    type="button"
                    aria-label="Pick icon color"
                    onClick={() => setSelectedBg(bg)}
                    className={`h-8 w-8 rounded-lg ${
                      selectedBg === bg ? 'ring-2 ring-offset-2 ring-[var(--os-text)]' : ''
                    }`}
                    style={{ background: bg }}
                  />
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[12.5px]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useFavicon}
                  onChange={(e) => setUseFavicon(e.target.checked)}
                />
                <span>Use site favicon when available</span>
              </label>

              <div className="flex items-center gap-1 rounded-lg bg-black/5 p-0.5 dark:bg-white/8">
                <button
                  type="button"
                  onClick={() => setOpenMode('tab')}
                  className={`rounded-md px-2.5 py-1 text-[11.5px] font-medium ${
                    openMode === 'tab'
                      ? 'bg-[var(--os-glass-bg-strong)] shadow-sm'
                      : 'text-[var(--os-text-muted)]'
                  }`}
                >
                  Open in Tab
                </button>
                <button
                  type="button"
                  onClick={() => setOpenMode('window')}
                  className={`rounded-md px-2.5 py-1 text-[11.5px] font-medium ${
                    openMode === 'window'
                      ? 'bg-[var(--os-glass-bg-strong)] shadow-sm'
                      : 'text-[var(--os-text-muted)]'
                  }`}
                >
                  Open in Window
                </button>
              </div>
            </div>

            {formError && <p className="text-[12px] text-rose-500">{formError}</p>}
            {justAdded && (
              <p className="text-[12px] text-emerald-500">
                Installed “{justAdded}” to your Dock.
              </p>
            )}

            <button
              type="submit"
              className="rounded-lg px-4 py-2 text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: 'var(--os-accent)' }}
            >
              Install Web App
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function SidebarTab({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg px-3 py-1.5 text-left text-[12.5px] font-medium transition-colors whitespace-nowrap ${
        active
          ? 'bg-[var(--os-accent)] text-white'
          : 'text-[var(--os-text)] hover:bg-black/5 dark:hover:bg-white/8'
      }`}
    >
      {label}
    </button>
  );
}
