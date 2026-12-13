// Turns what a player typed into a number of kilometres, or says why it is not one.
// A guess is a whole number: digits only, no decimals, signs, commas, units or exponents.

const WHOLE_NUMBER = /^\d+$/;
const LOOKS_DECIMAL = /^\d*[.,]\d*$/;

const fail = (code, message) => ({ ok: false, error: { code, message } });

/**
 * @param {unknown} rawInput the text exactly as typed
 * @returns {{ok: true, valueKm: number} | {ok: false, error: {code: string, message: string}}}
 */
export function parseGuess(rawInput) {
    const text = typeof rawInput === "string" ? rawInput.trim() : "";

    if (!text) {
        return fail("GUESS_EMPTY", "Enter a distance in kilometres.");
    }

    if (!WHOLE_NUMBER.test(text)) {
        return LOOKS_DECIMAL.test(text)
            ? fail("GUESS_NOT_WHOLE", "Whole kilometres only: no decimals or commas.")
            : fail("GUESS_FORMAT", "Digits only: no signs, units or letters.");
    }

    const valueKm = Number(text);

    if (!Number.isFinite(valueKm)) {
        return fail("GUESS_NOT_FINITE", "That number is too large.");
    }

    if (!Number.isSafeInteger(valueKm)) {
        return fail("GUESS_TOO_LARGE", "That number is too large to record accurately.");
    }

    return { ok: true, valueKm };
}
