import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MOOD_OPTIONS,
  buildMoodAnalytics,
  parseMoodTimestamp,
} from "../src/utils/moodAnalytics.js";

function localTimestamp(day, hour = 12) {
  return new Date(2026, 11, day, hour).toISOString();
}

test("builds a real seven-day mood distribution and calendar", () => {
  const today = new Date(2026, 11, 7, 12);
  const outsideWeek = new Date(2026, 10, 30, 12).toISOString();
  const analytics = buildMoodAnalytics(
    [
      { id: 1, mood: "Stressed", created_at: outsideWeek },
      { id: 2, mood: "Good", created_at: localTimestamp(1) },
      { id: 3, mood: "Great", created_at: localTimestamp(7, 8) },
      { id: 4, mood: "Low", created_at: localTimestamp(7, 10) },
    ],
    today,
  );

  assert.equal(analytics.checkinCount, 3);
  assert.equal(analytics.days.length, 7);
  assert.equal(analytics.days[0].date, "2026-12-01");
  assert.equal(analytics.days[6].date, "2026-12-07");
  assert.equal(analytics.days[6].entries.length, 2);
  assert.deepEqual(analytics.distribution, {
    Great: 1,
    Good: 1,
    Okay: 0,
    Low: 1,
    Stressed: 0,
  });
  assert.deepEqual(
    analytics.recentEntries.map((entry) => entry.id),
    [4, 3, 2, 1],
  );
});

test("returns a seven-day empty state without inventing mood check-ins", () => {
  const analytics = buildMoodAnalytics([], new Date(2026, 11, 7, 12));

  assert.equal(analytics.checkinCount, 0);
  assert.equal(analytics.days.length, 7);
  assert.ok(analytics.days.every((day) => day.entries.length === 0));
  assert.ok(Object.values(analytics.distribution).every((count) => count === 0));
  assert.deepEqual(analytics.recentEntries, []);
});

test("keeps all five mood labels and parses SQLite UTC timestamps locally", () => {
  assert.deepEqual(
    MOOD_OPTIONS.map(({ value }) => value),
    ["Great", "Good", "Okay", "Low", "Stressed"],
  );
  assert.equal(
    parseMoodTimestamp("2026-12-07T10:15:00").toISOString(),
    "2026-12-07T10:15:00.000Z",
  );
  assert.equal(parseMoodTimestamp("not-a-date"), null);
});
