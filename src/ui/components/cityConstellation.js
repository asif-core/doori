// The home-screen map: every city in the game plotted from its coordinates, in three depth layers
// (grid and shadows at the back, city spheres in the middle, the measuring route on top).
// Fixed markup plus numbers computed from the data; city names only go in as escaped text.

import { startSurveyLine } from "../surveyLine.js";

const escapeText = (value) => String(value)
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&apos;");

/**
 * Draws the three layers into the SVGs found inside `root` and starts the rolling route.
 * @returns {() => void} stops the route loop
 */
export function drawCityConstellation(root, cities) {
    const gridSvg = root.querySelector("#city-grid");
    const dotsSvg = root.querySelector("#city-map");
    const routeSvg = root.querySelector("#city-route");
    const readout = root.querySelector("#route-readout");

    if (!gridSvg || !dotsSvg || !routeSvg || cities.length === 0) return () => {};

    const viewBoxSize = 480;
    const padding = 58;

    const latitudes = cities.map((city) => city.lat);
    const longitudes = cities.map((city) => city.lon);

    const minLat = Math.min(...latitudes);
    const maxLat = Math.max(...latitudes);
    const minLon = Math.min(...longitudes);

    // One degree of longitude is shorter the further you are from the equator,
    // so longitude is scaled by cos(latitude at the middle of the data).
    const longitudeCorrection = Math.cos(((minLat + maxLat) / 2) * Math.PI / 180);

    const xValues = cities.map((city) => city.lon * longitudeCorrection);
    const minX = Math.min(...xValues);
    const maxX = Math.max(...xValues);

    const xRange = Math.max(1, maxX - minX);
    const yRange = Math.max(1, maxLat - minLat);

    // One scale for both axes keeps the shape of the country undistorted.
    const scale = Math.min((viewBoxSize - padding * 2) / xRange, (viewBoxSize - padding * 2) / yRange);

    const offsetX = (viewBoxSize - xRange * scale) / 2;
    const offsetY = (viewBoxSize - yRange * scale) / 2;

    const project = (lat, lon) => ({
        x: offsetX + (lon * longitudeCorrection - minX) * scale,
        y: offsetY + (maxLat - lat) * scale
    });

    // Graticule: real parallels and meridians every 5 degrees, labelled.
    const maxLon = Math.max(...longitudes);
    const edge = 30;
    const graticule = [];

    for (let lat = Math.ceil(minLat / 5) * 5; lat <= maxLat; lat += 5) {
        const y = project(lat, minLon).y;
        graticule.push(`<line class="map-grid-line" x1="${edge}" x2="${viewBoxSize - edge}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/>
            <text class="map-tick" x="${edge + 4}" y="${(y - 6).toFixed(1)}">${lat}°N</text>`);
    }

    for (let lon = Math.ceil(minLon / 5) * 5; lon <= maxLon; lon += 5) {
        const x = project(minLat, lon).x;
        graticule.push(`<line class="map-grid-line" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${edge}" y2="${viewBoxSize - edge}"/>
            <text class="map-tick" x="${(x + 5).toFixed(1)}" y="${viewBoxSize - edge - 7}">${lon}°E</text>`);
    }

    // Cities appear in a sweep from north to south.
    const sweepRank = new Map([...cities].sort((a, b) => b.lat - a.lat).map((city, rank) => [city.id, rank]));
    const placed = cities.map((city) => ({ city, ...project(city.lat, city.lon) }));

    const shadows = placed.map(({ x, y }) => `<circle cx="${(x + 2).toFixed(1)}" cy="${(y + 7).toFixed(1)}" r="3.6"/>`).join("");

    const spheres = placed.map(({ city, x, y }) => `
        <circle class="city-dot" style="--i:${sweepRank.get(city.id)}" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="3.6" fill="url(#sphere)">
            <title>${escapeText(city.name)}</title>
        </circle>`).join("");

    gridSvg.innerHTML = `
        <defs>
            <filter id="dot-blur" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="2.6"/>
            </filter>
        </defs>
        <g>${graticule.join("")}</g>
        <g class="dot-shadows" filter="url(#dot-blur)">${shadows}</g>`;

    dotsSvg.innerHTML = `
        <defs>
            <radialGradient id="sphere" cx="35%" cy="30%" r="75%">
                <stop offset="0" class="sphere-hi"/>
                <stop offset="0.5" class="sphere-mid"/>
                <stop offset="1" class="sphere-lo"/>
            </radialGradient>
        </defs>
        <g class="city-map-points">${spheres}</g>`;

    routeSvg.innerHTML = `
        <defs>
            <radialGradient id="sphere-gold" cx="35%" cy="30%" r="75%">
                <stop offset="0" class="gold-hi"/>
                <stop offset="0.55" class="gold-mid"/>
                <stop offset="1" class="gold-lo"/>
            </radialGradient>
        </defs>`;

    return readout ? startSurveyLine({ svg: routeSvg, cities, project, readout }) : () => {};
}
