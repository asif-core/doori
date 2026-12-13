// Fixed icon markup. Parsed with html() from dom.js; contains no player or data text.

const svg = (viewBox, body) => `<svg viewBox="${viewBox}" aria-hidden="true" focusable="false">${body}</svg>`;

export const ICON = {
    arrowRight: svg("0 0 20 20", `<path d="M4 10h11M11 5l5 5-5 5"/>`),
    arrowDown: svg("0 0 20 20", `<path d="M10 4v11M5 11l5 5 5-5"/>`),
    arrowLeft: svg("0 0 20 20", `<path d="M16 10H5M9 5l-5 5 5 5"/>`),
    players: svg("0 0 20 20", `<circle cx="7.5" cy="7" r="3"/><circle cx="14.5" cy="8" r="2.4"/><path d="M1.5 17c.4-3.2 2.7-5 6-5s5.6 1.8 6 5M13 12.2c.5-.1 1-.2 1.5-.2 2.1 0 3.8 1.4 4.2 4"/>`),
    rounds: svg("0 0 20 20", `<path d="M5 17V3M5 4h9l-2 3.5L14 11H5"/>`),
    device: svg("0 0 20 20", `<rect x="5.5" y="2" width="9" height="16" rx="2.2"/><path d="M9 15h2"/>`),
    history: svg("0 0 20 20", `<path d="M3.5 10a6.5 6.5 0 1 0 2-4.7M3.5 3.5v3h3M10 6.5V10l2.5 1.5"/>`),
    star: svg("0 0 24 24", `<path d="M12 2l2.4 5.1 5.1-2.4-2.4 5.1L22 12l-5.1 2.4 2.4 5.1-5.1-2.4L12 22l-2.4-5.1-5.1 2.4 2.4-5.1L2 12l5.1-2.4-2.4-5.1 5.1 2.4z"/>`),
};
