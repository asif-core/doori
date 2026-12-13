import test from "node:test";
import assert from "node:assert/strict";

import { ACTION_PHASE, buildMatchRecord, checkInvariants, createMatch, matchEngine } from "../src/core/matchEngine.js";
import { deepFreeze } from "../src/core/freeze.js";
import { roundToWholeKm, haversineKm } from "../src/core/distance.js";
import { validateRecord } from "../src/core/validateRecord.js";
import { cities, isDeepFrozen, newMatch, pairPool, playMatch, playRound, seeded, step } from "./helpers.js";

const ACTIONS = [
    { type: "CONFIRM_HANDOVER" },
    { type: "SUBMIT_GUESS", rawInput: "500" },
    { type: "SHOW_ROUND_RESULT" },
    { type: "ADVANCE_ROUND" }
];

/** A state in each of the five phases, for 3 players. */
function stateIn(phase) {
    let s = newMatch(3, 11);
    if (phase === "handover") return s;
    s = step(s, { type: "CONFIRM_HANDOVER" });
    if (phase === "guessing") return s;
    for (let i = 0; i < 3; i++) {
        s = step(s, { type: "SUBMIT_GUESS", rawInput: "400" });
        if (i < 2) s = step(s, { type: "CONFIRM_HANDOVER" });
    }
    if (phase === "reveal") return s;
    s = step(s, { type: "SHOW_ROUND_RESULT" });
    if (phase === "roundResult") return s;
    s = step(s, { type: "ADVANCE_ROUND" });
    s = playMatch(s, () => "300"); // not reachable: rounds 2..5 remain after one advance
    return s;
}

function completeState() {
    return playMatch(newMatch(3, 21), (r, seat, q) => String(q.canonicalKm + seat * 10));
}

// ---------- createMatch ----------

test("createMatch builds five fixed questions with whole-km canonical distances", () => {
    const s = newMatch(3, 5);
    assert.equal(s.rounds.length, 5);
    assert.equal(s.phase, "handover");
    assert.equal(s.roundIndex, 0);
    assert.equal(s.turnIndex, 0);
    assert.deepEqual(s.players.map((p) => p.id), [1, 2, 3]);
    assert.equal(s.ranking, null);
    assert.equal(s.result, null);

    s.rounds.forEach((r, i) => {
        const q = r.question;
        assert.equal(q.round, i + 1);
        assert.ok(Number.isInteger(q.canonicalKm) && q.canonicalKm > 0);
        const a = cities.find((c) => c.id === q.cityA.id), b = cities.find((c) => c.id === q.cityB.id);
        assert.equal(q.canonicalKm, roundToWholeKm(haversineKm(a, b)));
        for (const c of [q.cityA, q.cityB]) {
            assert.deepEqual(Object.keys(c).sort(), ["id", "lat", "lon", "name", "stateOrUT"]);
        }
        assert.deepEqual(r.guesses, []);
        assert.equal(r.scores, null);
    });

    assert.deepEqual(checkInvariants(s), []);
});

test("createMatch is reproducible with the same random sequence", () => {
    assert.deepEqual(newMatch(2, 99), newMatch(2, 99));
    assert.notDeepEqual(newMatch(2, 99).rounds.map((r) => r.question.canonicalKm), newMatch(2, 98).rounds.map((r) => r.question.canonicalKm));
});

test("createMatch reports every name problem and starts nothing", () => {
    const result = createMatch({ playerNames: ["Asif", "asif", ""], cities, pairPool }, { random: seeded(1) });
    assert.equal(result.ok, false);
    assert.equal(result.errors.length, 2);
    assert.equal(result.error, result.errors[0]);
    assert.equal(result.state, undefined);
});

test("createMatch rejects a missing random function, a bad random and a tiny pool", () => {
    assert.equal(createMatch({ playerNames: ["A", "B"], cities, pairPool }, {}).error.code, "INVALID_INPUT");
    assert.equal(createMatch({ playerNames: ["A", "B"], cities, pairPool }, { random: () => 2 }).error.code, "INVALID_RANDOM");
    assert.equal(createMatch({ playerNames: ["A", "B"], cities, pairPool: pairPool.slice(0, 2) }, { random: seeded(1) }).error.code, "PAIR_POOL_TOO_SMALL");
    assert.equal(createMatch({ playerNames: ["A", "B"], cities: [], pairPool }, { random: seeded(1) }).error.code, "UNKNOWN_CITY");
});

// ---------- T1: the full phase x action matrix ----------

test("T1: all 20 phase and action combinations behave as specified", () => {
    const allowed = new Set(Object.entries(ACTION_PHASE).map(([type, phase]) => `${phase}:${type}`));
    let accepted = 0;

    for (const phase of ["handover", "guessing", "reveal", "roundResult"]) {
        const state = stateIn(phase);
        assert.equal(state.phase, phase);

        for (const action of ACTIONS) {
            const result = matchEngine(state, action);
            if (allowed.has(`${phase}:${action.type}`)) {
                assert.equal(result.ok, true, `${phase}:${action.type}`);
                accepted++;
            } else {
                assert.equal(result.ok, false, `${phase}:${action.type}`);
                assert.equal(result.error.code, "ILLEGAL_TRANSITION");
                assert.equal(result.state, undefined);
            }
        }
    }

    const done = completeState();
    for (const action of ACTIONS) {
        const result = matchEngine(done, action);
        assert.equal(result.ok, false);
        assert.equal(result.error.code, "MATCH_COMPLETE");
    }

    assert.equal(accepted, 4);
});

test("T9/T12: unknown or malformed actions are UNKNOWN_ACTION in every phase, even after completion", () => {
    const bad = [null, undefined, 42, "SUBMIT_GUESS", {}, { type: 5 }, { type: "NOPE" }, { type: "constructor" }, { type: "toString" }];
    for (const state of [stateIn("handover"), stateIn("reveal"), completeState()]) {
        for (const action of bad) {
            const result = matchEngine(state, action);
            assert.equal(result.ok, false);
            assert.equal(result.error.code, "UNKNOWN_ACTION", JSON.stringify(action));
        }
    }
});

// ---------- turns, rounds, scoring once ----------

test("T11: CONFIRM_HANDOVER changes only the phase", () => {
    const before = newMatch(3, 4);
    const after = step(before, { type: "CONFIRM_HANDOVER" });
    assert.equal(after.phase, "guessing");
    assert.deepEqual({ ...after, phase: "handover" }, before);
});

test("player 1 starts every round and turnIndex resets after each advance (T8)", () => {
    let s = newMatch(4, 8);
    for (let r = 0; r < 5; r++) {
        assert.equal(s.turnIndex, 0);
        assert.equal(s.players[s.turnIndex].id, 1);
        s = playRound(s, ["10", "20", "30", "40"]);
        assert.equal(s.turnIndex, 3, "stays on the last seat during result");
        s = step(s, { type: "ADVANCE_ROUND" });
        assert.equal(s.turnIndex, 0);
    }
    assert.equal(s.phase, "complete");
});

test("guesses are recorded in seat order and the phase moves handover -> guessing -> ... -> reveal", () => {
    let s = newMatch(3, 2);
    const seen = [];

    for (const raw of ["111", "222", "333"]) {
        s = step(s, { type: "CONFIRM_HANDOVER" });
        seen.push(s.phase);
        s = step(s, { type: "SUBMIT_GUESS", rawInput: raw });
        seen.push(s.phase);
    }

    assert.deepEqual(seen, ["guessing", "handover", "guessing", "handover", "guessing", "reveal"]);
    assert.deepEqual(s.rounds[0].guesses, [
        { playerId: 1, valueKm: 111 }, { playerId: 2, valueKm: 222 }, { playerId: 3, valueKm: 333 }
    ]);
    assert.equal(s.rounds[0].scores, null);
    assert.equal(s.standings.every((x) => x.totalPoints === 0), true);
});

test("T3: every kind of invalid guess is rejected and the same player stays on turn", () => {
    const s = step(newMatch(3, 6), { type: "CONFIRM_HANDOVER" });
    const frozenCopy = JSON.stringify(s);

    for (const raw of ["", "  ", "12.5", "1,200", "-3", "abc", "1e3", "0x1f", undefined, null, 5]) {
        const result = matchEngine(s, { type: "SUBMIT_GUESS", rawInput: raw });
        assert.equal(result.ok, false, String(raw));
        assert.equal(result.error.code, "INVALID_GUESS");
        assert.ok(result.error.message.length > 0);
        assert.equal(result.state, undefined);
    }

    assert.equal(JSON.stringify(s), frozenCopy);
    assert.equal(s.turnIndex, 0);
});

test("T17: timedOut with valid text records the value and scores it normally", () => {
    let s = step(newMatch(2, 3), { type: "CONFIRM_HANDOVER" });
    s = step(s, { type: "SUBMIT_GUESS", rawInput: "700", timedOut: true });
    assert.deepEqual(s.rounds[0].guesses, [{ playerId: 1, valueKm: 700 }]);
});

test("T18: timedOut with empty, invalid or non-string text records no answer", () => {
    for (const raw of ["", "   ", "12.5", "junk", undefined, null, 99]) {
        let s = step(newMatch(2, 3), { type: "CONFIRM_HANDOVER" });
        s = step(s, { type: "SUBMIT_GUESS", rawInput: raw, timedOut: true });
        assert.deepEqual(s.rounds[0].guesses, [{ playerId: 1, valueKm: null }], String(raw));
    }

    // and the scoring of such a round
    let s = playRound(newMatch(2, 3), ["", "500"], { timedOut: true });
    const scores = s.rounds[0].scores;
    assert.equal(scores[0].points, 0);
    assert.equal(scores[0].exact, false);
    assert.equal(scores[0].guessKm, null);
    assert.equal(scores[0].tieBreakHundredths, 1000000);
    assert.equal(s.standings[0].cumulativeErrorHundredths, 1000000);
});

test("T19: without timedOut an invalid guess is still rejected", () => {
    const s = step(newMatch(2, 3), { type: "CONFIRM_HANDOVER" });
    assert.equal(matchEngine(s, { type: "SUBMIT_GUESS", rawInput: "x", timedOut: false }).error.code, "INVALID_GUESS");
});

test("T16: reveal carries no scores; SHOW_ROUND_RESULT scores every player", () => {
    const q = (s) => s.rounds[0].question.canonicalKm;
    let s = newMatch(3, 12);
    const D = q(s);
    for (const raw of [String(D), String(D * 2), "0"]) {
        s = step(s, { type: "CONFIRM_HANDOVER" });
        s = step(s, { type: "SUBMIT_GUESS", rawInput: raw });
    }
    assert.equal(s.phase, "reveal");
    assert.equal(s.rounds[0].scores, null);
    assert.equal(s.ranking, null);

    s = step(s, { type: "SHOW_ROUND_RESULT" });
    const sc = s.rounds[0].scores;
    assert.deepEqual(sc.map((x) => x.points), [100, 0, 0]);
    assert.deepEqual(sc.map((x) => x.exact), [true, false, false]);
    assert.equal(sc[1].differenceKm, D);
    assert.equal(sc[1].errorPercent, 100);
    assert.equal(sc[2].errorPercent, 100);
    assert.deepEqual(s.standings.map((x) => x.totalPoints), [100, 0, 0]);
});

test("T6: scoring happens once; replaying SHOW_ROUND_RESULT is rejected and changes nothing", () => {
    const s = playRound(newMatch(2, 13), ["100", "200"]);
    const again = matchEngine(s, { type: "SHOW_ROUND_RESULT" });
    assert.equal(again.ok, false);
    assert.equal(again.error.code, "ILLEGAL_TRANSITION");
    assert.deepEqual(s.standings.map((x) => x.totalPoints), s.standings.map((x) => x.totalPoints));
    assert.deepEqual(checkInvariants(s), []);
});

test("T15: ranking is null before round 1 is scored, updates each round, and equals result.ranking at the end", () => {
    let s = newMatch(3, 14);
    assert.equal(s.ranking, null);
    for (let r = 0; r < 5; r++) {
        s = playRound(s, ["100", "400", "900"]);
        assert.ok(Array.isArray(s.ranking) && s.ranking.length === 3);
        s = step(s, { type: "ADVANCE_ROUND" });
        assert.notEqual(s.ranking, null);
    }
    assert.deepEqual(s.result.ranking, s.ranking);
});

test("T7: equal points and equal tie-break share first place", () => {
    // Two players guess equally far from the canonical distance on every round, on opposite sides.
    const done = playMatch(newMatch(3, 31), (r, seat, q) => {
        const off = Math.round(q.canonicalKm * 0.1);
        return String(seat === 0 ? q.canonicalKm - off : seat === 1 ? q.canonicalKm + off : q.canonicalKm * 3);
    });
    const [first, second] = done.result.ranking;
    assert.equal(first.totalPoints, second.totalPoints);
    assert.equal(first.cumulativeErrorHundredths, second.cumulativeErrorHundredths);
    assert.deepEqual(done.result.ranking.map((x) => x.rank), [1, 1, 3]);
    assert.deepEqual(done.result.winnerIds, [1, 2]);
});

test("T9: ADVANCE_ROUND after round 5 completes the match, and the result names the winners", () => {
    const done = completeState();
    assert.equal(done.phase, "complete");
    assert.equal(done.roundIndex, 4);
    assert.equal(done.turnIndex, 0);
    assert.deepEqual(done.result.winnerIds, done.result.ranking.filter((r) => r.rank === 1).map((r) => r.playerId));
    assert.deepEqual(checkInvariants(done), []);
});

// ---------- T2: scripted matches checked against independent arithmetic ----------

for (const players of [2, 3, 4]) {
    test(`T2: a scripted ${players}-player match gives the totals worked out independently`, () => {
        const offsets = [0, 0.1, -0.25, 1.0]; // exact, 10% over, 25% under, 100% over
        const guess = (q, seat) => Math.max(0, Math.round(q.canonicalKm * (1 + offsets[seat])));
        let s = newMatch(players, 40 + players);
        const expectedPoints = new Array(players).fill(0);

        s = playMatch(s, (r, seat, q) => {
            const g = guess(q, seat);
            const D = q.canonicalKm;
            const diff = Math.abs(g - D);
            const pts = g === D ? 100 : Math.max(0, Math.min(99, Math.floor((2 * (100 * D - 100 * diff) + D) / (2 * D))));
            expectedPoints[seat] += pts;
            return String(g);
        });

        assert.deepEqual(s.standings.map((x) => x.totalPoints), expectedPoints);
        assert.equal(s.standings[0].totalPoints, 500, "an exact guesser scores 500 over five rounds");
        assert.deepEqual(checkInvariants(s), []);
    });
}

// ---------- T4, T10, T13-style immutability ----------

test("T4: input states are never mutated and every returned state is deep-frozen", () => {
    let s = newMatch(3, 15);
    assert.equal(isDeepFrozen(s), true);

    for (let r = 0; r < 5; r++) {
        for (const action of [
            ...[1, 2, 3].flatMap(() => [{ type: "CONFIRM_HANDOVER" }, { type: "SUBMIT_GUESS", rawInput: "250" }]),
            { type: "SHOW_ROUND_RESULT" }, { type: "ADVANCE_ROUND" }
        ]) {
            const snapshot = JSON.stringify(s);
            const next = matchEngine(deepFreeze(s), action);
            assert.equal(JSON.stringify(s), snapshot);
            assert.equal(next.ok, true);
            assert.equal(isDeepFrozen(next.state), true);
            s = next.state;
        }
    }

    assert.throws(() => { s.phase = "guessing"; }, TypeError);
    assert.throws(() => { s.rounds[0].guesses.push({}); }, TypeError);
});

test("T10: states from every phase survive a JSON round trip and still work as input", () => {
    for (const phase of ["handover", "guessing", "reveal", "roundResult"]) {
        const original = stateIn(phase);
        const copy = JSON.parse(JSON.stringify(original));
        assert.deepEqual(copy, original);

        const action = ACTIONS.find((a) => ACTION_PHASE[a.type] === phase);
        assert.deepEqual(matchEngine(copy, action), matchEngine(original, action));
    }
    const done = completeState();
    assert.deepEqual(JSON.parse(JSON.stringify(done)), done);
});

// ---------- T5: a seeded random walk ----------

for (const players of [2, 3, 4]) {
    test(`T5: a seeded random walk for ${players} players holds the invariants and completes matches`, () => {
        const random = seeded(1000 + players);
        const junk = [null, { type: "NOPE" }, { type: "SUBMIT_GUESS", rawInput: "x" }, { type: "SUBMIT_GUESS", rawInput: "1.5" },
            { type: "ADVANCE_ROUND" }, { type: "SHOW_ROUND_RESULT" }, { type: "CONFIRM_HANDOVER" }];
        let completed = 0;
        const phasesSeen = new Set();

        for (let match = 0; match < 25; match++) {
            let s = newMatch(players, 5000 + match * 7 + players);

            for (let moves = 0; moves < 600 && s.phase !== "complete"; moves++) {
                phasesSeen.add(s.phase);
                const legal = ACTIONS.find((a) => ACTION_PHASE[a.type] === s.phase);
                const action = random() < 0.6
                    ? (legal.type === "SUBMIT_GUESS" ? { type: "SUBMIT_GUESS", rawInput: String(Math.floor(random() * 6000)), timedOut: random() < 0.2 } : legal)
                    : junk[Math.floor(random() * junk.length)];

                const result = matchEngine(s, action);
                if (result.ok) {
                    s = result.state;
                    assert.deepEqual(checkInvariants(s), [], `${action?.type} in ${s.phase}`);
                } else {
                    assert.equal(result.state, undefined);
                }
            }

            if (s.phase === "complete") completed++;
        }

        assert.equal(completed, 25);
        assert.deepEqual([...phasesSeen].sort(), ["guessing", "handover", "reveal", "roundResult"]);
    });
}

// ---------- completed-match records ----------

test("buildMatchRecord refuses an unfinished match", () => {
    const result = buildMatchRecord(newMatch(2, 1), { id: "x", completedAt: 1 });
    assert.equal(result.ok, false);
    assert.equal(result.error.code, "MATCH_NOT_COMPLETE");
});

test("buildMatchRecord stamps a finished match with an id and time, and the record validates", () => {
    const done = completeState();
    const result = buildMatchRecord(done, { id: "match-1", completedAt: 1790000000000 });
    assert.equal(result.ok, true);
    const rec = result.record;
    assert.equal(rec.schemaVersion, 1);
    assert.equal(rec.id, "match-1");
    assert.equal(rec.completedAt, 1790000000000);
    assert.equal(rec.rounds.length, 5);
    assert.deepEqual(rec.winnerIds, done.result.winnerIds);
    assert.deepEqual(validateRecord(rec), []);
    assert.equal(isDeepFrozen(rec), true);
    assert.deepEqual(JSON.parse(JSON.stringify(rec)), rec);
});

test("buildMatchRecord rejects a missing id or time", () => {
    assert.equal(buildMatchRecord(completeState(), {}).ok, false);
    assert.equal(buildMatchRecord(completeState(), { id: "x" }).ok, false);
});
