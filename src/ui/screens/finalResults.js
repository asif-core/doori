// Final results: the winner (or joint winners), the podium, the match statistics, every round,
// and whether the match was saved. A failed save changes only the notice: the results always show.

import { avatar } from "../components/avatar.js";
import { el, fill } from "../dom.js";
import { formatDistance, formatNumber, formatPercentHundredths, joinNames } from "../formatters.js";

const SAVE_MESSAGES = {
    STORAGE_FULL: "Couldn’t save this match: storage is full. Delete older matches in History to make room. Your results are still shown.",
    STORAGE_UNAVAILABLE: "This match wasn’t saved because history isn’t available in this browser. Your results are still shown.",
    HISTORY_CORRUPT: "This match wasn’t saved because the saved history couldn’t be read. You can reset it in History. Your results are still shown.",
    HISTORY_UNSUPPORTED_VERSION: "This match wasn’t saved because the saved history was written by another version of the game. Your results are still shown."
};

const POD_HEIGHT = { 1: 13, 2: 11.2, 3: 9.6, 4: 8.4 };

export function saveMessage(view) {
    if (view.saveStatus === "saved") return { text: "Saved to match history.", problem: false };

    return { text: SAVE_MESSAGES[view.saveError?.code] ?? "Couldn’t save this match. Your results are still shown.", problem: true };
}

function statCard(heading, lines) {
    return el("section", { class: "card stat-card" }, el("h2", { text: heading }), ...lines.map((line) => el("p", { text: line })));
}

export function mount({ container, controller, view }) {
    const { match, finalStats } = view;
    const byId = new Map(match.players.map((player) => [player.id, player]));
    const ranking = match.result.ranking;
    const winners = match.result.winnerIds.map((id) => byId.get(id).name);
    const winnerPoints = ranking[0].totalPoints;
    const who = (id) => byId.get(id).name;

    const podium = el("div", { class: "podium" },
        ...ranking.map((entry) => {
            const pod = el("div", { class: "pod-wrap" }, el("div", { class: "pod" },
                el("span", { class: "pod-rank", text: entry.rank }),
                avatar(byId.get(entry.playerId), "md"),
                el("span", { class: "pod-name", text: who(entry.playerId) }),
                el("span", { class: "pod-total", text: formatNumber(entry.totalPoints) })));

            pod.firstElementChild.style.setProperty("--h", `${POD_HEIGHT[entry.rank] ?? 8.4}rem`);
            return pod;
        }));

    const hero = el("section", { class: "card final-hero", attrs: { "data-tilt": "" } },
        el("small", { text: "Final results" }),
        el("h1", { text: winners.length > 1 ? `${joinNames(winners)} share first place` : `${winners[0]} wins`, attrs: { tabindex: -1 } }),
        el("p", { class: "final-sub", text: `${formatNumber(winnerPoints)} points${winners.length > 1 ? " each" : ""} after five rounds` }),
        podium);

    // ---- statistics (final-screen set agreed in Phase 4; ties are all shown)
    const stats = [];

    if (finalStats) {
        const answered = finalStats.noAnswers > 0 ? ` (${finalStats.noAnswers} ${finalStats.noAnswers === 1 ? "turn" : "turns"} with no answer)` : "";

        stats.push(
            statCard("Rounds completed", [String(finalStats.roundsCompleted)]),
            statCard("Total guesses", [`${finalStats.totalGuesses}${answered}`]),
            statCard("Perfect guesses", [finalStats.perfectGuesses === 0 ? "None this match" : `${finalStats.perfectGuesses} exact ${finalStats.perfectGuesses === 1 ? "guess" : "guesses"}`]),
            statCard("Closest estimate", finalStats.bestAccuracy.length
                ? finalStats.bestAccuracy.map((s) => `${who(s.playerId)}, round ${s.round}: ${formatPercentHundredths(s.errorHundredths)} error`)
                : ["No answers were given"]),
            statCard("Highest round score", finalStats.highestRoundScores.length
                ? finalStats.highestRoundScores.map((s) => `${who(s.playerId)}, round ${s.round}: ${s.points} points`)
                : ["No points were scored"]));
    }

    // ---- round by round
    const head = el("tr", {}, el("th", { text: "Round" }), el("th", { text: "Pair" }),
        ...match.players.map((p) => el("th", { class: "num", text: p.name })));
    const body = match.rounds.map((round) => el("tr", {}, el("td", { text: round.question.round }),
        el("td", { text: `${round.question.cityA.name} to ${round.question.cityB.name}` }),
        ...match.players.map((p) => el("td", { class: "num", text: round.scores.find((s) => s.playerId === p.id).points }))));
    const totals = el("tr", {}, el("td"), el("td", { text: "Total" }),
        ...match.players.map((p) => el("td", { class: "num" }, el("b", { text: ranking.find((r) => r.playerId === p.id).totalPoints }))));

    const table = el("section", { class: "card rounds-card" }, el("h2", { text: "Round by round" }),
        el("div", { class: "table-wrap" }, el("table", {}, el("thead", {}, head), el("tbody", {}, ...body, totals))));

    const saved = saveMessage(view);
    const again = el("button", { class: "primary-action", text: "Play again", attrs: { type: "button" } });
    const home = el("button", { class: "ghost-action", text: "Back to home", attrs: { type: "button" } });

    again.addEventListener("click", () => controller.dispatch({ type: "PLAY_AGAIN" }));
    home.addEventListener("click", () => controller.dispatch({ type: "NAVIGATE", to: "home" }));

    fill(container,
        hero,
        stats.length > 0 && el("div", { class: "stat-grid" }, ...stats),
        table,
        el("p", { class: saved.problem ? "notice" : "saved-line", text: saved.text, attrs: { role: "status" } }),
        el("div", { class: "final-actions" }, again, home));

    return {
        update() {},
        focus() { container.querySelector("h1").focus({ preventScroll: true }); },
        destroy() {}
    };
}
