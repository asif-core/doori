# DOORI

How far is Delhi from Mumbai? Or Pune from Rajkot? Could you guess without looking it up?

DOORI is a small geography game where you and your friends take turns guessing the distance between two Indian cities. The game uses straight-line distances, not road distances.

![DOORI home screen](docs/images/home.png)

## How to play

- Get 2–4 players together on the same device.
- Everyone gets 20 seconds to guess the distance between the same two cities.
- Once everyone has guessed, the map reveals the actual distance and shows how close each player was.
- Play five rounds. The player with the most points wins. If scores are tied, the lower total percentage error wins; players still tied share their rank.

There are 100 cities in the game, so you can play again with different city pairs. Completed matches are saved in your browser, and you can switch between light, dark and system themes.

## Screenshots

![Gameplay](docs/images/gameplay.png)

![Distance reveal](docs/images/reveal.png)

[Final results](docs/images/final.png) · [Mobile view](docs/images/mobile.png)

## Run it locally

You'll need Git, npm and Node.js 24 LTS (24.15.0 or newer in the 24.x series).

```sh
git clone https://github.com/asif-core/doori.git
cd doori
npm ci
npm run dev
```

Open the URL printed in your terminal.

Other commands:

| Command | What it does |
| --- | --- |
| `npm test` | Run the tests |
| `npm run build` | Build for production |
| `npm run preview` | Preview the production build |
| `npm run check` | Run tests and build |

## A bit about the code

The game is built with plain JavaScript, HTML, CSS and SVG, with Vite for development and builds. It doesn't need a backend.

- The Haversine formula calculates the distance between cities using their coordinates.
- A partial Fisher–Yates shuffle selects five distinct city pairs per match.
- The game rules are kept separate from the interface, so things like scoring and match progression can be tested without opening a browser.
- Turns use a fixed deadline rather than a simple countdown, so a delayed timer callback doesn't give a player extra time.
- Match history and theme preferences are stored using localStorage.

The code is split into `src/core` for game rules, `src/app` for game flow and timing, `src/ui` for the interface, `src/data` for city and map data, and `src/storage` for saved data.

Tests live in `tests/`. There are also [browser checks](tools/browser-checks/README.md) for the interface.

## Limitations

This is a local pass-and-play game, not online multiplayer. Refreshing the page during a match resets it. Completed matches are saved only in the current browser profile and are visible to anyone using that profile. History may not be saved if browser storage is unavailable.

## Credits

- City data: [GeoNames](https://www.geonames.org/), adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Map data: [Natural Earth](https://www.naturalearthdata.com/about/), public domain. The simplified India outline is pending [reference-map verification](docs/map-provenance.md).
- Fonts: [Eczar](public/licenses/Eczar-OFL.txt) and [Manrope](public/licenses/Manrope-OFL.txt), both under SIL OFL 1.1.
- Taj Mahal background: AI-generated artwork; generation tool and redistribution terms are pending confirmation.

DOORI was developed with AI assistance. See the [authorship notes](docs/authorship.md) for details.

No source-code licence has been selected yet. Third-party assets retain their respective terms. See the [release checklist](docs/release-checklist.md) for outstanding publication checks.