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
import { isKannada, inKarnataka, nearestWithStation } from '../stations.js';
assert.ok(isKannada({ language: 'kannada,english' }) && isKannada({ name: 'Radio AMR Kannada' }) && !isKannada({ language: 'tamil', name: 'Theophony' }));
assert.ok(inKarnataka({ state: 'Karnātaka' }) && !inKarnataka({ state: 'Kerala' }));
const D = [{ en: 'A', cx: 0, cy: 0 }, { en: 'B', cx: 10, cy: 0 }, { en: 'C', cx: 2, cy: 0 }];
assert.equal(nearestWithStation(D, 'C', new Set(['A', 'B'])), 'A');
assert.equal(nearestWithStation(D, 'B', new Set(['A', 'B'])), 'B');
console.log('ok tabs/map');
import { parseCuesheet, nowNext } from '../stations.js';
const progs = parseCuesheet([
  ['S.No', 'Time In', 'Time Out', 'Studio', 'Program & Description'],
  ['1', '5:53 AM', '5:55 AM', 'A', 'Signature Tune'],
  ['2', '12:00 PM', '12:30 PM', 'A', 'ಚಿಂತನ\n details'],
  ['3', '11:30 PM', '12:05 AM', 'A', 'Late show'],
]);
assert.deepEqual(progs.map(p => [p.start, p.end, p.title]), [[353, 355, 'Signature Tune'], [720, 750, 'ಚಿಂತನ'], [1410, 1445, 'Late show']]);
assert.equal(nowNext(progs, 725).now.title, 'ಚಿಂತನ');
assert.equal(nowNext(progs, 725).next.title, 'Late show');
assert.equal(nowNext(progs, 600), null);
console.log('ok cuesheet');
assert.equal(nearestWithStation([...D, { en: 'U', cx: 9, cy: 0, near: 'A' }], 'U', new Set(['A', 'B'])), 'A', 'hand-set nearest wins');
assert.equal(parseCuesheet([['1', '1:00 PM', '2:00 PM', 'A', 'Weather Report / ']])[0].title, 'Weather Report');
console.log('ok overrides');
