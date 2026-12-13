import test from "node:test";
import assert from "node:assert/strict";

import { buildMatchRecord } from "../src/core/matchEngine.js";
import { validateRecord } from "../src/core/validateRecord.js";
import { newMatch, playMatch } from "./helpers.js";

const good = () => JSON.parse(JSON.stringify(
    buildMatchRecord(playMatch(newMatch(3, 5), (r, s, q) => String(q.canonicalKm + s)), { id: "abc", completedAt: 1790000000000 }).record
));

test("a freshly built record is valid", () => {
    assert.deepEqual(validateRecord(good()), []);
});

const breakers = {
    "wrong schema version": (r) => { r.schemaVersion = 2; },
    "missing id": (r) => { r.id = ""; },
    "non-numeric time": (r) => { r.completedAt = "yesterday"; },
    "one player": (r) => { r.players.length = 1; },
    "duplicate player id": (r) => { r.players[1].id = 1; },
    "four rounds": (r) => { r.rounds.pop(); },
    "round out of order": (r) => { r.rounds[1].round = 4; },
    "city without coordinates": (r) => { delete r.rounds[0].cityA.lat; },
    "fractional canonical distance": (r) => { r.rounds[0].canonicalKm = 12.5; },
    "missing result": (r) => { r.rounds[2].results.pop(); },
    "points above 100": (r) => { r.rounds[0].results[0].points = 101; },
    "unknown player in a result": (r) => { r.rounds[0].results[0].playerId = 9; },
    "repeated result": (r) => { r.rounds[0].results[1] = r.rounds[0].results[0]; },
    "repeated ranking entry": (r) => { r.ranking[1] = r.ranking[0]; },
    "repeated winner": (r) => { r.winnerIds = [1, 1]; },
    "ranking too short": (r) => { r.ranking.pop(); },
    "winner not a player": (r) => { r.winnerIds = [9]; },
    "no winners": (r) => { r.winnerIds = []; }
};

for (const [name, breakIt] of Object.entries(breakers)) {
    test(`rejects a record with ${name}`, () => {
        const record = good();
        breakIt(record);
        const problems = validateRecord(record);
        assert.ok(problems.length > 0);
        assert.ok(problems.every((p) => p.code === "INVALID_RECORD" && p.message.length > 0));
    });
}

test("rejects values that are not records at all", () => {
    for (const bad of [null, undefined, 5, "x", [], true]) assert.equal(validateRecord(bad).length, 1);
});
