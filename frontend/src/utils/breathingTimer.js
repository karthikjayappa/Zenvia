export const BREATHING_DURATIONS = [60, 120, 300];

export const BREATHING_EXERCISES = {
  calm: {
    id: "calm",
    name: "Calm Breathing",
    cycleSeconds: 10,
    stages: [
      {
        id: "inhale",
        label: "Breathe In",
        instruction: "Breathe in gently.",
        durationSeconds: 4,
        fromScale: 0.76,
        toScale: 1.12,
      },
      {
        id: "exhale",
        label: "Breathe Out",
        instruction: "Slowly breathe out.",
        durationSeconds: 6,
        fromScale: 1.12,
        toScale: 0.76,
      },
    ],
  },
  box: {
    id: "box",
    name: "Box Breathing",
    cycleSeconds: 16,
    stages: [
      {
        id: "inhale",
        label: "Breathe In",
        instruction: "Breathe in gently.",
        durationSeconds: 4,
        fromScale: 0.76,
        toScale: 1.12,
      },
      {
        id: "hold-in",
        label: "Hold",
        instruction: "Pause comfortably.",
        durationSeconds: 4,
        fromScale: 1.12,
        toScale: 1.12,
      },
      {
        id: "exhale",
        label: "Breathe Out",
        instruction: "Slowly breathe out.",
        durationSeconds: 4,
        fromScale: 1.12,
        toScale: 0.76,
      },
      {
        id: "hold-out",
        label: "Hold",
        instruction: "Pause comfortably.",
        durationSeconds: 4,
        fromScale: 0.76,
        toScale: 0.76,
      },
    ],
  },
};

export function getBreathingElapsedMs(run, now = Date.now()) {
  if (!run) return 0;
  const elapsedMs = Math.max(0, run.elapsedMs || 0);
  if (run.status !== "running" || !Number.isFinite(run.startedAt)) {
    return elapsedMs;
  }
  return elapsedMs + Math.max(0, now - run.startedAt);
}

export function getBreathingProgress(exerciseId, durationSeconds, elapsedMs) {
  const exercise = BREATHING_EXERCISES[exerciseId];
  if (!exercise) throw new RangeError("Unknown breathing exercise.");
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    throw new RangeError("Breathing duration must be greater than zero.");
  }

  const totalMilliseconds = durationSeconds * 1000;
  const elapsedMilliseconds = Math.max(
    0,
    Number.isFinite(elapsedMs) ? elapsedMs : 0,
  );
  const boundedElapsed = Math.min(elapsedMilliseconds, totalMilliseconds);
  if (boundedElapsed >= totalMilliseconds) {
    return {
      isComplete: true,
      elapsedMs: totalMilliseconds,
      remainingSeconds: 0,
      stage: null,
      stageIndex: -1,
      stageRemainingSeconds: 0,
      scale: 1,
    };
  }

  const cycleElapsed =
    (boundedElapsed / 1000) % exercise.cycleSeconds;
  let stageIndex = 0;
  let stageStart = 0;
  for (const [index, stage] of exercise.stages.entries()) {
    if (cycleElapsed < stageStart + stage.durationSeconds) {
      stageIndex = index;
      break;
    }
    stageStart += stage.durationSeconds;
  }

  const stage = exercise.stages[stageIndex];
  const stageElapsed = Math.max(0, cycleElapsed - stageStart);
  const stageProgress = Math.min(1, stageElapsed / stage.durationSeconds);
  const scale =
    stage.fromScale + (stage.toScale - stage.fromScale) * stageProgress;

  return {
    isComplete: false,
    elapsedMs: boundedElapsed,
    remainingSeconds: Math.ceil((totalMilliseconds - boundedElapsed) / 1000),
    stage,
    stageIndex,
    stageRemainingSeconds: Math.max(
      0,
      Math.ceil(stage.durationSeconds - stageElapsed),
    ),
    scale,
  };
}
