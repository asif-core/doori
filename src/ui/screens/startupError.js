// Shown instead of Home when startup fails (bad city data, too few city pairs).

import { el, fill } from "../dom.js";

export function mount({ container, view }) {
    const reload = el("button", { class: "primary-action", text: "Reload the page", attrs: { type: "button" } });

    reload.addEventListener("click", () => window.location.reload());

    fill(container,
        el("section", { class: "card error-card", attrs: { role: "alert" } },
            el("h1", { text: "Doori can’t start", attrs: { tabindex: -1 } }),
            el("p", { text: "The game can’t run until these problems are fixed. Your match history is not affected." }),
            el("ul", {}, ...view.startupErrors.map((error) => el("li", {}, el("code", { text: error.code }), ` ${error.message}`))),
            reload));

    return {
        update() {},
        focus() { container.querySelector("h1").focus({ preventScroll: true }); },
        destroy() {}
    };
}
