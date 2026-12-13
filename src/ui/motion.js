import { haversineKm } from "../core/distance.js";
import { el } from "./dom.js";
import { formatKm } from "./formatters.js";

const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Real distances, picked deterministically so the ticker is stable between visits.
export function buildTicker(cities, track) {
    const items = [];
    for (let i = 0; items.length < 16 && i < 200; i++) {
        const a = cities[(i * 11) % cities.length];
        const b = cities[(i * 29 + 17) % cities.length];
        if (a.id === b.id) continue;
        const km = haversineKm(a, b);
        if (km > 400) {
            items.push({ aName: a.name.toUpperCase(), bName: b.name.toUpperCase(), kmText: formatKm(km) });
        }
    }

    const makeRow = () => items.map(({ aName, bName, kmText }) =>
        el("span", {}, `${aName} `, el("i", { text: "→" }), ` ${bName} `, el("b", { text: kmText })));

    // Duplicated so the loop is seamless.
    track.replaceChildren(...makeRow(), ...makeRow());
}

function countUp(node, frames) {
    const target = Number(node.dataset.count);
    if (reduced()) return void (node.textContent = target.toLocaleString("en-IN"));
    const start = performance.now();
    const tick = now => {
        if (!node.isConnected) return;
        const t = Math.min(1, (now - start) / 1400);
        node.textContent = Math.round(target * (1 - (1 - t) ** 4)).toLocaleString("en-IN");
        if (t < 1) frames.add(requestAnimationFrame(tick));
    };
    frames.add(requestAnimationFrame(tick));
}

// Reveal-on-scroll for anything marked data-reveal; starts counters inside it.
export function initReveal(scope) {
    const targets = [...scope.querySelectorAll("[data-reveal]")];
    const frames = new Set();
    const show = target => {
        target.classList.add("is-in");
        target.querySelectorAll("[data-count]").forEach(node => countUp(node, frames));
    };
    if (!("IntersectionObserver" in window) || reduced()) {
        targets.forEach(show);
        return () => frames.forEach(cancelAnimationFrame);
    }

    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        show(entry.target);
        observer.unobserve(entry.target);
    }), { threshold: 0.25 });
    targets.forEach(target => observer.observe(target));

    return () => {
        observer.disconnect();
        frames.forEach(cancelAnimationFrame);
    };
}
