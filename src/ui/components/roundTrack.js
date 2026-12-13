import { el } from "../dom.js";

/** Five small arches, one per round: filled when played, glowing for the current round. */
export function roundTrack({ current, total = 5 }) {
    const list = el("ol", { class: "round-track", attrs: { "aria-label": `Round ${current} of ${total}` } });

    for (let round = 1; round <= total; round++) {
        list.append(el("li", { class: round < current ? "is-done" : round === current ? "is-now" : "" }));
    }

    return list;
}
