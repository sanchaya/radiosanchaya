import { api, clean, matches, isHls } from './stations.js';

const $ = id => document.getElementById(id);
const audio = $('audio');
const Q = 'hidebroken=true&order=clickcount&reverse=true';

const sources = {
  kannada: () => Promise.all([
    // Hand-checked https streams; listed first so their URLs win when names match.
    fetch('curated.json').then(r => r.json()).then(cs => cs.map(c => ({ ...c, lastcheckok: 1, clickcount: 1e6 }))).catch(() => []),
    api(`/stations/search?language=kannada&limit=300&${Q}`),
    api(`/stations/search?state=Karnataka&countrycode=IN&limit=300&${Q}`),
    api(`/stations/search?name=kannada&limit=100&${Q}`),
  ]),
  india: () => api(`/stations/search?countrycode=IN&limit=600&${Q}`),
  world: () => {
    const cc = $('country').value;
    return api(cc ? `/stations/search?countrycode=${cc}&limit=400&${Q}` : `/stations/topclick/300?hidebroken=true`);
  },
  favs: async () => readFavs(),
};

let tab = 'kannada', stations = [], current = null, hls = null, attempt = 0, stallTimer;
const cache = {};

function readFavs() {
  try { return JSON.parse(localStorage.getItem('rs-favs')) || []; } catch { return []; }
}
function writeFavs(f) {
  try { localStorage.setItem('rs-favs', JSON.stringify(f)); } catch { /* private mode: favourites just won't persist */ }
}
const isFav = s => readFavs().some(f => f.stationuuid === s.stationuuid);

async function load() {
  const key = tab === 'world' ? 'world:' + $('country').value : tab;
  $('country').hidden = tab !== 'world';
  $('status').textContent = 'ಲೋಡ್ ಆಗುತ್ತಿದೆ… loading stations';
  $('list').innerHTML = '';
  try {
    stations = tab === 'favs' ? readFavs() : (cache[key] ||= clean(await sources[tab]()));
    render();
  } catch (e) {
    delete cache[key];
    $('status').textContent = 'Could not reach the station directory. Check your connection and try again.';
  }
}

function render() {
  const q = $('filter').value.trim();
  const shown = stations.filter(s => matches(s, q));
  $('status').textContent = tab === 'favs' && !stations.length
    ? 'No favourites yet. Tap ♥ on any station to save it here.'
    : `${shown.length} ನಿಲ್ದಾಣಗಳು · ${shown.length} stations`;
  $('list').replaceChildren(...shown.map(item));
}

function item(s) {
  const li = document.createElement('li');
  li.className = 'st' + (current?.stationuuid === s.stationuuid ? ' playing' : '');
  li.tabIndex = 0;
  li.setAttribute('role', 'button');
  li.setAttribute('aria-label', `Play ${s.name}`);
  const img = document.createElement('img');
  img.alt = ''; img.loading = 'lazy';
  if (s.favicon?.startsWith('https://')) img.src = s.favicon;
  img.onerror = () => img.removeAttribute('src');
  const meta = document.createElement('div');
  meta.className = 'meta';
  const b = document.createElement('b'); b.textContent = s.name;
  const sp = document.createElement('span'); sp.textContent = describe(s);
  meta.append(b, sp);
  const fav = document.createElement('button');
  fav.className = 'fav' + (isFav(s) ? ' on' : '');
  fav.textContent = '♥';
  fav.setAttribute('aria-label', 'Toggle favourite');
  fav.onclick = e => { e.stopPropagation(); toggleFav(s); fav.classList.toggle('on', isFav(s)); };
  li.append(img, meta, fav);
  li.onclick = () => play(s);
  li.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play(s); } };
  return li;
}

const describe = s => [s.state || s.country, s.language, s.codec && `${s.codec}${s.bitrate ? ' ' + s.bitrate + 'k' : ''}`]
  .filter(Boolean).join(' · ');

function toggleFav(s) {
  const f = readFavs();
  const i = f.findIndex(x => x.stationuuid === s.stationuuid);
  i >= 0 ? f.splice(i, 1) : f.push(s);
  writeFavs(f);
  if (tab === 'favs') { stations = f; render(); }
}

function play(s) {
  current = s;
  attempt = 0;
  $('player').hidden = false;
  $('pName').textContent = s.name;
  $('pInfo').textContent = 'ಸಂಪರ್ಕಿಸುತ್ತಿದೆ… connecting';
  $('pLogo').src = s.favicon?.startsWith('https://') ? s.favicon : 'img/sanchaya-logo.png';
  markCard(s, 'playing');
  // Radio Browser asks clients to report plays; it ranks stations by this count.
  if (s.stationuuid) api(`/url/${s.stationuuid}`).catch(() => {});
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: s.name, artist: 'ರೇಡಿಯೋ ಸಂಚಯ' });
  tryUrl();
}

const urlsOf = s => s.urls || [s.url_resolved]; // favourites saved before fallbacks existed have no `urls`

function tryUrl() {
  const n = attempt, url = urlsOf(current)[n];
  hls?.destroy(); hls = null;
  clearTimeout(stallTimer);
  if (isHls(url, n === 0 && current.hls) && !audio.canPlayType('application/vnd.apple.mpegurl') && window.Hls?.isSupported()) {
    hls = new Hls();
    hls.on(Hls.Events.ERROR, (_, d) => d.fatal && fail(n));
    hls.loadSource(url);
    hls.attachMedia(audio);
  } else {
    audio.src = url;
  }
  audio.play().catch(e => { if (e.name === 'NotSupportedError') fail(n); });
  stallTimer = setTimeout(() => fail(n), 12000); // some dead streams just hang instead of erroring
}

function fail(n) {
  if (n !== attempt) return; // a stale error from a source we already moved past
  clearTimeout(stallTimer);
  const urls = urlsOf(current);
  if (++attempt < urls.length) {
    $('pInfo').textContent = `ಲಭ್ಯವಿಲ್ಲ, ಮುಂದಿನ ಮೂಲ… unavailable, trying source ${attempt + 1} of ${urls.length}`;
    return tryUrl();
  }
  hls?.destroy(); hls = null;
  audio.removeAttribute('src');
  $('pToggle').textContent = '▶';
  $('pInfo').textContent = 'ಈ ನಿಲ್ದಾಣ ಈಗ ಲಭ್ಯವಿಲ್ಲ · This station is unavailable right now. Try another.';
  markCard(current, 'dead');
}

function markCard(s, cls) {
  document.querySelectorAll('.st').forEach(el => {
    const me = el.getAttribute('aria-label') === `Play ${s.name}`;
    if (cls === 'playing') el.classList.toggle('playing', me);
    else if (me) el.classList.add(cls);
  });
}

audio.onplaying = () => {
  clearTimeout(stallTimer);
  $('pToggle').textContent = '❚❚';
  $('pInfo').textContent = describe(current);
  markCard(current, 'playing');
};
audio.onpause = () => { $('pToggle').textContent = '▶'; };
audio.onerror = () => { if (!hls && audio.getAttribute('src')) fail(attempt); };
$('pToggle').onclick = () => {
  if (!audio.paused) { clearTimeout(stallTimer); return audio.pause(); }
  if (!current) return;
  if (!audio.getAttribute('src') && !hls) attempt = 0; // station had failed: start over
  if (hls) audio.play().catch(() => {});
  else tryUrl(); // reload to rejoin the live edge after a pause
};
$('pVol').oninput = e => { audio.volume = e.target.value; };

document.querySelectorAll('nav.tabs button').forEach(btn => btn.onclick = () => {
  document.querySelectorAll('nav.tabs button').forEach(b => b.classList.toggle('active', b === btn));
  tab = btn.dataset.tab;
  load();
});
$('filter').oninput = render;
$('country').onchange = load;

api('/countries?order=stationcount&reverse=true&hidebroken=true').then(cs => {
  const opts = [new Option('🌐 ಜನಪ್ರಿಯ · Top worldwide', '')];
  cs.filter(c => c.iso_3166_1 && c.stationcount > 5)
    .sort((a, b) => a.name.localeCompare(b.name))
    .forEach(c => opts.push(new Option(`${c.name} (${c.stationcount})`, c.iso_3166_1)));
  $('country').replaceChildren(...opts);
}).catch(() => {});

load();
