// Round result: what each player scored this round, and the standings so far.

import { avatar } from "../components/avatar.js";
import { roundTrack } from "../components/roundTrack.js";
import { el, playerColor, fill } from "../dom.js";
import { formatDistance, formatPercent, joinNames } from "../formatters.js";

const stat = (label, value) => el("span", {}, `${label} `, el("b", { text: value }));

export function mount({ container, controller, view }) {
    const { match } = view;
    const round = match.rounds[match.roundIndex];
    const { question } = round;
    const lastRound = match.roundIndex === 4;
    const byId = new Map(match.players.map((player) => [player.id, player]));

    const rows = round.scores.map((score) => {
        const player = byId.get(score.playerId);
        const name = el("span", { class: "nm" }, player.name, score.exact && el("small", { text: "Exact" }));
        const stats = el("span", { class: "st" },
            ...(score.guessKm === null
                ? [stat("Guess", "No answer"), stat("Counts as", "worst possible error")]
                : [stat("Guess", formatDistance(score.guessKm)), stat("Off by", formatDistance(score.differenceKm)), stat("Error", formatPercent(score.errorPercent))]));
        const coin = el("span", { class: score.points ? "coin" : "coin is-zero", text: score.points, attrs: { "aria-label": `${score.points} points` } });

        return el("div", { class: "result-row" }, avatar(player, "md"), name, coin, stats);
    });

    const bars = [];
    const standings = match.ranking.map((entry) => {
        const player = byId.get(entry.playerId);
        const fill = el("i");

        fill.style.setProperty("--c", playerColor(player.id));
        fill.style.width = "0%";
        bars.push([fill, (entry.totalPoints / 500) * 100]);

        return el("li", {}, el("span", { class: "rank", text: entry.rank }), el("span", { class: "nm", text: player.name }),
            el("span", { class: "total", text: entry.totalPoints }), el("div", { class: "bar", attrs: { "aria-hidden": "true" } }, fill));
    });

    const leaders = match.ranking.filter((entry) => entry.rank === 1).map((entry) => byId.get(entry.playerId).name);
    const lead = leaders.length > 1
        ? `${joinNames(leaders)} share first place.`
        : `${leaders[0]} leads after round ${match.roundIndex + 1}.`;

    const next = el("button", { class: "primary-action is-block", text: lastRound ? "See final results" : "Next round", attrs: { type: "button" } });

    next.addEventListener("click", () => controller.dispatch({ type: "MATCH_ACTION", action: { type: "ADVANCE_ROUND" } }));

    fill(container,
        el("h1", { text: `Round ${match.roundIndex + 1} result`, attrs: { tabindex: -1 } }),
        el("p", { class: "result-sub", text: `${question.cityA.name} to ${question.cityB.name}: ${formatDistance(question.canonicalKm)}` }),
        roundTrack({ current: match.roundIndex + 1 }),
        el("div", { class: "result-cols" },
            el("section", { class: "card", attrs: { "aria-labelledby": "h-round", "data-tilt": "" } }, el("h2", { text: "This round", attrs: { id: "h-round" } }), ...rows),
            el("section", { class: "card", attrs: { "aria-labelledby": "h-stand", "data-tilt": "" } },
                el("h2", { text: "Standings", attrs: { id: "h-stand" } }),
                el("ol", { class: "stand" }, ...standings),
                el("p", { class: "lead-line", text: lead, attrs: { role: "status" } }))),
        next);

    // The bars grow from zero on the next two frames, so the width change is animated.
    let frame1 = 0;
    let frame2 = 0;
    frame1 = requestAnimationFrame(() => {
        frame2 = requestAnimationFrame(() => bars.forEach(([fill, pct]) => { fill.style.width = `${pct}%`; }));
    });

    return {
        update() {},
        focus() { next.focus({ preventScroll: true }); },
        destroy() {
            cancelAnimationFrame(frame1);
            cancelAnimationFrame(frame2);
        }
    };
}
