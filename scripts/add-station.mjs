// Turns a "[Station]" issue-form submission into a curated.json entry after test-playing it.
// Usage (GitHub Action): ISSUE_BODY=... node scripts/add-station.mjs  -> writes result.md, exits 0 if added.
import { readFile, writeFile } from 'node:fs/promises';
import { check } from './check-streams.mjs';

const LANGS = ['Kannada', 'Tulu', 'Konkani', 'Kodava', 'Beary', 'English', 'Hindi', 'Other'];

// Issue forms render as "### Label\n\nvalue"; empty optional fields read "_No response_".
export function parseForm(body) {
  const out = {};
  for (const part of String(body).split(/^### /m).slice(1)) {
    const [label, ...rest] = part.split('\n');
    const v = rest.join('\n').trim();
    out[label.trim()] = v.startsWith('_No response_') ? '' : v;
  }
  return out;
}

// Only public https URLs: no credentials, ports are fine, no localhost/private IPs (the runner would fetch them).
export function safeUrl(s) {
  let u;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || s.length > 500 || /\s/.test(s)) return null;
  const h = u.hostname;
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(h) || /^\[/.test(h)) return null;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h) && /^(10|127|0|169\.254|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(h)) return null;
  return u.href;
}

const clean = s => s.replace(/[\u0000-\u001f\u007f<>`"\\]/g, '').replace(/\s+/g, ' ').trim();

export function validate(form, curated, districtNames) {
  const name = clean(form['Station name'] || '');
  const url = safeUrl(form['Stream URL'] || '');
  const language = form['Language'];
  const district = form['District'];
  const errs = [];
  if (name.length < 2 || name.length > 80) errs.push('Station name must be 2–80 characters.');
  if (!url) errs.push('Stream URL must be a public `https://` address (http streams are blocked by browsers on our site).');
  if (!LANGS.includes(language)) errs.push('Pick a language from the list.');
  if (!districtNames.includes(district) && !district?.startsWith('Not in Karnataka')) errs.push('Pick a district from the list.');
  const homepage = form['Station website (optional)'] ? safeUrl(form['Station website (optional)']) : '';
  const favicon = form['Logo image URL (optional)'] ? safeUrl(form['Logo image URL (optional)']) : '';
  if (homepage === null) errs.push('Station website must be an `https://` address or left empty.');
  if (favicon === null) errs.push('Logo must be an `https://` image address or left empty.');
  if (url && curated.some(c => c.url.replace(/\/+$/, '') === url.replace(/\/+$/, ''))) errs.push('This stream is already on the site.');
  if (curated.some(c => c.name.toLowerCase() === name.toLowerCase())) errs.push('A station with this name is already listed. Use a more specific name.');
  if (errs.length) return { errs };
  const entry = {
    name, url, homepage, favicon,
    state: districtNames.includes(district) ? 'Karnataka' : '',
    language: language.toLowerCase(), codec: '', hls: /\.m3u8(\?|$)/i.test(url) ? 1 : 0,
  };
  if (districtNames.includes(district)) entry.district = district;
  return { entry };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const curated = JSON.parse(await readFile('curated.json', 'utf8'));
  const districts = JSON.parse(await readFile('districts.json', 'utf8')).districts.map(d => d.en);
  const { errs, entry } = validate(parseForm(process.env.ISSUE_BODY || ''), curated, districts);
  let msg, ok = false;
  if (errs) msg = `Could not add this station:\n\n${errs.map(e => `- ${e}`).join('\n')}\n\nEdit the issue to fix it and the check runs again.`;
  else if (!(await check(entry.url))) msg = `The stream at ${entry.url} did not play from our test (no audio data, an error, or for HLS no cross-origin access). Check it is a direct live stream and edit the issue to try again.`;
  else {
    curated.push(entry);
    await writeFile('curated.json', JSON.stringify(curated, null, 1) + '\n');
    msg = `Thanks! **${entry.name}** played in our test and has been added. It will appear on https://radio.sanchaya.net within a few minutes.`;
    ok = true;
  }
  await writeFile('result.md', msg + '\n\n---\n_Automated check by ರೇಡಿಯೋ ಸಂಚಯ_\n');
  console.log(msg);
  process.exit(ok ? 0 : 3);
}
