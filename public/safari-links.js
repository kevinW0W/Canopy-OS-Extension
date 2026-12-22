(() => {
  try {
    if (window.top === window) return;
    if (window.__canopySafariLinksPatched) return;
    window.__canopySafariLinksPatched = true;

    const isHttpUrl = (raw) => {
      if (!raw || typeof raw !== 'string') return null;
      try {
        const parsed = new URL(raw, window.location.href);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          return parsed.href;
        }
      } catch {
        // ignore invalid URLs
      }
      return null;
    };

    const postOpenTab = (url, background = false) => {
      try {
        window.top.postMessage(
          { type: 'canopy-safari-open-tab', url, background: Boolean(background) },
          '*'
        );
      } catch {
        // ignore cross-origin restrictions
      }
    };

    const shouldInterceptTarget = (targetAttr) => {
      if (!targetAttr) return false;
      const t = String(targetAttr).trim().toLowerCase();
      if (!t || t === '_self') return false;
      if (t === '_blank' || t === '_new' || t === '_top' || t === '_parent') return true;
      // If a named subframe exists in this document, let it navigate normally
      try {
        if (document.querySelector(`iframe[name="${t}"], frame[name="${t}"]`)) {
          return false;
        }
      } catch {
        // ignore selector error
      }
      return true;
    };

    const isOAuthPopup = (url, features) => {
      if (features && /\b(width|height)\s*=/i.test(String(features))) return true;
      return /\/oauth|accounts\.google\.com\/o\/oauth|login\.microsoftonline\.com|\/authorize|github\.com\/login\/oauth|appleid\.apple\.com\/auth/i.test(
        url
      );
    };

    // Intercept <a target="_blank"> and Ctrl/Cmd-click links inside Safari iframes
    document.addEventListener(
      'click',
      (e) => {
        if (e.defaultPrevented || e.button !== 0) return;
        const target = e.target;
        if (!(target instanceof Element)) return;
        const anchor = target.closest('a[href], area[href]');
        if (!anchor) return;
        if (anchor.hasAttribute('download')) return;

        const href = isHttpUrl(anchor.getAttribute('href') || anchor.href);
        if (!href) return;

        const modClick = e.metaKey || e.ctrlKey || e.shiftKey;
        const baseTarget = document.querySelector('base[target]')?.getAttribute('target');
        const effectiveTarget = anchor.getAttribute('target') || baseTarget || '';

        if (modClick || shouldInterceptTarget(effectiveTarget)) {
          e.preventDefault();
          e.stopPropagation();
          postOpenTab(href, e.metaKey || e.ctrlKey);
        }
      },
      true
    );

    // Intercept middle-click (auxclick) on links so they open in a background Safari tab
    document.addEventListener(
      'auxclick',
      (e) => {
        if (e.defaultPrevented || e.button !== 1) return;
        const target = e.target;
        if (!(target instanceof Element)) return;
        const anchor = target.closest('a[href], area[href]');
        if (!anchor) return;
        const href = isHttpUrl(anchor.getAttribute('href') || anchor.href);
        if (!href) return;
        e.preventDefault();
        e.stopPropagation();
        postOpenTab(href, true);
      },
      true
    );

    // Intercept <form target="_blank"> GET submissions
    document.addEventListener(
      'submit',
      (e) => {
        if (e.defaultPrevented) return;
        const form = e.target;
        if (!(form instanceof HTMLFormElement)) return;
        const method = (form.getAttribute('method') || 'get').toLowerCase();
        if (method !== 'get') return;
        const effectiveTarget = form.getAttribute('target') || '';
        if (!shouldInterceptTarget(effectiveTarget)) return;
        const action = isHttpUrl(form.getAttribute('action') || window.location.href);
        if (!action) return;
        try {
          const url = new URL(action);
          const data = new FormData(form);
          for (const [k, v] of data.entries()) {
            if (typeof v === 'string') url.searchParams.append(k, v);
          }
          e.preventDefault();
          e.stopPropagation();
          postOpenTab(url.href, false);
        } catch {
          // let browser handle fallback
        }
      },
      true
    );

    // Patch window.open so JS-triggered new tabs open inside Canopy Safari
    const nativeOpen = window.open.bind(window);
    window.open = function (url, target, features) {
      const rawUrl = typeof url === 'string' ? url : url ? String(url) : '';
      const resolved = isHttpUrl(rawUrl);
      if (resolved && !isOAuthPopup(resolved, features)) {
        const t = typeof target === 'string' ? target.trim().toLowerCase() : '';
        if (!t || t === '_blank' || t === '_new' || t === '_top' || t === '_parent') {
          postOpenTab(resolved, false);
          return null;
        }
      }
      return nativeOpen(url, target, features);
    };

    // Report top-level iframe navigation so Safari address bar & tab title stay in sync
    if (window.parent === window.top) {
      let lastHref = '';
      let lastTitle = '';
      const reportNav = () => {
        try {
          const href = window.location.href;
          const title = document.title || '';
          if (!href.startsWith('http://') && !href.startsWith('https://')) return;
          if (href === lastHref && title === lastTitle) return;
          lastHref = href;
          lastTitle = title;
          window.top.postMessage({ type: 'canopy-safari-nav', url: href, title }, '*');
        } catch {
          // ignore
        }
      };

      const wrapHistory = (method) => {
        const orig = history[method];
        if (typeof orig !== 'function') return;
        history[method] = function (...args) {
          const result = orig.apply(this, args);
          window.setTimeout(reportNav, 0);
          return result;
        };
      };

      wrapHistory('pushState');
      wrapHistory('replaceState');
      window.addEventListener('popstate', reportNav);
      window.addEventListener('hashchange', reportNav);
      window.addEventListener('DOMContentLoaded', reportNav);
      window.addEventListener('load', reportNav);
    }
  } catch {
    // Never break host pages
  }
})();
