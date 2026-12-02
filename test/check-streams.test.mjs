import assert from 'node:assert/strict';
import { check } from '../scripts/check-streams.mjs';

const body = bytes => ({ getReader: () => ({ read: async () => ({ value: new Uint8Array(bytes) }) }) });
const res = (ok, { headers = {}, text = '', bytes = 4 } = {}) => async () => ({
  ok, headers: { get: k => headers[k] ?? null }, text: async () => text, body: body(bytes),
});
assert.equal(await check('https://x/a.mp3', res(true)), true);
assert.equal(await check('https://x/a.mp3', res(false)), false);
assert.equal(await check('https://x/a.mp3', res(true, { bytes: 0 })), false);
assert.equal(await check('https://x/a.m3u8', res(true, { text: '#EXTM3U' })), false, 'HLS without CORS is unplayable');
assert.equal(await check('https://x/a.m3u8', res(true, { text: '#EXTM3U', headers: { 'access-control-allow-origin': '*' } })), true);
assert.equal(await check('https://x/a.mp3', async () => { throw new Error('net'); }), false);
console.log('ok check-streams');
