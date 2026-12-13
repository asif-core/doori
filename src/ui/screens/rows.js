// Small lists shared by the reveal and result screens.

import { el, playerColor } from "../dom.js";
import { formatDistance } from "../formatters.js";

/** The guesses of one round, in seat order, on the reveal screen. */
export function revealGuessRows(match, guesses) {
    return el("ul", { class: "guess-list" },
        ...guesses.map((guess) => {
            const player = match.players.find((p) => p.id === guess.playerId);
            const dot = el("i", { attrs: { "aria-hidden": "true" } });

            dot.style.background = playerColor(player.id);

            return el("li", {}, dot, player.name,
                el("b", { class: guess.valueKm === null ? "is-none" : "", text: guess.valueKm === null ? "No answer" : formatDistance(guess.valueKm) }));
        }));
}
