// Match history: completed matches saved in this browser, with delete (one match) and clear all.

import { backLink } from "../components/backLink.js";
import { createConfirmDialog } from "../components/confirmDialog.js";
import { el, fill } from "../dom.js";
import { formatDateTime, joinNames } from "../formatters.js";

export function mount({ container, controller, view, announce, initial }) {
    let pending = null; // { kind: "one", id, when } or { kind: "all" }

    const dialog = createConfirmDialog({
        title: "Delete this match?",
        message: "",
        confirmLabel: "Delete",
        onCancel: () => { pending = null; },
        onConfirm: () => {
            const action = pending;

            pending = null;

            if (action?.kind === "all") {
                const result = controller.dispatch({ type: "RESET_HISTORY" });

                announce(result.ok ? "History cleared." : "History could not be cleared.");
                container.querySelector("h1")?.focus({ preventScroll: true });
            } else if (action?.kind === "one") {
                const result = controller.dispatch({ type: "DELETE_HISTORY_RECORD", id: action.id });

                announce(result.ok ? "Match deleted. Your other matches are untouched." : "That match could not be deleted.");
                container.querySelector("h1")?.focus({ preventScroll: true });
            }
        }
    });

    const notice = (text) => el("p", { class: "notice", text, attrs: { role: "status" } });

    function ask(kind, details) {
        pending = { kind, ...details };
        dialog.setText(kind === "all"
            ? { title: "Clear all match history?", message: "Every saved match will be removed from this browser. This cannot be undone." }
            : { title: "Delete this match?", message: `The match from ${details.when} will be removed from this browser. Your other matches are not affected.` });
        dialog.open();
    }

    function item(summary) {
        const when = formatDateTime(summary.completedAt);
        const remove = el("button", { class: "ghost-action is-small", text: "Delete", attrs: { type: "button", "aria-label": `Delete match from ${when}` } });
        const winners = summary.winnerNames;

        remove.addEventListener("click", () => ask("one", { id: summary.id, when }));

        return el("li", { class: "history-item" },
            el("div", {}, el("time", { text: when }),
                el("h2", { text: winners.length > 1 ? `${joinNames(winners)} shared first place` : `${winners[0]} won` })),
            remove,
            el("div", { class: "chips" }, ...summary.totals.map((t) => el("span", {}, t.name, el("b", { text: t.totalPoints })))));
    }

    function render(current) {
        const { history } = current;
        const parts = [el("h1", { text: "Match history", attrs: { tabindex: -1 } })];

        if (history.status === "unavailable") {
            parts.push(notice("History isn’t available in this browser. You can still play."));
        } else if (history.status === "unreadable") {
            const reset = el("button", { class: "ghost-action", text: "Reset history", attrs: { type: "button" } });

            reset.addEventListener("click", () => ask("all", {}));
            parts.push(notice("The saved history couldn’t be read, so no matches are shown and new matches can’t be saved. You can reset it to start fresh."), reset);
        } else {
            if (history.skippedCount > 0) {
                parts.push(notice(history.skippedCount === 1
                    ? "1 saved match couldn’t be read and was skipped."
                    : `${history.skippedCount} saved matches couldn’t be read and were skipped.`));
            }

            if (history.summaries.length === 0) {
                const start = el("button", { class: "primary-action", text: "Start a match", attrs: { type: "button" } });

                start.addEventListener("click", () => controller.dispatch({ type: "NAVIGATE", to: "playerSetup" }));
                parts.push(el("section", { class: "card empty-card" },
                    el("h2", { text: "No completed matches yet" }),
                    el("p", { text: "Finished matches will be listed here with their final scores." }), start));
            } else {
                const clearAll = el("button", { class: "ghost-action is-small", text: "Clear all", attrs: { type: "button" } });

                clearAll.addEventListener("click", () => ask("all", {}));
                parts.push(el("p", { class: "history-count", text: `${history.summaries.length} saved ${history.summaries.length === 1 ? "match" : "matches"}` }, clearAll),
                    el("ul", { class: "history-list" }, ...history.summaries.map(item)));
            }
        }

        fill(container, backLink(controller), ...parts, dialog.element);
    }

    render(view);

    return {
        update(current) { render(current); },
        focus() { if (!initial) container.querySelector("h1").focus({ preventScroll: true }); },
        destroy() { dialog.close(); }
    };
}
