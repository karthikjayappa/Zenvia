import { useEffect, useRef, useState } from "react";
import {
  BREATHING_DURATIONS,
  BREATHING_EXERCISES,
  getBreathingElapsedMs,
  getBreathingProgress,
} from "../utils/breathingTimer.js";
import { formatCountdown } from "../utils/focusTimer.js";

const INITIAL_RUN = {
  status: "idle",
  exerciseId: "calm",
  durationSeconds: 120,
  elapsedMs: 0,
  startedAt: null,
  runId: 0,
};

export default function BreathingExercise({
  autoStartToken = 0,
  onReturnToFocus = () => {},
  sectionRef,
}) {
  const [selectedExercise, setSelectedExercise] = useState("calm");
  const [selectedDuration, setSelectedDuration] = useState(120);
  const [run, setRun] = useState(INITIAL_RUN);
  const [clock, setClock] = useState(Date.now());
  const lastAutoStartToken = useRef(autoStartToken);
  const startExerciseRef = useRef(null);
  const exercise = BREATHING_EXERCISES[run.exerciseId];
  const elapsedMs = getBreathingElapsedMs(run, clock);
  const progress = getBreathingProgress(
    run.exerciseId,
    run.durationSeconds,
    elapsedMs,
  );

  useEffect(() => {
    if (autoStartToken === lastAutoStartToken.current) return;
    lastAutoStartToken.current = autoStartToken;
    startExerciseRef.current?.();
  }, [autoStartToken]);

  useEffect(() => {
    if (run.status !== "running") return undefined;

    const updateClock = () => {
      const currentTime = Date.now();
      const currentElapsed = getBreathingElapsedMs(run, currentTime);
      setClock(currentTime);
      if (currentElapsed >= run.durationSeconds * 1000) {
        setRun((currentRun) =>
          currentRun.runId === run.runId && currentRun.status === "running"
            ? {
                ...currentRun,
                status: "completed",
                elapsedMs: currentRun.durationSeconds * 1000,
                startedAt: null,
              }
            : currentRun,
        );
      }
    };

    updateClock();
    const intervalId = window.setInterval(updateClock, 100);
    document.addEventListener("visibilitychange", updateClock);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", updateClock);
    };
  }, [run]);

  function startExercise(
    exerciseId = selectedExercise,
    durationSeconds = selectedDuration,
  ) {
    const startedAt = Date.now();
    setClock(startedAt);
    setRun((currentRun) => ({
      status: "running",
      exerciseId,
      durationSeconds,
      elapsedMs: 0,
      startedAt,
      runId: currentRun.runId + 1,
    }));
  }

  startExerciseRef.current = startExercise;

  function pauseExercise() {
    const now = Date.now();
    setClock(now);
    setRun((currentRun) => ({
      ...currentRun,
      status: "paused",
      elapsedMs: getBreathingElapsedMs(currentRun, now),
      startedAt: null,
    }));
  }

  function resumeExercise() {
    const startedAt = Date.now();
    setClock(startedAt);
    setRun((currentRun) => ({
      ...currentRun,
      status: "running",
      startedAt,
    }));
  }

  function stopExercise() {
    setClock(Date.now());
    setRun((currentRun) => ({
      ...currentRun,
      status: "idle",
      exerciseId: selectedExercise,
      durationSeconds: selectedDuration,
      elapsedMs: 0,
      startedAt: null,
    }));
  }

  function restartExercise() {
    startExercise(run.exerciseId, run.durationSeconds);
  }

  function handleExerciseChange(event) {
    const exerciseId = event.target.value;
    setSelectedExercise(exerciseId);
    setRun((currentRun) => ({ ...currentRun, exerciseId }));
  }

  function handleDurationChange(event) {
    const durationSeconds = Number(event.target.value);
    setSelectedDuration(durationSeconds);
    setRun((currentRun) => ({ ...currentRun, durationSeconds }));
  }

  const displayLabel =
    run.status === "completed"
      ? "Complete"
      : run.status === "paused"
        ? "Paused"
        : run.status === "idle"
          ? "Ready"
          : progress.stage.label;
  const stageInstruction =
    run.status === "completed"
      ? "Well done! Take a moment before continuing."
      : run.status === "paused"
        ? "Paused. Return to natural breathing if you wish."
        : run.status === "idle"
          ? "Find a comfortable position and relax."
          : progress.stage.instruction;
  const stageCountdown =
    run.status === "running" || run.status === "paused"
      ? `${progress.stageRemainingSeconds} sec`
      : "";

  return (
    <section
      ref={sectionRef}
      className="section breathing-section"
      aria-labelledby="breathing-heading"
    >
      <header className="breathing-header">
        <div>
          <p className="eyebrow">A GENTLE PAUSE</p>
          <h2 id="breathing-heading">Breathe &amp; Relax</h2>
          <p>Optional guided exercises to help you take a mindful pause.</p>
        </div>
        <p className="breathing-disclaimer">
          Keep your breathing comfortable. Stop at any time and return to your
          natural breathing.
        </p>
      </header>

      <div className="breathing-layout">
        <div className="breathing-practice">
          <div className="breathing-selectors">
            <label>
              <span>Exercise</span>
              <select
                value={run.exerciseId}
                onChange={handleExerciseChange}
                disabled={run.status !== "idle"}
              >
                {Object.values(BREATHING_EXERCISES).map((option) => (
                  <option value={option.id} key={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Duration</span>
              <select
                value={run.durationSeconds}
                onChange={handleDurationChange}
                disabled={run.status !== "idle"}
              >
                {BREATHING_DURATIONS.map((duration) => (
                  <option value={duration} key={duration}>
                    {duration / 60} {duration === 60 ? "minute" : "minutes"}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div
            className={`breathing-visual ${
              run.exerciseId === "box" ? "breathing-visual-box" : ""
            }`}
            role="group"
            aria-label={`${exercise.name} breathing guide`}
          >
            <div
              className="guided-breathing-orb"
              aria-hidden="true"
              style={{ "--breathing-scale": progress.scale }}
            />
            <div className="breathing-cue">
              <strong>{displayLabel}</strong>
              <span
                role="timer"
                aria-live="off"
                aria-label={
                  stageCountdown
                    ? `${stageCountdown} in this stage`
                    : progress.isComplete
                      ? "Exercise complete"
                      : "Exercise not started"
                }
              >
                {stageCountdown}
              </span>
            </div>
          </div>

          <p
            className="breathing-instruction"
            aria-live="polite"
            key={`${run.runId}-${progress.stageIndex}-${run.status}`}
          >
            {stageInstruction}
          </p>
          <p className="breathing-total-time">
            {run.status === "running" || run.status === "paused"
              ? `${formatCountdown(progress.remainingSeconds)} remaining`
              : run.status === "completed"
                ? "Exercise complete"
                : `${formatCountdown(run.durationSeconds)} practice`}
          </p>

          <div className="breathing-controls" aria-label="Breathing exercise controls">
            {run.status === "idle" && (
              <button type="button" onClick={() => startExercise()}>
                Start exercise
              </button>
            )}
            {run.status === "running" && (
              <button type="button" onClick={pauseExercise}>
                Pause
              </button>
            )}
            {run.status === "paused" && (
              <button type="button" onClick={resumeExercise}>
                Resume
              </button>
            )}
            {(run.status === "running" || run.status === "paused") && (
              <>
                <button
                  type="button"
                  className="focus-secondary-button"
                  onClick={restartExercise}
                >
                  Restart
                </button>
                <button
                  type="button"
                  className="focus-secondary-button"
                  onClick={stopExercise}
                >
                  Stop exercise
                </button>
              </>
            )}
            {run.status === "completed" && (
              <>
                <button type="button" onClick={restartExercise}>
                  Repeat exercise
                </button>
                <button
                  type="button"
                  className="focus-secondary-button"
                  onClick={stopExercise}
                >
                  Stop exercise
                </button>
                <button
                  type="button"
                  className="focus-secondary-button"
                  onClick={onReturnToFocus}
                >
                  Return to Focus Mode
                </button>
              </>
            )}
          </div>
        </div>

        <aside className="breathing-details">
          <h3>{exercise.name} cycle</h3>
          <ol
            className="breathing-stages"
            aria-label={`${exercise.name} stages`}
          >
            {exercise.stages.map((stage, index) => (
              <li
                key={`${stage.id}-${index}`}
                className={
                  (run.status === "running" || run.status === "paused") &&
                  progress.stageIndex === index
                    ? "breathing-stage-active"
                    : ""
                }
                aria-current={
                  (run.status === "running" || run.status === "paused") &&
                  progress.stageIndex === index
                    ? "step"
                    : undefined
                }
              >
                <span>{stage.label}</span>
                <span>{stage.durationSeconds} sec</span>
              </li>
            ))}
          </ol>
          <p>
            {run.status === "idle"
              ? "This is a gentle relaxation exercise, not a medical treatment."
              : run.status === "completed"
                ? "You can repeat this exercise or return to Focus Mode."
                : "Follow the highlighted stage at a comfortable pace."}
          </p>
        </aside>
      </div>
    </section>
  );
}
