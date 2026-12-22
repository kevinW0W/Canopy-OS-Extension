import { safeUrl } from './storage';

function svgDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// Crisp brand icons for Google Workspace & login-redirected subdomains where
// favicon proxy services (like s2/favicons) follow auth redirects and return
// the generic Google "G" instead of the actual product icon.
const EXACT_PRODUCT_ICONS: Record<string, string> = {
  'classroom.google.com': svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect x="4" y="10" width="56" height="44" rx="5" fill="#F4B400"/>
      <rect x="8.5" y="14.5" width="47" height="35" rx="2.5" fill="#0F9D58"/>
      <circle cx="32" cy="27" r="5" fill="#FFFFFF"/>
      <path d="M22 42c0-5 4.5-8 10-8s10 3 10 8v1.5H22V42z" fill="#FFFFFF"/>
      <circle cx="19" cy="29.5" r="3.6" fill="#C8E6C9"/>
      <path d="M12.5 42c0-3.4 2.8-5.8 6.5-5.8 1.5 0 2.9.4 4 1.1-1.6 1.5-2.6 3.5-2.6 5.9V43h-7.9V42z" fill="#C8E6C9"/>
      <circle cx="45" cy="29.5" r="3.6" fill="#C8E6C9"/>
      <path d="M51.5 42c0-3.4-2.8-5.8-6.5-5.8-1.5 0-2.9.4-4 1.1 1.6 1.5 2.6 3.5 2.6 5.9V43h7.9V42z" fill="#C8E6C9"/>
      <rect x="38" y="46.5" width="11" height="3" rx="1" fill="#FFFFFF" opacity="0.92"/>
    </svg>`
  ),
  'mail.google.com': svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect x="6" y="13" width="52" height="38" rx="5" fill="#FFFFFF"/>
      <path d="M6 18.5A5.5 5.5 0 0 1 14.8 14L32 27 49.2 14A5.5 5.5 0 0 1 58 18.5V46a5 5 0 0 1-5 5h-6V26.5L32 38 17 26.5V51h-6a5 5 0 0 1-5-5V18.5z" fill="#EA4335"/>
      <path d="M6 18.5V46a5 5 0 0 0 5 5h6V26.5L6 18.5z" fill="#4285F4"/>
      <path d="M58 18.5V46a5 5 0 0 1-5 5h-6V26.5l11-8z" fill="#34A853"/>
      <path d="M47 15.6L58 18.5v8L47 26.5V15.6z" fill="#FBBC04"/>
      <path d="M17 15.6L6 18.5v8l11 0V15.6z" fill="#C5221F"/>
    </svg>`
  ),
  'drive.google.com': svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <path d="M23.5 10h17l17 29.5h-17L23.5 10z" fill="#FBBC04"/>
      <path d="M14.5 54L6 39.5 23 10l8.5 14.5L14.5 54z" fill="#0F9D58"/>
      <path d="M14.5 54l8.5-14.5h34.5L49 54H14.5z" fill="#4285F4"/>
    </svg>`
  ),
  'calendar.google.com': svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect x="8" y="8" width="48" height="48" rx="8" fill="#4285F4"/>
      <path d="M8 16a8 8 0 0 1 8-8h32a8 8 0 0 1 8 8v5H8v-5z" fill="#1967D2"/>
      <rect x="16" y="18" width="32" height="30" rx="3" fill="#FFFFFF"/>
      <path d="M48 42l-6 6h6v-6z" fill="#EA4335"/>
      <path d="M48 18h8v24h-8z" fill="#FBBC04"/>
      <path d="M16 48h26v8H16a8 8 0 0 1-8-8v-6h8v6z" fill="#34A853"/>
      <text x="32" y="39" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="18" font-weight="700" fill="#1967D2">31</text>
    </svg>`
  ),
  'docs.google.com': svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <path d="M16 6h22l12 12v36a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z" fill="#4285F4"/>
      <path d="M38 6l12 12H40a2 2 0 0 1-2-2V6z" fill="#A1C2FA"/>
      <rect x="20" y="28" width="24" height="3.5" rx="1.5" fill="#FFFFFF"/>
      <rect x="20" y="36" width="24" height="3.5" rx="1.5" fill="#FFFFFF"/>
      <rect x="20" y="44" width="16" height="3.5" rx="1.5" fill="#FFFFFF"/>
    </svg>`
  ),
  'sheets.google.com': svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <path d="M16 6h22l12 12v36a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z" fill="#0F9D58"/>
      <path d="M38 6l12 12H40a2 2 0 0 1-2-2V6z" fill="#87CEAC"/>
      <rect x="19" y="27" width="26" height="20" rx="2" fill="none" stroke="#FFFFFF" stroke-width="3"/>
      <line x1="19" y1="34" x2="45" y2="34" stroke="#FFFFFF" stroke-width="2.5"/>
      <line x1="19" y1="40.5" x2="45" y2="40.5" stroke="#FFFFFF" stroke-width="2.5"/>
      <line x1="30" y1="27" x2="30" y2="47" stroke="#FFFFFF" stroke-width="2.5"/>
    </svg>`
  ),
  'slides.google.com': svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <path d="M16 6h22l12 12v36a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z" fill="#F4B400"/>
      <path d="M38 6l12 12H40a2 2 0 0 1-2-2V6z" fill="#FCE08B"/>
      <rect x="19" y="28" width="26" height="18" rx="2" fill="none" stroke="#FFFFFF" stroke-width="3"/>
      <rect x="23" y="33" width="18" height="8" rx="1" fill="#FFFFFF"/>
    </svg>`
  ),
  'forms.google.com': svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <path d="M16 6h22l12 12v36a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z" fill="#7248B9"/>
      <path d="M38 6l12 12H40a2 2 0 0 1-2-2V6z" fill="#C4B5FD"/>
      <circle cx="22" cy="30" r="2.5" fill="#FFFFFF"/>
      <rect x="28" y="28.2" width="15" height="3.6" rx="1.5" fill="#FFFFFF"/>
      <circle cx="22" cy="38" r="2.5" fill="#FFFFFF"/>
      <rect x="28" y="36.2" width="15" height="3.6" rx="1.5" fill="#FFFFFF"/>
      <circle cx="22" cy="46" r="2.5" fill="#FFFFFF"/>
      <rect x="28" y="44.2" width="15" height="3.6" rx="1.5" fill="#FFFFFF"/>
    </svg>`
  ),
  'meet.google.com': svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect x="6" y="16" width="36" height="32" rx="6" fill="#00832D"/>
      <path d="M18 16h24v16H6V22a6 6 0 0 1 6-6h6z" fill="#00AC47"/>
      <path d="M6 16h12v12H6V16z" fill="#0066DA"/>
      <path d="M6 36h12v12H12a6 6 0 0 1-6-6v-6z" fill="#EA4335"/>
      <path d="M42 25l13-9a2 2 0 0 1 3 1.7v28.6a2 2 0 0 1-3 1.7l-13-9V25z" fill="#00AC47"/>
      <path d="M26 16h16v16H26z" fill="#FFBA00"/>
    </svg>`
  ),
  'keep.google.com': svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <path d="M16 6h22l12 12v36a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z" fill="#FBBC04"/>
      <path d="M38 6l12 12H40a2 2 0 0 1-2-2V6z" fill="#FDE68A"/>
      <path d="M32 23a9 9 0 0 0-5.2 16.3V43a2 2 0 0 0 2 2h6.4a2 2 0 0 0 2-2v-3.7A9 9 0 0 0 32 23z" fill="#FFFFFF"/>
      <rect x="27" y="47" width="10" height="3" rx="1.5" fill="#FFFFFF"/>
    </svg>`
  ),
  'chat.google.com': svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <path d="M12 12h30a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H22l-10 9V16a4 4 0 0 1 0-4z" fill="#00AC47"/>
      <path d="M24 26h24a4 4 0 0 1 4 4v24l-9-8H24a4 4 0 0 1-4-4V30a4 4 0 0 1 4-4z" fill="#34A853"/>
      <rect x="26" y="34" width="18" height="3" rx="1.5" fill="#FFFFFF"/>
      <rect x="26" y="40" width="12" height="3" rx="1.5" fill="#FFFFFF"/>
    </svg>`
  ),
  'maps.google.com': svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <path d="M32 6c-11 0-20 8.8-20 19.6C12 40.3 32 58 32 58s20-17.7 20-32.4C52 14.8 43 6 32 6z" fill="#EA4335"/>
      <path d="M32 6a20 20 0 0 1 20 19.6c0 5-2 10.2-5 15.2L32 25.6V6z" fill="#4285F4"/>
      <path d="M12 25.6c0 5 2 10.2 5 15.2l15-15.2H12z" fill="#FBBC04"/>
      <path d="M17 40.8C22 49.4 32 58 32 58s10-8.6 15-17.2L32 25.6 17 40.8z" fill="#34A853"/>
      <circle cx="32" cy="25" r="8" fill="#FFFFFF"/>
    </svg>`
  ),
  'photos.google.com': svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <path d="M32 32H10a11 11 0 0 1 22 0z" fill="#EA4335"/>
      <path d="M32 32V10a11 11 0 0 1 0 22z" fill="#FBBC04"/>
      <path d="M32 32h22a11 11 0 0 1-22 0z" fill="#4285F4"/>
      <path d="M32 32v22a11 11 0 0 1 0-22z" fill="#34A853"/>
    </svg>`
  ),
};

function resolveProductOverride(parsed: URL): string | undefined {
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const path = parsed.pathname.toLowerCase();

  // Path-based Google Workspace apps
  if (host === 'docs.google.com') {
    if (path.startsWith('/spreadsheets')) return EXACT_PRODUCT_ICONS['sheets.google.com'];
    if (path.startsWith('/presentation')) return EXACT_PRODUCT_ICONS['slides.google.com'];
    if (path.startsWith('/forms')) return EXACT_PRODUCT_ICONS['forms.google.com'];
    return EXACT_PRODUCT_ICONS['docs.google.com'];
  }

  return EXACT_PRODUCT_ICONS[host];
}

function isAutoS2FaviconUrl(url?: string): boolean {
  if (!url) return false;
  return url.includes('google.com/s2/favicons');
}

export function getHostname(url: string): string | null {
  try {
    const parsed = new URL(safeUrl(url));
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.hostname;
  } catch {
    return null;
  }
}

export function getFaviconCandidates(url: string, explicitIconUrl?: string): string[] {
  const candidates: string[] = [];

  // 1. User-supplied custom icon URL or uploaded data URI ALWAYS wins
  if (explicitIconUrl && explicitIconUrl.trim() && !isAutoS2FaviconUrl(explicitIconUrl)) {
    candidates.push(explicitIconUrl.trim());
  }

  try {
    const parsed = new URL(safeUrl(url));
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return candidates;
    }

    // 2. Exact brand override for login-redirected subdomains (e.g. Google Classroom)
    const productOverride = resolveProductOverride(parsed);
    if (productOverride) {
      candidates.push(productOverride);
      return candidates;
    }

    const host = parsed.hostname;
    if (!host || !host.includes('.') || host.endsWith('.')) {
      return candidates;
    }

    // 3. High-res public favicon lookup + fallbacks
    const googleUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`;
    const ddgUrl = `https://icons.duckduckgo.com/ip3/${encodeURIComponent(host)}.ico`;
    const originIco = `${parsed.origin}/favicon.ico`;

    for (const candidate of [googleUrl, ddgUrl, originIco]) {
      if (!candidates.includes(candidate)) candidates.push(candidate);
    }
  } catch {
    // Invalid URL — return whatever explicit URL existed
  }

  return candidates;
}

export function getPrimaryFaviconUrl(url: string): string | undefined {
  const list = getFaviconCandidates(url);
  return list[0];
}
