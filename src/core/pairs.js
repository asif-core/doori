// The pool of city pairs a match can draw from, and the draw itself.
// Pure: randomness arrives as an argument so tests can replay a draw exactly.

import { haversineKm } from "./distance.js";

/** Pairs closer than this (raw, unrounded) are never offered (dataset policy). */
export const MIN_PAIR_KM = 10;

/** Every match has exactly this many rounds. */
export const ROUNDS_PER_MATCH = 5;

const fail = (code, message) => ({ ok: false, error: { code, message } });

/**
 * Every unordered pair of cities once (cityAId < cityBId) whose raw distance
 * is at least minKm. Built once at startup, never per round.
 */
export function buildPairPool(cities, { minKm = MIN_PAIR_KM } = {}) {
    const sorted = [...cities].sort((a, b) => a.id - b.id);
    const pool = [];

    for (let i = 0; i < sorted.length; i++) {
        for (let j = i + 1; j < sorted.length; j++) {
            const rawKm = haversineKm(sorted[i], sorted[j]);

            if (rawKm >= minKm) {
                pool.push({ cityAId: sorted[i].id, cityBId: sorted[j].id, rawKm });
            }
        }
    }

    return pool;
}

/**
 * Draws `count` distinct pairs with a partial Fisher-Yates shuffle.
 * A city may appear in several pairs; one unordered pair never appears twice.
 *
 * @param {{cityAId: number, cityBId: number, rawKm: number}[]} pool
 * @param {number} count
 * @param {() => number} random returns a number in [0, 1)
 */
export function selectPairs(pool, count, random) {
    if (!Array.isArray(pool) || !Number.isInteger(count) || count < 1 || typeof random !== "function") {
        return fail("INVALID_INPUT", "selectPairs needs a pool, a positive count and a random function.");
    }

    if (pool.length < count) {
        return fail(
            "PAIR_POOL_TOO_SMALL",
            `Only ${pool.length} eligible city pairs are available; at least ${count} are needed.`
        );
    }

    const items = [...pool];
    const pairs = [];

    for (let k = 0; k < count; k++) {
        const r = random();

        if (typeof r !== "number" || !(r >= 0 && r < 1)) {
            return fail("INVALID_RANDOM", "The random function must return a number from 0 up to, but not including, 1.");
        }

        const j = k + Math.floor(r * (items.length - k));
        [items[k], items[j]] = [items[j], items[k]];
        pairs.push(items[k]);
    }

    return { ok: true, pairs };
}
