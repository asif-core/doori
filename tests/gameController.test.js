import test from "node:test";
import assert from "node:assert/strict";

import { createGameController } from "../src/app/gameController.js";
import { runStartup } from "../src/app/startup.js";
import { HISTORY_KEY, createMatchHistory } from "../src/storage/matchHistory.js";
import { THEME_KEY, createPreferences } from "../src/storage/preferences.js";
import { dataset, createFakeClock, createMemoryStorage, isDeepFrozen, quotaError, seeded } from "./helpers.js";
import { readFileSync } from "node:fs";

const outlineData = JSON.parse(readFileSync(new URL("../src/data/indiaOutline.json", import.meta.url), "utf8"));
const started = runStartup({ cityDataset: dataset, outlineData });

function setup({ storage = createMemoryStorage(), seed = 7, overrides = {} } = {}) {
    const fake = createFakeClock();
    let nextId = 1;
    const history = createMatchHistory({ storage });
    const preferences = createPreferences({ storage });
    const controller = createGameController({
        cities: started.cities,
        pairPool: started.pairPool,
        outline: started.outline,
        history,
        preferences,
        random: seeded(seed),
        clock: () => 1_800_000_000_000 + nextId * 1000,
        createId: () => `match-${nextId++}`,
        now: fake.now,
        setTimer: fake.setTimer,
        clearTimer: fake.clearTimer,
        ...overrides
    });

    return { controller, fake, storage, history, view: () => controller.getViewState() };
}

const NAMES = ["Asif", "Mira", "Piyush"];
const act = (controller, action) => controller.dispatch({ type: "MATCH_ACTION", action });
const km = (view) => view.match.rounds[view.match.roundIndex].question.canonicalKm;

function start(t, names = NAMES) {
    const result = t.controller.dispatch({ type: "START_MATCH", playerNames: names });
    assert.equal(result.ok, true);
}

/** One full round through the controller; guessOf(seat, canonicalKm) returns the raw text. */
function playRound(t, guessOf) {
    for (let seat = 0; seat < t.view().match.players.length; seat++) {
        assert.equal(act(t.controller, { type: "CONFIRM_HANDOVER" }).ok, true);
        assert.equal(act(t.controller, { type: "SUBMIT_GUESS", rawInput: guessOf(seat, km(t.view())) }).ok, true);
    }

    assert.equal(act(t.controller, { type: "SHOW_ROUND_RESULT" }).ok, true);
    assert.equal(act(t.controller, { type: "ADVANCE_ROUND" }).ok, true);
}

function playMatch(t, guessOf = (seat, d) => String(d + (seat + 1) * 11)) {
    for (let round = 0; round < 5; round++) playRound(t, guessOf);
}

// ------------------------------------------------------------------ construction

test("it refuses to be built without its injected dependencies", () => {
    assert.throws(() => createGameController({}), TypeError);
});

test("it starts on Home with no match and a map", () => {
    const { view } = setup();

    assert.equal(view().screen, "home");
    assert.equal(view().match, null);
    assert.equal(view().mapAvailable, true);
    assert.equal(view().turnTimer, null);
    assert.equal(view().theme, "system");
});

test("the view state is deeply frozen", () => {
    const t = setup();

    start(t);
    assert.equal(isDeepFrozen(t.view()), true);
});

test("startup errors put the controller on the startup-error screen and block the game", () => {
    const errors = [{ code: "CITY_DATA_INVALID", message: "Rajkot: invalid latitude." }];
    const t = setup({ overrides: { startupErrors: errors } });

    assert.equal(t.view().screen, "startupError");
    assert.deepEqual(t.view().startupErrors, errors);
    assert.equal(t.controller.dispatch({ type: "NAVIGATE", to: "playerSetup" }).error.code, "GAME_UNAVAILABLE");
    assert.equal(t.controller.dispatch({ type: "START_MATCH", playerNames: NAMES }).error.code, "GAME_UNAVAILABLE");
    assert.equal(t.view().screen, "startupError");
});

test("a map problem from startup is carried as a non-fatal problem", () => {
    const t = setup({ overrides: { outline: null, problems: [{ code: "OUTLINE_INVALID", message: "x" }] } });

    assert.equal(t.view().screen, "home");
    assert.equal(t.view().mapAvailable, false);
    assert.equal(t.view().problems[0].code, "OUTLINE_INVALID");
});

// -------------------------------------------------------------------- navigation

test("NAVIGATE moves between the menu screens and rejects unknown ones", () => {
    const { controller, view } = setup();

    for (const to of ["playerSetup", "credits", "history", "home"]) {
        assert.equal(controller.dispatch({ type: "NAVIGATE", to }).ok, true);
        assert.equal(view().screen, to);
    }

    assert.equal(controller.dispatch({ type: "NAVIGATE", to: "gameplay" }).error.code, "UNKNOWN_SCREEN");
    assert.equal(view().screen, "home");
});

test("unknown commands are rejected without changing anything", () => {
    const { controller, view } = setup();
    const before = view();

    for (const command of [null, undefined, 5, {}, { type: "FLY" }]) {
        assert.equal(controller.dispatch(command).error.code, "UNKNOWN_COMMAND");
    }

    assert.equal(view(), before);
});

// -------------------------------------------------------------------- starting

test("START_MATCH with bad names stays on setup, reports every problem and keeps what was typed", () => {
    const t = setup();

    t.controller.dispatch({ type: "NAVIGATE", to: "playerSetup" });
    const result = t.controller.dispatch({ type: "START_MATCH", playerNames: ["Asif", "asif", ""] });

    assert.equal(result.ok, false);
    assert.equal(t.view().screen, "playerSetup");
    assert.equal(t.view().match, null);
    assert.deepEqual(t.view().draftNames, ["Asif", "asif", ""]);
    assert.deepEqual(t.view().lastProblem.errors.map((e) => e.code), ["DUPLICATE_NAME", "EMPTY_NAME"]);
});

test("START_MATCH with good names opens the handover for player 1 of round 1", () => {
    const t = setup();

    start(t);

    assert.equal(t.view().screen, "handover");
    assert.equal(t.view().match.phase, "handover");
    assert.equal(t.view().match.turnIndex, 0);
    assert.equal(t.view().lastProblem, null);
    assert.deepEqual(t.view().draftNames, NAMES);
});

test("START_MATCH is refused while a match is in progress", () => {
    const t = setup();

    start(t);

    assert.equal(t.controller.dispatch({ type: "START_MATCH", playerNames: NAMES }).error.code, "MATCH_IN_PROGRESS");
});

// ------------------------------------------------------------------ the turn

test("confirming the handover shows the gameplay screen and starts a 20-second turn", () => {
    const t = setup();

    start(t);
    const before = t.fake.now();
    act(t.controller, { type: "CONFIRM_HANDOVER" });

    assert.equal(t.view().screen, "gameplay");
    assert.deepEqual(t.view().turnTimer, { durationMs: 20_000, deadlineAt: before + 20_000 });
});

test("an invalid guess is rejected with a message, the turn goes on and the timer keeps running", () => {
    const t = setup();

    start(t);
    act(t.controller, { type: "CONFIRM_HANDOVER" });
    const deadline = t.view().turnTimer.deadlineAt;
    const result = act(t.controller, { type: "SUBMIT_GUESS", rawInput: "12.5" });

    assert.equal(result.ok, false);
    assert.equal(t.view().screen, "gameplay");
    assert.equal(t.view().lastProblem.code, "INVALID_GUESS");
    assert.equal(t.view().turnTimer.deadlineAt, deadline);

    t.fake.advance(20_000);
    assert.equal(t.view().screen, "handover", "the timer still expires the turn");
});

test("a valid guess moves to the next player's handover and stops the timer", () => {
    const t = setup();

    start(t);
    act(t.controller, { type: "CONFIRM_HANDOVER" });
    act(t.controller, { type: "SUBMIT_GUESS", rawInput: "500" });

    assert.equal(t.view().screen, "handover");
    assert.equal(t.view().match.turnIndex, 1);
    assert.equal(t.view().turnTimer, null);
    assert.equal(t.view().lastProblem, null);
    assert.equal(t.fake.pendingTimers(), 0);
});

test("a stale second tap is rejected quietly: no message reaches the player", () => {
    const t = setup();

    start(t);
    act(t.controller, { type: "CONFIRM_HANDOVER" });
    const again = act(t.controller, { type: "CONFIRM_HANDOVER" });

    assert.equal(again.error.code, "ILLEGAL_TRANSITION");
    assert.equal(t.view().lastProblem, null);
});

test("when the 20 seconds end, the typed number is submitted", () => {
    const t = setup();

    start(t);
    act(t.controller, { type: "CONFIRM_HANDOVER" });
    t.controller.registerGuessReader(() => "  742 ");
    t.fake.advance(20_000);

    const guess = t.view().match.rounds[0].guesses[0];

    assert.deepEqual(guess, { playerId: 1, valueKm: 742 });
    assert.deepEqual(t.view().timeoutNotice, { playerName: "Asif", hadAnswer: true });
    assert.equal(t.view().screen, "handover");
});

test("when the 20 seconds end with nothing valid typed, the round is a no-answer", () => {
    for (const typed of ["", "12.5", "abc", null]) {
        const t = setup();

        start(t);
        act(t.controller, { type: "CONFIRM_HANDOVER" });
        t.controller.registerGuessReader(() => typed);
        t.fake.advance(20_000);

        assert.equal(t.view().match.rounds[0].guesses[0].valueKm, null, `typed ${JSON.stringify(typed)}`);
        assert.deepEqual(t.view().timeoutNotice, { playerName: "Asif", hadAnswer: false });
    }
});

test("with no guess reader registered, a timeout is a no-answer", () => {
    const t = setup();

    start(t);
    act(t.controller, { type: "CONFIRM_HANDOVER" });
    t.fake.advance(20_000);

    assert.equal(t.view().match.rounds[0].guesses[0].valueKm, null);
});

test("a guess reader that throws is treated as nothing typed", () => {
    const t = setup();

    start(t);
    act(t.controller, { type: "CONFIRM_HANDOVER" });
    t.controller.registerGuessReader(() => { throw new Error("gone"); });
    t.fake.advance(20_000);

    assert.equal(t.view().match.rounds[0].guesses[0].valueKm, null);
    assert.equal(t.view().screen, "handover");
});

test("an unregistered guess reader is no longer called", () => {
    const t = setup();
    let calls = 0;

    start(t);
    act(t.controller, { type: "CONFIRM_HANDOVER" });
    const unregister = t.controller.registerGuessReader(() => { calls++; return "100"; });
    unregister();
    t.fake.advance(20_000);

    assert.equal(calls, 0);
});

test("the timeout notice goes away on the next action", () => {
    const t = setup();

    start(t);
    act(t.controller, { type: "CONFIRM_HANDOVER" });
    t.fake.advance(20_000);
    assert.notEqual(t.view().timeoutNotice, null);

    act(t.controller, { type: "CONFIRM_HANDOVER" });
    assert.equal(t.view().timeoutNotice, null);
});

test("when the last player times out, the notice is shown on the reveal screen", () => {
    const t = setup();

    start(t, ["Asif", "Mira"]);
    act(t.controller, { type: "CONFIRM_HANDOVER" });
    act(t.controller, { type: "SUBMIT_GUESS", rawInput: "300" });
    act(t.controller, { type: "CONFIRM_HANDOVER" });
    t.fake.advance(20_000);

    assert.equal(t.view().screen, "reveal");
    assert.equal(t.view().timeoutNotice.playerName, "Mira");
});

test("a tab that slept through the deadline ends the turn when it becomes visible", () => {
    const t = setup();

    start(t);
    act(t.controller, { type: "CONFIRM_HANDOVER" });
    t.controller.registerGuessReader(() => "900");
    t.fake.jump(45_000);
    assert.equal(t.view().screen, "gameplay", "the throttled timeout has not run yet");

    t.controller.onVisible();

    assert.equal(t.view().screen, "handover");
    assert.equal(t.view().match.rounds[0].guesses[0].valueKm, 900);
});

test("checkGuess exposes the guess rules for the live hint", () => {
    const { controller } = setup();

    assert.deepEqual(controller.checkGuess(" 889 "), { ok: true, valueKm: 889 });
    assert.equal(controller.checkGuess("8.9").error.code, "GUESS_NOT_WHOLE");
    assert.equal(controller.checkGuess("").error.code, "GUESS_EMPTY");
});

// -------------------------------------------------------------- leaving a match

test("leaving an unfinished match asks first; cancelling changes nothing", () => {
    const t = setup();

    start(t);
    const result = t.controller.dispatch({ type: "NAVIGATE", to: "home" });

    assert.deepEqual(result, { ok: true, pending: true });
    assert.deepEqual(t.view().pendingLeave, { to: "home" });
    assert.equal(t.view().screen, "handover");

    t.controller.dispatch({ type: "CANCEL_LEAVE" });

    assert.equal(t.view().pendingLeave, null);
    assert.equal(t.view().screen, "handover");
    assert.notEqual(t.view().match, null);
});

test("confirming the leave discards the match, stops the timer and goes where the player asked", () => {
    const t = setup();

    start(t);
    act(t.controller, { type: "CONFIRM_HANDOVER" });
    t.controller.dispatch({ type: "NAVIGATE", to: "history" });
    t.controller.dispatch({ type: "CONFIRM_LEAVE" });

    assert.equal(t.view().screen, "history");
    assert.equal(t.view().match, null);
    assert.equal(t.view().pendingLeave, null);
    assert.equal(t.fake.pendingTimers(), 0);
    assert.equal(t.history.load().matches.length, 0, "an unfinished match is never saved");
});

test("CONFIRM_LEAVE with nothing pending is rejected", () => {
    assert.equal(setup().controller.dispatch({ type: "CONFIRM_LEAVE" }).error.code, "NO_PENDING_LEAVE");
});

test("the timer keeps running while the leave prompt is open; if it ends first the guess is recorded and the prompt closes", () => {
    const t = setup();

    start(t);
    act(t.controller, { type: "CONFIRM_HANDOVER" });
    t.controller.registerGuessReader(() => "610");
    t.controller.dispatch({ type: "NAVIGATE", to: "home" });
    assert.notEqual(t.view().pendingLeave, null);

    t.fake.advance(20_000);

    assert.equal(t.view().pendingLeave, null);
    assert.equal(t.view().match.rounds[0].guesses[0].valueKm, 610);
    assert.equal(t.view().screen, "handover");
});

// -------------------------------------------------------------- a whole match

test("a whole match runs to the final screen and is saved exactly once", () => {
    const t = setup();

    start(t);
    for (let round = 0; round < 5; round++) {
        playRound(t, (seat, d) => String(d + (seat + 1) * 11));
        if (round < 4) assert.equal(t.view().screen, "handover");
    }

    assert.equal(t.view().screen, "finalResults");
    assert.equal(t.view().match.phase, "complete");
    assert.equal(t.view().saveStatus, "saved");
    assert.equal(t.view().saveError, null);

    const saved = t.history.load();

    assert.equal(saved.matches.length, 1);
    assert.equal(saved.matches[0].id, "match-1");
    assert.deepEqual(saved.matches[0].winnerIds, t.view().match.result.winnerIds);
    assert.equal(t.fake.pendingTimers(), 0);
});

test("the final statistics are ready with the final screen", () => {
    const t = setup();

    start(t);
    playMatch(t);

    const stats = t.view().finalStats;

    assert.equal(stats.roundsCompleted, 5);
    assert.equal(stats.totalGuesses, 15);
    assert.equal(stats.noAnswers, 0);
    assert.equal(stats.perfectGuesses, 0);
    assert.ok(stats.bestAccuracy.length >= 1);
});

test("nothing more can be done after the match is complete, and nothing is saved twice", () => {
    const t = setup();

    start(t);
    playMatch(t);

    assert.equal(act(t.controller, { type: "ADVANCE_ROUND" }).error.code, "MATCH_COMPLETE");
    assert.equal(t.view().lastProblem, null);
    assert.equal(t.history.load().matches.length, 1);
});

test("leaving a completed match needs no prompt", () => {
    const t = setup();

    start(t);
    playMatch(t);
    const result = t.controller.dispatch({ type: "NAVIGATE", to: "home" });

    assert.deepEqual(result, { ok: true });
    assert.equal(t.view().screen, "home");
    assert.equal(t.view().match, null);
    assert.equal(t.view().finalStats, null);
});

test("a failed save never blocks the results", () => {
    const storage = createMemoryStorage({}, { setItem: quotaError() });
    const t = setup({ storage });

    start(t);
    playMatch(t);

    assert.equal(t.view().screen, "finalResults");
    assert.equal(t.view().saveStatus, "failed");
    assert.equal(t.view().saveError.code, "STORAGE_FULL");
    assert.notEqual(t.view().finalStats, null);
    assert.notEqual(t.view().match.result, null);
});

test("unavailable storage is reported as a failed save and the game still finishes", () => {
    const t = setup({ storage: null });

    start(t);
    playMatch(t);

    assert.equal(t.view().screen, "finalResults");
    assert.equal(t.view().saveError.code, "STORAGE_UNAVAILABLE");
});

test("an unexpected error while saving is reported as a failed save, not a crash", () => {
    const t = setup({ overrides: { createId: () => { throw new Error("no ids today"); } } });

    start(t);
    playMatch(t);

    assert.equal(t.view().screen, "finalResults");
    assert.equal(t.view().saveStatus, "failed");
    assert.equal(t.view().saveError.code, "SAVE_FAILED");
});

test("PLAY_AGAIN starts a fresh match with the same names and five new questions", () => {
    const t = setup();

    start(t, ["Asif", "Mira"]);
    const firstQuestions = t.view().match.rounds.map((r) => r.question.canonicalKm + r.question.cityA.name + r.question.cityB.name);
    playMatch(t);

    const result = t.controller.dispatch({ type: "PLAY_AGAIN" });

    assert.equal(result.ok, true);
    assert.equal(t.view().screen, "handover");
    assert.deepEqual(t.view().match.players.map((p) => p.name), ["Asif", "Mira"]);
    assert.equal(t.view().match.roundIndex, 0);
    assert.equal(t.view().saveStatus, "idle");
    assert.notDeepEqual(
        t.view().match.rounds.map((r) => r.question.canonicalKm + r.question.cityA.name + r.question.cityB.name),
        firstQuestions
    );
    assert.equal(t.history.load().matches.length, 1, "the first match stays saved, the new one is not saved yet");
});

test("PLAY_AGAIN is only available after a match", () => {
    const t = setup();

    assert.equal(t.controller.dispatch({ type: "PLAY_AGAIN" }).error.code, "MATCH_NOT_COMPLETE");

    start(t);
    assert.equal(t.controller.dispatch({ type: "PLAY_AGAIN" }).error.code, "MATCH_NOT_COMPLETE");
});

// ---------------------------------------------------------------------- history

test("the History screen loads saved matches, newest first", () => {
    const t = setup();

    start(t);
    playMatch(t);
    t.controller.dispatch({ type: "PLAY_AGAIN" });
    playMatch(t);
    t.controller.dispatch({ type: "NAVIGATE", to: "history" });

    assert.equal(t.view().screen, "history");
    assert.equal(t.view().history.status, "ready");
    assert.deepEqual(t.view().history.matches.map((m) => m.id), ["match-2", "match-1"]);
    assert.deepEqual(t.view().history.summaries.map((m) => m.id), ["match-2", "match-1"]);
    assert.deepEqual(t.view().history.summaries[0].winnerNames.length > 0, true);
});

test("getGameData hands the screens the cities, the map rings and the pair count", () => {
    const data = setup().controller.getGameData();

    assert.equal(data.cities.length, 100);
    assert.equal(data.outline.length, 35);
    assert.equal(data.pairCount, 4950);
});

test("DELETE_HISTORY_RECORD removes one match and refreshes the list", () => {
    const t = setup();

    start(t);
    playMatch(t);
    t.controller.dispatch({ type: "PLAY_AGAIN" });
    playMatch(t);
    t.controller.dispatch({ type: "NAVIGATE", to: "history" });

    assert.deepEqual(t.controller.dispatch({ type: "DELETE_HISTORY_RECORD", id: "match-1" }), { ok: true });
    assert.deepEqual(t.view().history.matches.map((m) => m.id), ["match-2"]);
    assert.equal(t.controller.dispatch({ type: "DELETE_HISTORY_RECORD", id: "match-1" }).error.code, "NOT_FOUND");
});

test("RESET_HISTORY clears everything, even an unreadable envelope", () => {
    const storage = createMemoryStorage({ [HISTORY_KEY]: "{oops" });
    const t = setup({ storage });

    t.controller.dispatch({ type: "NAVIGATE", to: "history" });
    assert.equal(t.view().history.status, "unreadable");
    assert.equal(t.view().history.errorCode, "HISTORY_CORRUPT");

    assert.equal(t.controller.dispatch({ type: "RESET_HISTORY" }).ok, true);
    assert.equal(t.view().history.status, "ready");
    assert.deepEqual(t.view().history.matches, []);
});

test("unavailable storage shows as unavailable history, and skipped records are counted", () => {
    const unavailable = setup({ storage: null });

    unavailable.controller.dispatch({ type: "NAVIGATE", to: "history" });
    assert.equal(unavailable.view().history.status, "unavailable");

    const t = setup();

    start(t);
    playMatch(t);
    const saved = JSON.parse(t.storage.data.get(HISTORY_KEY));
    saved.matches.push({ broken: true });
    t.storage.data.set(HISTORY_KEY, JSON.stringify(saved));
    t.controller.dispatch({ type: "NAVIGATE", to: "history" });

    assert.equal(t.view().history.skippedCount, 1);
    assert.equal(t.view().history.matches.length, 1);
});

// ------------------------------------------------------------------ theme, misc

test("SET_THEME applies and remembers the theme, and refuses unknown ones", () => {
    const t = setup();

    assert.deepEqual(t.controller.dispatch({ type: "SET_THEME", theme: "dark" }), { ok: true, saved: true });
    assert.equal(t.view().theme, "dark");
    assert.equal(t.storage.data.get(THEME_KEY), "dark");

    assert.equal(t.controller.dispatch({ type: "SET_THEME", theme: "neon" }).error.code, "INVALID_THEME");
    assert.equal(t.view().theme, "dark");
});

test("a theme that cannot be saved still applies for this visit; the saved choice is read at startup", () => {
    const t = setup({ storage: null });

    assert.deepEqual(t.controller.dispatch({ type: "SET_THEME", theme: "light" }), { ok: true, saved: false });
    assert.equal(t.view().theme, "light");

    assert.equal(setup({ storage: createMemoryStorage({ [THEME_KEY]: "dark" }) }).view().theme, "dark");
});

test("the theme can be changed even on the startup-error screen", () => {
    const t = setup({ overrides: { startupErrors: [{ code: "CITY_DATA_INVALID", message: "x" }] } });

    assert.equal(t.controller.dispatch({ type: "SET_THEME", theme: "dark" }).ok, true);
    assert.equal(t.view().theme, "dark");
});

test("subscribers hear about every change until they unsubscribe", () => {
    const t = setup();
    const seen = [];
    const unsubscribe = t.controller.subscribe((v) => seen.push(v.screen));

    t.controller.dispatch({ type: "NAVIGATE", to: "credits" });
    t.controller.dispatch({ type: "NAVIGATE", to: "home" });
    unsubscribe();
    t.controller.dispatch({ type: "NAVIGATE", to: "credits" });

    assert.deepEqual(seen, ["credits", "home"]);
});

test("an unexpected error becomes the fatal-error screen and stops the timer", () => {
    const t = setup({ overrides: { random: () => { throw new Error("boom"); } } });

    const result = t.controller.dispatch({ type: "START_MATCH", playerNames: NAMES });

    assert.equal(result.ok, false);
    assert.equal(t.view().screen, "fatalError");
    assert.equal(t.view().fatal.code, "UNEXPECTED_ERROR");
    assert.match(t.view().fatal.message, /boom/);
    assert.equal(t.controller.dispatch({ type: "NAVIGATE", to: "home" }).error.code, "GAME_UNAVAILABLE");
});

test("MATCH_ACTION with no match is rejected", () => {
    assert.equal(act(setup().controller, { type: "CONFIRM_HANDOVER" }).error.code, "NO_MATCH");
});

test("a delayed timeout takes priority over a late manual submission", () => {
    const t = setup();
    start(t);
    act(t.controller, { type: "CONFIRM_HANDOVER" });
    t.controller.registerGuessReader(() => "720");
    t.fake.jump(20_001);
    const late = act(t.controller, { type: "SUBMIT_GUESS", rawInput: "950" });
    assert.equal(late.error.code, "TURN_EXPIRED");
    assert.deepEqual(t.view().timeoutNotice, { playerName: "Asif", hadAnswer: true });
    assert.equal(t.view().match.rounds[0].guesses[0].valueKm, 720);
    assert.equal(t.view().screen, "handover");
});
