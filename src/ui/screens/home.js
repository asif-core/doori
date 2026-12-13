// Home: the name, the idea, Start game and Match history, the live map, and how to play.
// innerHTML below is fixed markup written here plus numbers; no city or player text goes through it.

import { drawCityConstellation } from "../components/cityConstellation.js";
import { createCleanups } from "../dom.js";
import { ICON } from "../icons.js";
import { buildTicker, initReveal } from "../motion.js";
import { mountSlab } from "../tilt.js";

const archCard = (value, label) => `
    <div class="arch" data-tilt>
        <span class="arch-star">${ICON.star}</span>
        <strong data-count="${value}">0</strong>
        <span class="arch-label">${label}</span>
    </div>`;

export function mount({ container, controller, initial }) {
    const { cities, pairCount } = controller.getGameData();
    const stateCount = new Set(cities.map((city) => city.stateOrUT)).size;
    const cleanups = createCleanups();

    container.innerHTML = `
        <section class="hero-section">
            <div class="hero-copy">
                <h1 class="hero-title" tabindex="-1">
                    <span>Know India.</span>
                    <em>Guess the distance.</em>
                </h1>

                <p class="hero-description">
                    Two cities appear. You guess the straight-line distance
                    between them. Five rounds decide who knows the map best.
                </p>

                <ul class="hero-facts">
                    <li>${ICON.players}2 to 4 players</li>
                    <li>${ICON.rounds}5 rounds</li>
                    <li>${ICON.device}One device</li>
                </ul>

                <div class="hero-actions">
                    <button type="button" class="primary-action" id="start-match">
                        Start game
                        <span class="action-icon">${ICON.arrowRight}</span>
                    </button>

                    <button type="button" class="ghost-action" id="open-history">
                        <span class="action-icon">${ICON.history}</span>
                        Match history
                    </button>

                    <a href="#how-to-play" class="explore-link" id="how-link">
                        How to play
                        <span class="action-icon">${ICON.arrowDown}</span>
                    </a>
                </div>
            </div>

            <div class="stage" id="map-stage">
                <div class="stage-ground" aria-hidden="true"></div>

                <div class="slab" id="map-slab" role="img"
                    aria-label="Map of the ${cities.length} cities in the game, plotted from their coordinates, with a route drawn between two of them.">
                    <div class="slab-face" aria-hidden="true"></div>

                    <div class="slab-head" aria-hidden="true">
                        <span>${cities.length} Indian cities</span>
                        <span>Live distance</span>
                    </div>

                    <div class="city-constellation" aria-hidden="true">
                        <svg id="city-grid" class="map-layer map-layer--grid" viewBox="0 0 480 480" focusable="false"></svg>
                        <svg id="city-map" class="map-layer map-layer--dots" viewBox="0 0 480 480" focusable="false"></svg>
                        <svg id="city-route" class="map-layer map-layer--route" viewBox="0 0 480 480" focusable="false"></svg>
                    </div>

                    <div id="route-readout" class="readout" aria-hidden="true"></div>
                    <div class="slab-sheen" aria-hidden="true"></div>
                </div>
            </div>
        </section>

        <div class="ticker glass" aria-hidden="true"><div class="ticker-track" id="ticker-track"></div></div>

        <section class="arcade" data-reveal aria-label="The game in numbers">
            ${archCard(cities.length, "Cities")}
            ${archCard(stateCount, "States &amp; UTs")}
            ${archCard(pairCount, "Possible pairs")}
            ${archCard(5, "Rounds a match")}
        </section>

        <section id="how-to-play" class="how-to-play" aria-labelledby="how-heading">
            <div class="section-heading" data-reveal>
                <h2 id="how-heading">Two cities. One distance to estimate.</h2>
            </div>

            <div class="step-grid">
                <article class="step-card glass" data-reveal data-tilt>
                    <span class="step-number" aria-hidden="true">1</span>
                    <h3>Discover the pair</h3>
                    <p>Two Indian cities appear on your screen.</p>
                </article>

                <article class="step-card glass" data-reveal data-tilt>
                    <span class="step-number" aria-hidden="true">2</span>
                    <h3>Trust your instincts</h3>
                    <p>Estimate the straight-line distance in kilometres. Roads do not count. You get 20 seconds.</p>
                </article>

                <article class="step-card glass" data-reveal data-tilt>
                    <span class="step-number" aria-hidden="true">3</span>
                    <h3>See how close you got</h3>
                    <p>Reveal the actual distance and your score.</p>
                </article>
            </div>
        </section>`;

    container.querySelector("#start-match").addEventListener("click", () => controller.dispatch({ type: "NAVIGATE", to: "playerSetup" }));
    container.querySelector("#open-history").addEventListener("click", () => controller.dispatch({ type: "NAVIGATE", to: "history" }));

    container.querySelector("#how-link").addEventListener("click", (event) => {
        event.preventDefault();
        container.querySelector("#how-to-play").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    cleanups.add(drawCityConstellation(container, cities));
    cleanups.add(mountSlab(container.querySelector("#map-stage"), container.querySelector("#map-slab")));

    buildTicker(cities, container.querySelector("#ticker-track"));
    cleanups.add(initReveal(container));

    return {
        update() {},
        focus() { if (!initial) container.querySelector(".hero-title").focus({ preventScroll: true }); },
        destroy() { cleanups.run(); }
    };
}
