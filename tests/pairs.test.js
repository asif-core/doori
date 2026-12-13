import test from "node:test";
import assert from "node:assert/strict";

import { buildPairPool, MIN_PAIR_KM, selectPairs } from "../src/core/pairs.js";
import { deepFreeze } from "../src/core/freeze.js";
import { dataset, cities, pairPool, seeded } from "./helpers.js";

const key = (pair) => `${pair.cityAId}-${pair.cityBId}`;

test("the pool holds every unordered pair of the 100 cities once", () => {
    assert.equal(pairPool.length, 4950);
    assert.equal(pairPool.length, dataset.metadata.pairAudit.rawUnorderedPairCount);
    assert.equal(new Set(pairPool.map(key)).size, 4950);
    assert.ok(pairPool.every((pair) => pair.cityAId < pair.cityBId));
});

test("no pair is closer than the cutoff, and a larger cutoff removes pairs", () => {
    assert.ok(pairPool.every((pair) => pair.rawKm >= MIN_PAIR_KM));
    assert.ok(buildPairPool(cities, { minKm: 1000 }).length < pairPool.length);
    assert.ok(buildPairPool(cities, { minKm: 1000 }).every((pair) => pair.rawKm >= 1000));
});

test("selects five distinct pairs from the pool", () => {
    const result = selectPairs(pairPool, 5, seeded(7));
    assert.equal(result.ok, true);
    assert.equal(result.pairs.length, 5);
    assert.equal(new Set(result.pairs.map(key)).size, 5);
    assert.ok(result.pairs.every((pair) => pairPool.includes(pair)));
});

test("the same random sequence always draws the same pairs; another differs", () => {
    const a = selectPairs(pairPool, 5, seeded(3)).pairs.map(key);
    assert.deepEqual(selectPairs(pairPool, 5, seeded(3)).pairs.map(key), a);
    assert.notDeepEqual(selectPairs(pairPool, 5, seeded(4)).pairs.map(key), a);
});

test("a city may appear in several pairs, but never the same unordered pair twice", () => {
    let repeatedCity = false;

    for (let seed = 1; seed <= 400; seed++) {
        const pairs = selectPairs(pairPool, 5, seeded(seed)).pairs;
        assert.equal(new Set(pairs.map(key)).size, 5);
        const ids = pairs.flatMap((p) => [p.cityAId, p.cityBId]);
        if (new Set(ids).size < ids.length) repeatedCity = true;
    }

    assert.equal(repeatedCity, true, "some draw should reuse a city in a different pair");
});

test("every pair is equally likely: draws spread across the whole pool", () => {
    const seen = new Set();
    for (let seed = 1; seed <= 600; seed++) selectPairs(pairPool, 5, seeded(seed)).pairs.forEach((p) => seen.add(key(p)));
    assert.ok(seen.size > 2000, `only ${seen.size} distinct pairs seen`);
});

test("rejects a random function that leaves [0, 1)", () => {
    for (const bad of [() => 1, () => -0.1, () => NaN, () => "0.5", () => undefined]) {
        const result = selectPairs(pairPool, 5, bad);
        assert.equal(result.ok, false);
        assert.equal(result.error.code, "INVALID_RANDOM");
    }
});

test("rejects a pool that is too small and bad inputs", () => {
    assert.equal(selectPairs(pairPool.slice(0, 3), 5, seeded(1)).error.code, "PAIR_POOL_TOO_SMALL");
    assert.equal(selectPairs(null, 5, seeded(1)).error.code, "INVALID_INPUT");
    assert.equal(selectPairs(pairPool, 0, seeded(1)).error.code, "INVALID_INPUT");
    assert.equal(selectPairs(pairPool, 5, null).error.code, "INVALID_INPUT");
});

test("does not change the pool it draws from", () => {
    const frozen = deepFreeze(pairPool.map((pair) => ({ ...pair })));
    assert.equal(selectPairs(frozen, 5, seeded(9)).ok, true);
});
