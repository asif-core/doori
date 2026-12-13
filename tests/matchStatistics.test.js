import test from "node:test";
import assert from "node:assert/strict";

import { buildMatchRecord } from "../src/core/matchEngine.js";
import { computeStatistics, summarizeMatch } from "../src/core/matchStatistics.js";
import { newMatch, playMatch, step as matchStep } from "./helpers.js";

const record = (state) => buildMatchRecord(state, { id: "m1", completedAt: 1790000000000 }).record;

test("counts perfect guesses and finds the best accuracy and highest scores, keeping ties", () => {
    const rec = record(playMatch(newMatch(3, 21), (r, seat, q) => {
        if (r === 2 && seat === 0) return String(q.canonicalKm);          // one exact guess
        if (seat === 1 && r === 4) return String(q.canonicalKm);          // another exact guess, tied top score
        return String(Math.round(q.canonicalKm * (seat === 2 ? 3 : 1.2)));
    }));

    const stats = computeStatistics(rec);
    assert.equal(stats.perfectGuesses, 2);
    assert.deepEqual(stats.bestAccuracy.map((s) => [s.playerId, s.round, s.errorHundredths]), [[1, 3, 0], [2, 5, 0]]);
    assert.deepEqual(stats.highestRoundScores.map((s) => [s.playerId, s.round, s.points]), [[1, 3, 100], [2, 5, 100]]);
});

test("no exact guess means zero perfect guesses", () => {
    const rec = record(playMatch(newMatch(2, 22), (r, seat, q) => String(q.canonicalKm + 7 + seat)));
    assert.equal(computeStatistics(rec).perfectGuesses, 0);
});

test("no-answer rounds are ignored for accuracy, and an all-no-answer match has no statistics", () => {
    // Every player times out with nothing typed, in every round.
    let s = newMatch(2, 23);
    for (let r = 0; r < 5; r++) {
        for (let seat = 0; seat < 2; seat++) {
            s = matchStep(s, { type: "CONFIRM_HANDOVER" });
            s = matchStep(s, { type: "SUBMIT_GUESS", rawInput: "", timedOut: true });
        }
        s = matchStep(s, { type: "SHOW_ROUND_RESULT" });
        s = matchStep(s, { type: "ADVANCE_ROUND" });
    }

    const stats = computeStatistics(record(s));
    assert.equal(stats.perfectGuesses, 0);
    assert.deepEqual(stats.bestAccuracy, []);
    assert.deepEqual(stats.highestRoundScores, []);
    assert.deepEqual(record(s).winnerIds, [1, 2], "everyone is level, so everyone shares first place");
});

test("summarizeMatch lists totals in ranking order and the winners by name", () => {
    const rec = record(playMatch(newMatch(3, 24), (r, seat, q) => String(seat === 1 ? q.canonicalKm : q.canonicalKm * 2)));
    const summary = summarizeMatch(rec);
    assert.equal(summary.id, "m1");
    assert.equal(summary.completedAt, 1790000000000);
    assert.deepEqual(summary.winnerNames, ["Mira"]);
    assert.deepEqual(summary.totals.map((t) => t.name)[0], "Mira");
    assert.equal(summary.totals[0].totalPoints, 500);
});

test("counts rounds completed, answered guesses and no-answer rounds", () => {
    // Three players, five rounds = 15 results; seat 2 never answers in rounds 2 and 4.
    let s = newMatch(3, 25);

    for (let r = 0; r < 5; r++) {
        for (let seat = 0; seat < 3; seat++) {
            const silent = seat === 2 && (r === 1 || r === 3);
            s = matchStep(s, { type: "CONFIRM_HANDOVER" });
            s = matchStep(s, silent
                ? { type: "SUBMIT_GUESS", rawInput: "", timedOut: true }
                : { type: "SUBMIT_GUESS", rawInput: String(s.rounds[r].question.canonicalKm + 9) });
        }
        s = matchStep(s, { type: "SHOW_ROUND_RESULT" });
        s = matchStep(s, { type: "ADVANCE_ROUND" });
    }

    const stats = computeStatistics(record(s));
    assert.equal(stats.roundsCompleted, 5);
    assert.equal(stats.noAnswers, 2);
    assert.equal(stats.totalGuesses, 13);
});

test("closest estimate uses actual error even when every tie-break is capped", () => {
    const rec = record(playMatch(newMatch(2, 22), (r, seat, q) =>
        String(q.canonicalKm * (102 + r + seat))));
    assert.deepEqual(computeStatistics(rec).bestAccuracy, [
        { playerId: 1, round: 1, errorHundredths: 1_010_000 }
    ]);
});
