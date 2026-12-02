import assert from 'node:assert/strict';
import { parseForm, safeUrl, validate } from '../scripts/add-station.mjs';

const body = n => `### Station name\n\n${n}\n\n### Stream URL\n\nhttps://s.example.com/live.mp3\n\n### Language\n\nKannada\n\n### District\n\nMysuru\n\n### Station website (optional)\n\n_No response_\n\n### Logo image URL (optional)\n\nhttps://s.example.com/l.png`;
const f = parseForm(body('Mysuru FM'));
assert.equal(f['Stream URL'], 'https://s.example.com/live.mp3');
assert.equal(f['Station website (optional)'], '');

const D = ['Mysuru'];
const ok = validate(f, [], D);
assert.deepEqual(ok.entry, { name: 'Mysuru FM', url: 'https://s.example.com/live.mp3', homepage: '', favicon: 'https://s.example.com/l.png', state: 'Karnataka', language: 'kannada', codec: '', hls: 0, district: 'Mysuru' });

assert.equal(validate(parseForm(body('<script>"x"</script> FM')), [], D).entry.name, 'scriptx/script FM', 'markup characters stripped');
for (const bad of ['http://a.com/x', 'https://localhost/x', 'https://192.168.1.2/x', 'https://u:p@a.com/x', 'javascript:alert(1)', 'https://[::1]/x'])
  assert.equal(safeUrl(bad), null, bad);
assert.ok(safeUrl('https://a.com:8000/;'));
assert.ok(validate(f, [{ name: 'x', url: 'https://s.example.com/live.mp3/' }], D).errs[0].includes('already'));
assert.ok(validate({ ...f, District: 'Atlantis' }, [], D).errs.length);
console.log('ok add-station');
