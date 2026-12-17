import test from "node:test";
import assert from "node:assert/strict";

import {
    NO_ANSWER_TIE_BREAK_HUNDREDTHS, addScores, createStandings, pointsFor, rankPlayers,
    scorePlayer, scoreRound, tieBreakHundredths
} from "../src/core/scoring.js";
import { deepFreeze } from "../src/core/freeze.js";

test("an exact guess scores 100 and is marked exact", () => {
    const s = scorePlayer(889, 2, 889);
    assert.equal(s.points, 100);
    assert.equal(s.exact, true);
    assert.equal(s.errorPercent, 0);
    assert.equal(s.tieBreakHundredths, 0);
});

test("a non-exact guess never scores more than 99, and the floor is 0", () => {
    assert.equal(pointsFor(890, 889), 99);
    assert.equal(pointsFor(889 * 2, 889), 0);
    assert.equal(pointsFor(0, 889), 0);
    assert.equal(pointsFor(10 ** 9, 889), 0);
});

test("worked examples", () => {
    // D = 889: 600 is 32.51% off, 1000 is 12.49% off
    assert.equal(pointsFor(600, 889), 67);
    assert.equal(pointsFor(1000, 889), 88);
    assert.equal(scorePlayer(889, 1, 600).differenceKm, 289);
    assert.equal(scorePlayer(889, 1, 600).tieBreakHundredths, 3251);
    assert.equal(scorePlayer(889, 1, 1000).tieBreakHundredths, 1249);
});

test("the tie-break rounds half-up to hundredths of a percent", () => {
    assert.equal(tieBreakHundredths(1012.35, 1000), 124);
});

test("points equal exact half-up rounding of 100 minus the percentage error", () => {
    let cases = 0;

    for (let D = 28; D <= 3090; D += 13) {
        for (let G = 0; G <= 7000; G += 11) {
            if (G === D) continue;

            const diff = Math.abs(G - D);
            // 100 - 100*diff/D as an exact fraction over D, rounded half up, then clamped
            const exact = Math.floor((2 * (100 * D - 100 * diff) + D) / (2 * D));
            const expected = Math.max(0, Math.min(99, exact));

            assert.equal(pointsFor(G, D), expected, `G=${G} D=${D}`);
            cases++;
        }
    }

    assert.ok(cases > 50000);
});

test("tie-break hundredths equal exact half-up rounding, capped at 10,000.00%", () => {
    let cases = 0;

    for (let D = 28; D <= 3090; D += 17) {
        for (let G = 0; G <= 9000; G += 7) {
            const diff = Math.abs(G - D);
            const exact = Math.floor((2 * diff * 10000 + D) / (2 * D));
            const expected = Math.min(exact, 1000000);

            assert.equal(tieBreakHundredths(G, D), expected, `G=${G} D=${D}`);
            cases++;
        }
    }

    assert.ok(cases > 50000);
});

test("half-cent errors round up, which is what the epsilon is for", () => {
    // D = 800, G = 801 -> error exactly 0.125% -> 12.5 hundredths -> rounds up to 13
    assert.equal(tieBreakHundredths(801, 800), 13);
    // D = 1600, G = 1601 -> 0.0625% -> 6.25 hundredths -> 6
    assert.equal(tieBreakHundredths(1601, 1600), 6);
});

test("a no-answer round scores 0 and counts as the worst possible error", () => {
    const s = scorePlayer(889, 3, null);
    assert.deepEqual(s, {
        playerId: 3, guessKm: null, differenceKm: null, errorPercent: null,
        tieBreakHundredths: NO_ANSWER_TIE_BREAK_HUNDREDTHS, points: 0, exact: false
    });
    assert.equal(NO_ANSWER_TIE_BREAK_HUNDREDTHS, 1000000);
});

test("scoreRound scores guesses in the order given", () => {
    const scores = scoreRound({ canonicalKm: 500 }, [
        { playerId: 1, valueKm: 500 }, { playerId: 2, valueKm: null }, { playerId: 3, valueKm: 250 }
    ]);
    assert.deepEqual(scores.map((s) => s.playerId), [1, 2, 3]);
    assert.deepEqual(scores.map((s) => s.points), [100, 0, 50]);
});

test("addScores returns new standings and leaves the old ones alone", () => {
    const players = [{ id: 1 }, { id: 2 }];
    const before = deepFreeze(createStandings(players));
    const after = addScores(before, [
        { playerId: 1, points: 80, tieBreakHundredths: 2000 },
        { playerId: 2, points: 0, tieBreakHundredths: 1000000 }
    ]);

    assert.deepEqual(after, [
        { playerId: 1, totalPoints: 80, cumulativeErrorHundredths: 2000 },
        { playerId: 2, totalPoints: 0, cumulativeErrorHundredths: 1000000 }
    ]);
    assert.deepEqual(before.map((s) => s.totalPoints), [0, 0]);
});

const stand = (playerId, totalPoints, cumulativeErrorHundredths) => ({ playerId, totalPoints, cumulativeErrorHundredths });

test("ranking: most points first, then lowest cumulative error", () => {
    const ranked = rankPlayers([stand(1, 300, 5000), stand(2, 300, 4000), stand(3, 350, 9000)]);
    assert.deepEqual(ranked.map((r) => [r.playerId, r.rank]), [[3, 1], [2, 2], [1, 3]]);
});

test("ranking: equal players share a rank and the next rank is skipped", () => {
    const ranked = rankPlayers([stand(1, 300, 5000), stand(2, 300, 5000), stand(3, 100, 100)]);
    assert.deepEqual(ranked.map((r) => [r.playerId, r.rank]), [[1, 1], [2, 1], [3, 3]]);
});

test("ranking: a three-way tie shares first, equal players keep seat order", () => {
    const ranked = rankPlayers([stand(3, 200, 10), stand(1, 200, 10), stand(2, 200, 10)]);
    assert.deepEqual(ranked.map((r) => [r.playerId, r.rank]), [[1, 1], [2, 1], [3, 1]]);
});
