import test from "node:test";
import assert from "node:assert/strict";

import { THEME_KEY, createPreferences } from "../src/storage/preferences.js";
import { createMemoryStorage } from "./helpers.js";

test("the theme defaults to system", () => {
    assert.equal(createPreferences({ storage: createMemoryStorage() }).getTheme(), "system");
});

test("light and dark are stored as a plain string under the agreed key", () => {
    const storage = createMemoryStorage();
    const preferences = createPreferences({ storage });

    assert.deepEqual(preferences.setTheme("dark"), { ok: true });
    assert.equal(storage.data.get(THEME_KEY), "dark");
    assert.equal(preferences.getTheme(), "dark");

    preferences.setTheme("light");
    assert.equal(storage.data.get(THEME_KEY), "light");
});

test("choosing system removes the stored value", () => {
    const storage = createMemoryStorage({ [THEME_KEY]: "dark" });
    const preferences = createPreferences({ storage });

    assert.equal(preferences.setTheme("system").ok, true);
    assert.equal(storage.data.has(THEME_KEY), false);
    assert.equal(preferences.getTheme(), "system");
});

test("an unknown stored value reads as system and an unknown theme is refused", () => {
    const storage = createMemoryStorage({ [THEME_KEY]: "purple" });
    const preferences = createPreferences({ storage });

    assert.equal(preferences.getTheme(), "system");
    assert.equal(preferences.setTheme("purple").error.code, "INVALID_THEME");
    assert.equal(storage.data.get(THEME_KEY), "purple");
});

test("unavailable storage never throws: reads give system, writes report the problem", () => {
    for (const storage of [null, undefined, createMemoryStorage({}, { getItem: true, setItem: true, removeItem: true })]) {
        const preferences = createPreferences({ storage });

        assert.equal(preferences.getTheme(), "system");
        assert.equal(preferences.setTheme("dark").error.code, "STORAGE_UNAVAILABLE");
        assert.equal(preferences.setTheme("system").error.code, "STORAGE_UNAVAILABLE");
    }
});
