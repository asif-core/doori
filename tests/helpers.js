import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { buildMatchRecord, createMatch, matchEngine } from "../src/core/matchEngine.js";
import { buildPairPool } from "../src/core/pairs.js";

export const dataset = JSON.parse(readFileSync(new URL("../src/data/cities.json", import.meta.url), "utf8"));

export const cities = dataset.cities.map(({ id, name, stateOrUT, region, lat, lon }) => ({ id, name, stateOrUT, region, lat, lon }));
export const pairPool = buildPairPool(cities);

/** A small seeded generator (mulberry32) so a test can replay exactly the same draw. */
export function seeded(seed) {
    let a = seed >>> 0;

    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const NAMES = ["Asif", "Mira", "Piyush", "Kavya"];

export function newMatch(players = 3, seed = 1) {
    const result = createMatch({ playerNames: NAMES.slice(0, players), cities, pairPool }, { random: seeded(seed) });
    assert.equal(result.ok, true);
    return result.state;
}

export function step(state, action) {
    const result = matchEngine(state, action);
    assert.equal(result.ok, true, `${action.type} failed: ${result.error?.message}`);
    return result.state;
}

/** Plays one round up to (and including) SHOW_ROUND_RESULT. `guesses` are raw strings in seat order. */
export function playRound(state, guesses, options = {}) {
    let s = state;

    for (const raw of guesses) {
        s = step(s, { type: "CONFIRM_HANDOVER" });
        s = step(s, { type: "SUBMIT_GUESS", rawInput: raw, ...options });
    }

    return step(s, { type: "SHOW_ROUND_RESULT" });
}

/** Plays a whole match. `guessFor(roundIndex, seatIndex, question)` returns the raw guess. */
export function playMatch(state, guessFor) {
    let s = state;

    for (let r = 0; r < 5; r++) {
        const q = s.rounds[s.roundIndex].question;
        s = playRound(s, s.players.map((_, seat) => guessFor(r, seat, q)));
        s = step(s, { type: "ADVANCE_ROUND" });
    }

    return s;
}

export function isDeepFrozen(value) {
    if (value === null || typeof value !== "object") return true;
    return Object.isFrozen(value) && Object.values(value).every(isDeepFrozen);
}

/**
 * A Storage look-alike for tests. `fail` makes chosen methods throw: { getItem, setItem, removeItem }
 * accept an Error (or true for a generic one).
 */
export function createMemoryStorage(initial = {}, fail = {}) {
    const data = new Map(Object.entries(initial));
    const maybeThrow = (name) => {
        if (fail[name]) throw fail[name] instanceof Error ? fail[name] : new Error(`${name} failed`);
    };

    return {
        data,
        getItem(key) { maybeThrow("getItem"); return data.has(key) ? data.get(key) : null; },
        setItem(key, value) { maybeThrow("setItem"); data.set(key, String(value)); },
        removeItem(key) { maybeThrow("removeItem"); data.delete(key); }
    };
}

export function quotaError() {
    const error = new Error("The quota has been exceeded.");
    error.name = "QuotaExceededError";
    return error;
}

/** A finished, valid match record for storage and UI tests. */
export function completedRecord(overrides = {}, seed = 3) {
    const state = playMatch(newMatch(3, seed), (r, seat, question) => String(question.canonicalKm + (seat + 1) * (r + 1) * 7));
    const built = buildMatchRecord(state, { id: "m-" + seed, completedAt: 1_700_000_000_000 + seed });

    assert.equal(built.ok, true);

    return JSON.parse(JSON.stringify({ ...built.record, ...overrides }));
}

/**
 * A fake monotonic clock with timers. advance(ms) moves time forward and runs due timers in order;
 * jump(ms) moves time forward WITHOUT running timers, like a background tab that was throttled.
 */
export function createFakeClock(start = 1000) {
    let time = start;
    let nextHandle = 1;
    const timers = new Map();

    const runDue = () => {
        for (;;) {
            const due = [...timers.entries()].filter(([, t]) => t.at <= time).sort((a, b) => a[1].at - b[1].at)[0];

            if (!due) return;

            timers.delete(due[0]);
            due[1].fn();
        }
    };

    return {
        now: () => time,
        setTimer(fn, ms) {
            const handle = nextHandle++;
            timers.set(handle, { fn, at: time + ms });
            return handle;
        },
        clearTimer(handle) { timers.delete(handle); },
        advance(ms) {
            const target = time + ms;

            for (;;) {
                const next = [...timers.values()].map((t) => t.at).sort((a, b) => a - b)[0];

                if (next === undefined || next > target) break;

                time = Math.max(time, next);
                runDue();
            }

            time = target;
            runDue();
        },
        jump(ms) { time += ms; },
        pendingTimers: () => timers.size
    };
}
