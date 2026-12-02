// Daily stream check: writes dead.json with every curated.json URL that is down today.
// The page hides those; a URL that comes back is un-hidden by the next run, so nothing is lost.
import { readFile, writeFile } from 'node:fs/promises';

export async function check(url, fetchFn = fetch) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 15000);
  try {
    const r = await fetchFn(url, { signal: ac.signal, headers: { 'User-Agent': 'radiosanchaya-stream-check' } });
    if (!r.ok) return false;
    if (/\.m3u8(\?|$)/i.test(url)) {
      // hls.js fetches playlists with XHR, so the host must allow cross-origin reads.
      return r.headers.get('access-control-allow-origin') !== null && (await r.text()).includes('#EXTM3U');
    }
    const { value } = await r.body.getReader().read(); // a live stream never ends: read one chunk
    return !!value?.length;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
    ac.abort();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const curated = JSON.parse(await readFile('curated.json', 'utf8'));
  const results = await Promise.all(curated.map(async c => [c.url, await check(c.url)]));
  const dead = results.filter(([, ok]) => !ok).map(([u]) => u).sort();
  console.log(`${curated.length - dead.length}/${curated.length} streams up`);
  dead.forEach(u => console.log('down:', u));
  // If most streams look down, the runner's network is the likely problem; keep yesterday's list.
  if (dead.length > curated.length / 2) { console.log('Too many failures; not updating dead.json'); process.exit(0); }
  await writeFile('dead.json', JSON.stringify(dead, null, 1) + '\n');
}
