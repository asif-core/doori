// Turns the bundled city dataset into clean City objects, or says exactly what is wrong.
// Research and provenance fields are validated here (FR-03) and then left behind,
// so the game engine only ever sees the six fields it needs.

import { deepFreeze } from "../core/freeze.js";
import { validateCityDataset } from "../core/validateCities.js";

/**
 * @param {unknown} dataset the parsed cities.json
 * @returns {{ok: true, cities: object[]} | {ok: false, errors: {code: string, message: string}[]}}
 */
export function loadCities(dataset) {
    const problems = validateCityDataset(dataset);

    if (problems.length > 0) {
        return { ok: false, errors: problems.map((message) => ({ code: "CITY_DATA_INVALID", message })) };
    }

    const cities = dataset.cities.map(({ id, name, stateOrUT, region, lat, lon }) => ({
        id, name, stateOrUT, region, lat, lon
    }));

    return { ok: true, cities: deepFreeze(cities) };
}
