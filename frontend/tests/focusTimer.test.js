import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FOCUS_MODES,
  formatCountdown,
  getFocusRemainingSeconds,
} from "../src/utils/focusTimer.js";

test("uses the server deadline for an accurate running countdown", () => {
  const now = Date.parse("2026-12-07T10:00:00.000Z");
  const session = {
    status: "running",
    ends_at: "2026-12-07T10:25:00.000Z",
    server_now: "2026-12-07T10:00:00.000Z",
    client_received_at: now,
  };

  assert.equal(getFocusRemainingSeconds(session, now), 1500);
  assert.equal(getFocusRemainingSeconds(session, now + 61_000), 1439);
  assert.equal(getFocusRemainingSeconds(session, now + 26 * 60_000), 0);
});

test("restores paused time and formats the countdown", () => {
  assert.equal(
    getFocusRemainingSeconds({ status: "paused", remaining_seconds: 321 }),
    321,
  );
  assert.equal(formatCountdown(321), "05:21");
  assert.equal(formatCountdown(-2), "00:00");
});

test("exposes the required fixed session modes", () => {
  assert.deepEqual(
    FOCUS_MODES.map(({ type, durationMinutes }) => [type, durationMinutes]),
    [["focus", 25], ["short_break", 5], ["long_break", 15]],
  );
});
