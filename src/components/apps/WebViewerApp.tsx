import React, { useState } from 'react';
import { ExternalLink, RotateCw } from 'lucide-react';
import { safeUrl } from '../../lib/storage';

interface WebViewerAppProps {
  initialUrl: string;
  title: string;
}

export function WebViewerApp({ initialUrl, title }: WebViewerAppProps) {
  const [urlInput, setUrlInput] = useState(initialUrl);
  const [activeUrl, setActiveUrl] = useState(safeUrl(initialUrl));
  const [reloadKey, setReloadKey] = useState(0);

  const handleNavigate = (e: React.FormEvent) => {
    e.preventDefault();
    const next = safeUrl(urlInput);
    if (!next) return;
    setActiveUrl(next);
    setUrlInput(next);
    setReloadKey((k) => k + 1);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-3 py-2">
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          aria-label="Reload page"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-black/8 dark:hover:bg-white/12"
        >
          <RotateCw size={13} />
        </button>

        <form onSubmit={handleNavigate} className="flex-1 min-w-0">
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            aria-label="Web app address"
            className="w-full rounded-lg border border-[var(--os-divider)] bg-black/5 px-3 py-1 text-[12px] outline-none dark:bg-white/8"
          />
        </form>

        <a
          href={activeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-[var(--os-divider)] px-2.5 text-[11.5px] font-medium hover:bg-black/5 dark:hover:bg-white/10 whitespace-nowrap"
        >
          Open Tab
          <ExternalLink size={11.5} />
        </a>
      </div>

      <div className="relative flex-1 bg-white">
        <iframe
          key={reloadKey}
          src={activeUrl}
          title={title}
          allow="clipboard-read; clipboard-write; microphone; camera; fullscreen; geolocation"
          referrerPolicy="no-referrer-when-downgrade"
          className="h-full w-full border-0"
        />
      </div>

      <div className="flex items-center justify-between border-t border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-3 py-1.5 text-[11px] text-[var(--os-text-muted)]">
        <span className="truncate">
          If a site fails to load or sign in inside a window, select “Open Tab” to launch it directly in Chrome.
        </span>
      </div>
    </div>
  );
}
