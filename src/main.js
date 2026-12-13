// Wiring only: load the data, build the controller with the real browser services, show the app.
// All behaviour lives in src/app (rules and flow) and src/ui (screens).

import cityDataset from "./data/cities.json";
import outlineData from "./data/indiaOutline.json";
import "./style.css";
import "./screens.css";
import { createGameController } from "./app/gameController.js";
import { runStartup } from "./app/startup.js";
import { createMatchHistory } from "./storage/matchHistory.js";
import { createPreferences } from "./storage/preferences.js";
import { mountApp } from "./ui/app.js";
import { applyTheme, watchSystemTheme } from "./ui/theme.js";
import { mountBackdropParallax, mountCardTilt } from "./ui/tilt.js";

const root = document.querySelector("#app");

if (!root) throw new Error("Application root element not found.");

// Some browsers throw just for touching localStorage (blocked cookies); then history is "unavailable".
function browserStorage() {
    try {
        return window.localStorage;
    } catch {
        return null;
    }
}

const random = () => {
    if (globalThis.crypto?.getRandomValues) return globalThis.crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;

    return Math.random();
};

const createId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const startup = runStartup({ cityDataset, outlineData });
const storage = browserStorage();
const preferences = createPreferences({ storage });

const controller = createGameController({
    cities: startup.ok ? startup.cities : [],
    pairPool: startup.ok ? startup.pairPool : [],
    outline: startup.ok ? startup.outline : null,
    problems: startup.ok ? startup.problems : [],
    startupErrors: startup.ok ? [] : startup.errors,
    history: createMatchHistory({ storage }),
    preferences,
    random,
    clock: () => Date.now(),
    createId,
    now: () => performance.now(),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (handle) => clearTimeout(handle)
});

applyTheme(controller.getViewState().theme);
watchSystemTheme(() => controller.getViewState().theme);

// A turn that ran out while the tab was hidden ends the moment the tab is visible again.
document.addEventListener("visibilitychange", () => { if (!document.hidden) controller.onVisible(); });

mountCardTilt(root);
mountBackdropParallax();
mountApp({ root, controller });
