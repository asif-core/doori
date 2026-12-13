// Validates the bundled India outline. A problem here never blocks the game:
// the reveal screen simply shows the distance as text instead of a map.

import { deepFreeze } from "../core/freeze.js";

// Generous bounds around India, in degrees, to catch a swapped or corrupted file.
const LON = [60, 100];
const LAT = [0, 40];

/**
 * @param {unknown} data the parsed indiaOutline.json
 * @returns {{ok: true, rings: number[][]} | {ok: false, error: {code: string, message: string}}}
 */
export function loadOutline(data) {
    const fail = (message) => ({ ok: false, error: { code: "OUTLINE_INVALID", message } });

    if (!data || typeof data !== "object" || !Array.isArray(data.rings) || data.rings.length === 0) {
        return fail("The map outline has no rings.");
    }

    for (const [index, ring] of data.rings.entries()) {
        if (!Array.isArray(ring) || ring.length < 8 || ring.length % 2 !== 0 || !ring.every(Number.isFinite)) {
            return fail(`Ring ${index + 1} is not a list of coordinate pairs.`);
        }

        const last = ring.length - 2;

        if (ring[0] !== ring[last] || ring[1] !== ring[last + 1]) {
            return fail(`Ring ${index + 1} is not closed.`);
        }

        for (let i = 0; i < ring.length; i += 2) {
            if (ring[i] < LON[0] || ring[i] > LON[1] || ring[i + 1] < LAT[0] || ring[i + 1] > LAT[1]) {
                return fail(`Ring ${index + 1} has a point outside India's surroundings.`);
            }
        }
    }

    return { ok: true, rings: deepFreeze(data.rings.map((ring) => [...ring])) };
}
