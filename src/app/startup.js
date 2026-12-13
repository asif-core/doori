// Startup: everything that must be true before the Home screen is shown.
//
// Fatal problems (bad city data, too few city pairs) stop the game and are shown on the
// startup-error screen. A bad map outline is NOT fatal: the reveal screen shows the distance
// as text instead. Startup never touches the DOM or storage, so it can be tested directly.

import { deepFreeze } from "../core/freeze.js";
import { ROUNDS_PER_MATCH, buildPairPool } from "../core/pairs.js";
import { loadCities } from "../data/cityRepository.js";
import { loadOutline } from "../data/mapRepository.js";

/**
 * @param {{cityDataset: unknown, outlineData: unknown}} input the parsed JSON files
 * @returns {{ok: true, cities: object[], pairPool: object[], outline: number[][] | null,
 *            mapAvailable: boolean, problems: object[]}
 *         | {ok: false, errors: {code: string, message: string}[]}}
 */
export function runStartup({ cityDataset, outlineData } = {}) {
    try {
        const loaded = loadCities(cityDataset);

        if (!loaded.ok) return { ok: false, errors: loaded.errors };

        const pairPool = buildPairPool(loaded.cities);

        if (pairPool.length < ROUNDS_PER_MATCH) {
            return {
                ok: false,
                errors: [{
                    code: "PAIR_POOL_TOO_SMALL",
                    message: `Only ${pairPool.length} eligible city pairs are available; at least ${ROUNDS_PER_MATCH} are needed.`
                }]
            };
        }

        const outline = loadOutline(outlineData);

        return {
            ok: true,
            cities: loaded.cities,
            pairPool: deepFreeze(pairPool),
            outline: outline.ok ? outline.rings : null,
            mapAvailable: outline.ok,
            problems: outline.ok ? [] : [outline.error]
        };
    } catch (error) {
        return {
            ok: false,
            errors: [{ code: "STARTUP_FAILED", message: `Startup failed unexpectedly: ${error?.message ?? error}` }]
        };
    }
}
