import test from "node:test";
import assert from "node:assert/strict";

import { parseGuess } from "../src/core/validateGuess.js";

test("accepts whole numbers, including zero and leading zeros", () => {
    assert.deepEqual(parseGuess("0"), { ok: true, valueKm: 0 });
    assert.deepEqual(parseGuess("12"), { ok: true, valueKm: 12 });
    assert.deepEqual(parseGuess("007"), { ok: true, valueKm: 7 });
    assert.deepEqual(parseGuess("  1500  "), { ok: true, valueKm: 1500 });
    assert.deepEqual(parseGuess("99999999999"), { ok: true, valueKm: 99999999999 });
});

test("empty, spaces-only and non-string input is GUESS_EMPTY", () => {
    for (const bad of ["", "   ", "\t\n", undefined, null, 12, {}]) {
        assert.equal(parseGuess(bad).error.code, "GUESS_EMPTY", String(bad));
    }
});

test("decimals and commas get the friendly whole-number message", () => {
    for (const bad of ["12.5", ".5", "5.", "1,200", "1,5", ","]) {
        const result = parseGuess(bad);
        assert.equal(result.ok, false, bad);
        assert.equal(result.error.code, "GUESS_NOT_WHOLE", bad);
        assert.equal(result.error.message, "Whole kilometres only: no decimals or commas.");
    }
});

test("signs, units, exponents, hexadecimal and words are GUESS_FORMAT", () => {
    for (const bad of ["-1", "+7", "1e3", "0x10", "1200 km", "12 3", "NaN", "Infinity", "abc", "1_000", "１２"]) {
        const result = parseGuess(bad);
        assert.equal(result.ok, false, bad);
        assert.equal(result.error.code, "GUESS_FORMAT", bad);
    }
});

test("a number too large to be finite is GUESS_NOT_FINITE", () => {
    const result = parseGuess("9".repeat(400));
    assert.equal(result.ok, false);
    assert.equal(result.error.code, "GUESS_NOT_FINITE");
});

test("never rounds a typed integer into a different guess", () => {
    assert.equal(parseGuess("9007199254740993").error.code, "GUESS_TOO_LARGE");
});
