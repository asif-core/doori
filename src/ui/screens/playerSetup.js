// Player setup: choose 2 to 4 players and name them. The names are checked by the game rules
// (the controller's START_MATCH); this screen only collects them and shows what comes back.

import { avatar } from "../components/avatar.js";
import { backLink } from "../components/backLink.js";
import { el, playerColor, fill, html } from "../dom.js";
import { ICON } from "../icons.js";
import { initialOf } from "../formatters.js";

const COUNT_CARDS = [
    { count: 2, caption: "Head to head" },
    { count: 3, caption: "Three-way race" },
    { count: 4, caption: "Full table" }
];

export function mount({ container, controller, view, initial }) {
    const draft = view.draftNames;
    let count = draft.length >= 2 && draft.length <= 4 ? draft.length : 2;

    const fieldsBox = el("div", { class: "player-fields", attrs: { id: "player-fields" } });
    const feedback = el("p", { class: "setup-feedback", attrs: { id: "setup-feedback", role: "status", "aria-live": "polite" } });

    function renderFields(existing) {
        fieldsBox.replaceChildren();

        for (let index = 0; index < count; index++) {
            const number = index + 1;
            const input = el("input", {
                attrs: {
                    type: "text", name: "playerName", id: `player-name-${number}`, autocomplete: "off",
                    required: true, placeholder: `Enter player ${number}’s name`,
                    "aria-describedby": "setup-feedback"
                },
                props: { value: existing[index] ?? "" }
            });
            const badge = avatar({ id: number, name: input.value || String(number) }, "lg");
            const field = el("label", { class: "player-field" },
                el("span", { class: "player-field-label", text: `Player ${number}` }),
                el("div", { class: "player-row" }, badge, input));

            field.style.setProperty("--player-color", playerColor(number));

            input.addEventListener("input", () => {
                badge.textContent = initialOf(input.value, String(number));
                field.classList.remove("is-invalid");
                input.removeAttribute("aria-invalid");
            });

            fieldsBox.append(field);
        }
    }

    const countCards = COUNT_CARDS.map(({ count: value, caption }) => {
        const radio = el("input", { attrs: { type: "radio", name: "player-count", value } });

        radio.checked = value === count;

        const dots = el("span", { class: "count-avatars", attrs: { "aria-hidden": "true" } },
            ...Array.from({ length: value }, () => el("i")));

        return el("label", {}, radio,
            el("span", { class: "count-card" }, dots, el("strong", { text: `${value} players` }), el("small", { text: caption })));
    });

    const countSwitch = el("fieldset", { class: "count-switch" },
        el("legend", { class: "form-label", text: "Players" }),
        el("div", { class: "count-cards" }, ...countCards));

    const form = el("form", { attrs: { id: "player-setup-form", novalidate: true } },
        countSwitch, fieldsBox, feedback,
        el("div", { class: "setup-actions" },
            el("button", { class: "primary-action", attrs: { type: "submit" } },
                "Start match", el("span", { class: "action-icon" }, html(ICON.arrowRight)))));

    const back = backLink(controller);

    const rules = ["Five rounds per match", "Individual distance estimates", "Highest total score wins"];

    fill(container,
        el("div", { class: "setup-main" },
            back,
            el("section", { class: "setup-intro" },
                el("h1", { class: "setup-title", attrs: { tabindex: -1 } }, el("span", { text: "Who’s playing" }), el("em", { text: "today?" })),
                el("p", { class: "setup-description", text: "Gather your players. Choose your lineup. Five rounds will decide who knows India best." })),
            el("section", { class: "setup-layout" },
                el("div", { class: "setup-form-panel glass" }, form),
                el("aside", { class: "setup-info" },
                    el("h2", { text: "Five rounds. One winner." }),
                    el("p", { text: "Every player estimates the distance between two Indian cities. The most accurate player takes the lead." }),
                    el("ul", { class: "setup-rules" },
                        ...rules.map((text) => el("li", {}, el("span", { class: "rule-star" }, html(ICON.star)), text)))))));

    renderFields(draft);

    countSwitch.addEventListener("change", () => {
        const existing = [...fieldsBox.querySelectorAll("input")].map((input) => input.value);

        count = Number(countSwitch.querySelector("input:checked").value);
        renderFields(existing);
        feedback.textContent = "";
        feedback.className = "setup-feedback";
    });

    form.addEventListener("submit", (event) => {
        event.preventDefault();

        const inputs = [...fieldsBox.querySelectorAll("input")];
        const result = controller.dispatch({ type: "START_MATCH", playerNames: inputs.map((input) => input.value) });

        if (result.ok) return; // the controller moves on to the handover screen

        const problems = result.errors ?? [result.error];
        const marked = new Set(problems.map((problem) => problem.index).filter((index) => Number.isInteger(index)));

        inputs.forEach((input, index) => {
            input.closest(".player-field").classList.toggle("is-invalid", marked.has(index));

            if (marked.has(index)) input.setAttribute("aria-invalid", "true");
            else input.removeAttribute("aria-invalid");
        });

        feedback.textContent = problems[0].message;
        feedback.className = "setup-feedback is-error";

        (inputs[[...marked][0]] ?? inputs[0]).focus();
    });

    return {
        update() {},
        focus() { if (!initial) container.querySelector(".setup-title").focus({ preventScroll: true }); },
        destroy() {}
    };
}
