import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { loadCities } from "../src/data/cityRepository.js";
import { isDeepFrozen } from "./helpers.js";

const real = JSON.parse(readFileSync(new URL("../src/data/cities.json", import.meta.url), "utf8"));

const makeCity = (id, overrides = {}) => ({
    id,
    name: `City ${id}`,
    stateOrUT: "Goa",
    region: "West",
    lat: 15 + id / 10,
    lon: 74,
    source: { provider: "GeoNames", recordUrl: `https://www.geonames.org/${id}/` },
    ...overrides
});

test("loads the bundled dataset: 100 cities, each with exactly the six runtime fields", () => {
    const result = loadCities(real);

    assert.equal(result.ok, true);
    assert.equal(result.cities.length, 100);

    for (const city of result.cities) {
        assert.deepEqual(Object.keys(city).sort(), ["id", "lat", "lon", "name", "region", "stateOrUT"]);
    }
});

test("research and provenance fields are left behind", () => {
    const [city] = loadCities({ cities: [makeCity(1, { formerName: "Old Name" })] }).cities;

    assert.equal("source" in city, false);
    assert.equal("formerName" in city, false);
});

test("the returned cities are deeply frozen", () => {
    const { cities } = loadCities(real);

    assert.equal(isDeepFrozen(cities), true);
    assert.throws(() => { "use strict"; cities[0].name = "Changed"; }, TypeError);
});

test("an invalid dataset returns CITY_DATA_INVALID errors and no cities", () => {
    const result = loadCities({ cities: [makeCity(1, { lat: 999 })] });

    assert.equal(result.ok, false);
    assert.equal("cities" in result, false);
    assert.ok(result.errors.length > 0);
    assert.ok(result.errors.every((error) => error.code === "CITY_DATA_INVALID" && typeof error.message === "string"));
});

test("non-objects are rejected without throwing", () => {
    for (const value of [null, undefined, 42, "cities", []]) {
        assert.equal(loadCities(value).ok, false);
    }
});

test("the source reference is required (FR-03)", () => {
    const result = loadCities({ cities: [makeCity(1, { source: undefined })] });

    assert.equal(result.ok, false);
    assert.match(result.errors[0].message, /source/i);
});
