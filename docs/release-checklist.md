# DOORI release checklist

## Ownership, legal, and map provenance

- [ ] Compare the simplified India outline in `src/data/indiaOutline.json` against the official [Survey of India political map](https://surveyofindia.gov.in/pages/political-map-of-india) and record the result in [map provenance](map-provenance.md).
- [x] Identify the generator for `src/assets/taj.png` — embedded C2PA Content Credentials record **ChatGPT (`gpt-image`, OpenAI Media Service API, 2026-12-12)** — and preserve those credentials in source and build output.
- [ ] Confirm the applicable OpenAI terms for redistributing `src/assets/taj.png` in source, screenshots, and the hosted app.
- [ ] Choose and add a `LICENSE` file for DOORI's source code (keeping third-party licences in `public/licenses/`, GeoNames CC BY 4.0, and Natural Earth public domain notices separate).

## Build and automated checks

- [x] Run `npm ci` and `npm run check` (`npm test` — 246/246 passing — and `npm run build`).
- [ ] Run the optional Python/Playwright scripts in [browser checks](../tools/browser-checks/README.md) (`playwright` and `axe-core` are not installed in this environment).
- [ ] Review the hosted GitHub Actions CI run after pushing the latest commits.

## Interactive and cross-environment verification

- [x] Run `npm run preview` (`http://localhost:4173/`) and verify the artwork, Eczar & Manrope OFL licences in Credits, GeoNames & Natural Earth attributions, and map rendering in Light and Dark themes.
- [x] Verify complete 2-, 3-, and 4-player matches, setup/guess validation, timer expiration (typed guess and blank/invalid no-answer), replay, match history persistence/deletion, keyboard navigation, and modal dialogs in Chromium (desktop `1280×800` and mobile `390×844`).
- [x] Verify storage-failure handling (`QuotaExceededError`, blocked `localStorage`, corrupt/unsupported history envelopes) in the `node --test` + `jsdom` integration suite.
- [ ] Complete a live two-player match on a physical phone using the native on-screen keyboard, including switching away from the tab for more than 20 seconds mid-turn.
- [ ] Review git commit author metadata (`git log`) and repository visibility settings before switching the GitHub repository from private to public.

## Deployment (Netlify)

DOORI v1 is deployed at **[https://playdoori.netlify.app](https://playdoori.netlify.app)**.

- **Build settings**: branch `main`, repository root, Node 24 (`.nvmrc`), build command `npm run build`, publish directory `dist` (no SPA redirect rules needed).
- [ ] After pushing these changes to `main`, trigger/confirm the Netlify build and verify a quick match on `https://playdoori.netlify.app`.
