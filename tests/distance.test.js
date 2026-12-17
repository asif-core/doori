import test from "node:test";
import assert from "node:assert/strict";

import { EARTH_RADIUS_KM, haversineKm, roundToWholeKm } from "../src/core/distance.js";
import { cities, dataset } from "./helpers.js";

const byName = (name) => cities.find((city) => city.name === name);
const near = (actual, expected, tolerance) =>
    assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);

test("distance from a point to itself is zero", () => {
    assert.equal(haversineKm({ lat: 18, lon: 79.58333 }, { lat: 18, lon: 79.58333 }), 0);
});

test("distance is the same in both directions", () => {
    const a = byName("Leh"), b = byName("Thiruvananthapuram");
    assert.equal(haversineKm(a, b), haversineKm(b, a));
});

test("one degree of latitude is 2*pi*R/360 km", () => {
    near(haversineKm({ lat: 10, lon: 77 }, { lat: 11, lon: 77 }), (EARTH_RADIUS_KM * Math.PI) / 180, 1e-9);
});

test("opposite points on the equator are half the circumference apart", () => {
    near(haversineKm({ lat: 0, lon: 0 }, { lat: 0, lon: 180 }), Math.PI * EARTH_RADIUS_KM, 1e-6);
});

test("matches the audited distances stored in the dataset metadata", () => {
    const { minimumEligiblePair, maximumEligiblePair } = dataset.metadata.pairAudit;

    for (const audited of [minimumEligiblePair, maximumEligiblePair]) {
        const a = cities.find((city) => city.id === audited.cityAId);
        const b = cities.find((city) => city.id === audited.cityBId);
        near(haversineKm(a, b), audited.rawDistanceKm, 1e-6);
        assert.equal(audited.canonicalDistanceKm, roundToWholeKm(audited.rawDistanceKm));
    }
});

test("rejects points without numeric coordinates", () => {
    assert.throws(() => haversineKm({ lat: "18", lon: 79 }, { lat: 18, lon: 79 }), TypeError);
    assert.throws(() => haversineKm(null, { lat: 18, lon: 79 }), TypeError);
});

test("the canonical distance is the nearest whole kilometre", () => {
    assert.equal(roundToWholeKm(28.3), 28);
    assert.equal(roundToWholeKm(889.5), 890);
    assert.equal(roundToWholeKm(889.49), 889);
    assert.equal(roundToWholeKm(3085.8), 3086);
});
