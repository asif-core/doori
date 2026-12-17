// Credits: where the data, the map, the typefaces and the background artwork come from.

import { backLink } from "../components/backLink.js";
import { el, fill } from "../dom.js";

const SECTIONS = [
    {
        heading: "City data",
        text: "Geographical data from GeoNames (https://www.geonames.org), licensed under CC BY 4.0. Selected records, display names and structure were curated for DOORI. GeoNames does not endorse this game.",
        links: [["GeoNames", "https://www.geonames.org/"], ["CC BY 4.0 licence", "https://creativecommons.org/licenses/by/4.0/"]]
    },
    {
        heading: "Map outline",
        text: "The India outline is from Natural Earth, which is in the public domain. It was simplified for this game.",
        links: [["Natural Earth", "https://www.naturalearthdata.com/about/"]]
    },
    {
        heading: "Typefaces",
        text: "Eczar and Manrope, used under the SIL Open Font License 1.1.",
        links: [["Eczar licence", "/licenses/Eczar-OFL.txt"], ["Manrope licence", "/licenses/Manrope-OFL.txt"]]
    },
    {
        heading: "Background artwork",
        text: "Golden-hour Taj Mahal illustration generated with ChatGPT (OpenAI gpt-image) for DOORI.",
        links: []
    }
];

function link([label, href]) {
    return el("a", { attrs: { href, target: "_blank", rel: "noopener noreferrer" } }, label, el("span", { class: "visually-hidden", text: " (opens in a new tab)" }));
}

export function mount({ container, controller, initial }) {
    fill(container,
        backLink(controller),
        el("h1", { text: "Credits", attrs: { tabindex: -1 } }),
        ...SECTIONS.map(({ heading, text, links }) => el("section", { class: "card credit-card" },
            el("h2", { text: heading }), el("p", { text }),
            links.length > 0 && el("p", { class: "credit-links" }, ...links.flatMap((l, i) => (i ? [" · ", link(l)] : [link(l)]))))));

    return {
        update() {},
        focus() { if (!initial) container.querySelector("h1").focus({ preventScroll: true }); },
        destroy() {}
    };
}
