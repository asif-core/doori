// Applies the colour theme to the page. The choice itself is held by the controller and remembered
// by storage/preferences.js; this file only paints it: the data-theme attribute, the browser's
// colour-scheme (so light-dark() in the CSS follows) and the browser-chrome colour.
//
// "system" follows the device, including when the device switches while the page is open.

const CHROME_COLOR = { light: "#F6EADF", dark: "#1A1115" };

const systemQuery = () => window.matchMedia?.("(prefers-color-scheme: dark)");

/** "system" -> "light" or "dark" according to the device; light and dark stay as they are. */
export function resolveTheme(theme) {
    if (theme !== "system") return theme;

    return systemQuery()?.matches ? "dark" : "light";
}

export function applyTheme(theme) {
    const root = document.documentElement;
    const resolved = resolveTheme(theme);

    root.dataset.theme = theme;
    root.style.colorScheme = resolved;

    const meta = document.querySelector("#theme-color");

    if (meta) meta.content = CHROME_COLOR[resolved];
}

/** Keeps the page in step with the device while the theme is "system". Returns the stop function. */
export function watchSystemTheme(getTheme) {
    const query = systemQuery();
    const onChange = () => { if (getTheme() === "system") applyTheme("system"); };

    query?.addEventListener?.("change", onChange);

    return () => query?.removeEventListener?.("change", onChange);
}
