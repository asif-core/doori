// The match engine: a pure function from (state, action) to a new state or a rejection.
//
// Rules that make it trustworthy:
//   - It never mutates its input and never touches the DOM, storage, the clock or randomness.
//   - Every state it returns is deep-frozen, so a screen cannot corrupt a match by accident.
//   - On a rejection it returns no state at all.
//   - Randomness is used only by createMatch; time and IDs only by buildMatchRecord.

import { roundToWholeKm } from "./distance.js";
import { deepFreeze } from "./freeze.js";
import { ROUNDS_PER_MATCH, selectPairs } from "./pairs.js";
import { addScores, createStandings, rankPlayers, scoreRound } from "./scoring.js";
import { parseGuess } from "./validateGuess.js";
import { validatePlayerNames } from "./validatePlayers.js";
import { RECORD_SCHEMA_VERSION, validateRecord } from "./validateRecord.js";

export const ACTION_PHASE = Object.freeze({
    CONFIRM_HANDOVER: "handover",
    SUBMIT_GUESS: "guessing",
    SHOW_ROUND_RESULT: "reveal",
    ADVANCE_ROUND: "roundResult"
});

const reject = (code, message) => ({ ok: false, error: { code, message } });
const accept = (state) => ({ ok: true, state: deepFreeze(state) });

const snapshot = (city) => ({
    id: city.id,
    name: city.name,
    stateOrUT: city.stateOrUT,
    lat: city.lat,
    lon: city.lon
});

/**
 * Starts a match: validates the names, draws five distinct pairs, fixes the five questions.
 * @returns {{ok: true, state: object} | {ok: false, error: object, errors?: object[]}}
 */
export function createMatch({ playerNames, cities, pairPool } = {}, { random } = {}) {
    const { names, errors } = validatePlayerNames(playerNames);

    if (errors.length > 0) return { ok: false, error: errors[0], errors };

    if (!Array.isArray(cities) || !Array.isArray(pairPool) || typeof random !== "function") {
        return reject("INVALID_INPUT", "createMatch needs cities, a pair pool and a random function.");
    }

    const picked = selectPairs(pairPool, ROUNDS_PER_MATCH, random);

    if (!picked.ok) return picked;

    const byId = new Map(cities.map((city) => [city.id, city]));
    const rounds = [];

    for (const [index, pair] of picked.pairs.entries()) {
        const cityA = byId.get(pair.cityAId);
        const cityB = byId.get(pair.cityBId);

        if (!cityA || !cityB) return reject("UNKNOWN_CITY", "A city in the pair pool is not in the city list.");

        rounds.push({
            question: {
                round: index + 1,
                cityA: snapshot(cityA),
                cityB: snapshot(cityB),
                canonicalKm: roundToWholeKm(pair.rawKm)
            },
            guesses: [],
            scores: null
        });
    }

    const players = names.map((name, index) => ({ id: index + 1, name }));

    return accept({
        players,
        rounds,
        roundIndex: 0,
        turnIndex: 0,
        phase: "handover",
        standings: createStandings(players),
        ranking: null,
        result: null
    });
}

/**
 * @param {object} state a state produced by createMatch or by this function
 * @param {{type: string, rawInput?: string, timedOut?: boolean}} action
 */
export function matchEngine(state, action) {
    // 1 and 2: the action itself must be well formed and known.
    if (!action || typeof action !== "object" || typeof action.type !== "string" ||
        !Object.hasOwn(ACTION_PHASE, action.type)) {
        return reject("UNKNOWN_ACTION", "That action is not part of the game.");
    }

    // 3: nothing happens after the match is complete.
    if (state.phase === "complete") {
        return reject("MATCH_COMPLETE", "The match is already complete.");
    }

    // 4: the action must be legal in the current phase.
    if (ACTION_PHASE[action.type] !== state.phase) {
        return reject("ILLEGAL_TRANSITION", `${action.type} is not allowed during the ${state.phase} phase.`);
    }

    switch (action.type) {
        case "CONFIRM_HANDOVER":
            return accept({ ...state, phase: "guessing" });

        case "SUBMIT_GUESS":
            return submitGuess(state, action);

        case "SHOW_ROUND_RESULT":
            return showRoundResult(state);

        default:
            return advanceRound(state);
    }
}

function submitGuess(state, action) {
    // 5: payload checks. A timed-out guess is never rejected for its content.
    const parsed = parseGuess(action.rawInput);
    let valueKm = parsed.ok ? parsed.valueKm : null;

    if (!parsed.ok && action.timedOut !== true) {
        return reject("INVALID_GUESS", parsed.error.message);
    }

    const player = state.players[state.turnIndex];
    const rounds = state.rounds.map((round, index) =>
        index === state.roundIndex
            ? { ...round, guesses: [...round.guesses, { playerId: player.id, valueKm }] }
            : round
    );

    const lastPlayer = state.turnIndex === state.players.length - 1;

    return accept({
        ...state,
        rounds,
        phase: lastPlayer ? "reveal" : "handover",
        turnIndex: lastPlayer ? state.turnIndex : state.turnIndex + 1
    });
}

function showRoundResult(state) {
    const current = state.rounds[state.roundIndex];
    const scores = scoreRound(current.question, current.guesses);
    const standings = addScores(state.standings, scores);

    return accept({
        ...state,
        rounds: state.rounds.map((round, index) => (index === state.roundIndex ? { ...round, scores } : round)),
        standings,
        ranking: rankPlayers(standings),
        phase: "roundResult"
    });
}

function advanceRound(state) {
    if (state.roundIndex < ROUNDS_PER_MATCH - 1) {
        return accept({ ...state, roundIndex: state.roundIndex + 1, turnIndex: 0, phase: "handover" });
    }

    return accept({
        ...state,
        turnIndex: 0,
        phase: "complete",
        result: {
            ranking: state.ranking,
            winnerIds: state.ranking.filter((entry) => entry.rank === 1).map((entry) => entry.playerId)
        }
    });
}

/**
 * Stamps a finished match with an ID and a time so it can be saved.
 * @param {object} state a state in the complete phase
 * @param {{id: string, completedAt: number}} meta supplied by the caller (injected ID and clock)
 */
export function buildMatchRecord(state, { id, completedAt } = {}) {
    if (!state || state.phase !== "complete" || !state.result) {
        return reject("MATCH_NOT_COMPLETE", "Only a completed match can be turned into a record.");
    }

    const record = {
        schemaVersion: RECORD_SCHEMA_VERSION,
        id,
        completedAt,
        players: state.players.map((player) => ({ id: player.id, name: player.name })),
        rounds: state.rounds.map((round) => ({
            round: round.question.round,
            cityA: { ...round.question.cityA },
            cityB: { ...round.question.cityB },
            canonicalKm: round.question.canonicalKm,
            results: round.scores.map((score) => ({ ...score }))
        })),
        ranking: state.result.ranking.map((entry) => ({ ...entry })),
        winnerIds: [...state.result.winnerIds]
    };

    const problems = validateRecord(record);

    if (problems.length > 0) return reject("INVALID_RECORD", problems[0].message);

    return { ok: true, record: deepFreeze(record) };
}

/**
 * The invariants every state must satisfy. Used by tests (and optionally in development);
 * the engine itself trusts the states it is given.
 * @returns {string[]} descriptions of every broken invariant; empty when all hold
 */
export function checkInvariants(state) {
    const broken = [];
    const check = (condition, message) => { if (!condition) broken.push(message); };

    const n = state.players.length;
    const round = state.rounds[state.roundIndex];

    check(state.rounds.length === ROUNDS_PER_MATCH, "rounds has length 5");
    check(state.roundIndex >= 0 && state.roundIndex <= 4, "roundIndex is 0 to 4");
    check(n >= 2 && n <= 4, "2 to 4 players");

    if (state.phase === "handover" || state.phase === "guessing") {
        check(state.turnIndex >= 0 && state.turnIndex < n, "turnIndex is a valid seat");
        check(round.guesses.length === state.turnIndex, "guesses match turnIndex");
        check(round.scores === null, "current round is not yet scored");
    }

    if (state.phase === "reveal") {
        check(round.guesses.length === n, "reveal: every player has guessed");
        check(round.scores === null, "reveal: scores not yet set");
        check(state.turnIndex === n - 1, "reveal: turnIndex stays on the last seat");
    }

    if (state.phase === "roundResult") {
        check(round.guesses.length === n && round.scores?.length === n, "roundResult: guesses and scores complete");
        check(state.turnIndex === n - 1, "roundResult: turnIndex stays on the last seat");
    }

    state.rounds.forEach((r, index) => {
        if (index > state.roundIndex) {
            check(r.guesses.length === 0 && r.scores === null, `round ${index + 1} untouched`);
        }
        if (index < state.roundIndex) {
            check(r.scores !== null && r.scores.length === n, `round ${index + 1} fully scored`);
        }
    });

    const scored = state.rounds.filter((r) => r.scores !== null);

    state.standings.forEach((standing) => {
        const mine = scored.flatMap((r) => r.scores.filter((s) => s.playerId === standing.playerId));
        const points = mine.reduce((sum, s) => sum + s.points, 0);
        const error = mine.reduce((sum, s) => sum + s.tieBreakHundredths, 0);

        check(standing.totalPoints === points, `standing ${standing.playerId} points match the scores`);
        check(standing.cumulativeErrorHundredths === error, `standing ${standing.playerId} error matches the scores`);
    });

    check(
        scored.length === 0
            ? state.ranking === null
            : JSON.stringify(state.ranking) === JSON.stringify(rankPlayersCopy(state.standings)),
        "ranking is null until round 1 is scored, then matches the standings"
    );

    if (state.phase === "complete") {
        check(state.roundIndex === 4 && scored.length === 5, "complete: all five rounds scored");
        check(state.result !== null && JSON.stringify(state.result.ranking) === JSON.stringify(state.ranking),
            "complete: result.ranking equals ranking");
        check(state.turnIndex === 0, "complete: turnIndex is 0");
    } else {
        check(state.result === null, "result is null before completion");
    }

    return broken;
}

// Local copy so checkInvariants can compare against a fresh ranking.
function rankPlayersCopy(standings) {
    return rankPlayers(standings);
}
