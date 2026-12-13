// Completed-match history in LocalStorage, behind a small interface.
//
// Everything lives in ONE key as a versioned envelope:
//     { "version": 1, "matches": [ record, record, ... ] }
//
// Rules this module keeps:
//   - It never throws: every method returns { ok: true, ... } or { ok: false, error }.
//   - Records are validated on the way in AND on the way out. A malformed or duplicate
//     record is skipped and counted; it never breaks the records around it.
//   - It never overwrites an envelope it cannot read. A corrupt or newer-version envelope
//     makes save and delete refuse; only reset() (an explicit choice) clears it.
//   - A save or delete keeps every entry it did not touch, readable or not.
//   - A full or unavailable store is reported with a clear error code; the game goes on.

import { RECORD_SCHEMA_VERSION, validateRecord } from "../core/validateRecord.js";

export const HISTORY_KEY = "doori-match-history";
export const HISTORY_ENVELOPE_VERSION = 1;

const fail = (code, message) => ({ ok: false, error: { code, message } });

const UNAVAILABLE = () => fail("STORAGE_UNAVAILABLE", "Match history is not available in this browser.");

function isQuotaError(error) {
    return Boolean(error) && (
        error.name === "QuotaExceededError" ||
        error.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
        error.code === 22 ||
        error.code === 1014
    );
}

/**
 * @param {{storage: Storage | null | undefined, key?: string}} options storage is injected
 *        (window.localStorage in the browser, a fake in tests; null when it is unavailable)
 */
export function createMatchHistory({ storage, key = HISTORY_KEY } = {}) {
    /** Reads and parses the envelope. Never throws. */
    function readEnvelope() {
        if (!storage) return UNAVAILABLE();

        let text;

        try {
            text = storage.getItem(key);
        } catch {
            return UNAVAILABLE();
        }

        if (text === null || text === undefined) {
            return { ok: true, entries: [], exists: false };
        }

        let parsed;

        try {
            parsed = JSON.parse(text);
        } catch {
            return fail("HISTORY_CORRUPT", "The saved match history could not be read.");
        }

        if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed) || !Array.isArray(parsed.matches)) {
            return fail("HISTORY_CORRUPT", "The saved match history could not be read.");
        }

        if (parsed.version !== HISTORY_ENVELOPE_VERSION) {
            return fail(
                "HISTORY_UNSUPPORTED_VERSION",
                "The saved match history was written by a different version of the game."
            );
        }

        return { ok: true, entries: parsed.matches, exists: true };
    }

    /** Splits raw entries into valid records (first one per id wins) and a count of skipped ones. */
    function sortEntries(entries) {
        const matches = [];
        const seen = new Set();
        let skippedCount = 0;

        for (const entry of entries) {
            if (validateRecord(entry).length > 0 || seen.has(entry.id)) {
                skippedCount++;
                continue;
            }

            seen.add(entry.id);
            matches.push(entry);
        }

        matches.sort((a, b) => b.completedAt - a.completedAt);

        return { matches, skippedCount };
    }

    function writeEntries(entries) {
        try {
            storage.setItem(key, JSON.stringify({ version: HISTORY_ENVELOPE_VERSION, matches: entries }));
            return { ok: true };
        } catch (error) {
            return isQuotaError(error)
                ? fail("STORAGE_FULL", "Storage is full. Delete older matches to make room.")
                : UNAVAILABLE();
        }
    }

    return {
        /** @returns {{ok: true, matches: object[], skippedCount: number} | {ok: false, error: object}} newest first */
        load() {
            const envelope = readEnvelope();

            return envelope.ok ? { ok: true, ...sortEntries(envelope.entries) } : envelope;
        },

        /** @returns {{ok: true, record: object} | {ok: false, error: object}} */
        get(id) {
            const loaded = this.load();

            if (!loaded.ok) return loaded;

            const record = loaded.matches.find((match) => match.id === id);

            return record ? { ok: true, record } : fail("NOT_FOUND", "That match is not in the history.");
        },

        /**
         * Adds a completed match. Saving the same id twice is harmless: the second call
         * succeeds with `alreadySaved: true` and changes nothing.
         */
        save(record) {
            const problems = validateRecord(record);

            if (problems.length > 0) return fail("INVALID_RECORD", problems[0].message);

            const envelope = readEnvelope();

            if (!envelope.ok) return envelope;

            if (envelope.entries.some((entry) => entry && entry.id === record.id && validateRecord(entry).length === 0)) {
                return { ok: true, alreadySaved: true };
            }

            // Plain-object copy: the engine hands over a deep-frozen record.
            return writeEntries([...envelope.entries, JSON.parse(JSON.stringify(record))]);
        },

        /** Removes one match by id; every other entry, readable or not, is kept exactly as it was. */
        remove(id) {
            const envelope = readEnvelope();

            if (!envelope.ok) return envelope;

            const remaining = envelope.entries.filter((entry) => !(entry && entry.id === id && validateRecord(entry).length === 0));

            if (remaining.length === envelope.entries.length) {
                return fail("NOT_FOUND", "That match is not in the history.");
            }

            return writeEntries(remaining);
        },

        /** Deletes the whole history, including an unreadable envelope. Explicit user choice only. */
        reset() {
            if (!storage) return UNAVAILABLE();

            try {
                storage.removeItem(key);
                return { ok: true };
            } catch {
                return UNAVAILABLE();
            }
        }
    };
}

export { RECORD_SCHEMA_VERSION };
