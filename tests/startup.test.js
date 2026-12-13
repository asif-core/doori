import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { runStartup } from "../src/app/startup.js";
import { dataset } from "./helpers.js";

const outlineData = JSON.parse(readFileSync(new URL("../src/data/indiaOutline.json", import.meta.url), "utf8"));
const city = (id, lat, lon) => ({
    id, name: `City ${id}`, stateOrUT: "Goa", region: "West", lat, lon,
    source: { provider: "GeoNames", recordUrl: `https://www.geonames.org/${id}/` }
});

test("the real data starts cleanly: 100 cities, 4,950 pairs, a map", () => {
    const result = runStartup({ cityDataset: dataset, outlineData });

    assert.equal(result.ok, true);
    assert.equal(result.cities.length, 100);
    assert.equal(result.pairPool.length, 4950);
    assert.equal(result.mapAvailable, true);
    assert.equal(result.outline.length, 35);
    assert.deepEqual(result.problems, []);
});

test("invalid city data is fatal and reports CITY_DATA_INVALID", () => {
    const result = runStartup({ cityDataset: { cities: [city(1, 999, 70)] }, outlineData });

    assert.equal(result.ok, false);
    assert.equal(result.errors[0].code, "CITY_DATA_INVALID");
});

test("too few eligible pairs is fatal and says how many exist", () => {
    // Three cities in the same spot: no pair reaches the 10 km minimum except none.
    const result = runStartup({ cityDataset: { cities: [city(1, 15, 74), city(2, 15, 74.001), city(3, 15.001, 74)] }, outlineData });

    assert.equal(result.ok, false);
    assert.equal(result.errors[0].code, "PAIR_POOL_TOO_SMALL");
    assert.match(result.errors[0].message, /Only 0 eligible city pairs are available; at least 5 are needed\./);
});

test("a broken map outline is not fatal: the game starts without a map and records the problem", () => {
    const result = runStartup({ cityDataset: dataset, outlineData: { rings: [] } });

    assert.equal(result.ok, true);
    assert.equal(result.mapAvailable, false);
    assert.equal(result.outline, null);
    assert.equal(result.problems[0].code, "OUTLINE_INVALID");
});

test("nothing it is given can make it throw", () => {
    for (const input of [undefined, {}, { cityDataset: null }, { cityDataset: 5, outlineData: 7 }]) {
        const result = runStartup(input);

        assert.equal(result.ok, false);
        assert.ok(result.errors.length > 0);
    }
});
