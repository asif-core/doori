// Gameplay: one player, one pair of cities, 20 seconds.
//
// The text box is the answer; the slider is only a way to set it. The dial draws the controller's
// deadline (it never decides when time is up: the controller does, and then records whatever is
// typed, which is why this screen registers a "guess reader" for the controller to call).

import { avatar } from "../components/avatar.js";
import { el, playerColor, prefersReducedMotion, svgEl, fill } from "../dom.js";
import { formatNumber } from "../formatters.js";

const SLIDER_MAX = 4000; // the longest question in the game is 3,086 km
const SLIDER_STEP = 5;
const CIRCUMFERENCE = 213.6; // 2 * pi * 34, the radius of the dial ring

export function mount({ container, controller, view }) {
    const { match } = view;
    const player = match.players[match.turnIndex];
    const { question } = match.rounds[match.roundIndex];
    const reduced = prefersReducedMotion();
    const spoken = new Set();
    let timerId = 0;

    const input = el("input", {
        attrs: {
            id: "guess", type: "text", inputmode: "numeric", enterkeyhint: "done", autocomplete: "off",
            placeholder: "Type a distance", "aria-describedby": "hint"
        }
    });
    const hint = el("p", { class: "hint", attrs: { id: "hint", role: "status" } });
    const slider = el("input", {
        class: "range untouched",
        attrs: { type: "range", min: 0, max: SLIDER_MAX, step: SLIDER_STEP, value: 0, "aria-label": "Distance in kilometres", "aria-valuetext": "0 kilometres" }
    });
    const lock = el("button", { class: "primary-action is-block", text: "Lock in guess", attrs: { type: "submit", disabled: true } });

    const ring = svgEl("circle", { class: "dial-ring", attrs: { cx: 40, cy: 40, r: 34 } });
    const secondsText = el("span", { class: "dial-seconds" });
    const dial = el("div", { class: "dial", attrs: { role: "timer", "aria-label": "Time left", "aria-live": "off" } },
        svgEl("svg", { attrs: { viewBox: "0 0 80 80", "aria-hidden": "true" } },
            svgEl("circle", { class: "dial-track", attrs: { cx: 40, cy: 40, r: 34 } }), ring),
        secondsText);

    ring.style.strokeDasharray = String(CIRCUMFERENCE);

    // ---- the dial: draws the controller's deadline on the controller's monotonic clock
    function draw() {
        const { durationMs, deadlineAt } = view.turnTimer ?? { durationMs: 20_000, deadlineAt: controller.now() };
        const left = Math.max(0, deadlineAt - controller.now());
        const seconds = Math.ceil(left / 1000);

        secondsText.textContent = String(seconds);
        ring.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - (reduced ? seconds / (durationMs / 1000) : left / durationMs)));
        dial.classList.toggle("is-urgent", seconds <= 5 && left > 0);

        for (const mark of [10, 5]) {
            if (seconds <= mark && left > 0 && !spoken.has(mark)) {
                spoken.add(mark);
                announceLeft(mark);
            }
        }
    }

    const live = el("p", { class: "visually-hidden", attrs: { role: "status", "aria-live": "polite" } });
    const announceLeft = (mark) => { live.textContent = `${mark} seconds left`; };

    // ---- typing and the slider stay in step
    function paintSlider() {
        slider.style.setProperty("--pct", `${(slider.value / SLIDER_MAX) * 100}%`);
        slider.setAttribute("aria-valuetext", `${formatNumber(slider.value)} kilometres`);
    }

    // A delayed timer callback must not pick up edits made after the deadline.
    let lastOnTimeInput = "";
    function syncFromText() {
        if (view.turnTimer && controller.now() >= view.turnTimer.deadlineAt) {
            controller.onVisible();
            return;
        }
        lastOnTimeInput = input.value;
        const text = input.value.trim();

        lock.disabled = !text;

        if (!text) {
            hint.textContent = "";
            hint.className = "hint";
            input.removeAttribute("aria-invalid");
            return;
        }

        const parsed = controller.checkGuess(text);

        if (!parsed.ok) {
            hint.textContent = parsed.error.message;
            hint.className = "hint is-error";
            input.setAttribute("aria-invalid", "true");
            return;
        }

        input.removeAttribute("aria-invalid");
        slider.value = Math.min(SLIDER_MAX, Math.round(parsed.valueKm / SLIDER_STEP) * SLIDER_STEP);
        slider.classList.remove("untouched");
        paintSlider();
        hint.className = "hint is-ok";
        hint.textContent = parsed.valueKm > SLIDER_MAX
            ? `Past the end of the slider, but it still counts: ${formatNumber(parsed.valueKm)} km`
            : `${formatNumber(parsed.valueKm)} km`;
    }

    input.addEventListener("input", syncFromText);

    slider.addEventListener("input", () => {
        input.value = slider.value;
        slider.classList.remove("untouched");
        paintSlider();
        syncFromText();
    });

    const form = el("form", { attrs: { novalidate: true } },
        el("label", { class: "guess-label", text: "Your guess, in kilometres", attrs: { for: "guess" } }),
        el("div", { class: "guess-field" }, input, el("span", { class: "guess-unit", text: "km", attrs: { "aria-hidden": "true" } })),
        hint,
        el("div", { class: "range-wrap" }, slider,
            el("div", { class: "range-ticks", attrs: { "aria-hidden": "true" } },
                ...[0, 1, 2, 3, 4].map((k) => {
                    const tick = el("span", { text: formatNumber(k * 1000) });
                    tick.style.setProperty("--k", String(k));
                    return tick;
                }))),
        lock);

    form.addEventListener("submit", (event) => {
        event.preventDefault();

        const result = controller.dispatch({ type: "MATCH_ACTION", action: { type: "SUBMIT_GUESS", rawInput: input.value } });

        if (input.isConnected && !result.ok && result.error) {
            hint.textContent = result.error.message;
            hint.className = "hint is-error";
            input.setAttribute("aria-invalid", "true");
            input.focus();
        }
    });

    // ---- the standings side panel (wide screens only)
    const totals = new Map(match.standings.map((standing) => [standing.playerId, standing.totalPoints]));
    const panel = el("aside", { class: "mini glass", attrs: { "aria-label": "Match so far" } },
        el("h2", { text: "Match so far" }),
        el("ol", {}, ...match.players.map((p) => {
            const dot = el("i", { attrs: { "aria-hidden": "true" } });
            dot.style.background = playerColor(p.id);
            return el("li", {}, dot, p.name, el("b", { text: totals.get(p.id) }));
        })),
        el("p", { text: `Round ${match.roundIndex + 1} of 5` }),
        el("div", { class: "mini-dots", attrs: { "aria-hidden": "true" } },
            ...[0, 1, 2, 3, 4].map((round) => el("i", { class: round <= match.roundIndex ? "is-on" : "" }))));

    const pair = el("div", { class: "pair" },
        el("div", { class: "pair-city" }, el("b", { text: question.cityA.name }), el("span", { text: question.cityA.stateOrUT })),
        el("div", { class: "pair-link", text: "?", attrs: { "aria-hidden": "true" } }),
        el("div", { class: "pair-city" }, el("b", { text: question.cityB.name }), el("span", { text: question.cityB.stateOrUT })));

    fill(container,
        el("div", { class: "play-grid" },
            el("section", { class: "card play-card" },
                el("div", { class: "play-top" },
                    el("div", { class: "who" }, avatar(player, "lg"),
                        el("div", {}, `${player.name}’s turn`, el("small", { text: `Player ${match.turnIndex + 1} of ${match.players.length}` }))),
                    dial),
                el("h1", { text: "How far apart are they?", attrs: { tabindex: -1 } }),
                pair,
                form,
                live),
            panel));

    paintSlider();
    draw();
    timerId = setInterval(draw, reduced ? 250 : 50);

    const unregister = controller.registerGuessReader(() => lastOnTimeInput);

    return {
        update() {},
        focus() { input.focus({ preventScroll: true }); },
        destroy() {
            clearInterval(timerId);
            unregister();
        }
    };
}
