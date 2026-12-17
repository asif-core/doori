// Integration tests: the real screens, renderer and controller running in jsdom, driven the way a
// player drives them (clicks, typing, Enter), with a fake clock for the 20-second timer and an
// in-memory Storage. No part of the game is mocked except the clock, randomness and storage.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

import { createGameController } from "../src/app/gameController.js";
import { runStartup } from "../src/app/startup.js";
import { HISTORY_KEY, createMatchHistory } from "../src/storage/matchHistory.js";
import { THEME_KEY, createPreferences } from "../src/storage/preferences.js";
import { dataset, createFakeClock, createMemoryStorage, quotaError, seeded } from "./helpers.js";

const outlineData = JSON.parse(readFileSync(new URL("../src/data/indiaOutline.json", import.meta.url), "utf8"));
const started = runStartup({ cityDataset: dataset, outlineData });

// ----------------------------------------------------------------- the browser stand-in

function installDom() {
    const dom = new JSDOM('<!doctype html><html><head><meta id="theme-color" name="theme-color" content="#fff"></head><body><div id="app"></div></body></html>', {
        pretendToBeVisual: true,
        url: "http://localhost/"
    });
    const { window } = dom;

    // Reduced motion keeps the animations (reveal zoom, count-up, dial easing) deterministic.
    window.matchMedia = (query) => ({
        matches: query.includes("reduce"), media: query, addEventListener() {}, removeEventListener() {}
    });
    window.scrollTo = () => {};
    window.Element.prototype.scrollIntoView = () => {};
    window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };

    for (const key of ["window", "document", "requestAnimationFrame", "cancelAnimationFrame"]) {
        Object.defineProperty(globalThis, key, { value: key === "window" ? window : window[key]?.bind?.(window) ?? window[key], configurable: true, writable: true });
    }

    return window;
}

async function boot({ storage = createMemoryStorage(), startup = started, controllerOverrides = {} } = {}) {
    const window = installDom();
    const fake = createFakeClock();
    let nextId = 1;
    const history = createMatchHistory({ storage });
    const controller = createGameController({
        cities: startup.ok ? startup.cities : [],
        pairPool: startup.ok ? startup.pairPool : [],
        outline: startup.ok ? startup.outline : null,
        problems: startup.ok ? startup.problems : [],
        startupErrors: startup.ok ? [] : startup.errors,
        history,
        preferences: createPreferences({ storage }),
        random: seeded(11),
        clock: () => 1_800_000_000_000 + nextId * 60_000,
        createId: () => `match-${nextId++}`,
        now: fake.now,
        setTimer: fake.setTimer,
        clearTimer: fake.clearTimer,
        ...controllerOverrides
    });
    const { mountApp } = await import("../src/ui/app.js");
    const app = mountApp({ root: window.document.querySelector("#app"), controller });
    const $ = (selector) => window.document.querySelector(selector);

    return {
        window, document: window.document, controller, fake, storage, history, app, $,
        $$: (selector) => [...window.document.querySelectorAll(selector)],
        screen: () => $("main")?.className.match(/screen--(\w+)/)?.[1],
        view: () => controller.getViewState(),
        click(target) { (typeof target === "string" ? $(target) : target).click(); },
        type(selector, value) {
            const input = $(selector);

            input.value = value;
            input.dispatchEvent(new window.Event("input", { bubbles: true }));
        },
        submit(selector) {
            $(selector).dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
        },
        text: () => window.document.body.textContent
    };
}

/** Text that means a rendering bug: a null or undefined that leaked into the page. */
const assertNoLeaks = (t, label) => {
    for (const bad of ["null", "undefined", "NaN", "[object", "false"]) {
        assert.ok(!t.$("main").textContent.includes(bad), `${label}: the page shows "${bad}"`);
    }
};

const NAMES = ["Asif", "Mira", "Piyush"];

async function startMatchViaUi(t, names = NAMES) {
    t.click("#start-match");
    assert.equal(t.screen(), "playerSetup");
    t.click(`input[name=player-count][value="${names.length}"]`);
    t.$(`input[name=player-count][value="${names.length}"]`).dispatchEvent(new t.window.Event("change", { bubbles: true }));
    names.forEach((name, i) => { t.$(`#player-name-${i + 1}`).value = name; });
    t.submit("#player-setup-form");
    assert.equal(t.screen(), "handover");
}

function playTurnViaUi(t, text) {
    t.click(".screen--handover .primary-action");
    assert.equal(t.screen(), "gameplay");
    t.type("#guess", text);
    t.submit(".screen--gameplay form");
}

function playMatchViaUi(t, textFor = (seat, round) => String(300 + seat * 400 + round * 150)) {
    for (let round = 0; round < 5; round++) {
        for (let seat = 0; seat < t.view().match.players.length; seat++) playTurnViaUi(t, textFor(seat, round));

        assert.equal(t.screen(), "reveal");
        t.click(".screen--reveal .primary-action");
        assert.equal(t.screen(), "roundResult");
        t.click(".screen--roundResult .primary-action");
    }
}

// ------------------------------------------------------------------------------ tests

test("a whole match played through the DOM, from Home to a saved result", async () => {
    const t = await boot();

    assert.equal(t.screen(), "home");
    assert.match(t.$("h1").textContent, /Know India/);
    assertNoLeaks(t, "home");

    await startMatchViaUi(t);
    assertNoLeaks(t, "handover");
    assert.match(t.$(".hand h1").textContent, /Asif/);
    assert.match(t.text(), /Round 1 of 5/);

    for (let round = 0; round < 5; round++) {
        for (let seat = 0; seat < 3; seat++) {
            assert.equal(t.screen(), "handover");
            assert.match(t.$(".hand h1").textContent, new RegExp(NAMES[seat]));
            playTurnViaUi(t, String(300 + seat * 400 + round * 150));
        }

        assert.equal(t.screen(), "reveal");
        assertNoLeaks(t, "reveal");

        const { question } = t.view().match.rounds[round];

        assert.match(t.$("h1").textContent, new RegExp(`${question.cityA.name} to ${question.cityB.name}`));
        assert.equal(t.$(".reveal-km").textContent, `${question.canonicalKm.toLocaleString("en-IN")} km`);
        assert.equal(t.$$(".guess-list li").length, 3);
        t.click(".screen--reveal .primary-action");

        assert.equal(t.screen(), "roundResult");
        assertNoLeaks(t, "round result");
        assert.equal(t.$$(".result-row").length, 3);
        assert.equal(t.$$(".stand li").length, 3);
        t.click(".screen--roundResult .primary-action");
    }

    assert.equal(t.screen(), "finalResults");
    assertNoLeaks(t, "final results");

    const { result } = t.view().match;
    const winners = result.winnerIds.map((id) => NAMES[id - 1]);

    assert.match(t.$(".final-hero h1").textContent, new RegExp(winners[0]));
    assert.equal(t.$$("tbody tr").length, 6, "five rounds plus the totals row");
    assert.match(t.text(), /Saved to match history\./);
    assert.equal(t.history.load().matches.length, 1);
    assert.equal(t.$$(".stat-card").length, 5);

    t.app.destroy();
});

test("Play again starts a new match with the same names, and both matches end up saved", async () => {
    const t = await boot();

    await startMatchViaUi(t, ["Asif", "Mira"]);
    playMatchViaUi(t);
    assert.equal(t.screen(), "finalResults");

    t.click(".final-actions .primary-action");
    assert.equal(t.screen(), "handover");
    assert.match(t.$(".hand h1").textContent, /Asif/);

    playMatchViaUi(t);
    assert.equal(t.history.load().matches.length, 2);

    t.app.destroy();
});

test("an invalid guess keeps what was typed, explains why, and the turn continues", async () => {
    const t = await boot();

    await startMatchViaUi(t, ["Asif", "Mira"]);
    t.click(".screen--handover .primary-action");

    t.type("#guess", "12.5");
    assert.match(t.$("#hint").textContent, /Whole kilometres only/);
    t.submit(".screen--gameplay form");

    assert.equal(t.screen(), "gameplay");
    assert.equal(t.$("#guess").value, "12.5", "typing is never lost");
    assert.equal(t.$("#guess").getAttribute("aria-invalid"), "true");

    t.type("#guess", "850");
    assert.match(t.$("#hint").textContent, /850 km/);
    assert.equal(t.$("#guess").hasAttribute("aria-invalid"), false);
    assert.equal(t.$(".range").value, "850");

    t.submit(".screen--gameplay form");
    assert.equal(t.screen(), "handover");

    t.app.destroy();
});

test("typing is not lost when the leave prompt opens and closes", async () => {
    const t = await boot();

    await startMatchViaUi(t, ["Asif", "Mira"]);
    t.click(".screen--handover .primary-action");
    t.type("#guess", "1234");

    t.click("[aria-label='Leave match']");
    assert.equal(t.$("dialog").hasAttribute("open"), true);
    assert.equal(t.$("#guess").value, "1234");

    t.click("dialog .dialog-actions button:first-child");
    assert.equal(t.$("dialog").hasAttribute("open"), false);
    assert.equal(t.screen(), "gameplay");
    assert.equal(t.$("#guess").value, "1234");

    t.app.destroy();
});

test("setup rejects duplicate names with a message, a marked field and nothing lost", async () => {
    const t = await boot();

    t.click("#start-match");
    t.$("#player-name-1").value = "Asif";
    t.$("#player-name-2").value = "asif";
    t.submit("#player-setup-form");

    assert.equal(t.screen(), "playerSetup");
    assert.match(t.$("#setup-feedback").textContent, /same name as player 1/);
    assert.equal(t.$("#player-name-2").getAttribute("aria-invalid"), "true");
    assert.equal(t.$("#player-name-1").value, "Asif");
    assert.equal(t.$("#player-name-2").value, "asif");

    t.$("#player-name-2").value = "Mira";
    t.submit("#player-setup-form");
    assert.equal(t.screen(), "handover");

    t.app.destroy();
});

test("player names are shown as text, never as markup", async () => {
    const t = await boot();
    const evil = "<img src=x><b>hi</b>"; // 19 characters, so the name rules accept it

    await startMatchViaUi(t, [evil, "Mira"]);

    assert.equal(t.$$("main img, main b").length, 0, "nothing was parsed as markup");
    assert.ok(t.$(".hand h1").textContent.includes(evil));

    t.app.destroy();
});

test("when the 20 seconds end, what is typed is recorded and the next handover says so", async () => {
    const t = await boot();

    await startMatchViaUi(t, ["Asif", "Mira"]);
    t.click(".screen--handover .primary-action");
    t.type("#guess", "700");
    t.fake.advance(20_000);

    assert.equal(t.screen(), "handover");
    assert.match(t.$(".notice").textContent, /Time ran out for Asif\. The number they had typed was recorded\./);
    assert.equal(t.view().match.rounds[0].guesses[0].valueKm, 700);

    t.click(".screen--handover .primary-action");
    t.type("#guess", "abc");
    t.fake.advance(20_000);

    assert.equal(t.screen(), "reveal");
    assert.match(t.$(".notice").textContent, /counts as no answer/);
    assert.match(t.$(".guess-list").textContent, /No answer/);

    t.click(".screen--reveal .primary-action");
    assert.match(t.$(".result-row:nth-child(3)").textContent, /No answer/);
    assertNoLeaks(t, "round result with a no-answer");

    t.app.destroy();
});

test("leaving mid-match asks first: keep playing stays, leave discards and nothing is saved", async () => {
    const t = await boot();

    await startMatchViaUi(t, ["Asif", "Mira"]);
    t.click("[aria-label='Leave match']");

    assert.equal(t.$("dialog").hasAttribute("open"), true);
    assert.match(t.$("dialog").textContent, /Only finished matches are saved/);

    t.click("dialog .dialog-actions button:first-child");
    assert.equal(t.screen(), "handover");

    t.click(".brand");
    t.click("dialog .danger");
    assert.equal(t.screen(), "home");
    assert.equal(t.$("dialog").hasAttribute("open"), false);
    assert.equal(t.history.load().matches.length, 0);
    assert.equal(t.fake.pendingTimers(), 0);

    t.app.destroy();
});

test("Escape on the leave prompt is the same as Keep playing", async () => {
    const t = await boot();

    await startMatchViaUi(t, ["Asif", "Mira"]);
    t.click("[aria-label='Leave match']");
    t.$("dialog").dispatchEvent(new t.window.Event("cancel", { cancelable: true }));

    assert.equal(t.$("dialog").hasAttribute("open"), false);
    assert.equal(t.view().pendingLeave, null);
    assert.equal(t.screen(), "handover");

    t.app.destroy();
});

test("history lists a finished match and a confirmed delete removes it", async () => {
    const t = await boot();

    await startMatchViaUi(t, ["Asif", "Mira"]);
    playMatchViaUi(t);
    t.click(".final-actions .ghost-action");
    t.click("#open-history");

    assert.equal(t.screen(), "history");
    assert.equal(t.$$(".history-item").length, 1);
    assert.match(t.$(".history-item h2").textContent, /won|shared first place/);

    t.click(".history-item .ghost-action");
    assert.equal(t.$("dialog").hasAttribute("open"), true);
    t.click("dialog .dialog-actions button:first-child");
    assert.equal(t.$$(".history-item").length, 1, "cancel keeps the match");

    t.click(".history-item .ghost-action");
    t.click("dialog .danger");
    assert.equal(t.$$(".history-item").length, 0);
    assert.match(t.$(".empty-card").textContent, /No completed matches yet/);
    assert.equal(t.history.load().matches.length, 0);

    t.app.destroy();
});

test("history says when saved matches were skipped, and offers a reset when it is unreadable", async () => {
    const storage = createMemoryStorage();
    const t = await boot({ storage });

    await startMatchViaUi(t, ["Asif", "Mira"]);
    playMatchViaUi(t);
    const envelope = JSON.parse(storage.data.get(HISTORY_KEY));

    envelope.matches.push({ broken: true });
    storage.data.set(HISTORY_KEY, JSON.stringify(envelope));
    t.click(".final-actions .ghost-action");
    t.click("#open-history");
    assert.match(t.$(".notice").textContent, /1 saved match couldn’t be read and was skipped\./);
    assert.equal(t.$$(".history-item").length, 1);

    storage.data.set(HISTORY_KEY, "{oops");
    t.click(".back-link");
    t.click("#open-history");
    assert.match(t.$(".notice").textContent, /couldn’t be read/);

    t.click(".screen--history .notice ~ .ghost-action");
    t.click("dialog .danger");
    assert.equal(t.$$(".empty-card").length, 1);
    assert.equal(storage.data.has(HISTORY_KEY), false);

    t.app.destroy();
});

test("a full or blocked store changes only a notice: the results still show", async () => {
    for (const [storage, expected] of [
        [createMemoryStorage({}, { setItem: quotaError() }), /storage is full/],
        [null, /history isn’t available/]
    ]) {
        const t = await boot({ storage });

        await startMatchViaUi(t, ["Asif", "Mira"]);
        playMatchViaUi(t);

        assert.equal(t.screen(), "finalResults");
        assert.match(t.$(".notice").textContent, expected);
        assert.match(t.$(".notice").textContent, /results are still shown/);
        assert.ok(t.$(".podium"));

        t.app.destroy();
    }
});

test("the theme buttons apply and remember the choice", async () => {
    const storage = createMemoryStorage();
    const t = await boot({ storage });
    const dark = t.$("[data-theme-choice=dark]");

    dark.click();
    assert.equal(t.document.documentElement.dataset.theme, "dark");
    assert.equal(t.document.documentElement.style.colorScheme, "dark");
    assert.equal(dark.getAttribute("aria-pressed"), "true");
    assert.equal(t.$("[data-theme-choice=system]").getAttribute("aria-pressed"), "false");
    assert.equal(storage.data.get(THEME_KEY), "dark");

    t.$("[data-theme-choice=system]").click();
    assert.equal(storage.data.has(THEME_KEY), false);
    assert.equal(t.document.documentElement.dataset.theme, "system");

    t.app.destroy();
});

test("a failed startup shows the error screen with every problem, and the theme still works", async () => {
    const failed = runStartup({ cityDataset: { cities: [{ id: 1, name: "Rajkot", stateOrUT: "Gujarat", region: "West", lat: 999, lon: 70, source: { provider: "GeoNames", recordUrl: "https://www.geonames.org/1/" } }] }, outlineData });
    const t = await boot({ startup: failed });

    assert.equal(t.screen(), "startupError");
    assert.equal(t.$("[role=alert]") !== null, true);
    assert.match(t.$(".error-card").textContent, /CITY_DATA_INVALID/);
    assert.match(t.$(".error-card").textContent, /Rajkot/);
    assert.equal(t.$("footer").hidden, true);

    t.$("[data-theme-choice=dark]").click();
    assert.equal(t.document.documentElement.dataset.theme, "dark");

    t.app.destroy();
});

test("an unexpected error becomes the fatal-error screen", async () => {
    const t = await boot({ controllerOverrides: { random: () => { throw new Error("boom"); } } });

    t.click("#start-match");
    t.$("#player-name-1").value = "Asif";
    t.$("#player-name-2").value = "Mira";
    t.submit("#player-setup-form");

    assert.equal(t.screen(), "fatalError");
    assert.match(t.$(".error-card").textContent, /Something went wrong/);
    assert.match(t.$(".error-card").textContent, /boom/);

    t.app.destroy();
});

test("a screen that cannot be drawn is reported as a fatal error instead of a blank page", async () => {
    const t = await boot();

    t.controller.getViewState(); // sanity: the app is running
    const { match } = t.view();

    assert.equal(match, null);
    t.controller.reportFatal(new Error("render failure"));
    assert.equal(t.screen(), "fatalError");

    t.app.destroy();
});

test("without a map outline the reveal shows the distance as text", async () => {
    const noMap = runStartup({ cityDataset: dataset, outlineData: { rings: [] } });
    const t = await boot({ startup: noMap });

    await startMatchViaUi(t, ["Asif", "Mira"]);
    playTurnViaUi(t, "500");
    playTurnViaUi(t, "600");

    assert.equal(t.screen(), "reveal");
    assert.equal(t.$(".slab"), null);
    assert.match(t.$(".reveal-note").textContent, /map is not available/);

    const { question } = t.view().match.rounds[0];

    assert.equal(t.$(".reveal-km").textContent, `${question.canonicalKm.toLocaleString("en-IN")} km`);

    t.app.destroy();
});

test("the reveal map draws the pair and ends on the exact canonical distance", async () => {
    const t = await boot();

    await startMatchViaUi(t, ["Asif", "Mira"]);
    playTurnViaUi(t, "500");
    playTurnViaUi(t, "600");

    const { question } = t.view().match.rounds[0];

    assert.equal(t.$$(".reveal-layer").length, 2);
    assert.match(t.$(".reveal-land-path").getAttribute("d"), /^M/);
    assert.equal(t.$$(".reveal-pin").length, 2);
    assert.equal(t.$$(".reveal-label").length, 2);
    assert.equal(t.$(".reveal-chip").textContent, `${question.canonicalKm.toLocaleString("en-IN")} km`);

    t.app.destroy();
});

test("the page shell: skip link, one main landmark, a live region, a labelled theme group", async () => {
    const t = await boot();

    assert.equal(t.$(".skip-link").getAttribute("href"), "#main-content");
    assert.equal(t.$$("main").length, 1);
    assert.equal(t.$("main").id, "main-content");
    assert.ok(t.$("[role=status][aria-live=polite]"));
    assert.equal(t.$(".theme-control").getAttribute("role"), "group");
    assert.ok(t.$(".theme-control").getAttribute("aria-label"));
    assert.equal(t.$$("h1").length, 1);
    assert.match(t.document.title, /DOORI/);

    t.click("#start-match");
    assert.equal(t.$$("h1").length, 1);
    assert.match(t.document.title, /Players/);

    t.app.destroy();
});

test("every screen has exactly one h1 and every button and input has an accessible name", async () => {
    const t = await boot();
    const check = (label) => {
        assert.equal(t.$$("h1").length, 1, `${label}: one h1`);

        for (const button of t.$$("button")) {
            const name = (button.getAttribute("aria-label") ?? button.textContent).trim();

            assert.ok(name.length > 0, `${label}: a button has no name (${button.className})`);
        }

        for (const input of t.$$("main input:not([type=radio]):not([type=range])")) {
            const labelled = input.closest("label") || (input.id && t.$(`label[for="${input.id}"]`)) || input.getAttribute("aria-label");

            assert.ok(labelled, `${label}: an input has no label (${input.id})`);
        }

        assertNoLeaks(t, label);
    };

    check("home");
    t.click("#start-match");
    check("setup");
    t.$("#player-name-1").value = "Asif";
    t.$("#player-name-2").value = "Mira";
    t.submit("#player-setup-form");
    assert.equal(t.screen(), "handover");
    check("handover");
    t.click(".screen--handover .primary-action");
    check("gameplay");
    t.type("#guess", "500");
    t.submit(".screen--gameplay form");
    t.click(".screen--handover .primary-action");
    t.type("#guess", "600");
    t.submit(".screen--gameplay form");
    check("reveal");
    t.click(".screen--reveal .primary-action");
    check("round result");

    t.app.destroy();
});

test("leaving screens leaves no timers or intervals running", async () => {
    const t = await boot();

    await startMatchViaUi(t, ["Asif", "Mira"]);
    t.click(".screen--handover .primary-action");
    assert.equal(t.fake.pendingTimers(), 1, "the turn timer is running");

    t.click("[aria-label='Leave match']");
    t.click("dialog .danger");

    assert.equal(t.fake.pendingTimers(), 0);
    t.app.destroy(); // if the dial interval were still alive, node --test would never exit
});

test("the home screen shows the developer signature with working links and Credits navigation", async () => {
    const t = await boot();
    const signature = t.$(".home-signature");

    assert.equal(signature.hidden, false);
    assert.equal(t.$(".home-signature-line").textContent, "A project by Asif");
    assert.equal(t.$(".home-signature-meta").textContent, "GitHub · Credits · v1.0");

    const links = t.$$(".home-signature a");

    assert.equal(links.length, 2);
    assert.deepEqual(links.map((a) => a.textContent), ["Asif", "GitHub"]);
    for (const link of links) assert.equal(link.getAttribute("href"), "https://github.com/asif-core");

    t.click(".home-signature-button");
    assert.equal(t.screen(), "credits");
    assert.equal(signature.hidden, true);

    t.click(".back-link");
    assert.equal(t.screen(), "home");
    assert.equal(signature.hidden, false);

    t.click(".footer-link:nth-child(2)");
    assert.equal(t.screen(), "credits");

    t.click(".back-link");
    t.click("#start-match");
    assert.equal(t.screen(), "playerSetup");
    assert.equal(signature.hidden, true);

    t.app.destroy();
});
