// The one remembered preference: the colour theme (System, Light or Dark).
//
// It is stored as a plain string under "doori-color-theme" so the tiny script in index.html
// can apply it before the first paint. "system" is the default and is stored as no key at all.
// Nothing here throws: if storage is unavailable the choice simply lasts for the session.

export const THEME_KEY = "doori-color-theme";
export const THEMES = Object.freeze(["system", "light", "dark"]);

const isTheme = (value) => THEMES.includes(value);

/** @param {{storage: Storage | null | undefined, key?: string}} options storage is injected */
export function createPreferences({ storage, key = THEME_KEY } = {}) {
    return {
        /** @returns {"system" | "light" | "dark"} an unknown or missing value reads as "system" */
        getTheme() {
            try {
                const saved = storage?.getItem(key);

                return isTheme(saved) ? saved : "system";
            } catch {
                return "system";
            }
        },

        /** @returns {{ok: true} | {ok: false, error: {code: string, message: string}}} */
        setTheme(theme) {
            if (!isTheme(theme)) {
                return { ok: false, error: { code: "INVALID_THEME", message: "The theme must be system, light or dark." } };
            }

            try {
                if (!storage) throw new Error("no storage");

                if (theme === "system") storage.removeItem(key);
                else storage.setItem(key, theme);

                return { ok: true };
            } catch {
                return { ok: false, error: { code: "STORAGE_UNAVAILABLE", message: "The theme choice could not be saved." } };
            }
        }
    };
}
