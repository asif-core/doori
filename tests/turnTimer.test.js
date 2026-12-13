import test from "node:test";
import assert from "node:assert/strict";

import { TURN_DURATION_MS, createTurnTimer } from "../src/app/turnTimer.js";
import { createFakeClock } from "./helpers.js";

function setup(options = {}) {
    const clock = createFakeClock();
    let fired = 0;
    const timer = createTurnTimer({ ...clock, onExpire: () => { fired++; }, ...options });

    return { clock, timer, fired: () => fired };
}

test("a turn lasts 20 seconds", () => {
    assert.equal(TURN_DURATION_MS, 20_000);
});

test("start returns the duration and a fixed deadline", () => {
    const { clock, timer } = setup();

    assert.deepEqual(timer.start(), { durationMs: 20_000, deadlineAt: clock.now() + 20_000 });
});

test("fires exactly once, at the deadline", () => {
    const { clock, timer, fired } = setup();

    timer.start();
    clock.advance(19_999);
    assert.equal(fired(), 0);
    assert.equal(timer.isRunning(), true);

    clock.advance(1);
    assert.equal(fired(), 1);
    assert.equal(timer.isRunning(), false);

    clock.advance(60_000);
    timer.check();
    assert.equal(fired(), 1, "it must never fire twice");
});

test("remainingMs counts down from the fixed deadline", () => {
    const { clock, timer } = setup();

    assert.equal(timer.remainingMs(), 0, "not running yet");
    timer.start();
    assert.equal(timer.remainingMs(), 20_000);
    clock.advance(7_500);
    assert.equal(timer.remainingMs(), 12_500);
    clock.advance(12_500);
    assert.equal(timer.remainingMs(), 0);
});

test("a throttled background tab cannot extend the turn: check() on return expires it", () => {
    const { clock, timer, fired } = setup();

    timer.start();
    clock.jump(25_000); // the tab was asleep; its timeout has not run
    assert.equal(fired(), 0);

    assert.equal(timer.check(), true);
    assert.equal(fired(), 1);
});

test("check() before the deadline does nothing and keeps the turn running", () => {
    const { clock, timer, fired } = setup();

    timer.start();
    clock.advance(5_000);

    assert.equal(timer.check(), false);
    assert.equal(fired(), 0);
    assert.equal(timer.remainingMs(), 15_000);
    assert.equal(clock.pendingTimers(), 1, "early check replaces the old timeout without leaking");

    clock.advance(15_000);
    assert.equal(fired(), 1, "the re-armed timeout still fires at the deadline");
    assert.equal(clock.pendingTimers(), 0);
});

test("a timeout that fires slightly early waits for the rest instead of expiring early", () => {
    const clock = createFakeClock();
    let fired = 0;
    const timer = createTurnTimer({ ...clock, onExpire: () => { fired++; } });

    timer.start();
    clock.jump(19_990); // the underlying timeout fires 10 ms early
    timer.check();
    assert.equal(fired, 0);

    clock.advance(10);
    assert.equal(fired, 1);
});

test("stop ends the turn without firing and leaves no timer behind", () => {
    const { clock, timer, fired } = setup();

    timer.start();
    timer.stop();
    clock.advance(60_000);
    timer.check();

    assert.equal(fired(), 0);
    assert.equal(timer.isRunning(), false);
    assert.equal(clock.pendingTimers(), 0);
});

test("starting again restarts the turn and the old timeout is cancelled", () => {
    const { clock, timer, fired } = setup();

    timer.start();
    clock.advance(15_000);
    timer.start();
    clock.advance(10_000);
    assert.equal(fired(), 0, "the first deadline no longer applies");

    clock.advance(10_000);
    assert.equal(fired(), 1);
});

test("an expiry callback can start the next turn", () => {
    const clock = createFakeClock();
    let fired = 0;
    const timer = createTurnTimer({ ...clock, onExpire: () => { fired++; if (fired === 1) timer.start(); } });

    timer.start();
    clock.advance(20_000);
    assert.equal(fired, 1);
    assert.equal(timer.isRunning(), true);

    clock.advance(20_000);
    assert.equal(fired, 2);
});

test("a different duration can be injected", () => {
    const { clock, timer, fired } = setup({ durationMs: 500 });

    timer.start();
    clock.advance(500);
    assert.equal(fired(), 1);
});

test("it refuses to be built without its clock and timers", () => {
    assert.throws(() => createTurnTimer({}), TypeError);
    assert.throws(() => createTurnTimer({ now: () => 0 }), TypeError);
});
