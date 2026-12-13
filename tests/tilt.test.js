import test from "node:test";
import assert from "node:assert/strict";

import { normalizePointer, tiltAngles } from "../src/ui/tilt.js";

const rect = { left: 100, top: 50, width: 200, height: 100 };

test("the centre of the box is (0, 0)", () => {
    assert.deepEqual(normalizePointer(200, 100, rect), { x: 0, y: 0 });
});

test("corners map to -1 and 1", () => {
    assert.deepEqual(normalizePointer(100, 50, rect), { x: -1, y: -1 });
    assert.deepEqual(normalizePointer(300, 150, rect), { x: 1, y: 1 });
});

test("a pointer outside the box is clamped", () => {
    assert.deepEqual(normalizePointer(9999, -9999, rect), { x: 1, y: -1 });
});

test("pointer right turns the face right, pointer up tips it up", () => {
    const angles = tiltAngles({ x: 1, y: -1 }, { max: 10 });
    assert.equal(angles.ry, 10);
    assert.equal(angles.rx, 10);
});

test("the resting pose is the base when the pointer is centred", () => {
    assert.deepEqual(tiltAngles({ x: 0, y: 0 }, { max: 13, baseX: 7, baseY: -11 }), { rx: 7, ry: -11 });
});
