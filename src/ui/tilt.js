// 3D motion for the home screen. Three small, separate pieces:
//   mountSlab           the map slab follows the pointer and sways gently on its own
//   mountCardTilt       cards marked data-tilt lean toward the pointer on hover
//   mountBackdropParallax  the background artwork drifts a little against the page
//
// The two pure functions at the top hold all the arithmetic and are unit-tested.

import { prefersReducedMotion } from "./dom.js";

const finePointer = () => window.matchMedia?.("(hover: hover) and (pointer: fine)").matches ?? false;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** Pointer position inside a box as -1..1 on each axis (0 is the centre). */
export function normalizePointer(clientX, clientY, rect) {
    return {
        x: clamp(((clientX - rect.left) / rect.width) * 2 - 1, -1, 1),
        y: clamp(((clientY - rect.top) / rect.height) * 2 - 1, -1, 1)
    };
}

/** Pointer (-1..1) to rotation in degrees. Pointer right turns the face right; pointer up tips it up. */
export function tiltAngles(pointer, { max = 10, baseX = 0, baseY = 0 } = {}) {
    return { rx: baseX - pointer.y * max, ry: baseY + pointer.x * max };
}

const SLAB_REST = { rx: 7, ry: -11 };

/** Rotates `slab` with the pointer over `stage`; sways slowly when the pointer is away. */
export function mountSlab(stage, slab) {
    const motionOff = prefersReducedMotion();
    const pose = { ...SLAB_REST };
    let target = { ...SLAB_REST };
    let pointerInside = false;
    let frame = 0;
    let stopped = false;

    function paint() {
        slab.style.transform = `rotateX(${pose.rx.toFixed(2)}deg) rotateY(${pose.ry.toFixed(2)}deg)`;
        // The light sheen slides across the face as it turns.
        slab.style.setProperty("--sheen-x", `${(50 + (pose.ry - SLAB_REST.ry) * 3.2).toFixed(1)}%`);
        slab.style.setProperty("--sheen-y", `${(38 - (pose.rx - SLAB_REST.rx) * 3.2).toFixed(1)}%`);
    }

    function step(time) {
        if (stopped || !slab.isConnected) return;

        if (!pointerInside) {
            target = {
                rx: SLAB_REST.rx + Math.sin(time / 1500) * 2.6,
                ry: SLAB_REST.ry + Math.sin(time / 2100) * 4.2
            };
        }

        pose.rx += (target.rx - pose.rx) * 0.08;
        pose.ry += (target.ry - pose.ry) * 0.08;
        paint();
        frame = requestAnimationFrame(step);
    }

    function onMove(event) {
        const rect = stage.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        pointerInside = true;
        target = tiltAngles(normalizePointer(event.clientX, event.clientY, rect), {
            max: 13,
            baseX: SLAB_REST.rx,
            baseY: SLAB_REST.ry
        });
    }

    const onLeave = () => { pointerInside = false; };

    paint();

    if (motionOff) return () => {};

    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerleave", onLeave);
    stage.addEventListener("pointercancel", onLeave);
    frame = requestAnimationFrame(step);

    return () => {
        stopped = true;
        cancelAnimationFrame(frame);
        stage.removeEventListener("pointermove", onMove);
        stage.removeEventListener("pointerleave", onLeave);
        stage.removeEventListener("pointercancel", onLeave);
    };
}

/** Cards with data-tilt lean toward the pointer. Only on devices that really hover. */
export function mountCardTilt(scope) {
    if (prefersReducedMotion() || !finePointer()) return () => {};

    function onMove(event) {
        const card = event.target.closest?.("[data-tilt]");
        if (!card || !scope.contains(card)) return;

        const rect = card.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const { x, y } = normalizePointer(event.clientX, event.clientY, rect);
        const { rx, ry } = tiltAngles({ x, y }, { max: 7 });

        card.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
        card.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
        card.style.setProperty("--mx", `${((x + 1) * 50).toFixed(1)}%`);
        card.style.setProperty("--my", `${((y + 1) * 50).toFixed(1)}%`);
    }

    function onOut(event) {
        const card = event.target.closest?.("[data-tilt]");
        if (!card || card.contains(event.relatedTarget)) return;

        card.style.removeProperty("--rx");
        card.style.removeProperty("--ry");
    }

    scope.addEventListener("pointermove", onMove);
    scope.addEventListener("pointerout", onOut);

    return () => {
        scope.removeEventListener("pointermove", onMove);
        scope.removeEventListener("pointerout", onOut);
    };
}

/** Sets --px and --py (-1..1) on the page so the background artwork can drift. Call once. */
export function mountBackdropParallax() {
    if (prefersReducedMotion() || !finePointer()) return;

    const root = document.documentElement;
    let frame = 0;
    let x = 0;
    let y = 0;

    window.addEventListener("pointermove", (event) => {
        x = (event.clientX / window.innerWidth) * 2 - 1;
        y = (event.clientY / window.innerHeight) * 2 - 1;

        if (frame) return;

        frame = requestAnimationFrame(() => {
            frame = 0;
            root.style.setProperty("--px", x.toFixed(3));
            root.style.setProperty("--py", y.toFixed(3));
        });
    }, { passive: true });
}
