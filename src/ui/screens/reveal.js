// Reveal: everyone has guessed. The map zooms to the pair and the true distance counts up;
// the guesses are listed beside it (never drawn on the map). If the outline failed to load,
// the distance is shown as text instead and the game goes on.

import { revealGuessRows } from "./rows.js";
import { mountRevealMap } from "../components/revealMap.js";
import { el, prefersReducedMotion, fill } from "../dom.js";
import { formatDistance } from "../formatters.js";
import { mountSlab } from "../tilt.js";
import { timeoutText } from "./handover.js";

export function mount({ container, controller, view }) {
    const { match, timeoutNotice, mapAvailable } = view;
    const { question, guesses } = match.rounds[match.roundIndex];
    const { outline } = controller.getGameData();
    const stops = [];
    const title = `${question.cityA.name} to ${question.cityB.name}`;

    const kmText = el("span", { class: "reveal-km", text: mapAvailable ? "0 km" : formatDistance(question.canonicalKm), attrs: { "aria-hidden": "true" } });
    const next = el("button", { class: "primary-action is-block", text: "Show round result", attrs: { type: "button" } });

    next.addEventListener("click", () => controller.dispatch({ type: "MATCH_ACTION", action: { type: "SHOW_ROUND_RESULT" } }));

    const side = el("div", { class: "reveal-side" },
        el("section", { class: "card" },
            el("small", { text: "Straight-line distance" }),
            kmText,
            // The animated number is hidden from screen readers; this is the one they hear.
            el("span", { class: "visually-hidden", text: `${formatDistance(question.canonicalKm)} between ${title}`, attrs: { role: "status" } }),
            !mapAvailable && el("p", { class: "reveal-note", text: "The map is not available, so the distance is shown as text." }),
            revealGuessRows(match, guesses)),
        next);

    let stage = null;

    if (mapAvailable) {
        const box = el("div", { class: "city-constellation reveal-map", attrs: { "aria-hidden": "true" } });
        const slab = el("div", { class: "slab", attrs: { role: "img", "aria-labelledby": "reveal-title" } },
            el("div", { class: "slab-face", attrs: { "aria-hidden": "true" } }), box,
            el("div", { class: "slab-sheen", attrs: { "aria-hidden": "true" } }));

        stage = el("div", { class: "stage reveal-stage" }, el("div", { class: "stage-ground", attrs: { "aria-hidden": "true" } }), slab);

        fill(container,
            el("h1", { text: title, attrs: { id: "reveal-title", tabindex: -1 } }),
            el("p", { class: "reveal-sub", text: `${question.cityA.stateOrUT} to ${question.cityB.stateOrUT}` }),
            timeoutNotice && el("p", { class: "notice", text: timeoutText(timeoutNotice), attrs: { role: "status" } }),
            el("div", { class: "reveal-cols" }, stage, side));

        const map = mountRevealMap(box, {
            rings: outline, a: question.cityA, b: question.cityB, km: question.canonicalKm,
            reducedMotion: prefersReducedMotion(),
            onCount: (value) => { kmText.textContent = formatDistance(value); }
        });

        stops.push(() => map.destroy(), mountSlab(stage, slab));
    } else {
        fill(container,
            el("h1", { text: title, attrs: { id: "reveal-title", tabindex: -1 } }),
            el("p", { class: "reveal-sub", text: `${question.cityA.stateOrUT} to ${question.cityB.stateOrUT}` }),
            timeoutNotice && el("p", { class: "notice", text: timeoutText(timeoutNotice), attrs: { role: "status" } }),
            el("div", { class: "reveal-cols is-single" }, side));
    }

    return {
        update() {},
        focus() { next.focus({ preventScroll: true }); },
        destroy() { while (stops.length) stops.pop()(); }
    };
}
