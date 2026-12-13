// The game controller: the one place that holds the current state of the app.
//
//   screens  --dispatch(command)-->  controller  --engine/storage/timer-->  new view state
//   screens  <--subscribe(view)----  controller
//
// It owns the match (a deep-frozen state from the pure engine), the 20-second turn timer, saving a
// finished match exactly once, and which screen is showing. Screens never import the engine, scoring
// or storage: they read the view state, call dispatch, and draw.
//
// Everything with a side effect is injected (history, random, clock, createId, now, setTimer,
// clearTimer), so a whole match can be played in a test with a fake clock and a seeded generator.

import { deepFreeze } from "../core/freeze.js";
import { buildMatchRecord, createMatch, matchEngine } from "../core/matchEngine.js";
import { computeStatistics, summarizeMatch } from "../core/matchStatistics.js";
import { parseGuess } from "../core/validateGuess.js";
import { THEMES } from "../storage/preferences.js";
import { createTurnTimer } from "./turnTimer.js";

/** The screens a player can navigate to by choice. Every other screen follows the engine phase. */
export const MENU_SCREENS = Object.freeze(["home", "playerSetup", "history", "credits"]);

const PHASE_SCREEN = Object.freeze({
    handover: "handover",
    guessing: "gameplay",
    reveal: "reveal",
    roundResult: "roundResult",
    complete: "finalResults"
});

// Rejections that come from a stale tap (a second click on a button that already worked).
// They are returned to the caller but never shown to the player.
const QUIET_REJECTIONS = new Set(["ILLEGAL_TRANSITION", "MATCH_COMPLETE"]);

const reject = (code, message) => ({ ok: false, error: { code, message } });

/**
 * @param {object} deps see the list in the file header; `outline` and `cities` feed the screens
 */
export function createGameController({
    cities = [],
    pairPool = [],
    outline = null,
    startupErrors = [],
    problems = [],
    history,
    preferences,
    random,
    clock,
    createId,
    now,
    setTimer,
    clearTimer,
    durationMs
} = {}) {
    for (const [name, value] of Object.entries({ history, random, clock, createId, now, setTimer, clearTimer })) {
        if (value === undefined || value === null) throw new TypeError(`createGameController needs ${name}.`);
    }

    const startupFailed = startupErrors.length > 0;

    const s = {
        menuScreen: "home",
        match: null,
        lastProblem: null,
        problems: [...problems],
        history: { status: "idle", matches: [], summaries: [], skippedCount: 0, errorCode: null },
        turnTimer: null,
        timeoutNotice: null,
        saveStatus: "idle",
        saveError: null,
        draftNames: [],
        pendingLeave: null,
        finalStats: null,
        theme: preferences?.getTheme?.() ?? "system",
        fatal: null
    };

    const listeners = new Set();
    let guessReader = null;
    let view;

    const timer = createTurnTimer({ durationMs, now, setTimer, clearTimer, onExpire: handleExpiry });

    // ---------------------------------------------------------------- view state

    function currentScreen() {
        if (s.fatal) return "fatalError";
        if (startupFailed) return "startupError";
        if (s.match) return PHASE_SCREEN[s.match.phase];

        return s.menuScreen;
    }

    function publish() {
        view = deepFreeze({
            screen: currentScreen(),
            match: s.match,
            lastProblem: s.lastProblem,
            problems: s.problems,
            history: s.history,
            startupErrors,
            turnTimer: s.turnTimer,
            timeoutNotice: s.timeoutNotice,
            saveStatus: s.saveStatus,
            saveError: s.saveError,
            draftNames: s.draftNames,
            pendingLeave: s.pendingLeave,
            finalStats: s.finalStats,
            mapAvailable: outline !== null,
            theme: s.theme,
            fatal: s.fatal
        });

        for (const listener of [...listeners]) listener(view);
    }

    // ------------------------------------------------------------------- helpers

    function loadHistory() {
        const loaded = history.load();

        s.history = loaded.ok
            ? {
                status: "ready",
                matches: loaded.matches,
                summaries: loaded.matches.map(summarizeMatch),
                skippedCount: loaded.skippedCount,
                errorCode: null
            }
            : {
                status: loaded.error.code === "STORAGE_UNAVAILABLE" ? "unavailable" : "unreadable",
                matches: [],
                summaries: [],
                skippedCount: 0,
                errorCode: loaded.error.code
            };
    }

    function clearMatch() {
        timer.stop();
        s.match = null;
        s.turnTimer = null;
        s.timeoutNotice = null;
        s.pendingLeave = null;
        s.saveStatus = "idle";
        s.saveError = null;
        s.finalStats = null;
        s.lastProblem = null;
    }

    function goToMenu(target) {
        clearMatch();
        s.menuScreen = target;

        if (target === "history") loadHistory();
    }

    function beginMatch(playerNames) {
        s.draftNames = Array.isArray(playerNames) ? playerNames.map((name) => String(name ?? "")) : [];

        const result = createMatch({ playerNames, cities, pairPool }, { random });

        if (!result.ok) {
            s.lastProblem = { ...result.error, errors: result.errors ?? [result.error] };
            return result;
        }

        clearMatch();
        s.match = result.state;
        s.draftNames = result.state.players.map((player) => player.name);

        return result;
    }

    // A finished match is saved exactly once, on the transition into "complete".
    // A failed save never blocks the results: it only changes the notice on the final screen.
    function finishMatch() {
        try {
            const built = buildMatchRecord(s.match, { id: createId(), completedAt: clock() });

            if (!built.ok) {
                s.saveStatus = "failed";
                s.saveError = built.error;
                return;
            }

            s.finalStats = computeStatistics(built.record);

            const saved = history.save(built.record);

            s.saveStatus = saved.ok ? "saved" : "failed";
            s.saveError = saved.ok ? null : saved.error;
        } catch (error) {
            s.saveStatus = "failed";
            s.saveError = { code: "SAVE_FAILED", message: String(error?.message ?? error) };
        }
    }

    function matchAction(action) {
        if (!s.match) return reject("NO_MATCH", "There is no match in progress.");

        const before = s.match;
        const result = matchEngine(before, action);

        if (!result.ok) {
            if (!QUIET_REJECTIONS.has(result.error.code)) s.lastProblem = result.error;
            return result;
        }

        s.match = result.state;
        s.lastProblem = null;
        s.pendingLeave = null;

        const timedOut = action.type === "SUBMIT_GUESS" && action.timedOut === true;

        if (timedOut) {
            const guesses = result.state.rounds[before.roundIndex].guesses;

            s.timeoutNotice = {
                playerName: before.players[before.turnIndex].name,
                hadAnswer: guesses[guesses.length - 1].valueKm !== null
            };
        } else {
            s.timeoutNotice = null;
        }

        if (action.type === "CONFIRM_HANDOVER") {
            s.turnTimer = timer.start();
        } else {
            timer.stop();
            s.turnTimer = null;
        }

        if (result.state.phase === "complete") finishMatch();

        return result;
    }

    // The timer ran out: submit whatever is typed. The engine records a valid number as a guess and
    // anything else as "no answer", and never rejects a timed-out guess for its content.
    function handleExpiry() {
        if (!s.match || s.match.phase !== "guessing") return;

        let rawInput = "";

        try {
            rawInput = String(guessReader?.() ?? "");
        } catch {
            rawInput = "";
        }

        dispatch({ type: "MATCH_ACTION", action: { type: "SUBMIT_GUESS", rawInput, timedOut: true } });
    }

    function fatal(error) {
        timer.stop();
        s.turnTimer = null;
        s.fatal = { code: "UNEXPECTED_ERROR", message: String(error?.message ?? error) };
        publish();

        return { ok: false, error: s.fatal };
    }

    // ------------------------------------------------------------------ commands

    function handle(command) {
        if (!command || typeof command !== "object" || typeof command.type !== "string") {
            return reject("UNKNOWN_COMMAND", "That command is not part of the game.");
        }

        // The theme can still be changed on an error screen; nothing else can.
        if ((startupFailed || s.fatal) && command.type !== "SET_THEME") {
            return reject("GAME_UNAVAILABLE", "The game cannot run until the startup problem is fixed.");
        }

        switch (command.type) {
            case "NAVIGATE": {
                if (!MENU_SCREENS.includes(command.to)) return reject("UNKNOWN_SCREEN", "That screen does not exist.");

                // Leaving an unfinished match needs a yes. The turn timer keeps running meanwhile.
                if (s.match && s.match.phase !== "complete") {
                    s.pendingLeave = { to: command.to };
                    publish();
                    return { ok: true, pending: true };
                }

                goToMenu(command.to);
                publish();
                return { ok: true };
            }

            case "START_MATCH": {
                if (s.match && s.match.phase !== "complete") {
                    return reject("MATCH_IN_PROGRESS", "Finish or leave the current match first.");
                }

                const result = beginMatch(command.playerNames);
                publish();
                return result;
            }

            case "MATCH_ACTION": {
                // Input events can run ahead of a throttled timeout callback.
                if (command.action?.type === "SUBMIT_GUESS" && !command.action.timedOut &&
                    s.turnTimer && timer.check()) {
                    return reject("TURN_EXPIRED", "Time ran out.");
                }
                const result = matchAction(command.action);
                publish();
                return result;
            }

            case "CONFIRM_LEAVE": {
                if (!s.pendingLeave) return reject("NO_PENDING_LEAVE", "There is nothing to confirm.");

                goToMenu(s.pendingLeave.to);
                publish();
                return { ok: true };
            }

            case "CANCEL_LEAVE": {
                s.pendingLeave = null;
                publish();
                return { ok: true };
            }

            case "PLAY_AGAIN": {
                if (!s.match || s.match.phase !== "complete") {
                    return reject("MATCH_NOT_COMPLETE", "Play again is only available after a match.");
                }

                const result = beginMatch(s.match.players.map((player) => player.name));
                publish();
                return result;
            }

            case "DELETE_HISTORY_RECORD": {
                const result = history.remove(command.id);

                loadHistory();
                publish();
                return result;
            }

            case "RESET_HISTORY": {
                const result = history.reset();

                loadHistory();
                publish();
                return result;
            }

            case "SET_THEME": {
                if (!THEMES.includes(command.theme)) {
                    return reject("INVALID_THEME", "The theme must be system, light or dark.");
                }

                const result = preferences?.setTheme?.(command.theme) ?? { ok: true };

                if (!result.ok && result.error.code === "INVALID_THEME") return result;

                // A theme that cannot be saved still applies for this visit.
                s.theme = command.theme;
                publish();
                return { ok: true, saved: result.ok };
            }

            default:
                return reject("UNKNOWN_COMMAND", "That command is not part of the game.");
        }
    }

    function dispatch(command) {
        try {
            return handle(command);
        } catch (error) {
            return fatal(error);
        }
    }

    publish();

    return {
        getViewState: () => view,

        dispatch,

        /** @returns {() => void} unsubscribe */
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },

        /** Live check of what is typed, for the hint under the guess field. */
        checkGuess: (rawInput) => parseGuess(rawInput),

        /** The monotonic clock the turn deadline is measured on. */
        now,

        /** The gameplay screen registers a function that returns the text currently typed. */
        registerGuessReader(reader) {
            guessReader = reader;

            return () => { if (guessReader === reader) guessReader = null; };
        },

        /** Call when the tab becomes visible again: a turn that ran out while hidden ends now. */
        onVisible() {
            timer.check();
        },

        /** For the renderer: a screen that cannot be drawn becomes the fatal-error screen. */
        reportFatal: (error) => fatal(error),

        /** Fixed game data the Home and Reveal screens draw: the city list, the map rings, the pair count. */
        getGameData: () => ({ outline, cities, pairCount: pairPool.length })
    };
}
