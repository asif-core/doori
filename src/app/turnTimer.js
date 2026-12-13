// The 20-second turn timer.
//
// The deadline is fixed once, at start, on a monotonic clock (performance.now in the browser).
// The timer never counts ticks: it always compares "now" with the deadline, so a throttled or
// sleeping background tab cannot give anyone extra time. check() is called when the tab becomes
// visible again and by the underlying timeout. The expiry callback fires at most once per turn.
//
// Everything outside the logic is injected, so tests drive it with a fake clock:
//   now()             milliseconds on a monotonic clock
//   setTimer(fn, ms)  returns a handle        (setTimeout in the browser)
//   clearTimer(handle)                        (clearTimeout in the browser)

export const TURN_DURATION_MS = 20_000;

export function createTurnTimer({ durationMs = TURN_DURATION_MS, now, setTimer, clearTimer, onExpire } = {}) {
    if (typeof now !== "function" || typeof setTimer !== "function" || typeof clearTimer !== "function") {
        throw new TypeError("createTurnTimer needs now, setTimer and clearTimer.");
    }

    let running = false;
    let deadlineAt = 0;
    let handle = null;

    function clear() {
        if (handle !== null) clearTimer(handle);
        handle = null;
    }

    function arm(delayMs) {
        clear();
        handle = setTimer(check, Math.max(0, delayMs));
    }

    /** Expires the turn if the deadline has passed. Safe to call at any time, any number of times. */
    function check() {
        if (!running) {
            clear();
            return false;
        }

        const remaining = deadlineAt - now();

        if (remaining > 0) {
            // A timeout can fire a hair early (or visibilitychange ran early); wait out the rest.
            arm(remaining);
            return false;
        }

        running = false;
        clear();
        onExpire?.();

        return true;
    }

    return {
        /** Starts (or restarts) a turn. @returns {{durationMs: number, deadlineAt: number}} */
        start() {
            clear();
            running = true;
            deadlineAt = now() + durationMs;
            arm(durationMs);

            return { durationMs, deadlineAt };
        },

        /** Ends the turn without firing. */
        stop() {
            running = false;
            clear();
        },

        check,

        isRunning: () => running,

        /** Milliseconds left, 0 when finished or not running. */
        remainingMs: () => (running ? Math.max(0, deadlineAt - now()) : 0)
    };
}
