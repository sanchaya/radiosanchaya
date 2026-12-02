import assert from 'node:assert/strict';
import { clean, matches, isHls, api } from '../stations.js';

const s = (id, url, extra = {}) => ({ stationuuid: id, name: ` ${id} `, url_resolved: url, clickcount: 0, lastcheckok: 1, ...extra });
const out = clean([
  [s('a', 'https://x/a', { clickcount: 5 }), s('b', 'http://x/b')],
  [s('a', 'https://x/a'), s('c', 'https://x/a/'), s('d', 'https://x/d', { clickcount: 9 }), s('e', 'https://x/e', { lastcheckok: 0 })],
]);
assert.deepEqual(out.map(x => x.stationuuid), ['d', 'a'], 'https only, dedupe by id and url, drop failed checks, sort by clicks');
assert.equal(out[0].name, 'd');
assert.ok(matches({ name: 'Radio Mirchi', state: 'Karnataka' }, 'karna'));
assert.ok(!matches({ name: 'Radio Mirchi' }, 'kannada'));
assert.ok(isHls({ url_resolved: 'https://x/live.m3u8?t=1' }) && !isHls({ url_resolved: 'https://x/live.mp3' }));

let calls = 0;
const r = await api('/x', async () => (++calls < 3 ? { ok: false, status: 503 } : { ok: true, json: async () => [1] }));
assert.deepEqual(r, [1], 'falls back across mirrors');
console.log('ok');
