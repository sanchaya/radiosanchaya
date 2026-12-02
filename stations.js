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

const plain = v => (v || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const isKannada = s => /kannada|ಕನ್ನಡ/.test(plain(s.language) + ' ' + plain(s.name));
export const inKarnataka = s => plain(s.state).includes('karnataka') || !!s.district;

// Districts without their own station get the closest district (by map centroid) that has one.
export function nearestWithStation(districts, name, has) {
  const me = districts.find(d => d.en === name);
  if (!me || has.has(name)) return name;
  if (has.has(me.near)) return me.near; // hand-set where centroids mislead (see districts.json)
  return districts.filter(d => has.has(d.en))
    .reduce((best, d) => (Math.hypot(d.cx - me.cx, d.cy - me.cy) < Math.hypot(best.cx - me.cx, best.cy - me.cy) ? d : best)).en;
}

// Prasar Bharati cuesheet rows (cell texts) -> [{ start, end, title }] in minutes after midnight, IST.
const mins = t => {
  const m = /^(\d{1,2}):(\d{2})\s*([AP])M$/i.exec(t.trim());
  return m && ((+m[1] % 12) + (m[3].toUpperCase() === 'P' ? 12 : 0)) * 60 + +m[2];
};
export function parseCuesheet(rows) {
  return rows.filter(r => r.length > 4 && mins(r[1]) !== null && mins(r[2]) !== null).map(r => {
    const start = mins(r[1]);
    let end = mins(r[2]);
    if (end <= start) end += 1440; // runs past midnight
    return { start, end, title: r[4].trim().split('\n')[0].replace(/[\s/:-]+$/, '').trim() };
  });
}
export function nowNext(progs, now) {
  const i = progs.findIndex(p => p.start <= now && now < p.end);
  return i < 0 ? null : { now: progs[i], next: progs[i + 1] || null };
}
