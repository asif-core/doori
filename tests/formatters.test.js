import test from "node:test";
import assert from "node:assert/strict";

import { joinNames, initialOf, formatDistance, formatKm, formatNumber, formatPercent, formatPercentHundredths } from "../src/ui/formatters.js";

test("distances are whole kilometres with Indian digit grouping", () => {
    assert.equal(formatDistance(889), "889 km");
    assert.equal(formatDistance(1153), "1,153 km");
    assert.equal(formatDistance(100000), "1,00,000 km");
    assert.equal(formatKm(3086), "3,086 KM");
    assert.equal(formatNumber(28.4), "28");
});

test("percentages keep two decimals", () => {
    assert.equal(formatPercentHundredths(3251), "32.51%");
    assert.equal(formatPercentHundredths(0), "0.00%");
    assert.equal(formatPercent(7.1428), "7.14%");
});

test("joinNames reads naturally for one to four names", () => {
    assert.equal(joinNames(["Asif"]), "Asif");
    assert.equal(joinNames(["Asif", "Mira"]), "Asif and Mira");
    assert.equal(joinNames(["Asif", "Mira", "Piyush"]), "Asif, Mira and Piyush");
    assert.equal(joinNames([]), "");
});

test("initialOf takes one whole character, upper-cased", () => {
    assert.equal(initialOf("asif"), "A");
    assert.equal(initialOf("  mira "), "M");
    assert.equal(initialOf("दीपक"), "द");
    assert.equal(initialOf("😀 smile"), "😀");
    assert.equal(initialOf("", "1"), "1");
    assert.equal(initialOf(undefined), "?");
});
