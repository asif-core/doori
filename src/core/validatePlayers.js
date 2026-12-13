// Player-name rules for a match. Pure: no DOM, no storage.

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;
export const MAX_NAME_LENGTH = 20;

/** Trim, collapse inner whitespace, and use one Unicode form for comparison. */
export function normalizePlayerName(name) {
    return String(name ?? "")
        .normalize("NFC")
        .trim()
        .replace(/\s+/g, " ");
}

// Counted in code points, so an emoji or a Devanagari letter is not double-counted.
const lengthOf = (text) => Array.from(text).length;

/**
 * @param {unknown} rawNames
 * @returns {{ names: string[], errors: {code: string, index: number | null, message: string}[] }}
 */
export function validatePlayerNames(rawNames) {
    if (!Array.isArray(rawNames)) {
        return {
            names: [],
            errors: [{ code: "INVALID_INPUT", index: null, message: "Player names must be given as a list." }]
        };
    }

    const names = rawNames.map(normalizePlayerName);
    const errors = [];

    if (names.length < MIN_PLAYERS || names.length > MAX_PLAYERS) {
        errors.push({
            code: "PLAYER_COUNT",
            index: null,
            message: `A match needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players.`
        });
    }

    const firstSeenAt = new Map();

    names.forEach((name, index) => {
        const number = index + 1;

        if (!name) {
            errors.push({ code: "EMPTY_NAME", index, message: `Enter a name for player ${number}.` });
            return;
        }

        if (lengthOf(name) > MAX_NAME_LENGTH) {
            errors.push({
                code: "NAME_TOO_LONG",
                index,
                message: `Player ${number}’s name is longer than ${MAX_NAME_LENGTH} characters.`
            });
        }

        const key = name.toLowerCase();

        if (firstSeenAt.has(key)) {
            errors.push({
                code: "DUPLICATE_NAME",
                index,
                message: `Player ${number} has the same name as player ${firstSeenAt.get(key) + 1}. Give each player a different name.`
            });
        } else {
            firstSeenAt.set(key, index);
        }
    });

    return { names, errors };
}
