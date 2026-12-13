// Statistics and summaries derived from a completed-match record. Never stored.

/**
 * @returns {{roundsCompleted: number, totalGuesses: number, noAnswers: number, perfectGuesses: number,
 *            bestAccuracy: {playerId: number, round: number, errorHundredths: number}[],
 *            highestRoundScores: {playerId: number, round: number, points: number}[]}}
 */
export function computeStatistics(record) {
    let perfectGuesses = 0;
    let noAnswers = 0;
    const answered = [];
    const all = [];

    for (const round of record.rounds) {
        for (const result of round.results) {
            if (result.exact) perfectGuesses++;

            all.push({ playerId: result.playerId, round: round.round, points: result.points });

            if (result.guessKm === null) noAnswers++;

            if (result.guessKm !== null) {
                answered.push({
                    playerId: result.playerId,
                    round: round.round,
                    // The tie-break cap must not turn different estimates into a statistical tie.
                    errorHundredths: Math.round((result.errorPercent + 1e-9) * 100)
                });
            }
        }
    }

    const bestError = answered.length ? Math.min(...answered.map((a) => a.errorHundredths)) : null;
    const topPoints = all.length ? Math.max(...all.map((a) => a.points)) : 0;

    return {
        roundsCompleted: record.rounds.length,
        totalGuesses: answered.length,
        noAnswers,
        perfectGuesses,
        bestAccuracy: answered.filter((a) => a.errorHundredths === bestError),
        highestRoundScores: topPoints > 0 ? all.filter((a) => a.points === topPoints) : []
    };
}

/** What the history list shows for one saved match. */
export function summarizeMatch(record) {
    const nameOf = new Map(record.players.map((p) => [p.id, p.name]));

    return {
        id: record.id,
        completedAt: record.completedAt,
        totals: record.ranking.map((entry) => ({
            playerId: entry.playerId,
            name: nameOf.get(entry.playerId),
            totalPoints: entry.totalPoints,
            rank: entry.rank
        })),
        winnerNames: record.winnerIds.map((id) => nameOf.get(id))
    };
}
