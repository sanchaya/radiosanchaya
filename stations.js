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
// Entries with the same station name are merged: each station keeps every working https URL in `urls`,
// so the player can fall back to the next one when a stream fails.
export function clean(lists) {
  const byName = new Map();
  for (const s of lists.flat()) {
    if (s.lastcheckok === 0 || !s.name) continue;
    const urls = [s.url_resolved, s.url].filter(u => u?.startsWith('https://'));
    if (!urls.length) continue;
    const key = s.name.trim().toLowerCase().replace(/\s+/g, ' ');
    const st = byName.get(key) || { ...s, name: s.name.trim(), favicon: fixIcon(s.favicon), urls: [] };
    if (!byName.has(key)) byName.set(key, st);
    else st.clickcount = Math.max(st.clickcount || 0, s.clickcount || 0);
    for (const u of urls) if (!st.urls.some(x => sameUrl(x, u))) st.urls.push(u);
  }
  const seenUrl = new Set();
  return [...byName.values()]
    .sort((a, b) => (b.clickcount || 0) - (a.clickcount || 0))
    .filter(st => { // differently named entries for the same stream: keep the more popular one
      const k = norm(st.urls[0]);
      return !seenUrl.has(k) && seenUrl.add(k);
    })
    .map(st => ({ ...st, url_resolved: st.urls[0] }));
}

// The directory has icons like 'https://a.com/https://a.com/x.jpg'; keep the last full URL.
const fixIcon = f => (f || '').slice(Math.max(0, (f || '').lastIndexOf('https://')));
const norm = u => u.replace(/\/+$/, '').toLowerCase();
const sameUrl = (a, b) => norm(a) === norm(b);

export function matches(s, q) {
  if (!q) return true;
  q = q.toLowerCase();
  return [s.name, s.tags, s.state, s.language, s.country].some(v => (v || '').toLowerCase().includes(q));
}

export const isHls = (url, flag) => flag === 1 || /\.m3u8(\?|$)/i.test(url);
