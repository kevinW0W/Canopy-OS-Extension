export interface SearchSuggestion {
  text: string;
  subtitle?: string;
}

function isChromeExtension(): boolean {
  const g = globalThis as unknown as {
    chrome?: { runtime?: { id?: string } };
  };
  return Boolean(g.chrome?.runtime?.id);
}

/**
 * Fetches live autocomplete suggestions for the Search widget.
 * Inside a Chrome extension (with `host_permissions` for suggestqueries.google.com),
 * this returns real Google Search suggestions. In a regular browser preview,
 * it seamlessly combines CORS-enabled Datamuse and Wikipedia OpenSearch results.
 */
export async function fetchSearchSuggestions(
  query: string,
  signal: AbortSignal
): Promise<SearchSuggestion[]> {
  const q = query.trim();
  if (!q) return [];

  const lowerQ = q.toLowerCase();
  const seen = new Set<string>([lowerQ]);
  const results: SearchSuggestion[] = [];

  const pushUnique = (text: string, subtitle?: string) => {
    const clean = text.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    results.push({ text: clean, subtitle });
  };

  if (isChromeExtension()) {
    try {
      const res = await fetch(
        `https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(q)}`,
        { signal }
      );
      if (res.ok) {
        const data = (await res.json()) as unknown;
        if (Array.isArray(data) && Array.isArray(data[1])) {
          for (const item of data[1]) {
            if (typeof item === 'string') {
              pushUnique(item);
            }
            if (results.length >= 7) break;
          }
          if (results.length > 0) return results;
        }
      }
    } catch {
      if (signal.aborted) return [];
      // Fall through to CORS-enabled live suggestion APIs
    }
  }

  const [datamuseRes, wikiRes] = await Promise.allSettled([
    fetch(`https://api.datamuse.com/sug?s=${encodeURIComponent(q)}&max=6`, {
      signal,
    }).then((r) => (r.ok ? (r.json() as Promise<Array<{ word?: string }>>) : [])),
    fetch(
      `https://en.wikipedia.org/w/api.php?action=opensearch&limit=6&origin=*&search=${encodeURIComponent(q)}`,
      { signal }
    ).then((r) => (r.ok ? (r.json() as Promise<unknown>) : null)),
  ]);

  if (signal.aborted) return [];

  if (datamuseRes.status === 'fulfilled' && Array.isArray(datamuseRes.value)) {
    for (const item of datamuseRes.value) {
      if (typeof item?.word === 'string') {
        pushUnique(item.word);
      }
      if (results.length >= 7) break;
    }
  }

  if (
    wikiRes.status === 'fulfilled' &&
    Array.isArray(wikiRes.value) &&
    Array.isArray(wikiRes.value[1])
  ) {
    const titles = wikiRes.value[1] as unknown[];
    const descs = Array.isArray(wikiRes.value[2])
      ? (wikiRes.value[2] as unknown[])
      : [];
    for (let i = 0; i < titles.length && results.length < 7; i++) {
      const title = titles[i];
      if (typeof title === 'string') {
        const desc = typeof descs[i] === 'string' && descs[i] ? (descs[i] as string) : undefined;
        pushUnique(title, desc);
      }
    }
  }

  return results;
}
