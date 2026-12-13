import test from "node:test";
import assert from "node:assert/strict";

import { MAX_NAME_LENGTH, normalizePlayerName, validatePlayerNames } from "../src/core/validatePlayers.js";

const codes = (result) => result.errors.map((error) => error.code);

test("accepts two to four distinct names and returns them normalised", () => {
    const result = validatePlayerNames(["  Asif ", "Piyush", "Mira   K"]);
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.names, ["Asif", "Piyush", "Mira K"]);
});

test("rejects empty and whitespace-only names and says which player", () => {
    const result = validatePlayerNames(["Asif", "   "]);
    assert.deepEqual(codes(result), ["EMPTY_NAME"]);
    assert.equal(result.errors[0].index, 1);
    assert.equal(result.errors[0].message, "Enter a name for player 2.");
});

test("accepts exactly 20 characters and rejects 21", () => {
    assert.deepEqual(validatePlayerNames(["a".repeat(MAX_NAME_LENGTH), "b"]).errors, []);
    assert.deepEqual(codes(validatePlayerNames(["a".repeat(MAX_NAME_LENGTH + 1), "b"])), ["NAME_TOO_LONG"]);
});

test("counts emoji and Devanagari as characters a person sees", () => {
    assert.deepEqual(validatePlayerNames(["\u{1F600}".repeat(20), "b"]).errors, []);
    assert.deepEqual(validatePlayerNames(["\u0926\u0942\u0930\u0940", "Asif"]).errors, []);
});

test("duplicates are rejected ignoring case, outer spaces and repeated inner spaces", () => {
    const result = validatePlayerNames(["Asif", " asif ", "Mira K", "mira   k"]);
    assert.deepEqual(codes(result), ["DUPLICATE_NAME", "DUPLICATE_NAME"]);
    assert.deepEqual(result.errors.map((e) => e.index), [1, 3]);
});

test("rejects fewer than two or more than four players", () => {
    assert.deepEqual(codes(validatePlayerNames(["Asif"])), ["PLAYER_COUNT"]);
    assert.deepEqual(codes(validatePlayerNames(["a", "b", "c", "d", "e"])), ["PLAYER_COUNT"]);
});

test("rejects input that is not a list, and normalises missing values", () => {
    assert.deepEqual(codes(validatePlayerNames("Asif")), ["INVALID_INPUT"]);
    assert.equal(normalizePlayerName(undefined), "");
});
