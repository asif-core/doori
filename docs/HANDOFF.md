# DOORI implementation notes

## Match rules

- 5 rounds, 2 to 4 players, a fixed seat order: player 1 starts every round.
- The canonical distance is the haversine distance (R = 6371.0088 km) rounded **once, to the nearest whole kilometre**, at match creation. No distance is shown with decimals.
- Guesses are **whole numbers only** (`^\d+$` after trimming). Percentages keep two decimals.
- Points: exact guess = 100, otherwise `max(0, min(99, round(100 - E + 1e-9)))`, where `E = |G - D| * 100 / D`.
- Tie-break: per round `min(E, 10000)` rounded to two decimals with the epsilon, stored as integer hundredths; five rounds summed; lower wins; equal players share a rank (1, 1, 3).
- Every guess is timed at 20 seconds, for every player. At zero, a valid typed number is submitted, otherwise the round is "no answer": 0 points and the worst tie-break error (1,000,000 hundredths).
- Engine phases: `handover` -> `guessing` -> `reveal` -> `roundResult` -> next round or `complete`. Actions: `CONFIRM_HANDOVER`, `SUBMIT_GUESS` (with optional `timedOut`), `SHOW_ROUND_RESULT`, `ADVANCE_ROUND`.
- The engine is pure and returns deep-frozen states. Randomness is used only by `createMatch`; IDs and time only by `buildMatchRecord`.
- No URL router; the current screen is state. Only completed matches are saved; deleting one match is supported. An unfinished match is lost on reload.
- Theme: System / Light / Dark, remembered as a plain string under the key `doori-color-theme`.
- The reveal screen shows an India map (Natural Earth, India point of view) zoomed to the pair; guesses are listed, not drawn on the map. If the outline fails, show the distance as text.

## Controller and rendering

`src/main.js` injects browser services and validated data. The controller publishes immutable snapshots. Match screens follow the engine phase. The renderer remounts a screen when its key (screen, round and seat) changes and otherwise calls `update(view)`.

The gameplay screen retains the last input received before the deadline. A visibility change or late submission checks for expiration. The leave dialog keeps the timer running. Expiration records the answer and closes the prompt.

The transition into `complete` computes statistics and attempts one save. A replay creates a fresh match with the same names. History uses a versioned envelope under `doori-match-history`. Saving preserves unreadable entries and refuses to replace an unreadable envelope. Only explicit reset clears it.
