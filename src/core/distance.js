// Great-circle ("straight line over the globe") distance between two points.
//
// The Earth is close to a sphere, so the shortest path between two places is an arc
// of a circle centred on the Earth's centre. The haversine formula turns two
// latitude/longitude pairs into the angle between them at the centre; multiplying
// that angle (in radians) by the Earth's radius gives the arc length in kilometres.
//
// Pure: no DOM, no storage, no clock, no randomness.

/** Mean Earth radius in km (frozen project decision). */
export const EARTH_RADIUS_KM = 6371.0088;

const toRadians = (degrees) => (degrees * Math.PI) / 180;

/**
 * @param {{lat: number, lon: number}} a
 * @param {{lat: number, lon: number}} b
 * @returns {number} distance in kilometres, not rounded
 */
export function haversineKm(a, b) {
    for (const point of [a, b]) {
        if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lon)) {
            throw new TypeError("haversineKm needs two points with numeric lat and lon.");
        }
    }

    const lat1 = toRadians(a.lat);
    const lat2 = toRadians(b.lat);
    const deltaLat = lat2 - lat1;
    const deltaLon = toRadians(b.lon - a.lon);

    const h =
        Math.sin(deltaLat / 2) ** 2 +
        Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;

    // Floating-point error can push h a hair above 1 for opposite points.
    return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The canonical distance of a question: the nearest whole kilometre, rounded once. */
export function roundToWholeKm(km) {
    return Math.round(km);
}
