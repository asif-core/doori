import { el, playerColor } from "../dom.js";
import { initialOf } from "../formatters.js";

/** A round badge in the player's colour with their initial. Decorative: the name is always written beside it. */
export function avatar(player, size = "md") {
    const badge = el("span", { class: `avatar avatar--${size}`, text: initialOf(player.name), attrs: { "aria-hidden": "true" } });

    badge.style.setProperty("--c", playerColor(player.id));

    return badge;
}
