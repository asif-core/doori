// Tiny DOM helpers. Anything a player typed (a name) is only ever inserted as TEXT through
// these helpers, never as markup. The one place markup is parsed is html(), which is for
// fixed strings written in this code base (icons), never for player or data text.

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Builds an element. `options`: class, text, attrs (attribute map), props (DOM properties), dataset.
 * Children may be nodes, strings (inserted as text), arrays of those, or null/false (skipped).
 */
export function el(tag, options = {}, ...children) {
    const node = document.createElement(tag);

    applyOptions(node, options);
    node.append(...flatten(children));

    return node;
}

/** Same as el(), for SVG elements. */
export function svgEl(tag, options = {}, ...children) {
    const node = document.createElementNS(SVG_NS, tag);

    applyOptions(node, options);
    node.append(...flatten(children));

    return node;
}

function applyOptions(node, { class: className, text, attrs, props, dataset } = {}) {
    if (className) node.setAttribute("class", className);
    if (text !== undefined && text !== null) node.textContent = String(text);
    if (attrs) for (const [key, value] of Object.entries(attrs)) if (value !== false && value !== null && value !== undefined) node.setAttribute(key, value === true ? "" : String(value));
    if (props) Object.assign(node, props);
    if (dataset) for (const [key, value] of Object.entries(dataset)) node.dataset[key] = value;
}

function flatten(children) {
    return children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false)
        .map((child) => (typeof child === "object" ? child : document.createTextNode(String(child))));
}

/** Parses a FIXED markup string (an icon) into one element. Never pass player or data text. */
export function html(markup) {
    const template = document.createElement("template");

    template.innerHTML = markup.trim();

    return template.content.firstElementChild;
}

/**
 * Replaces everything inside `node` with `children`. Unlike node.replaceChildren(), a null, undefined or
 * false child is skipped instead of being written out as the text "null" or "false".
 */
export function fill(node, ...children) {
    node.replaceChildren(...flatten(children));
}

/** A tiny bag of cleanup functions: add(fn) while mounting, run() once on destroy. */
export function createCleanups() {
    const list = [];

    return {
        add(fn) { if (typeof fn === "function") list.push(fn); return fn; },
        run() { while (list.length) list.pop()(); }
    };
}

export const prefersReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** The player's colour as a CSS value (player ids are 1 to 4). */
export const playerColor = (playerId) => `var(--player-${playerId})`;
