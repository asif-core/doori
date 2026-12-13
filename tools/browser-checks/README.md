# Browser checks (optional)

Scripts that drive the real game in Chromium. The unit and integration tests (`npm test`) do not need any of this; use these before a release.

## Set up once

```bash
pip install playwright && playwright install chromium
npm i --no-save axe-core          # only for axe_scan.py
```

## Run

Start the game in one terminal (`npm run dev`), then from the project folder:

```bash
python3 tools/browser-checks/screenshots.py 1280 800 light   # full match, a screenshot of every screen
python3 tools/browser-checks/screenshots.py 1280 800 dark
python3 tools/browser-checks/screenshots.py 390 844 light
python3 tools/browser-checks/screenshots.py 390 844 dark
python3 tools/browser-checks/screenshots.py 320 640 light    # the 320 px overflow check
python3 tools/browser-checks/states_timeout_leave.py         # 20-second timeout (fake clock), invalid guess, leave prompt
python3 tools/browser-checks/states_failures.py              # startup error, fatal error, no map, full or blocked storage, history states
python3 tools/browser-checks/axe_scan.py                     # axe-core on every screen, both themes, both sizes
python3 tools/browser-checks/checks_motion_theme_focus.py    # reduced motion, theme persistence, keyboard focus
python3 tools/browser-checks/checks_dialog.py                # the leave prompt is modal
```

Settings (environment variables): `BASE_URL` (default `http://localhost:5173/`), `OUT_DIR` (default `./screenshots`), `AXE_PATH` (default `./node_modules/axe-core/axe.min.js`).

`states_failures.py` replaces some source modules in the browser to cause the failures, so it needs the dev server (`npm run dev`), not `npm run preview`.

`screenshots.py` prints `OVERFLOW ...` if any screen is wider than the window. `axe_scan.py` prints `TOTAL violations: 0` when clean.
