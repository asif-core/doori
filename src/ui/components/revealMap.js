// The reveal map: India's outline zooms to the pair, the two cities appear with a gold route,
// and the distance counts up. Guesses are listed beside the map, never drawn on it.
//
// The outline arrives as flat [lon, lat, lon, lat, ...] rings. Every frame redraws the land path
// from the current camera, so the zoom is a real zoom of the data, not a scaled picture.

import { createCleanups, el, svgEl } from "../dom.js";
import { formatDistance } from "../formatters.js";

const SIZE = 480;
const K = Math.cos((22 * Math.PI) / 180); // one degree of longitude is shorter than one of latitude

const fit = (x0, x1, y0, y1, pad) => ({
    lon: (x0 + x1) / 2,
    lat: (y0 + y1) / 2,
    s: SIZE / Math.max((x1 - x0) * K * (1 + pad * 2), (y1 - y0) * (1 + pad * 2))
});

// All of India including the islands, with a small margin.
const INDIA = fit(68.1, 97.4, 6.7, 37.1, 0.04);

function targetFor(a, b) {
    const x0 = Math.min(a.lon, b.lon);
    const x1 = Math.max(a.lon, b.lon);
    const y0 = Math.min(a.lat, b.lat);
    const y1 = Math.max(a.lat, b.lat);

    return {
        lon: (x0 + x1) / 2,
        lat: (y0 + y1) / 2,
        s: SIZE / Math.max(Math.max((x1 - x0) * K * 1.7, 5 * K), Math.max((y1 - y0) * 1.7, 5))
    };
}

const project = (camera, lat, lon) => ({
    x: SIZE / 2 + (lon - camera.lon) * K * camera.s,
    y: SIZE / 2 - (lat - camera.lat) * camera.s
});

/**
 * @param {HTMLElement} box the square map box (aria-hidden; the screen describes the pair in text)
 * @param {{rings: number[][], a: object, b: object, km: number, reducedMotion: boolean,
 *          onCount: (km: number) => void}} options
 * @returns {{destroy: () => void}}
 */
export function mountRevealMap(box, { rings, a, b, km, reducedMotion, onCount }) {
    const landPath = svgEl("path", { class: "reveal-land-path" });
    const landSvg = svgEl("svg", { class: "reveal-layer reveal-layer--land", attrs: { viewBox: `0 0 ${SIZE} ${SIZE}`, focusable: "false" } }, landPath);
    const pinsSvg = svgEl("svg", { class: "reveal-layer reveal-layer--pins", attrs: { viewBox: `0 0 ${SIZE} ${SIZE}`, focusable: "false" } });
    const labelA = el("span", { class: "reveal-label", text: a.name });
    const labelB = el("span", { class: "reveal-label", text: b.name });
    const chip = el("span", { class: "reveal-chip" });

    box.replaceChildren(landSvg, pinsSvg, labelA, labelB, chip);

    let alive = true;
    const cleanups = createCleanups();
    cleanups.add(() => { alive = false; });

    const waitMs = (ms) => new Promise((resolve) => {
        const id = setTimeout(resolve, ms);
        cleanups.add(() => { clearTimeout(id); resolve(); });
    });

    // The chip on the route mirrors the counter in the card.
    const emit = (value) => {
        chip.textContent = formatDistance(value);
        onCount(value);
    };

    function setCamera(camera) {
        let d = "";

        for (const ring of rings) {
            for (let i = 0; i < ring.length; i += 2) {
                d += `${i ? "L" : "M"}${(SIZE / 2 + (ring[i] - camera.lon) * K * camera.s).toFixed(1)} ${(SIZE / 2 - (ring[i + 1] - camera.lat) * camera.s).toFixed(1)}`;
            }

            d += "Z";
        }

        landPath.setAttribute("d", d);
    }

    function zoom(from, to, ms) {
        return new Promise((resolve) => {
            const t0 = performance.now();
            let frameId = 0;
            cleanups.add(() => { cancelAnimationFrame(frameId); resolve(); });

            (function frame(now) {
                if (!alive) return resolve();

                const t = Math.min(1, (now - t0) / ms);
                const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

                setCamera({
                    lon: from.lon + (to.lon - from.lon) * e,
                    lat: from.lat + (to.lat - from.lat) * e,
                    s: from.s * Math.pow(to.s / from.s, e)
                });

                if (t < 1) frameId = requestAnimationFrame(frame);
                else resolve();
            })(t0);
        });
    }

    function count(ms) {
        return new Promise((resolve) => {
            const t0 = performance.now();
            let frameId = 0;
            cleanups.add(() => { cancelAnimationFrame(frameId); resolve(); });

            (function frame(now) {
                if (!alive) return resolve();

                const t = ms ? Math.min(1, (now - t0) / ms) : 1;

                // The last frame is exactly the canonical distance.
                emit(t >= 1 ? km : Math.round(km * (1 - Math.pow(1 - t, 3))));

                if (t < 1) frameId = requestAnimationFrame(frame);
                else resolve();
            })(t0);
        });
    }

    function place(node, point, above) {
        const x = (point.x / SIZE) * 100;
        // Keep long labels inside the board, even after a viewport resize.
        const edge = Math.ceil(node.offsetWidth / 2) + 4;
        node.style.left = `clamp(${edge}px, ${x}%, 100% - ${edge}px)`;
        node.style.top = `${(point.y / SIZE) * 100}%`;
        node.dataset.v = above ? "above" : "below";
    }

    function showPins(camera) {
        const p = project(camera, a.lat, a.lon);
        const q = project(camera, b.lat, b.lon);

        // Pins keep the same size on screen however the 480-unit box is scaled.
        const k = pinsSvg.getBoundingClientRect().width / SIZE || 1;
        const radius = 9 / k;

        const gradient = svgEl("radialGradient", { attrs: { id: "reveal-pin", cx: "35%", cy: "30%", r: "75%" } },
            svgEl("stop", { attrs: { offset: "0", "stop-color": "#FFF4CC" } }),
            svgEl("stop", { attrs: { offset: ".55", "stop-color": "#FFC14D" } }),
            svgEl("stop", { attrs: { offset: "1", "stop-color": "#B8740E" } }));

        const pin = (point, extra) => svgEl("circle", {
            class: `reveal-pin ${extra}`,
            attrs: { cx: point.x, cy: point.y, r: radius, fill: "url(#reveal-pin)", stroke: "#fff", "stroke-width": 2 / k }
        });

        pinsSvg.replaceChildren(
            svgEl("defs", {}, gradient),
            svgEl("path", { class: "reveal-route", attrs: { pathLength: 1, "stroke-width": 3.5 / k, d: `M${p.x} ${p.y}L${q.x} ${q.y}` } }),
            pin(p, "reveal-pin--a"),
            pin(q, "reveal-pin--b")
        );

        const aIsNorth = p.y <= q.y;

        place(labelA, p, aIsNorth);
        place(labelB, q, !aIsNorth);
        place(chip, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, false);
        labelA.classList.add("is-on");
        labelB.classList.add("is-on");
    }

    (async function play() {
        const target = targetFor(a, b);

        if (reducedMotion) {
            setCamera(target);
        } else {
            setCamera(INDIA);
            await waitMs(350);
            if (!alive) return;
            await zoom(INDIA, target, 1300);
        }

        if (!alive) return;

        showPins(target);

        if (!reducedMotion) await waitMs(1000);
        if (!alive) return;

        chip.classList.add("is-on");
        await count(reducedMotion ? 0 : 1100);
    })();

    return { destroy() { cleanups.run(); } };
}
