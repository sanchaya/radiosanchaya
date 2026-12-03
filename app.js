import { api, clean, matches, isHls, isKannada, inKarnataka, nearestWithStation, parseCuesheet, nowNext } from './stations.js?v=20261203a'; // bump ?v= here and in index.html on each release so Cloudflare/Pages caches serve the new files

const $ = id => document.getElementById(id);
const audio = $('audio');
$('pLogo').onerror = () => { $('pLogo').src = 'img/sanchaya-logo.png'; };
const Q = 'hidebroken=true&order=clickcount&reverse=true';

const getJSON = url => fetch(url).then(r => (r.ok ? r.json() : Promise.reject(new Error(url))));

// Hand-checked https streams, minus any the daily check (dead.json) found down. Listed first so their URLs win when names match.
const curated = () => Promise.all([getJSON('curated.json'), getJSON('dead.json').catch(() => [])])
  .then(([cs, dead]) => cs.filter(c => !dead.includes(c.url))
    .map(c => ({ ...c, stationuuid: 'cur:' + c.name, lastcheckok: 1, clickcount: 1e6 })))
  .catch(() => []);

let local; // one shared fetch feeds the Kannada, Karnataka and map tabs
const kaStations = () => (local ||= Promise.all([
  curated(),
  api(`/stations/search?language=kannada&limit=300&${Q}`),
  api(`/stations/search?state=Karnataka&countrycode=IN&limit=300&${Q}`),
  api(`/stations/search?name=kannada&limit=100&${Q}`),
]).then(clean).catch(e => { local = null; throw e; }));

const sources = {
  kannada: async () => (await kaStations()).filter(isKannada),
  karnataka: async () => (await kaStations()).filter(s => !isKannada(s) && inKarnataka(s)),
  map: async () => (await kaStations()).filter(s => s.district),
  india: async () => clean(await api(`/stations/search?countrycode=IN&limit=600&${Q}`)),
  world: async () => {
    const cc = $('country').value;
    return clean(await api(cc ? `/stations/search?countrycode=${cc}&limit=400&${Q}` : `/stations/topclick/300?hidebroken=true`));
  },
};

let tab = 'kannada', stations = [], current = null, hls = null, attempt = 0, stallTimer, sleepTimer;
let districts = null, mapPick = null, mapNote = '';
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
  $('map').hidden = tab !== 'map';
  $('map').parentElement.classList.toggle('map-mode', tab === 'map');
  page = 0;
  $('status').textContent = 'ಲೋಡ್ ಆಗುತ್ತಿದೆ… loading stations';
  $('list').innerHTML = '';
  $('pager').hidden = true; // don't show the previous tab's page count while this one loads
  try {
    stations = tab === 'favs' ? readFavs() : (cache[key] ||= await sources[tab]());
    if (tab === 'map') await showMap();
    render();
  } catch (e) {
    delete cache[key];
    $('status').textContent = 'Could not reach the station directory. Check your connection and try again.';
  }
}

let shownList = [];

function render() {
  const q = $('filter').value.trim();
  const shown = stations.filter(s => matches(s, q) && (tab !== 'map' || !mapPick || s.district === mapPick));
  $('status').textContent = tab === 'favs' && !stations.length
    ? 'No favourites yet. Tap ♥ on any station to save it here.'
    : tab === 'map' && !mapPick ? 'ಜಿಲ್ಲೆಯನ್ನು ಒತ್ತಿ · tap a district to hear its Akashvani station'
    : `${shown.length} ನಿಲ್ದಾಣಗಳು · ${shown.length} stations${tab === 'map' ? mapNote : ''}`;
  shownList = shown;
  // Render only the page that fits on screen: no page scrolling, and far fewer DOM nodes for big lists.
  const size = pageSize(), pages = Math.max(1, Math.ceil(shown.length / size));
  page = Math.min(page, pages - 1);
  $('list').replaceChildren(...shown.slice(page * size, (page + 1) * size).map(item));
  $('pager').hidden = pages < 2;
  $('pageInfo').textContent = `ಪುಟ ${page + 1}/${pages} · page ${page + 1} of ${pages}`;
  $('prev').disabled = page === 0;
  $('next').disabled = page >= pages - 1;
}

let page = 0;
// Cards per page from the grid's real size: columns the grid made x rows of fixed height that fit.
function pageSize() {
  const ul = $('list'), cs = getComputedStyle(ul);
  if (cs.overflow === 'visible') return 20; // short-screen fallback (landscape phone, big zoom): page scrolls, 20 per page
  const gap = parseFloat(cs.rowGap) || 0, row = parseFloat(cs.gridAutoRows) || 66;
  const cols = cs.gridTemplateColumns.split(' ').filter(Boolean).length || 1;
  return cols * Math.max(1, Math.floor((ul.clientHeight + gap) / (row + gap)));
}

function goPage(d) {
  const inList = $('list').contains(document.activeElement);
  page = Math.max(0, page + d);
  render();
  if (inList) $('list').firstElementChild?.focus();
}
$('prev').onclick = () => goPage(-1);
$('next').onclick = () => goPage(1);
document.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName);
  if (e.key === 'PageDown' || (!typing && e.key === 'ArrowRight')) { e.preventDefault(); goPage(1); }
  else if (e.key === 'PageUp' || (!typing && e.key === 'ArrowLeft')) { e.preventDefault(); goPage(-1); }
});
let lastSize = 0;
new ResizeObserver(() => {
  const size = pageSize();
  if (size === lastSize) return;
  page = lastSize && Number.isFinite(lastSize) && Number.isFinite(size) ? Math.floor(page * lastSize / size) : 0; // keep the first visible card in view
  lastSize = size;
  render();
}).observe($('list'));

function item(s) {
  const li = document.createElement('li');
  li.className = 'st' + (current?.name === s.name ? ' playing' : '');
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
  if (s.stationuuid && !s.stationuuid.startsWith('cur:')) api(`/url/${s.stationuuid}`).catch(() => {});
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: s.name, artist: 'ರೇಡಿಯೋ ಸಂಚಯ',
      artwork: [{ src: s.favicon?.startsWith('https://') ? s.favicon : 'img/android-chrome-512x512.png', sizes: '512x512' }],
    });
  }
  showSchedule();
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
function toggle() {
  if (!audio.paused) { clearTimeout(stallTimer); return audio.pause(); }
  if (!current) return;
  if (!audio.getAttribute('src') && !hls) attempt = 0; // station had failed: start over
  if (hls) audio.play().catch(() => {});
  else tryUrl(); // reload to rejoin the live edge after a pause
}
$('pToggle').onclick = toggle;
// Lock-screen / headset controls.
function step(dir) {
  if (!current || !shownList.length) return;
  const i = shownList.findIndex(x => x.name === current.name);
  play(shownList[(i + dir + shownList.length) % shownList.length]);
}
if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  ms.setActionHandler('play', () => audio.paused && toggle());
  ms.setActionHandler('pause', () => audio.pause());
  ms.setActionHandler('stop', () => audio.pause());
  ms.setActionHandler('nexttrack', () => step(1));
  ms.setActionHandler('previoustrack', () => step(-1));
}

function stopAll() {
  clearTimeout(stallTimer);
  audio.pause();
  hls?.destroy(); hls = null;
  audio.removeAttribute('src');
}
$('pSleep').onchange = e => {
  clearTimeout(sleepTimer);
  const min = +e.target.value;
  if (min) sleepTimer = setTimeout(() => { stopAll(); $('pSleep').value = ''; $('pInfo').textContent = 'ಶುಭ ರಾತ್ರಿ · sleep timer stopped playback'; }, min * 60000);
};

async function showMap() {
  if (districts) return;
  districts = await getJSON('districts.json');
  const has = new Set(stations.map(s => s.district));
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${districts.w} ${districts.h}`);
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', 'Karnataka districts');
  for (const d of districts.districts) {
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d.d);
    path.setAttribute('class', has.has(d.en) ? 'has' : '');
    path.setAttribute('tabindex', '0');
    path.setAttribute('role', 'button');
    path.setAttribute('aria-label', `${d.kn} · ${d.en}`);
    path.dataset.en = d.en;
    const title = document.createElementNS(NS, 'title');
    title.textContent = `${d.kn} · ${d.en}`;
    path.append(title);
    const pick = () => pickDistrict(d, has);
    path.onclick = pick;
    path.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } };
    svg.append(path);
  }
  $('map').replaceChildren(svg);
}

function pickDistrict(d, has) {
  mapPick = nearestWithStation(districts.districts, d.en, has);
  page = 0;
  const target = districts.districts.find(x => x.en === mapPick);
  mapNote = ` · ${d.kn}` + (mapPick !== d.en ? ` → ಹತ್ತಿರದ ನಿಲ್ದಾಣ ${target.kn} · nearest station: ${target.en}` : '');
  $('map').querySelectorAll('path').forEach(p => p.classList.toggle('sel', p.dataset.en === d.en));
  render();
  if (shownList[0]) play(shownList[0]);
}

// "On now" for Akashvani stations, from Prasar Bharati's public cuesheets (today only, CORS-open).
const sheets = {};
let scheduleTimer;
async function showSchedule() {
  clearInterval(scheduleTimer);
  $('pNow').textContent = '';
  const s = current, id = s.cuesheet;
  if (!id) return;
  try {
    sheets[id] ||= fetch(`https://cuesheets.prasarbharati.org/viewsheet/${id}`).then(r => r.text()).then(html =>
      parseCuesheet([...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('tr')]
        .map(tr => [...tr.cells].map(td => td.innerText ?? td.textContent))));
    const progs = await sheets[id];
    const tick = () => {
      if (current !== s) return clearInterval(scheduleTimer);
      const ist = Math.floor(Date.now() / 60000 + 330) % 1440;
      const nn = nowNext(progs, ist) || nowNext(progs, ist + 1440);
      $('pNow').textContent = nn ? `ಈಗ · now: ${nn.now.title}${nn.next ? `  ·  ಮುಂದೆ · next: ${nn.next.title}` : ''}` : '';
    };
    tick();
    scheduleTimer = setInterval(tick, 60000);
  } catch { delete sheets[id]; /* no schedule today: just leave the line empty */ }
}

$('pVol').oninput = e => { audio.volume = e.target.value; };

document.querySelectorAll('nav.tabs button').forEach(btn => btn.onclick = () => {
  document.querySelectorAll('nav.tabs button').forEach(b => { b.classList.toggle('active', b === btn); b.setAttribute('aria-selected', b === btn); });
  tab = btn.dataset.tab;
  load();
});
$('filter').oninput = () => { page = 0; render(); };
$('country').onchange = load;

api('/countries?order=stationcount&reverse=true&hidebroken=true').then(cs => {
  const opts = [new Option('🌐 ಜನಪ್ರಿಯ · Top worldwide', '')];
  cs.filter(c => c.iso_3166_1 && c.stationcount > 5)
    .sort((a, b) => a.name.localeCompare(b.name))
    .forEach(c => opts.push(new Option(`${c.name} (${c.stationcount})`, c.iso_3166_1)));
  $('country').replaceChildren(...opts);
}).catch(() => {});

load();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
