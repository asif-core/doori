// Scoring and ranking: the frozen rules of the game, as pure functions.
//
//   E = |G - D| * 100 / D                          percentage error
//   points = 100 if G === D, otherwise max(0, min(99, round(100 - E + 1e-9)))
//   tie-break per round = min(E, 10000), rounded to two decimals (with the epsilon),
//                         stored as integer hundredths so five-round sums are exact.
//
// A round with no answer scores 0 and counts as the worst possible tie-break error.

export const MAX_POINTS = 100;
export const TIE_BREAK_ERROR_CAP = 10000;
export const NO_ANSWER_TIE_BREAK_HUNDREDTHS = TIE_BREAK_ERROR_CAP * 100;

const EPSILON = 1e-9;

export function percentError(guessKm, canonicalKm) {
    return (Math.abs(guessKm - canonicalKm) * 100) / canonicalKm;
}

export function pointsFor(guessKm, canonicalKm) {
    if (guessKm === canonicalKm) return MAX_POINTS;

    const error = percentError(guessKm, canonicalKm);
    return Math.max(0, Math.min(MAX_POINTS - 1, Math.round(100 - error + EPSILON)));
}

export function tieBreakHundredths(guessKm, canonicalKm) {
    const capped = Math.min(percentError(guessKm, canonicalKm), TIE_BREAK_ERROR_CAP);
    return Math.round((capped + EPSILON) * 100);
}

/** The score of one player for one round. `guessKm` is null when there was no answer. */
export function scorePlayer(canonicalKm, playerId, guessKm) {
    if (guessKm === null) {
        return {
            playerId,
            guessKm: null,
            differenceKm: null,
            errorPercent: null,
            tieBreakHundredths: NO_ANSWER_TIE_BREAK_HUNDREDTHS,
            points: 0,
            exact: false
        };
    }

    return {
        playerId,
        guessKm,
        differenceKm: Math.abs(guessKm - canonicalKm),
        errorPercent: percentError(guessKm, canonicalKm),
        tieBreakHundredths: tieBreakHundredths(guessKm, canonicalKm),
        points: pointsFor(guessKm, canonicalKm),
        exact: guessKm === canonicalKm
    };
}

/** One score per guess, in the order the guesses were given (seat order). */
export function scoreRound(question, guesses) {
    return guesses.map((guess) => scorePlayer(question.canonicalKm, guess.playerId, guess.valueKm));
}

export function createStandings(players) {
    return players.map((player) => ({ playerId: player.id, totalPoints: 0, cumulativeErrorHundredths: 0 }));
}

/** New standings with a round's scores added. The old standings are left untouched. */
export function addScores(standings, scores) {
    return standings.map((standing) => {
        const score = scores.find((s) => s.playerId === standing.playerId);

        return score
            ? {
                playerId: standing.playerId,
                totalPoints: standing.totalPoints + score.points,
                cumulativeErrorHundredths: standing.cumulativeErrorHundredths + score.tieBreakHundredths
            }
            : standing;
    });
}

/**
 * Most points first; on equal points, the lower cumulative error; players equal on both
 * share a rank and the next rank is skipped (1, 1, 3). Equal players keep seat order.
 */
export function rankPlayers(standings) {
    const sorted = [...standings].sort(
        (a, b) =>
            b.totalPoints - a.totalPoints ||
            a.cumulativeErrorHundredths - b.cumulativeErrorHundredths ||
            a.playerId - b.playerId
    );

    let rank = 0;

    return sorted.map((standing, index) => {
        const previous = sorted[index - 1];
        const tied =
            previous &&
            previous.totalPoints === standing.totalPoints &&
            previous.cumulativeErrorHundredths === standing.cumulativeErrorHundredths;

        if (!tied) rank = index + 1;

        return {
            rank,
            playerId: standing.playerId,
            totalPoints: standing.totalPoints,
            cumulativeErrorHundredths: standing.cumulativeErrorHundredths
        };
    });
}
