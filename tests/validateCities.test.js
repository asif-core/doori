import test from "node:test";
import assert from "node:assert/strict";

import { validateCityDataset } from "../src/core/validateCities.js";

const makeCity = (overrides = {}) => ({
    id: 1,
    name: "Warangal",
    stateOrUT: "Telangana",
    region: "South",
    lat: 18,
    lon: 79.58333,
    source: { provider: "GeoNames", recordUrl: "https://www.geonames.org/1/" },
    ...overrides
});

test("accepts a valid city dataset", () => {
    const dataset = {
        cities: [makeCity()]
    };

    assert.deepEqual(validateCityDataset(dataset), []);
});

test("rejects a dataset without a cities array", () => {
    const errors = validateCityDataset({});

    assert.ok(errors.length > 0);
});

test("detects duplicate city IDs", () => {
    const dataset = {
        cities: [
            makeCity(),
            makeCity({ name: "Hyderabad" })
        ]
    };

    const errors = validateCityDataset(dataset);

    assert.ok(errors.some(error => error.includes("duplicate city ID")));
});

test("detects invalid coordinates", () => {
    const dataset = {
        cities: [
            makeCity({ lat: 95 })
        ]
    };

    const errors = validateCityDataset(dataset);

    assert.ok(errors.some(error => error.includes("invalid latitude")));
});
test("detects a missing or empty source reference", () => {
    const noSource = makeCity({ source: undefined });
    const emptyUrl = makeCity({ id: 2, name: "Hyderabad", source: { provider: "GeoNames", recordUrl: "  " } });
    const errors = validateCityDataset({ cities: [noSource, emptyUrl] });

    assert.equal(errors.filter((error) => error.includes("missing source reference")).length, 2);
});
