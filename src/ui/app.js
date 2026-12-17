// The renderer. It owns the page shell (skip link, header, footer, live region, leave dialog)
// and shows exactly one screen at a time, chosen by the controller's view state.
//
// A screen is mounted again whenever the *question being asked of the player* changes: another
// screen, another player's turn or another round. While it stays the same (typing a guess, a
// problem message, the leave prompt), the screen is only told to update(), so what a player has
// typed is never lost.
//
// Screen modules export mount(ctx) -> { update(view), focus?(), destroy() }.

import { createConfirmDialog } from "./components/confirmDialog.js";
import { el } from "./dom.js";
import { applyTheme } from "./theme.js";
import * as credits from "./screens/credits.js";
import * as fatalError from "./screens/fatalError.js";
import * as finalResults from "./screens/finalResults.js";
import * as gameplay from "./screens/gameplay.js";
import * as handover from "./screens/handover.js";
import * as history from "./screens/history.js";
import * as home from "./screens/home.js";
import * as playerSetup from "./screens/playerSetup.js";
import * as reveal from "./screens/reveal.js";
import * as roundResult from "./screens/roundResult.js";
import * as startupError from "./screens/startupError.js";

const SCREENS = { home, playerSetup, handover, gameplay, reveal, roundResult, finalResults, history, credits, startupError, fatalError };

const TITLES = {
    home: "DOORI | The India Distance Challenge",
    playerSetup: "Players | DOORI",
    handover: "Pass the device | DOORI",
    gameplay: "Your guess | DOORI",
    reveal: "The distance | DOORI",
    roundResult: "Round result | DOORI",
    finalResults: "Final results | DOORI",
    history: "Match history | DOORI",
    credits: "Credits | DOORI",
    startupError: "DOORI can’t start",
    fatalError: "Something went wrong | DOORI"
};

const MENU_SCREENS = new Set(["home", "playerSetup", "history", "credits"]);
const ERROR_SCREENS = new Set(["startupError", "fatalError"]);
const THEME_CHOICES = [["system", "System"], ["light", "Light"], ["dark", "Dark"]];

const inUnfinishedMatch = (view) => Boolean(view.match) && view.match.phase !== "complete";

/** Same key = same screen for the player; a different key means a fresh mount. */
export function screenKey(view) {
    return view.match ? `${view.screen}:${view.match.roundIndex}:${view.match.turnIndex}` : view.screen;
}

export function mountApp({ root, controller }) {
    let current = null;
    let shownTheme = null;
    let firstRender = true;

    // ---- the shell
    let announceTimer = 0;
    const announcer = el("p", { class: "visually-hidden", attrs: { role: "status", "aria-live": "polite" } });
    const announce = (text) => {
        clearTimeout(announceTimer);
        announcer.textContent = "";
        announceTimer = setTimeout(() => { announcer.textContent = text; }, 30);
    };

    const skip = el("a", { class: "skip-link", text: "Skip to main content", attrs: { href: "#main-content" } });
    const brand = el("a", { class: "brand", attrs: { href: "#" } },
        el("span", { class: "brand-arch", attrs: { "aria-hidden": "true" } }, el("span", { text: "दू", attrs: { lang: "hi" } })),
        el("span", { class: "brand-copy" },
            el("strong", { class: "brand-name", text: "Doori" }),
            el("span", { class: "brand-subtitle", text: "The India Distance Challenge" })));

    const mode = el("span", { class: "header-mode", text: "Pass & play" });
    const leave = el("button", { class: "ghost-action is-small", text: "Leave", attrs: { type: "button", hidden: true, "aria-label": "Leave match" } });
    const themeButtons = THEME_CHOICES.map(([value, label]) => {
        const button = el("button", { class: "theme-option", text: label, attrs: { type: "button", "aria-pressed": "false" }, dataset: { themeChoice: value } });

        button.addEventListener("click", () => controller.dispatch({ type: "SET_THEME", theme: value }));
        return button;
    });

    const header = el("header", { class: "site-header" },
        el("div", { class: "header-bar glass" }, brand,
            el("div", { class: "header-controls" }, mode, leave,
                el("div", { class: "theme-control", attrs: { role: "group", "aria-label": "Colour theme" } }, ...themeButtons))));

    const slot = el("div", { class: "screen-slot" });
    const footerCard = el("div", { class: "site-footer glass" });

    const footerHistory = el("button", { class: "footer-link", text: "Match history", attrs: { type: "button" } });
    const footerCredits = el("button", { class: "footer-link", text: "Credits", attrs: { type: "button" } });

    footerCard.append(
        el("span", { class: "footer-brand", text: "Doori" }),
        el("nav", { class: "footer-nav", attrs: { "aria-label": "More" } }, footerHistory, footerCredits),
        el("span", { class: "site-credit" }, "Geographical data from ",
            el("a", { text: "GeoNames", attrs: { href: "https://www.geonames.org/", target: "_blank", rel: "noopener noreferrer" } }),
            ", licensed under ",
            el("a", { text: "CC BY 4.0", attrs: { href: "https://creativecommons.org/licenses/by/4.0/", target: "_blank", rel: "noopener noreferrer" } }),
            ". Selected records, display names and structure were curated for DOORI. GeoNames does not endorse this game."));

    const signatureLink = (text) => el("a", {
        text,
        attrs: { href: "https://github.com/asif-core", target: "_blank", rel: "noopener noreferrer" }
    });
    const signatureCredits = el("button", { class: "home-signature-button", text: "Credits", attrs: { type: "button" } });
    const homeSignature = el("div", { class: "home-signature", attrs: { hidden: true } },
        el("p", { class: "home-signature-line" }, "A project by ", signatureLink("Asif")),
        el("p", { class: "home-signature-meta" },
            signatureLink("GitHub"),
            el("span", { text: " · ", attrs: { "aria-hidden": "true" } }),
            signatureCredits,
            el("span", { text: " · ", attrs: { "aria-hidden": "true" } }),
            el("span", { text: "v1.0" })));

    const footer = el("footer", { class: "site-footer-group", attrs: { hidden: true } }, footerCard, homeSignature);

    const leaveDialog = createConfirmDialog({
        title: "Leave this match?",
        message: "",
        confirmLabel: "Leave match",
        cancelLabel: "Keep playing",
        onConfirm: () => controller.dispatch({ type: "CONFIRM_LEAVE" }),
        onCancel: () => controller.dispatch({ type: "CANCEL_LEAVE" })
    });

    root.replaceChildren(skip, el("div", { class: "site-shell" }, header, slot, footer), announcer, leaveDialog.element);

    const goHome = (event) => { event?.preventDefault(); controller.dispatch({ type: "NAVIGATE", to: "home" }); };

    brand.addEventListener("click", goHome);
    leave.addEventListener("click", () => controller.dispatch({ type: "NAVIGATE", to: "home" }));
    footerHistory.addEventListener("click", () => controller.dispatch({ type: "NAVIGATE", to: "history" }));
    footerCredits.addEventListener("click", () => controller.dispatch({ type: "NAVIGATE", to: "credits" }));
    signatureCredits.addEventListener("click", () => controller.dispatch({ type: "NAVIGATE", to: "credits" }));
    skip.addEventListener("click", (event) => {
        event.preventDefault();
        slot.querySelector("main")?.focus();
    });

    // ---- rendering
    function mountScreen(view) {
        const main = el("main", { class: `screen screen--${view.screen}`, attrs: { id: "main-content", tabindex: -1 } });

        slot.replaceChildren(main);

        const instance = SCREENS[view.screen].mount({ container: main, controller, view, announce, initial: firstRender });

        document.title = TITLES[view.screen] ?? TITLES.home;

        if (!firstRender) {
            window.scrollTo(0, 0);
            instance.focus?.();
        }

        return instance;
    }

    function syncShell(view) {
        if (view.theme !== shownTheme) {
            shownTheme = view.theme;
            applyTheme(view.theme);
        }

        for (const button of themeButtons) button.setAttribute("aria-pressed", String(button.dataset.themeChoice === view.theme));

        const playing = inUnfinishedMatch(view);

        mode.textContent = playing ? `Round ${view.match.roundIndex + 1} of 5` : "Pass & play";
        leave.hidden = !playing;
        header.dataset.playing = String(playing);
        footer.hidden = !MENU_SCREENS.has(view.screen);
        homeSignature.hidden = view.screen !== "home";
        brand.setAttribute("aria-disabled", String(ERROR_SCREENS.has(view.screen)));

        if (view.pendingLeave) {
            leaveDialog.setText({
                title: "Leave this match?",
                message: view.screen === "gameplay"
                    ? "The timer keeps running. Only finished matches are saved, so leaving now means this match is lost."
                    : "Only finished matches are saved, so leaving now means this match is lost."
            });
            leaveDialog.open();
        } else {
            leaveDialog.close();
        }
    }

    function render(view) {
        syncShell(view);

        const key = screenKey(view);

        try {
            if (current && current.key === key) {
                current.instance.update(view);
            } else {
                current?.instance.destroy();
                current = null;
                current = { key, instance: mountScreen(view) };
            }
        } catch (error) {
            current = null;

            if (view.screen === "fatalError") {
                slot.replaceChildren(el("main", { attrs: { id: "main-content" } }, el("h1", { text: "Something went wrong" }), el("p", { text: "Please reload the page." })));
                return;
            }

            controller.reportFatal(error);
            return;
        }

        firstRender = false;
    }

    const unsubscribe = controller.subscribe(render);

    render(controller.getViewState());

    return {
        destroy() {
            clearTimeout(announceTimer);
            unsubscribe();
            current?.instance.destroy();
            current = null;
        }
    };
}
