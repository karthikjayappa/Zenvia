import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BREATHING_DURATIONS,
  BREATHING_EXERCISES,
  getBreathingElapsedMs,
  getBreathingProgress,
} from "../src/utils/breathingTimer.js";

test("calm breathing alternates four-second inhales and six-second exhales", () => {
  const inhale = getBreathingProgress("calm", 120, 3_999);
  assert.equal(inhale.stage.label, "Breathe In");
  assert.equal(inhale.stageRemainingSeconds, 1);
  assert.equal(inhale.scale > 0.76, true);

  const exhale = getBreathingProgress("calm", 120, 4_000);
  assert.equal(exhale.stage.label, "Breathe Out");
  assert.equal(exhale.stageRemainingSeconds, 6);
  assert.equal(exhale.scale, 1.12);

  const nextInhale = getBreathingProgress("calm", 120, 10_000);
  assert.equal(nextInhale.stage.label, "Breathe In");
  assert.equal(nextInhale.stageRemainingSeconds, 4);
});

test("box breathing exposes four four-second stages in order", () => {
  const expected = [
    ["Breathe In", 4],
    ["Hold", 4],
    ["Breathe Out", 4],
    ["Hold", 4],
  ];
  assert.deepEqual(
    BREATHING_EXERCISES.box.stages.map(({ label, durationSeconds }) => [
      label,
      durationSeconds,
    ]),
    expected,
  );

  for (const [elapsedMs, label] of [
    [0, "Breathe In"],
    [4_000, "Hold"],
    [8_000, "Breathe Out"],
    [12_000, "Hold"],
    [16_000, "Breathe In"],
  ]) {
    assert.equal(getBreathingProgress("box", 120, elapsedMs).stage.label, label);
  }
});

test("supported durations complete on their real-time deadline", () => {
  assert.deepEqual(BREATHING_DURATIONS, [60, 120, 300]);
  for (const duration of BREATHING_DURATIONS) {
    const beforeEnd = getBreathingProgress(
      "calm",
      duration,
      duration * 1000 - 1,
    );
    assert.equal(beforeEnd.isComplete, false);
    assert.equal(beforeEnd.remainingSeconds, 1);

    const complete = getBreathingProgress("box", duration, duration * 1000);
    assert.equal(complete.isComplete, true);
    assert.equal(complete.remainingSeconds, 0);
    assert.equal(complete.stage, null);
  }
});

test("paused elapsed time is frozen and resumes from its saved offset", () => {
  const paused = {
    status: "paused",
    elapsedMs: 4_500,
    startedAt: null,
  };
  assert.equal(getBreathingElapsedMs(paused, 100_000), 4_500);

  const resumed = {
    ...paused,
    status: "running",
    startedAt: 100_000,
  };
  assert.equal(getBreathingElapsedMs(resumed, 101_250), 5_750);
});
