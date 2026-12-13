import { el, html } from "../dom.js";
import { ICON } from "../icons.js";

/** "← Back to home". Dispatches NAVIGATE home (which asks first if a match is unfinished). */
export function backLink(controller, label = "Back to home") {
    const link = el("button", { class: "back-link", attrs: { type: "button" } },
        el("span", { class: "action-icon" }, html(ICON.arrowLeft)), label);

    link.addEventListener("click", () => controller.dispatch({ type: "NAVIGATE", to: "home" }));

    return link;
}
