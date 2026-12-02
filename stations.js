// Pure helpers for Radio Browser station data (tested in test/stations.test.mjs).

const MIRRORS = ['de1', 'de2', 'fi1'].map(h => `https://${h}.api.radio-browser.info/json`);

export async function api(path, fetchFn = fetch) {
  let lastErr;
  for (const base of MIRRORS) {
    try {
      const r = await fetchFn(base + path);
      if (r.ok) return await r.json();
      lastErr = new Error(`HTTP ${r.status}`);
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

// GitHub Pages is HTTPS, so browsers block plain-http streams (mixed content); drop them.
export function clean(lists) {
  const seen = new Set();
  const out = [];
  for (const s of lists.flat()) {
    const url = s.url_resolved || s.url || '';
    if (!url.startsWith('https://') || s.lastcheckok === 0) continue;
    const key = url.replace(/\/+$/, '').toLowerCase();
    if (seen.has(s.stationuuid) || seen.has(key)) continue;
    seen.add(s.stationuuid); seen.add(key);
    out.push({ ...s, url_resolved: url, name: s.name.trim() });
  }
  return out.sort((a, b) => (b.clickcount || 0) - (a.clickcount || 0));
}

export function matches(s, q) {
  if (!q) return true;
  q = q.toLowerCase();
  return [s.name, s.tags, s.state, s.language, s.country].some(v => (v || '').toLowerCase().includes(q));
}

export const isHls = s => s.hls === 1 || /\.m3u8(\?|$)/i.test(s.url_resolved);
