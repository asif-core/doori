import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { loadOutline } from "../src/data/mapRepository.js";
import { isDeepFrozen } from "./helpers.js";

const outline = JSON.parse(readFileSync(new URL("../src/data/indiaOutline.json", import.meta.url), "utf8"));

// A small valid ring: a square of four corners plus the closing point (5 points, 10 numbers).
const square = [70, 10, 80, 10, 80, 20, 70, 20, 70, 10];

test("the bundled outline has 35 rings, each closed and inside India's surroundings", () => {
    const result = loadOutline(outline);

    assert.equal(result.ok, true);
    assert.equal(result.rings.length, 35);

    for (const ring of result.rings) {
        assert.equal(ring.length % 2, 0);
        assert.deepEqual(ring.slice(0, 2), ring.slice(-2));

        for (let i = 0; i < ring.length; i += 2) {
            assert.ok(ring[i] >= 60 && ring[i] <= 100, `longitude ${ring[i]} is out of bounds`);
            assert.ok(ring[i + 1] >= 0 && ring[i + 1] <= 40, `latitude ${ring[i + 1]} is out of bounds`);
        }
    }
});

test("every real city lies inside the bounds of the outline", () => {
    const { rings } = loadOutline(outline);
    const lons = rings.flatMap((ring) => ring.filter((_, i) => i % 2 === 0));
    const lats = rings.flatMap((ring) => ring.filter((_, i) => i % 2 === 1));
    const cities = JSON.parse(readFileSync(new URL("../src/data/cities.json", import.meta.url), "utf8")).cities;

    for (const city of cities) {
        assert.ok(city.lon >= Math.min(...lons) && city.lon <= Math.max(...lons), `${city.name} longitude`);
        assert.ok(city.lat >= Math.min(...lats) && city.lat <= Math.max(...lats), `${city.name} latitude`);
    }
});

test("the returned rings are deeply frozen copies", () => {
    const data = { rings: [square] };
    const result = loadOutline(data);

    assert.equal(isDeepFrozen(result.rings), true);
    assert.notEqual(result.rings[0], data.rings[0]);
});

test("rejects missing or empty ring lists", () => {
    for (const bad of [null, undefined, {}, { rings: [] }, { rings: "no" }, 7]) {
        const result = loadOutline(bad);

        assert.equal(result.ok, false);
        assert.equal(result.error.code, "OUTLINE_INVALID");
    }
});

test("rejects a ring that is not closed", () => {
    const open = [70, 10, 80, 10, 80, 20, 70, 20, 71, 11];
    const result = loadOutline({ rings: [square, open] });

    assert.equal(result.ok, false);
    assert.match(result.error.message, /Ring 2 is not closed/);
});

test("rejects a ring with an odd number of coordinates, too few points, or non-numbers", () => {
    assert.equal(loadOutline({ rings: [[70, 10, 80, 10, 80, 20, 70, 20, 70]] }).ok, false);
    assert.equal(loadOutline({ rings: [[70, 10, 80, 10, 70, 10]] }).ok, false);
    assert.equal(loadOutline({ rings: [[70, 10, 80, 10, 80, 20, 70, 20, "70", 10]] }).ok, false);
    assert.equal(loadOutline({ rings: [[70, 10, 80, 10, 80, 20, 70, 20, NaN, 10]] }).ok, false);
});

test("rejects points outside the bounds, such as swapped longitude and latitude", () => {
    const swapped = [10, 70, 10, 80, 20, 80, 20, 70, 10, 70];
    const result = loadOutline({ rings: [swapped] });

    assert.equal(result.ok, false);
    assert.match(result.error.message, /outside/);
});
