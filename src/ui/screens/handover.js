// Handover: the device is passed to the next player. Nothing from any other guess is shown here.
// The 20 seconds start only when the player taps the button.

import { avatar } from "../components/avatar.js";
import { roundTrack } from "../components/roundTrack.js";
import { el, fill } from "../dom.js";

export function timeoutText(notice) {
    return notice.hadAnswer
        ? `Time ran out for ${notice.playerName}. The number they had typed was recorded.`
        : `Time ran out for ${notice.playerName}. No valid number was typed, so this round counts as no answer.`;
}

export function mount({ container, controller, view }) {
    const { match, timeoutNotice } = view;
    const player = match.players[match.turnIndex];
    const button = el("button", { class: "primary-action is-block", text: "I’m ready, start", attrs: { type: "button" } });

    button.addEventListener("click", () => controller.dispatch({ type: "MATCH_ACTION", action: { type: "CONFIRM_HANDOVER" } }));

    fill(container,
        roundTrack({ current: match.roundIndex + 1 }),
        timeoutNotice && el("p", { class: "notice", text: timeoutText(timeoutNotice), attrs: { role: "status" } }),
        el("section", { class: "card hand", attrs: { "data-tilt": "" } },
            avatar(player, "xl"),
            el("p", { class: "kick", text: `Round ${match.roundIndex + 1} of 5 · Player ${match.turnIndex + 1} of ${match.players.length}` }),
            el("p", { text: "Pass the device to" }),
            el("h1", { text: player.name, attrs: { tabindex: -1 } }),
            el("p", { text: "Guesses stay hidden until everyone has answered. Your 20 seconds start when you tap the button." }),
            button));

    return {
        update() {},
        focus() { button.focus({ preventScroll: true }); },
        destroy() {}
    };
}
