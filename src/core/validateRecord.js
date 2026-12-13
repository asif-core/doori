// Checks that a completed-match record has exactly the shape the game writes.
// Used when a record is built and again whenever saved history is read back,
// so a damaged or hand-edited record can be skipped without breaking anything else.

export const RECORD_SCHEMA_VERSION = 1;

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isInt = Number.isInteger;
const isNum = Number.isFinite;
const isText = (v) => typeof v === "string" && v.trim().length > 0;

function cityProblem(city, where) {
    if (!isObject(city)) return `${where} must be an object.`;
    if (!isInt(city.id) || !isText(city.name) || !isText(city.stateOrUT) || !isNum(city.lat) || !isNum(city.lon)) {
        return `${where} is missing id, name, stateOrUT, lat or lon.`;
    }
    return null;
}

/** @returns {{code: string, message: string}[]} empty when the record is valid */
export function validateRecord(record) {
    const problems = [];
    const bad = (message) => problems.push({ code: "INVALID_RECORD", message });

    if (!isObject(record)) return [{ code: "INVALID_RECORD", message: "A record must be an object." }];

    if (record.schemaVersion !== RECORD_SCHEMA_VERSION) bad("Unsupported schema version.");
    if (!isText(record.id)) bad("Missing id.");
    if (!isNum(record.completedAt)) bad("Missing completion time.");

    const players = Array.isArray(record.players) ? record.players : [];
    const playerIds = new Set();

    if (players.length < 2 || players.length > 4) bad("A record needs 2 to 4 players.");

    players.forEach((player, i) => {
        if (!isObject(player) || !isInt(player.id) || player.id < 1 || player.id > 4 || !isText(player.name)) {
            bad(`Player ${i + 1} is malformed.`);
        } else if (playerIds.has(player.id)) {
            bad(`Player id ${player.id} is repeated.`);
        } else {
            playerIds.add(player.id);
        }
    });

    if (!Array.isArray(record.rounds) || record.rounds.length !== 5) {
        bad("A record needs exactly five rounds.");
    } else {
        record.rounds.forEach((round, i) => {
            const where = `Round ${i + 1}`;

            if (!isObject(round) || round.round !== i + 1) return bad(`${where} is malformed.`);

            const a = cityProblem(round.cityA, `${where} cityA`);
            const b = cityProblem(round.cityB, `${where} cityB`);
            if (a) bad(a);
            if (b) bad(b);

            if (!isInt(round.canonicalKm) || round.canonicalKm <= 0) bad(`${where} has no canonical distance.`);

            if (!Array.isArray(round.results) || round.results.length !== players.length) {
                return bad(`${where} needs one result per player.`);
            }

            const resultIds = new Set();
            round.results.forEach((r) => {
                const ok =
                    isObject(r) &&
                    playerIds.has(r.playerId) && !resultIds.has(r.playerId) &&
                    (r.guessKm === null || (isNum(r.guessKm) && r.guessKm >= 0)) &&
                    (r.differenceKm === null || isNum(r.differenceKm)) &&
                    (r.errorPercent === null || isNum(r.errorPercent)) &&
                    isInt(r.tieBreakHundredths) && r.tieBreakHundredths >= 0 &&
                    isInt(r.points) && r.points >= 0 && r.points <= 100 &&
                    typeof r.exact === "boolean";

                if (ok) resultIds.add(r.playerId);
                else bad(`${where} has a malformed result.`);
            });
        });
    }

    if (!Array.isArray(record.ranking) || record.ranking.length !== players.length) {
        bad("The ranking needs one entry per player.");
    } else {
        const rankedIds = new Set();
        record.ranking.forEach((entry) => {
            const ok =
                isObject(entry) && isInt(entry.rank) && entry.rank >= 1 && playerIds.has(entry.playerId) && !rankedIds.has(entry.playerId) &&
                isInt(entry.totalPoints) && isInt(entry.cumulativeErrorHundredths);

            if (ok) rankedIds.add(entry.playerId);
            else bad("The ranking has a malformed entry.");
        });
    }

    if (
        !Array.isArray(record.winnerIds) ||
        record.winnerIds.length === 0 ||
        new Set(record.winnerIds).size !== record.winnerIds.length ||
        !record.winnerIds.every((id) => playerIds.has(id))
    ) {
        bad("The winner list is missing or names an unknown player.");
    }

    return problems;
}
