import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import BreathingExercise from "../components/BreathingExercise.jsx";
import PageHeader from "../components/PageHeader.jsx";
import { useAuth } from "../components/AuthProvider.jsx";
import {
  cancelFocusSession,
  completeFocusSession,
  getActiveFocusSession,
  getFocusHistory,
  getFocusSummary,
  pauseFocusSession,
  resumeFocusSession,
  startFocusSession,
} from "../services/api.js";
import {
  FOCUS_MODES,
  formatCountdown,
  getFocusRemainingSeconds,
} from "../utils/focusTimer.js";

const INITIAL_SUMMARY = {
  today_focus_minutes: 0,
  completed_focus_sessions: 0,
  completed_break_sessions: 0,
  completed_sessions: 0,
};

export default function Focus() {
  const { refreshUser } = useAuth();
  const [session, setSession] = useState(null);
  const [selectedType, setSelectedType] = useState("focus");
  const [remainingSeconds, setRemainingSeconds] = useState(25 * 60);
  const [summary, setSummary] = useState(INITIAL_SUMMARY);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [breakPrompt, setBreakPrompt] = useState(false);
  const [nextFocusPrompt, setNextFocusPrompt] = useState(false);
  const [breathingStartToken, setBreathingStartToken] = useState(0);
  const focusTimerRef = useRef(null);
  const breathingSectionRef = useRef(null);

  const loadRecords = useCallback(async () => {
    const [summaryData, historyData] = await Promise.all([
      getFocusSummary(),
      getFocusHistory(10),
    ]);
    setSummary(summaryData.summary);
    setHistory(historyData.sessions);
  }, []);

  const loadFocus = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [activeData, summaryData, historyData] = await Promise.all([
        getActiveFocusSession(),
        getFocusSummary(),
        getFocusHistory(10),
      ]);
      const activeSession = withClientTime(activeData.session);
      setSession(activeSession);
      if (activeSession) {
        setSelectedType(activeSession.session_type);
        setRemainingSeconds(getFocusRemainingSeconds(activeSession));
      }
      setSummary(summaryData.summary);
      setHistory(historyData.sessions);
    } catch (requestError) {
      if (requestError.status === 401) {
        await refreshUser();
        return;
      }
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [refreshUser]);

  useEffect(() => {
    loadFocus();
  }, [loadFocus]);

  useEffect(() => {
    if (!session || session.status !== "running") {
      if (session?.status === "paused") {
        setRemainingSeconds(session.remaining_seconds);
      }
      return undefined;
    }

    const updateCountdown = () => {
      const remaining = getFocusRemainingSeconds(session);
      setRemainingSeconds(remaining);
      if (remaining === 0) {
        setNotice("Time is up. Complete the session to record it.");
      }
    };

    updateCountdown();
    const intervalId = window.setInterval(updateCountdown, 1000);
    document.addEventListener("visibilitychange", updateCountdown);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", updateCountdown);
    };
  }, [session]);

  const currentMode = useMemo(
    () => FOCUS_MODES.find((mode) => mode.type === (session?.session_type || selectedType)),
    [selectedType, session],
  );
  const totalSeconds = (session?.duration_minutes || currentMode.durationMinutes) * 60;
  const progress = totalSeconds
    ? ((totalSeconds - remainingSeconds) / totalSeconds) * 100
    : 0;

  async function runAction(action) {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await action();
    } catch (requestError) {
      if (requestError.status === 401) {
        await refreshUser();
      } else {
        setError(requestError.message);
      }
    } finally {
      setBusy(false);
    }
  }

  function handleModeChange(event) {
    const nextType = event.target.value;
    setSelectedType(nextType);
    setRemainingSeconds(getModeDuration(nextType) * 60);
    setBreakPrompt(false);
    setNextFocusPrompt(false);
    setNotice("");
  }

  function startFocusMode(sessionType) {
    return runAction(async () => {
      const data = await startFocusSession(sessionType);
      const nextSession = withClientTime(data.session);
      setSelectedType(sessionType);
      setSession(nextSession);
      setRemainingSeconds(getFocusRemainingSeconds(nextSession));
      setBreakPrompt(false);
      setNextFocusPrompt(false);
    });
  }

  function handleStart() {
    return startFocusMode(selectedType);
  }

  function handleStartNextFocus() {
    return startFocusMode("focus");
  }

  function handlePause() {
    if (!session) return;
    return runAction(async () => {
      const data = await pauseFocusSession(session.id);
      const nextSession = withClientTime(data.session);
      setSession(nextSession);
      setRemainingSeconds(nextSession.remaining_seconds);
      setNotice("Session paused. Your remaining time is saved.");
    });
  }

  function handleResume() {
    if (!session) return;
    return runAction(async () => {
      const data = await resumeFocusSession(session.id);
      const nextSession = withClientTime(data.session);
      setSession(nextSession);
      setRemainingSeconds(getFocusRemainingSeconds(nextSession));
    });
  }

  function handleReset() {
    if (!session) {
      setRemainingSeconds(getModeDuration(selectedType) * 60);
      setNotice("");
      setError("");
      return;
    }
    return runAction(async () => {
      await cancelFocusSession(session.id);
      setSession(null);
      setRemainingSeconds(getModeDuration(selectedType) * 60);
      setNotice("Session reset. It was not counted as completed.");
      setBreakPrompt(false);
      setNextFocusPrompt(false);
      await loadRecords();
    });
  }

  function handleComplete() {
    if (!session) return;
    const completedType = session.session_type;
    return runAction(async () => {
      await completeFocusSession(session.id);
      setSession(null);
      setRemainingSeconds(getModeDuration(selectedType) * 60);
      setBreakPrompt(completedType === "focus");
      setNextFocusPrompt(completedType !== "focus");
      setNotice(
        completedType === "focus"
          ? "Focus session completed. Choose a break that feels right for you."
          : "Break complete. Start another focus session whenever you’re ready.",
      );
      await loadRecords();
    });
  }

  function handleStartBreathing() {
    setBreakPrompt(false);
    setNotice("");
    setBreathingStartToken((token) => token + 1);
    breathingSectionRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
      block: "start",
    });
  }

  function handleTakeRegularBreak() {
    setSelectedType("short_break");
    setRemainingSeconds(getModeDuration("short_break") * 60);
    setBreakPrompt(false);
    setNotice("A short break is selected. Start it when you feel ready.");
  }

  function handleSkipBreakSuggestion() {
    setBreakPrompt(false);
    setNotice("Break suggestion skipped. Continue at your own pace.");
  }

  function handleReturnToFocus() {
    focusTimerRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
      block: "start",
    });
  }

  if (loading) {
    return (
      <>
        <PageHeader title="Focus & reset" description="Make room for one calm, focused session at a time." />
        <p className="focus-loading" role="status">Loading your focus sessions…</p>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Focus & reset"
        description="Make room for one calm, focused session at a time."
      />

      {error && (
        <div className="focus-error" role="alert">
          <p>{error}</p>
          <button type="button" className="focus-secondary-button" onClick={loadFocus}>
            Try again
          </button>
        </div>
      )}
      {notice && <p className="focus-notice" role="status" aria-live="polite">{notice}</p>}

      {breakPrompt && (
        <section className="focus-break-prompt" aria-labelledby="break-prompt-heading">
          <div>
            <p className="eyebrow">FOCUS SESSION COMPLETE</p>
            <h2 id="break-prompt-heading">Take a pause that feels right</h2>
            <p>
              Breathing is optional. You can try a guided exercise, take a regular
              break, or skip this suggestion.
            </p>
          </div>
          <div className="focus-controls" aria-label="Break options">
            <button type="button" onClick={handleStartBreathing}>
              Start Breathing Exercise
            </button>
            <button
              type="button"
              className="focus-secondary-button"
              onClick={handleTakeRegularBreak}
            >
              Take a Regular Break
            </button>
            <button
              type="button"
              className="focus-secondary-button"
              onClick={handleSkipBreakSuggestion}
            >
              Skip
            </button>
          </div>
        </section>
      )}

      {nextFocusPrompt && (
        <section className="focus-break-prompt" aria-labelledby="next-focus-heading">
          <div>
            <p className="eyebrow">BREAK COMPLETE</p>
            <h2 id="next-focus-heading">Ready for another focus session?</h2>
            <p>Start when you feel ready, or stay here and take more time.</p>
          </div>
          <div className="focus-controls" aria-label="Next session options">
            <button type="button" onClick={handleStartNextFocus} disabled={busy}>
              Start next focus session
            </button>
            <button
              type="button"
              className="focus-secondary-button"
              onClick={() => setNextFocusPrompt(false)}
            >
              Not now
            </button>
          </div>
        </section>
      )}

      <section className="focus-summary" aria-label="Today's focus summary">
        <article className="focus-summary-card">
          <span>Today’s focus time</span>
          <strong>{formatMinutes(summary.today_focus_minutes)}</strong>
        </article>
        <article className="focus-summary-card">
          <span>Completed focus sessions</span>
          <strong>{summary.completed_focus_sessions}</strong>
        </article>
      </section>

      <section className="focus-workspace" ref={focusTimerRef}>
        <div className="card focus-timer-card">
          <div className="focus-mode-select">
            <label className="field-label" htmlFor="focus-mode">Session mode</label>
            <select
              id="focus-mode"
              value={session?.session_type || selectedType}
              onChange={handleModeChange}
              disabled={Boolean(session) || busy}
            >
              {FOCUS_MODES.map((mode) => (
                <option key={mode.type} value={mode.type}>
                  {mode.label} · {mode.durationMinutes} minutes
                </option>
              ))}
            </select>
            {session && <span>Reset the active session to change modes.</span>}
          </div>

          <p className="focus-current-mode">
            {session
              ? `${currentMode.label} session · ${session.status}`
              : `${currentMode.label} session`}
          </p>
          <div
            className="focus-timer-ring"
            style={{ "--focus-progress": `${progress}%` }}
            role="timer"
            aria-label={`${formatCountdown(remainingSeconds)} remaining`}
          >
            <div className="focus-timer-face">
              <span>{formatCountdown(remainingSeconds)}</span>
              <small>{remainingSeconds === 0 ? "Time is up" : "remaining"}</small>
            </div>
          </div>

          <div className="focus-controls" aria-label="Focus timer controls">
            {!session && (
              <button type="button" onClick={handleStart} disabled={busy}>
                Start {currentMode.label.toLowerCase()}
              </button>
            )}
            {session?.status === "running" && remainingSeconds > 0 && (
              <button type="button" onClick={handlePause} disabled={busy}>
                Pause
              </button>
            )}
            {session?.status === "paused" && remainingSeconds > 0 && (
              <button type="button" onClick={handleResume} disabled={busy}>
                Resume
              </button>
            )}
            {session && (
              <button
                type="button"
                className="focus-secondary-button"
                onClick={handleReset}
                disabled={busy}
              >
                Reset session
              </button>
            )}
            {session?.status === "running" && remainingSeconds === 0 && (
              <button type="button" onClick={handleComplete} disabled={busy}>
                Complete session
              </button>
            )}
          </div>
        </div>

        <aside className="focus-guidance">
          <p className="eyebrow">A GENTLE RHYTHM</p>
          <h2>One thing at a time</h2>
          <p>Choose a session, settle into one manageable task, and take a real pause when the timer ends.</p>
          <p>Paused time is saved if you refresh. Only a finished session that you confirm is counted.</p>
        </aside>
      </section>

      <BreathingExercise
        autoStartToken={breathingStartToken}
        onReturnToFocus={handleReturnToFocus}
        sectionRef={breathingSectionRef}
      />

      <section className="section focus-history-section" aria-labelledby="focus-history-heading">
        <div className="focus-history-heading">
          <div>
            <p className="eyebrow">YOUR RECENT SESSIONS</p>
            <h2 id="focus-history-heading">Focus history</h2>
          </div>
          <span>{summary.completed_sessions} completed today</span>
        </div>
        {history.length === 0 ? (
          <p className="empty-state">Your sessions will appear here as you start and finish them.</p>
        ) : (
          <ul className="focus-history-list">
            {history.map((item) => (
              <li className="focus-history-item" key={item.id}>
                <div>
                  <strong>{modeLabel(item.session_type)}</strong>
                  <time dateTime={item.started_at}>{formatTimestamp(item.started_at)}</time>
                </div>
                <span>{item.duration_minutes} min</span>
                <span className={`focus-session-status status-${item.status}`}>
                  {item.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function withClientTime(session) {
  return session
    ? { ...session, client_received_at: Date.now() }
    : null;
}

function getModeDuration(sessionType) {
  return FOCUS_MODES.find((mode) => mode.type === sessionType).durationMinutes;
}

function modeLabel(sessionType) {
  return FOCUS_MODES.find((mode) => mode.type === sessionType)?.label || sessionType;
}

function formatMinutes(minutes) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return remaining ? `${hours} hr ${remaining} min` : `${hours} hr`;
}

function formatTimestamp(timestamp) {
  const value = timestamp.endsWith("Z") ? timestamp : `${timestamp}Z`;
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
