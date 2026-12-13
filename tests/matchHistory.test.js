import test from "node:test";
import assert from "node:assert/strict";

import { HISTORY_KEY, createMatchHistory } from "../src/storage/matchHistory.js";
import { completedRecord, createMemoryStorage, quotaError } from "./helpers.js";

const envelope = (matches, version = 1) => JSON.stringify({ version, matches });
const stored = (storage) => JSON.parse(storage.data.get(HISTORY_KEY));

test("an empty store loads as an empty history", () => {
    const history = createMatchHistory({ storage: createMemoryStorage() });

    assert.deepEqual(history.load(), { ok: true, matches: [], skippedCount: 0 });
});

test("save writes one versioned envelope under one key", () => {
    const storage = createMemoryStorage();
    const history = createMatchHistory({ storage });
    const record = completedRecord();

    assert.deepEqual(history.save(record), { ok: true });
    assert.deepEqual([...storage.data.keys()], [HISTORY_KEY]);
    assert.equal(stored(storage).version, 1);
    assert.deepEqual(stored(storage).matches, [record]);
});

test("a saved match can be loaded and fetched by id", () => {
    const history = createMatchHistory({ storage: createMemoryStorage() });
    const record = completedRecord();

    history.save(record);

    assert.deepEqual(history.load().matches, [record]);
    assert.deepEqual(history.get(record.id), { ok: true, record });
    assert.equal(history.get("nope").error.code, "NOT_FOUND");
});

test("matches load newest first", () => {
    const history = createMatchHistory({ storage: createMemoryStorage() });
    const older = completedRecord({}, 1);
    const newer = completedRecord({}, 2);

    history.save(older);
    history.save(newer);

    assert.deepEqual(history.load().matches.map((m) => m.id), [newer.id, older.id]);
});

test("saving the same id twice is harmless and stores one copy", () => {
    const storage = createMemoryStorage();
    const history = createMatchHistory({ storage });
    const record = completedRecord();

    history.save(record);

    assert.deepEqual(history.save(record), { ok: true, alreadySaved: true });
    assert.equal(stored(storage).matches.length, 1);
});

test("an invalid record is refused and nothing is written", () => {
    const storage = createMemoryStorage();
    const history = createMatchHistory({ storage });
    const result = history.save({ ...completedRecord(), players: [] });

    assert.equal(result.ok, false);
    assert.equal(result.error.code, "INVALID_RECORD");
    assert.equal(storage.data.size, 0);
});

test("malformed and duplicate records are skipped and counted, the rest still load", () => {
    const good = completedRecord({}, 1);
    const other = completedRecord({}, 2);
    const broken = { ...completedRecord({}, 3), rounds: [] };
    const duplicate = { ...completedRecord({}, 4), id: good.id };
    const storage = createMemoryStorage({ [HISTORY_KEY]: envelope([good, broken, "junk", null, duplicate, other]) });
    const result = createMatchHistory({ storage }).load();

    assert.equal(result.ok, true);
    assert.equal(result.skippedCount, 4);
    assert.deepEqual(result.matches.map((m) => m.id).sort(), [good.id, other.id].sort());
});

test("saving keeps unreadable entries it did not touch", () => {
    const good = completedRecord({}, 1);
    const storage = createMemoryStorage({ [HISTORY_KEY]: envelope([good, { broken: true }]) });
    const history = createMatchHistory({ storage });

    history.save(completedRecord({}, 2));

    assert.equal(stored(storage).matches.length, 3);
    assert.deepEqual(stored(storage).matches[1], { broken: true });
    assert.equal(history.load().skippedCount, 1);
});

test("remove deletes exactly one match and keeps everything else", () => {
    const a = completedRecord({}, 1);
    const b = completedRecord({}, 2);
    const storage = createMemoryStorage({ [HISTORY_KEY]: envelope([a, { broken: true }, b]) });
    const history = createMatchHistory({ storage });

    assert.deepEqual(history.remove(a.id), { ok: true });
    assert.deepEqual(stored(storage).matches, [{ broken: true }, b]);
    assert.equal(history.remove(a.id).error.code, "NOT_FOUND");
});

for (const [name, text, code] of [
    ["not JSON", "{oops", "HISTORY_CORRUPT"],
    ["JSON but not an envelope", "[1,2,3]", "HISTORY_CORRUPT"],
    ["an envelope without a matches array", JSON.stringify({ version: 1 }), "HISTORY_CORRUPT"],
    ["a newer version", envelope([], 2), "HISTORY_UNSUPPORTED_VERSION"],
    ["a missing version", JSON.stringify({ matches: [] }), "HISTORY_UNSUPPORTED_VERSION"]
]) {
    test(`an envelope that is ${name} is never overwritten`, () => {
        const storage = createMemoryStorage({ [HISTORY_KEY]: text });
        const history = createMatchHistory({ storage });

        assert.equal(history.load().error.code, code);
        assert.equal(history.save(completedRecord()).error.code, code);
        assert.equal(history.remove("x").error.code, code);
        assert.equal(storage.data.get(HISTORY_KEY), text, "the stored text must be untouched");
    });
}

test("reset clears everything, including an unreadable envelope", () => {
    const storage = createMemoryStorage({ [HISTORY_KEY]: "{oops" });
    const history = createMatchHistory({ storage });

    assert.deepEqual(history.reset(), { ok: true });
    assert.equal(storage.data.size, 0);
    assert.deepEqual(history.load(), { ok: true, matches: [], skippedCount: 0 });
});

test("a full store reports STORAGE_FULL and keeps the old data", () => {
    const old = completedRecord({}, 1);
    const storage = createMemoryStorage({ [HISTORY_KEY]: envelope([old]) }, { setItem: quotaError() });
    const history = createMatchHistory({ storage });
    const result = history.save(completedRecord({}, 2));

    assert.equal(result.error.code, "STORAGE_FULL");
    assert.deepEqual(stored(storage).matches, [old]);
});

test("unavailable storage reports STORAGE_UNAVAILABLE from every method and never throws", () => {
    for (const storage of [null, undefined, createMemoryStorage({}, { getItem: true, setItem: true, removeItem: true })]) {
        const history = createMatchHistory({ storage });

        assert.equal(history.load().error.code, "STORAGE_UNAVAILABLE");
        assert.equal(history.get("x").error.code, "STORAGE_UNAVAILABLE");
        assert.equal(history.save(completedRecord()).error.code, "STORAGE_UNAVAILABLE");
        assert.equal(history.remove("x").error.code, "STORAGE_UNAVAILABLE");
        assert.equal(history.reset().error.code, "STORAGE_UNAVAILABLE");
    }
});

test("a write that throws something other than a quota error reports STORAGE_UNAVAILABLE", () => {
    const storage = createMemoryStorage({}, { setItem: new Error("denied") });

    assert.equal(createMatchHistory({ storage }).save(completedRecord()).error.code, "STORAGE_UNAVAILABLE");
});

test("the engine's frozen record can be saved", () => {
    const record = completedRecord();
    const storage = createMemoryStorage();

    assert.equal(createMatchHistory({ storage }).save(Object.freeze(record)).ok, true);
});

test("a corrupt entry with the same id cannot mask a new save", () => {
    const record = completedRecord();
    const broken = { id: record.id };
    const storage = createMemoryStorage({ [HISTORY_KEY]: envelope([broken]) });
    const history = createMatchHistory({ storage });
    assert.deepEqual(history.save(record), { ok: true });
    assert.deepEqual(history.load().matches, [record]);
    assert.deepEqual(stored(storage).matches[0], broken);
});
