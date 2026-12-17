# DOORI Architecture

## Directory structure

- `src/core/` — Pure game logic with zero DOM, storage, timer, or `Math.random` dependencies (enforced by `tests/corePurity.test.js`):
  - `distance.js`: Haversine great-circle distance (`R = 6371.0088 km`) and whole-kilometre rounding (`roundToWholeKm`).
  - `pairs.js`: Unordered pair-pool builder (excluding pairs `< 10 km`) and uniform 5-pair draw via partial Fisher–Yates shuffle.
  - `scoring.js`: Percentage error, round scoring, tie-break hundredths, cumulative standings, and rank assignment.
  - `matchEngine.js`: Pure `(state, action) -> { ok, state } | { ok: false, error }` reducer returning deep-frozen states (`freeze.js`).
  - `matchStatistics.js`: Match-end statistics and history summary projections.
  - `validateCities.js`, `validatePlayers.js`, `validateGuess.js`, `validateRecord.js`: Input and schema validators.
- `src/app/` — Orchestration and timing:
  - `startup.js`: Validates bundled city and outline datasets before mounting Home (bad city data is fatal; bad map outline degrades gracefully to text-only reveal).
  - `turnTimer.js`: Monotonic 20-second deadline timer (`TURN_DURATION_MS = 20_000`) built on injected `now`, `setTimer`, and `clearTimer`.
  - `gameController.js`: Single source of truth holding view state, match progression, leave confirmation, single-save completion logic, and theme selection.
- `src/data/` — Bundled `cities.json` (100 cities), `indiaOutline.json` (35 rings), and loaders (`cityRepository.js`, `mapRepository.js`).
- `src/storage/` — Defensive `localStorage` wrappers (`matchHistory.js`, `preferences.js`) that never throw on unavailable or full storage.
- `src/ui/` — Screen modules (`src/ui/screens/`), components (`src/ui/components/`), shell renderer (`app.js`), DOM helpers (`dom.js`), formatters (`formatters.js`), theme painting (`theme.js`), and motion/tilt (`motion.js`, `tilt.js`, `surveyLine.js`).

## Match rules and state machine

1. **Setup**: 2 to 4 distinct player names (normalised with NFC Unicode, trimmed, max 20 code points). Player 1 starts every round in fixed seat order.
2. **Questions**: Each match draws 5 distinct unordered pairs from the 4,950-pair pool. Canonical distance is rounded **once to the nearest whole kilometre** at match creation.
3. **Phases & actions**:
   - `handover` --(`CONFIRM_HANDOVER`)--> `guessing`
   - `guessing` --(`SUBMIT_GUESS` with optional `timedOut`)--> next player's `handover` or `reveal`
   - `reveal` --(`SHOW_ROUND_RESULT`)--> `roundResult`
   - `roundResult` --(`ADVANCE_ROUND`)--> next round's `handover` or `complete`
4. **Guesses & timeouts**: Valid guesses are non-negative whole integers (`^\d+$` after trimming). When the 20-second deadline expires, a valid typed integer is recorded; otherwise the turn is recorded as `"No answer"` (`valueKm: null`, `0` points, `1,000,000` hundredths tie-break penalty).
5. **Scoring & ranking**:
   - Exact match (`G === D`): `100` points.
   - Otherwise: `max(0, min(99, round(100 - E + 1e-9)))`, where `E = |G - D| * 100 / D`.
   - Tie-break: per-round `min(E, 10000)` rounded to two decimals (`tieBreakHundredths`), summed across 5 rounds. Lower cumulative error wins; exact ties share rank (`1, 1, 3`).

## Controller, rendering, and persistence

- `src/main.js` wires browser services (`localStorage`, `performance.now`, `crypto.getRandomValues`, `setTimeout`, `visibilitychange`) into `createGameController`.
- `src/ui/app.js` uses `screenKey(view)` (`${screen}:${roundIndex}:${turnIndex}` during a match) to decide when to remount a screen versus call `update(view)` in place, preserving typed input across validation errors and modal leave prompts.
- Leaving an unfinished match opens a modal `<dialog>` while the turn timer continues running; if the timer expires first, the answer is recorded and the dialog closes automatically.
- Completed matches are stamped once via `buildMatchRecord` and saved under `doori-match-history` (`{ version: 1, matches: [...] }`). History writes preserve unreadable legacy/corrupt entries inside valid envelopes and refuse to overwrite a corrupt or newer-version envelope unless the user explicitly chooses to reset history.
- Theme preference (`system`, `light`, `dark`) is stored under `doori-color-theme`; an inline script in `index.html` applies saved `light` or `dark` values before first paint.

## Dataset and map notes

- `src/data/cities.json` ships 100 populated-place records across 36 states and union territories, curated from GeoNames (`IN.txt`). Its metadata preserves an upstream source-check summary (`112` candidate rows checked in `chosen_cities_confirmed.csv` prior to final 100-city selection; the raw upstream CSV and GeoNames dump are not bundled in this repository).
- `src/data/indiaOutline.json` contains 35 closed rings (mainland, coastal islands, Lakshadweep, and Andaman & Nicobar) derived from Natural Earth's India point-of-view country layer (`ne_10m_admin_0_countries_ind`, simplified to `0.01°`).
