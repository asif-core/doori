export function validateCityDataset(dataset) {
    const errors = [];

    if (!dataset || typeof dataset !== "object" || Array.isArray(dataset)) {
        return ["Dataset must be a JSON object."];
    }

    if (!Array.isArray(dataset.cities)) {
        return ["Dataset must contain a cities array."];
    }

    if (dataset.cities.length === 0) {
        errors.push("City dataset is empty.");
    }

    const seenIds = new Set();

    dataset.cities.forEach((city, index) => {
        if (!city || typeof city !== "object" || Array.isArray(city)) {
            errors.push(`Record at index ${index} must be an object.`);
            return;
        }

        const label = city.name || `record ${index + 1}`;

        if (!Number.isSafeInteger(city.id) || city.id <= 0) {
            errors.push(`${label}: invalid city ID.`);
        } else if (seenIds.has(city.id)) {
            errors.push(`${label}: duplicate city ID ${city.id}.`);
        } else {
            seenIds.add(city.id);
        }

        if (typeof city.name !== "string" || !city.name.trim()) {
            errors.push(`Record ${index + 1}: missing city name.`);
        }

        if (typeof city.stateOrUT !== "string" || !city.stateOrUT.trim()) {
            errors.push(`${label}: missing state or UT.`);
        }

        if (typeof city.region !== "string" || !city.region.trim()) {
            errors.push(`${label}: missing region.`);
        }

        const source = city.source;

        if (
            !source || typeof source !== "object" ||
            typeof source.provider !== "string" || !source.provider.trim() ||
            typeof source.recordUrl !== "string" || !source.recordUrl.trim()
        ) {
            errors.push(`${label}: missing source reference.`);
        }

        if (!Number.isFinite(city.lat) || city.lat < -90 || city.lat > 90) {
            errors.push(`${label}: invalid latitude.`);
        }

        if (!Number.isFinite(city.lon) || city.lon < -180 || city.lon > 180) {
            errors.push(`${label}: invalid longitude.`);
        }
    });

    return errors;
}