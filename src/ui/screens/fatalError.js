// Shown if something unexpected breaks the game. The match in progress is lost; saved history is not.

import { el, fill } from "../dom.js";

export function mount({ container, view }) {
    const reload = el("button", { class: "primary-action", text: "Reload the page", attrs: { type: "button" } });

    reload.addEventListener("click", () => window.location.reload());

    fill(container,
        el("section", { class: "card error-card", attrs: { role: "alert" } },
            el("h1", { text: "Something went wrong", attrs: { tabindex: -1 } }),
            el("p", { text: "The match in progress can’t be recovered. Your saved match history is not affected." }),
            el("ul", {}, el("li", {}, el("code", { text: view.fatal.code }), ` ${view.fatal.message}`)),
            reload));

    return {
        update() {},
        focus() { container.querySelector("h1").focus({ preventScroll: true }); },
        destroy() {}
    };
}
