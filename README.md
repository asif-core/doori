# DOORI

**DOORI** is a pass-and-play Indian geography game where 2 to 4 players take turns guessing the straight-line distance between two Indian cities.

Live app: **[https://playdoori.netlify.app](https://playdoori.netlify.app)**

![DOORI home screen](docs/images/home.png)

## Features

- **Pass-and-play for 2 to 4 players**: Each match runs 5 rounds with a device-handover screen between turns so guesses stay hidden.
- **20-second turn timer**: Uses a fixed monotonic deadline (`performance.now()`) rather than tick counting, and handles throttled or backgrounded tabs via `visibilitychange`.
- **100 Indian cities across 36 states and union territories**: Covers 4,950 unordered city pairs with raw Haversine distances from 28 km (Panaji–Margao) to 3,086 km (Srinagar–Sri Vijaya Puram).
- **Interactive SVG map reveal**: Zooms from an all-India outline into each round's city pair, animates the route, and reveals the canonical whole-kilometre distance (with a text fallback if map data fails to load).
- **Accuracy scoring & tie-breakers**: Exact guesses earn 100 points; otherwise scores scale from `100 - percentage error` (0–99), with cumulative percentage error breaking ties and identical totals sharing ranks.
- **Local match history & themes**: Completed matches are saved in `localStorage` under a validated, versioned schema, with System, Light, and Dark themes.
- **Accessible by design**: Semantic landmarks, skip link, live-region announcements, modal leave/delete dialogs, keyboard navigation, and `prefers-reduced-motion` support.

## Screenshots

| Gameplay | Distance reveal |
| --- | --- |
| ![Gameplay screen](docs/images/gameplay.png) | ![Distance reveal screen](docs/images/reveal.png) |

| Final results | Mobile (dark theme) |
| --- | --- |
| ![Final results screen](docs/images/final.png) | ![Mobile gameplay screen](docs/images/mobile.png) |

## Tech stack

- **Frontend**: Vanilla JavaScript (ES modules), HTML5, CSS (`light-dark()` colour tokens), and inline SVG
- **Build tool**: Vite 8
- **Testing**: Node.js built-in test runner (`node --test`) and `jsdom` (zero runtime dependencies)
- **Hosting**: Static deployment on Netlify (Node 24 via `.nvmrc`)

## Getting started

Prerequisites: Git, npm, and Node.js 24 LTS (`24.15.0` or newer, matching `.nvmrc`).

```sh
git clone https://github.com/asif-core/doori.git
cd doori
npm ci
npm run dev
```

Open the local URL printed by Vite.

### Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm test` | Run unit and DOM integration tests (`node --test`) |
| `npm run build` | Build the production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run check` | Run `npm test` followed by `npm run build` |

For optional Playwright and `axe-core` browser verification scripts, see [tools/browser-checks/README.md](tools/browser-checks/README.md).

## Architecture

The codebase separates pure game rules from browser side effects and DOM rendering:

- `src/core/` — Pure, deterministic rules: Haversine distance, pair selection, scoring, validation, and an immutable match state machine (`deepFreeze`).
- `src/app/` — Startup validation, monotonic turn timer, and the central `gameController` state store.
- `src/data/` — Bundled city dataset (`cities.json`), India outline (`indiaOutline.json`), and repository validators.
- `src/storage/` — Defensive `localStorage` adapters for match history and theme preferences.
- `src/ui/` — Screen modules, reusable SVG/DOM components, theme application, and motion effects.

See [docs/architecture.md](docs/architecture.md) for the full state machine, scoring formulas, and persistence details.

## Limitations

- **Local pass-and-play only**: There is no backend or online multiplayer.
- **Session state**: Refreshing or closing the tab mid-match resets the active match; only completed matches are persisted.
- **Browser-local history**: Match history and theme preferences live in `localStorage` for the current browser profile and are not persisted when storage is blocked or full.

## Credits & licensing

- **City data**: [GeoNames](https://www.geonames.org/) (adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). GeoNames does not endorse this project.
- **Map outline**: [Natural Earth](https://www.naturalearthdata.com/about/) (`ne_10m_admin_0_countries_ind`, public domain), simplified to 0.01° for the reveal screen; see [docs/map-provenance.md](docs/map-provenance.md).
- **Fonts**: [Eczar](public/licenses/Eczar-OFL.txt) and [Manrope](public/licenses/Manrope-OFL.txt) under SIL OFL 1.1.
- **Background artwork**: AI-generated Taj Mahal illustration created with ChatGPT (OpenAI `gpt-image`).
- **AI assistance**: Developed by [Asif](https://github.com/asif-core) with AI coding assistance; see [docs/authorship.md](docs/authorship.md).

No open-source licence has been selected for the application source code yet; third-party assets retain their respective terms. See [docs/release-checklist.md](docs/release-checklist.md) for remaining public-release items.
