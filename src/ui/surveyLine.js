import { haversineKm } from "../core/distance.js";
import { el, prefersReducedMotion, svgEl } from "./dom.js";
import { formatKm } from "./formatters.js";

const CYCLE_MS = 4800;

function pickPair(cities, previous) {
    // Skip pairs that sit too close together to read well on the map,
    // and never repeat the pair that was just shown.
    for (let attempt = 0; attempt < 60; attempt++) {
        const a = cities[Math.floor(Math.random() * cities.length)];
        const b = cities[Math.floor(Math.random() * cities.length)];

        if (a.id === b.id || haversineKm(a, b) <= 500) continue;
        if (previous && (previous.includes(a.id) || previous.includes(b.id))) continue;

        return [a, b];
    }

    return [cities[0], cities[1]];
}

// Draws a rolling "measurement" between two random cities on the hero map.
// `svg` is the top layer of the map; `readout` is the floating chip that names the pair.
// Returns a function that stops the loop.
export function startSurveyLine({ svg, cities, project, readout }) {
    const layer = svgEl("g", { class: "survey-layer", attrs: { "aria-hidden": "true" } });
    svg.appendChild(layer);

    let previous = null;

    function show() {
        const [a, b] = pickPair(cities, previous);
        previous = [a.id, b.id];

        const p = project(a.lat, a.lon);
        const q = project(b.lat, b.lon);
        const km = haversineKm(a, b);

        // Labels sit on the outer side of each end so they never cross the line.
        // Near the edge of the map the label slides inward so it is never cut off.
        const label = (point, other, city) => {
            const outerLeft = point.x <= other.x;
            const width = city.name.length * 8.9;
            const rawX = point.x + (outerLeft ? -13 : 13);

            return svgEl("text", {
                class: "survey-label",
                attrs: {
                    x: outerLeft ? Math.max(rawX, width + 10) : Math.min(rawX, 470 - width),
                    y: point.y + 5,
                    "text-anchor": outerLeft ? "end" : "start"
                }
            }, city.name);
        };

        layer.replaceChildren(
            svgEl("line", { class: "survey-line", attrs: { x1: p.x, y1: p.y, x2: q.x, y2: q.y, pathLength: 1 } }),
            svgEl("circle", { class: "survey-ping", attrs: { cx: p.x, cy: p.y, r: 9 } }),
            svgEl("circle", { class: "survey-ping survey-ping--b", attrs: { cx: q.x, cy: q.y, r: 9 } }),
            svgEl("circle", { class: "survey-end", attrs: { cx: p.x, cy: p.y, r: 9 } }),
            svgEl("circle", { class: "survey-end survey-end--b", attrs: { cx: q.x, cy: q.y, r: 9 } }),
            label(p, q, a),
            label(q, p, b)
        );

        readout.replaceChildren(
            el("span", { class: "readout-pair", text: `${a.name} to ${b.name}` }),
            el("span", { class: "readout-km", text: formatKm(km) })
        );
    }

    show();
    if (prefersReducedMotion()) return () => {};

    const timer = setInterval(() => {
        // Stop quietly once the home screen has been replaced.
        if (!svg.isConnected) return clearInterval(timer);
        if (!document.hidden) show();
    }, CYCLE_MS);

    return () => clearInterval(timer);
}
