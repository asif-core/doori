# DOORI

How far is Pune from Rajkot as the crow flies? In DOORI, two to four players share one device and take turns estimating the distance between Indian cities.

![DOORI home screen with the city constellation and Start game button](docs/images/home.png)

[Gameplay](docs/images/gameplay.png) · [Map reveal](docs/images/reveal.png) · [Final standings](docs/images/final.png) · [Mobile view](docs/images/mobile.png)

## How to play

1. Enter distinct names and pass the device to the first player.
2. Each player has 20 seconds to guess the same distance in whole kilometres. Type a number or use the slider. At zero, the game submits a valid entry. A blank or invalid answer scores zero and receives the maximum tie-break penalty.
3. After everyone answers, the map zooms to the cities. Check the distance, individual errors and standings.
4. Play five rounds. The highest total wins. Lower cumulative percentage error breaks a tie. Players still tied share their rank.

Each match draws five distinct pairs from 100 cities. You can replay with the same group, review completed matches, delete history and choose a system, light or dark theme. The game runs locally in your browser. There are no accounts or online opponents.

## How it works

DOORI uses vanilla JavaScript, HTML, CSS and SVG. Vite serves and bundles the game.

- **Rules** in `src/core/` use a partial Fisher–Yates shuffle and a Haversine calculation. The game rounds each distance once so scoring and the reveal agree. Exact guesses earn 100 points. Other guesses earn 100 minus the percentage error, rounded and limited to 0–99.
- **Data** in `src/data/` is validated at startup. If the outline fails, the game can still reveal the distance in text.
- **Flow** in `src/app/` uses a single controller and a fixed deadline. A slow timer callback cannot extend a turn. The clock and randomness can be replaced in tests.
- **Screens** in `src/ui/` render controller state and send commands. A prompt can open without clearing a typed guess.
- **Storage** in `src/storage/` keeps the theme and finished matches in localStorage. Anyone using the same browser profile can see those names and scores. A reload loses an unfinished game. Blocked or full storage leaves the results visible.

## Run locally

Use Node.js 24 LTS (24.15.0 or newer in the 24.x line) and npm. With nvm, run `nvm install` and `nvm use` in the repository root.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Keep the lockfile when reinstalling.

## Verify a change

```sh
npm test          # Node test runner, including jsdom integration tests
npm run build     # production files in dist/
npm run preview   # serve the build locally
npm run check     # tests followed by a production build
```

[Chromium checks](tools/browser-checks/README.md) exercise the interface, including storage failures, keyboard focus, reduced motion and axe-core. [Release checks](docs/release-checklist.md) cover the remaining publication decisions and hosting steps.

## Sources and credits

- [GeoNames](https://www.geonames.org/) provides the city data under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The selection, names and record structure were adapted for DOORI. GeoNames does not endorse the game.
- [Natural Earth](https://www.naturalearthdata.com/about/) provides public-domain map data. The simplified India outline still needs [reference-map review](docs/map-provenance.md).
- [Eczar](public/licenses/Eczar-OFL.txt) and [Manrope](public/licenses/Manrope-OFL.txt) are self-hosted under the SIL Open Font License 1.1.
- The owner supplied the AI-generated Taj Mahal artwork. Its generation tool and redistribution terms remain unconfirmed. Icons, the favicon and decorative patterns use inline SVG. No external icon library is bundled.

No source-code licence has been selected. The asset terms above apply separately. See the [authorship record](docs/authorship.md).
