import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calculator,
  Calendar,
  Code2,
  Compass,
  FileText,
  Folder,
  Globe,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Music,
  Palette,
  PenTool,
  Play,
  Settings,
  Terminal,
} from 'lucide-react';
import { getFaviconCandidates } from '../lib/favicon';
import { BuiltInAppId, InstalledWebApp } from '../types';

interface IconProps {
  size?: number;
  className?: string;
}

export function BuiltInAppIcon({
  appId,
  size = 48,
  className = '',
}: IconProps & { appId: BuiltInAppId }) {
  const iconSize = Math.round(size * 0.5);
  const radius = Math.round(size * 0.24);

  const configs: Record<
    BuiltInAppId,
    { bg: string; icon: React.ReactNode }
  > = {
    finder: {
      bg: 'linear-gradient(155deg, #60a5fa 0%, #2563eb 65%, #1e40af 100%)',
      icon: <Folder size={iconSize} strokeWidth={1.9} className="text-white" />,
    },
    appstore: {
      bg: 'linear-gradient(155deg, #38bdf8 0%, #2563eb 75%, #1d4ed8 100%)',
      icon: <LayoutGrid size={iconSize} strokeWidth={1.9} className="text-white" />,
    },
    themes: {
      bg: 'linear-gradient(155deg, #818cf8 0%, #4f46e5 65%, #3730a3 100%)',
      icon: <Palette size={iconSize} strokeWidth={1.9} className="text-white" />,
    },
    notes: {
      bg: 'linear-gradient(155deg, #fbbf24 0%, #d97706 100%)',
      icon: <FileText size={iconSize} strokeWidth={1.9} className="text-white" />,
    },
    calculator: {
      bg: 'linear-gradient(155deg, #475569 0%, #1e293b 70%, #0f172a 100%)',
      icon: <Calculator size={iconSize} strokeWidth={1.9} className="text-white" />,
    },
    terminal: {
      bg: 'linear-gradient(155deg, #1e293b 0%, #0f172a 70%, #020617 100%)',
      icon: <Terminal size={iconSize} strokeWidth={2} className="text-emerald-400" />,
    },
    settings: {
      bg: 'linear-gradient(155deg, #94a3b8 0%, #475569 65%, #334155 100%)',
      icon: <Settings size={iconSize} strokeWidth={1.9} className="text-white" />,
    },
    browser: {
      bg: 'linear-gradient(155deg, #38bdf8 0%, #0284c7 100%)',
      icon: <Compass size={iconSize} strokeWidth={1.9} className="text-white" />,
    },
  };

  const cfg = configs[appId];

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        background: cfg.bg,
        boxShadow:
          'inset 0 1px 0 rgba(255,255,255,0.38), 0 6px 16px -4px rgba(0,0,0,0.32)',
      }}
      className={`flex shrink-0 items-center justify-center ${className}`}
    >
      {cfg.icon}
    </div>
  );
}

function renderGlyph(glyph: string, iconSize: number) {
  switch (glyph) {
    case 'book':
      return <BookOpen size={iconSize} strokeWidth={1.9} className="text-white" />;
    case 'pen':
      return <PenTool size={iconSize} strokeWidth={1.9} className="text-white" />;
    case 'code':
      return <Code2 size={iconSize} strokeWidth={1.9} className="text-white" />;
    case 'layers':
      return <Layers size={iconSize} strokeWidth={1.9} className="text-white" />;
    case 'palette':
      return <Palette size={iconSize} strokeWidth={1.9} className="text-white" />;
    case 'file':
      return <FileText size={iconSize} strokeWidth={1.9} className="text-white" />;
    case 'calendar':
      return <Calendar size={iconSize} strokeWidth={1.9} className="text-white" />;
    case 'terminal':
      return <Terminal size={iconSize} strokeWidth={1.9} className="text-white" />;
    case 'image':
      return <ImageIcon size={iconSize} strokeWidth={1.9} className="text-white" />;
    case 'music':
      return <Music size={iconSize} strokeWidth={1.9} className="text-white" />;
    case 'play':
      return <Play size={iconSize} strokeWidth={1.9} className="text-white fill-white/25" />;
    case 'compass':
      return <Compass size={iconSize} strokeWidth={1.9} className="text-white" />;
    case 'globe':
      return <Globe size={iconSize} strokeWidth={1.9} className="text-white" />;
    default:
      return (
        <span
          className="font-display font-semibold text-white tracking-tight"
          style={{ fontSize: Math.round(iconSize * 0.9) }}
        >
          {glyph.slice(0, 2).toUpperCase()}
        </span>
      );
  }
}

export function SiteFavicon({
  url,
  alt,
  size = 16,
  fallbackColor = '#2563eb',
  className = '',
}: {
  url: string;
  alt: string;
  size?: number;
  fallbackColor?: string;
  className?: string;
}) {
  const candidates = useMemo(() => getFaviconCandidates(url), [url]);
  const [candidateIdx, setCandidateIdx] = useState(0);
  const key = candidates.join('|');

  useEffect(() => {
    setCandidateIdx(0);
  }, [key]);

  const activeSrc = candidates[candidateIdx];

  if (!activeSrc) {
    return (
      <span
        style={{ width: size, height: size, backgroundColor: fallbackColor }}
        className={`inline-flex shrink-0 items-center justify-center rounded-[4px] text-white ${className}`}
      >
        <Globe size={Math.max(10, Math.round(size * 0.65))} strokeWidth={2} />
      </span>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setCandidateIdx((i) => i + 1)}
      style={{ width: size, height: size }}
      className={`shrink-0 rounded-[4px] object-contain ${className}`}
    />
  );
}

export function WebAppIcon({
  app,
  size = 48,
  className = '',
}: IconProps & {
  app: Pick<InstalledWebApp, 'name' | 'iconBg' | 'iconGlyph' | 'iconUrl' | 'useSiteIcon'> & {
    url?: string;
  };
}) {
  const shouldSyncSiteIcon = app.useSiteIcon !== false;

  const candidates = useMemo(() => {
    if (!shouldSyncSiteIcon) return [];
    if (app.url) return getFaviconCandidates(app.url, app.iconUrl);
    return app.iconUrl ? [app.iconUrl] : [];
  }, [shouldSyncSiteIcon, app.url, app.iconUrl]);

  const candidatesKey = candidates.join('|');
  const [candidateIdx, setCandidateIdx] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setCandidateIdx(0);
    setLoaded(false);
    setFailed(false);
  }, [candidatesKey]);

  const activeSrc = candidates[candidateIdx];
  const isDataUri = Boolean(activeSrc && activeSrc.startsWith('data:'));

  // Handle cached remote images whose onLoad may fire before React listens
  useEffect(() => {
    if (!activeSrc || isDataUri) return;
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [activeSrc, isDataUri]);

  const iconSize = Math.round(size * 0.48);
  const radius = Math.round(size * 0.24);
  const imgSize = Math.round(size * 0.64);
  const showImage = Boolean(activeSrc && !failed && (isDataUri || loaded));

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        background: showImage
          ? 'linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(241,245,249,0.96) 100%)'
          : app.iconBg,
        boxShadow: showImage
          ? 'inset 0 1px 0 rgba(255,255,255,0.9), 0 0 0 1px rgba(15,23,42,0.08), 0 6px 16px -4px rgba(0,0,0,0.28)'
          : 'inset 0 1px 0 rgba(255,255,255,0.34), 0 6px 16px -4px rgba(0,0,0,0.3)',
      }}
      className={`relative flex shrink-0 items-center justify-center overflow-hidden transition-colors duration-150 ${className}`}
    >
      {activeSrc && !failed ? (
        <>
          {!showImage && renderGlyph(app.iconGlyph, iconSize)}
          <img
            ref={imgRef}
            key={activeSrc}
            src={activeSrc}
            alt={app.name}
            referrerPolicy={isDataUri ? undefined : 'no-referrer'}
            onLoad={() => setLoaded(true)}
            onError={() => {
              setLoaded(false);
              if (candidateIdx + 1 < candidates.length) {
                setCandidateIdx((i) => i + 1);
              } else {
                setFailed(true);
              }
            }}
            style={{ width: imgSize, height: imgSize }}
            className={`rounded-[20%] object-contain ${
              showImage ? 'opacity-100' : 'opacity-0 absolute pointer-events-none'
            }`}
          />
        </>
      ) : (
        renderGlyph(app.iconGlyph, iconSize)
      )}
    </div>
  );
}
