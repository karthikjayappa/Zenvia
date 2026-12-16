import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import MoodDistributionChart from "../components/MoodDistributionChart.jsx";
import PageHeader from "../components/PageHeader.jsx";
import ProgressActivityChart from "../components/ProgressActivityChart.jsx";
import { useAuth } from "../components/AuthProvider.jsx";
import { getProgress } from "../services/api.js";

const PERIOD_OPTIONS = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "all", label: "All time" },
];

export default function Progress() {
  const { refreshUser } = useAuth();
  const [period, setPeriod] = useState("7d");
  const [progress, setProgress] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestId = useRef(0);

  const loadProgress = useCallback(async (silent = false) => {
    const currentRequestId = ++requestId.current;
    if (!silent) setLoading(true);
    setError("");
    try {
      const result = await getProgress(period);
      if (currentRequestId === requestId.current) setProgress(result);
    } catch (requestError) {
      if (currentRequestId !== requestId.current) return;
      if (requestError.status === 401) {
        await refreshUser();
        return;
      }
      setError(requestError.message);
    } finally {
      if (currentRequestId === requestId.current) {
        setLoading(false);
      }
    }
  }, [period, refreshUser]);

  useEffect(() => {
    loadProgress();
    const refreshOnFocus = () => loadProgress(true);
    window.addEventListener("focus", refreshOnFocus);
    return () => {
      window.removeEventListener("focus", refreshOnFocus);
      requestId.current += 1;
    };
  }, [loadProgress]);

  if (loading && !progress) {
    return (
      <div className="progress-state" role="status" aria-live="polite">
        Loading your progress…
      </div>
    );
  }

  if (!progress) {
    return (
      <div className="progress-page">
        <PageHeader
          eyebrow="YOUR JOURNEY"
          title="Your progress"
          description="A clear view of your study activity, at your own pace."
        />
        <section className="card progress-state" role="alert">
          <h2>We couldn’t load your progress</h2>
          <p>{error || "Your progress is temporarily unavailable."}</p>
          <button type="button" onClick={() => loadProgress()}>
            Try again
          </button>
        </section>
      </div>
    );
  }

  const { tasks, focus, mood } = progress;
  const rateDetail = tasks.tracked
    ? `${tasks.completed} of ${tasks.tracked} tasks with a recorded status`
    : "No tasks with a recorded status in this period";
  const focusDetail = focus.completed_sessions
    ? `Average ${formatDuration(focus.average_minutes)} per session`
    : "No completed focus sessions in this period";
  const stats = [
    {
      label: "Total tasks",
      value: tasks.total,
      detail: tasks.untracked
        ? `${tasks.untracked} have no historical status`
        : "Tasks created in this period",
      icon: "tasks",
    },
    {
      label: "Completed tasks",
      value: tasks.completed,
      detail: "Recorded status for tasks created in this period",
      icon: "completed",
    },
    {
      label: "Pending tasks",
      value: tasks.pending,
      detail: "Recorded pending status for tasks created in this period",
      icon: "pending",
    },
    {
      label: "Task completion",
      value: `${tasks.completion_percentage}%`,
      detail: rateDetail,
      icon: "rate",
    },
    {
      label: "Completed focus sessions",
      value: focus.completed_sessions,
      detail: focusDetail,
      icon: "sessions",
    },
    {
      label: "Focused study time",
      value: formatDuration(focus.total_minutes),
      detail: "Completed focus sessions only",
      icon: "time",
    },
  ];

  return (
    <div className="progress-page">
      <PageHeader
        eyebrow="YOUR JOURNEY"
        title="Your progress"
        description="A clear view of your study activity, at your own pace."
      />

      <div className="progress-toolbar">
        <p>
          {progress.range.start
            ? `${formatDate(progress.range.start)} – ${formatDate(progress.range.end)}`
            : "Across all recorded activity"}
          <span> · Dates use your browser’s timezone</span>
        </p>
        <label htmlFor="progress-period">Show</label>
        <select
          id="progress-period"
          value={period}
          onChange={(event) => setPeriod(event.target.value)}
        >
          {PERIOD_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p className="error-message progress-inline-error" role="alert">
          {error}
        </p>
      )}
      {loading && progress && (
        <p className="progress-refreshing" role="status">
          Updating this period…
        </p>
      )}

      <section className="progress-stat-grid" aria-label="Progress summary">
        {stats.map((stat) => (
          <article className="summary-card progress-stat-card" key={stat.label}>
            <span className="progress-stat-icon" aria-hidden="true">
              <ProgressIcon name={stat.icon} />
            </span>
            <p className="summary-label">{stat.label}</p>
            <p className="summary-value">{stat.value}</p>
            <p className="summary-detail">{stat.detail}</p>
          </article>
        ))}
      </section>

      <div className="progress-content-grid">
        <section className="dashboard-panel progress-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">TASK COMPLETION</p>
              <h2>Progress on your tasks</h2>
            </div>
            <Link className="text-link" to="/tasks">View tasks <span aria-hidden="true">→</span></Link>
          </div>
          <div className="progress-task-counts">
            <span><strong>{tasks.completed}</strong> completed</span>
            <span><strong>{tasks.pending}</strong> pending</span>
          </div>
          <div
            className="progress-track"
            role="progressbar"
            aria-label="Task completion percentage"
            aria-valuemin="0"
            aria-valuemax="100"
            aria-valuenow={tasks.completion_percentage}
            aria-valuetext={tasks.tracked
              ? `${tasks.completion_percentage}% of tasks with a recorded status are completed`
              : "No tasks with a recorded status are available for this period"}
          >
            <span style={{ width: `${tasks.completion_percentage}%` }} />
          </div>
          <p className="progress-footnote">
            {tasks.tracked
              ? `${tasks.completion_percentage}% of ${tasks.tracked} tasks with a recorded status are completed.`
              : "No tasks with a recorded status are available for this period."}
          </p>
          {tasks.untracked > 0 && (
            <p className="progress-footnote">
              {tasks.untracked} older {tasks.untracked === 1 ? "task has" : "tasks have"} no
              historical status, so {tasks.untracked === 1 ? "it is" : "they are"} not counted
              as completed or pending.
            </p>
          )}
        </section>

        <ProgressActivityChart
          activity={progress.activity}
          granularity={progress.activity_granularity}
          period={period}
        />

        <section className="dashboard-panel progress-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">FOCUS SESSIONS</p>
              <h2>Recent focus activity</h2>
            </div>
            <Link className="text-link" to="/focus">Focus mode <span aria-hidden="true">→</span></Link>
          </div>
          {focus.recent.length ? (
            <ul className="progress-list">
              {focus.recent.map((session) => (
                <li key={session.id}>
                  <span className="progress-list-mark focus-mark" aria-hidden="true">◷</span>
                  <span className="progress-list-copy">
                    <strong>Focus session completed</strong>
                    <time dateTime={session.completed_at}>
                      {formatTimestamp(session.completed_at)}
                    </time>
                  </span>
                  <span className="progress-list-value">
                    {formatDuration(session.duration_minutes)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="progress-empty">No completed focus sessions in this period.</p>
          )}
        </section>

        <MoodDistributionChart mood={mood} period={period} />
      </div>

      <section className="dashboard-panel progress-panel progress-recent-activity">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">YOUR RECENT STEPS</p>
            <h2>Recent activity</h2>
          </div>
        </div>
        {progress.recent_activity.length ? (
          <ol className="progress-timeline">
            {progress.recent_activity.map((event) => (
              <li key={event.id}>
                <span
                  className={`progress-list-mark ${event.type}-mark`}
                  aria-hidden="true"
                >
                  {event.type === "task" ? "✓" : event.type === "focus" ? "◷" : "◌"}
                </span>
                <span className="progress-list-copy">
                  <strong>{event.label}</strong>
                  <span>{event.detail}</span>
                </span>
                <time dateTime={event.timestamp}>
                  {formatTimestamp(event.timestamp)}
                </time>
              </li>
            ))}
          </ol>
        ) : (
          <p className="progress-empty">
            No tasks completed, focus sessions finished, or mood check-ins recorded
            in this period.
          </p>
        )}
      </section>
    </div>
  );
}

function ProgressIcon({ name }) {
  const paths = {
    tasks: (
      <>
        <rect x="5" y="4" width="14" height="17" rx="2" />
        <path d="M9 4.5h6M8 10h8M8 14h8M8 18h5" />
      </>
    ),
    completed: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12 2.5 2.5L16 9" />
      </>
    ),
    pending: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    rate: (
      <>
        <path d="m7 17 10-10M8 8h.01M16 16h.01" />
        <circle cx="8" cy="8" r="2" />
        <circle cx="16" cy="16" r="2" />
      </>
    ),
    sessions: (
      <>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="4" />
        <path d="M12 3v2M21 12h-2" />
      </>
    ),
    time: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
  };

  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function formatDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = Math.round(minutes % 60);
  if (!hours) return `${remainingMinutes} min`;
  if (!remainingMinutes) return `${hours} hr`;
  return `${hours} hr ${remainingMinutes} min`;
}

function formatDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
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
