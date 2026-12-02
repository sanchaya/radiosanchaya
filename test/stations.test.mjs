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
assert.ok(isHls('https://x/live.m3u8?t=1') && !isHls('https://x/live.mp3') && isHls('https://x/live', 1));

const merged = clean([[
  s('k1', 'https://a/1', { name: 'Kannada FM', url: 'https://a/1-alt', clickcount: 2 }),
  s('k2', 'https://b/1', { name: ' kannada  fm', clickcount: 7 }),
  s('k3', 'http://c/1', { name: 'Kannada FM' }),
]]);
assert.equal(merged.length, 1, 'same-name entries merge into one station');
assert.deepEqual(merged[0].urls, ['https://a/1', 'https://a/1-alt', 'https://b/1'], 'all https URLs kept as fallbacks, in order');
assert.equal(merged[0].clickcount, 7);

let calls = 0;
const r = await api('/x', async () => (++calls < 3 ? { ok: false, status: 503 } : { ok: true, json: async () => [1] }));
assert.deepEqual(r, [1], 'falls back across mirrors');
console.log('ok');
assert.equal(clean([[s('f', 'https://x/f', { favicon: 'https://a.com/https://a.com/i.jpg' })]])[0].favicon, 'https://a.com/i.jpg');
console.log('ok icons');
