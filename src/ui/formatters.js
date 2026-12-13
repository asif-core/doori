// How numbers are shown to players. Core returns numbers; presentation decides the text.
// No distance is ever shown with decimals.

const indian = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** 1234567 -> "12,34,567" (Indian digit grouping). */
export const formatNumber = (value) => indian.format(Math.round(value));

/** 889 -> "889 km". */
export const formatDistance = (km) => `${formatNumber(km)} km`;

/** 889 -> "889 KM" (the capitalised form used in the ticker and the map readout). */
export const formatKm = (km) => `${formatNumber(km)} KM`;

/** Integer hundredths of a percentage point -> "12.34%". Percentages keep two decimals. */
export const formatPercentHundredths = (hundredths) => `${(hundredths / 100).toFixed(2)}%`;

/** A percentage as a number -> "32.51%". */
export const formatPercent = (value) => `${value.toFixed(2)}%`;

/** Epoch milliseconds -> "21 Nov 2026, 8:14 pm" in the device's local time. */
export function formatDateTime(epochMs) {
    return new Date(epochMs)
        .toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
}

/** ["A"] -> "A", ["A", "B"] -> "A and B", ["A", "B", "C"] -> "A, B and C". */
export function joinNames(names) {
    if (names.length <= 1) return names[0] ?? "";

    return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The first letter of a name, upper-cased, counting a whole character (not half an emoji). */
export function initialOf(name, fallback = "?") {
    const first = Array.from(String(name ?? "").trim())[0];

    return first ? first.toUpperCase() : fallback;
}
