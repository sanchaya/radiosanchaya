# ರೇಡಿಯೋ ಸಂಚಯ · Radio Sanchaya

A simple, static radio player for Kannada and Karnataka stations first, then India and the world. Live at https://radio.sanchaya.net (GitHub Pages; no backend).

- **ಕನ್ನಡ** – stations tagged `language=kannada`, in Karnataka, or named "Kannada"
- **ಭಾರತ** – all Indian stations · **ಜಗತ್ತು** – pick any country · **ಮೆಚ್ಚಿನವು** – favourites saved in your browser

Station data loads live from the open [Radio Browser](https://www.radio-browser.info) directory. Only HTTPS streams are listed, because browsers block plain-HTTP audio on an HTTPS page. HLS streams play through hls.js.

Missing a station? Add it at [radio-browser.info](https://www.radio-browser.info/add) with language *Kannada* and state *Karnataka*, and it appears here automatically.

Run locally: `python3 -m http.server` and open http://localhost:8000. Test: `node test/stations.test.mjs`.

© [ಸಂಚಯ](https://sanchaya.org) ಮತ್ತು [ಸಂಚಿ ಫೌಂಡೇಶನ್](https://sanchifoundation.org)
