# ರೇಡಿಯೋ ಸಂಚಯ · Radio Sanchaya

[![Radio Sanchaya](img/og.png)](https://radio.sanchaya.net)

A simple, static radio player for Kannada and Karnataka stations first, then India and the world. Live at https://radio.sanchaya.net (GitHub Pages; no backend).

- **ಕನ್ನಡ** – Kannada-language stations · **ಕರ್ನಾಟಕ** – Karnataka stations in other languages
- **ನಕ್ಷೆ** – tap a district to hear its Akashvani station (or the nearest one)
- **ಭಾರತ** – all Indian stations · **ಜಗತ್ತು** – pick any country · **ಮೆಚ್ಚಿನವು** – favourites saved in your browser
- "On now" for Akashvani stations from Prasar Bharati's public cuesheets, a sleep timer, lock-screen controls, and installable as an app

Station data loads live from the open [Radio Browser](https://www.radio-browser.info) directory. Only HTTPS streams are listed, because browsers block plain-HTTP audio on an HTTPS page. HLS streams play through hls.js.

`curated.json` holds hand-checked Kannada streams (with `district` and Prasar Bharati `cuesheet` ids). A GitHub Action (`.github/workflows/check-streams.yml`) tests them daily and lists any that are down in `dead.json`, which the page hides until they recover.

**Add a station:** open an issue with the [Add a station](https://github.com/sanchaya/radiosanchaya/issues/new?template=add-station.yml) form. The `add-station` Action checks the details, test-plays the stream, adds it to `curated.json` if it plays, then comments and closes the issue.

Missing a station? Add it at [radio-browser.info](https://www.radio-browser.info/add) with language *Kannada* and state *Karnataka*, and it appears here automatically.

Run locally: `python3 -m http.server` and open http://localhost:8000. Test: `node test/stations.test.mjs && node test/check-streams.test.mjs`.

© [ಸಂಚಯ](https://sanchaya.org) ಮತ್ತು [ಸಂಚಿ ಫೌಂಡೇಶನ್](https://sanchifoundation.org)
