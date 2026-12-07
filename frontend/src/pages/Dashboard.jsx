import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../components/AuthProvider.jsx";
import MoodOverview from "../components/MoodOverview.jsx";
import PageHeader from "../components/PageHeader.jsx";
import QuickActions from "../components/QuickActions.jsx";
import SummaryCard from "../components/SummaryCard.jsx";
import TaskOverview from "../components/TaskOverview.jsx";
import WeeklyActivityChart from "../components/WeeklyActivityChart.jsx";
import WelcomeSection from "../components/WelcomeSection.jsx";
import { getDashboard, updateTaskCompletion } from "../services/api.js";

export default function Dashboard() {
  const { refreshUser } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [taskError, setTaskError] = useState("");
  const [updatingTaskId, setUpdatingTaskId] = useState(null);

  const loadDashboard = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError("");
      try {
        setDashboard(await getDashboard());
      } catch (requestError) {
        if (requestError.status === 401) {
          await refreshUser();
          return;
        }
        setError(requestError.message);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [refreshUser],
  );

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleTaskToggle = async (task) => {
    setTaskError("");
    setUpdatingTaskId(task.id);
    try {
      await updateTaskCompletion(task.id, !task.completed);
      await loadDashboard(true);
    } catch (requestError) {
      if (requestError.status === 401) {
        await refreshUser();
      } else {
        setTaskError(requestError.message);
      }
    } finally {
      setUpdatingTaskId(null);
    }
  };

  if (loading) {
    return (
      <div className="dashboard-loading" role="status" aria-live="polite">
        Loading your dashboard…
      </div>
    );
  }

  if (error) {
    return (
      <section className="dashboard-error card" role="alert">
        <h1>We couldn’t load your dashboard</h1>
        <p>{error}</p>
        <button type="button" onClick={() => loadDashboard()}>
          Try again
        </button>
      </section>
    );
  }

  if (!dashboard) return null;

  const { tasks, mood, focus, weekly_progress: weeklyProgress } = dashboard;
  const taskSummary = [
    `${tasks.completed} completed`,
    `${tasks.pending} pending`,
    tasks.untracked ? `${tasks.untracked} without a recorded status` : null,
  ].filter(Boolean).join(" · ");
  const weeklySummary =
    `${weeklyProgress.completed} completed of ${weeklyProgress.tracked} tracked ` +
    `tasks created this week`;
  return (
    <div className="dashboard-page">
      <PageHeader eyebrow="YOUR OVERVIEW" title="Dashboard" />
      <WelcomeSection name={dashboard.student.name} />

      <section className="dashboard-summary" aria-label="Wellbeing and productivity summary">
        <SummaryCard
          label="Total tasks"
          value={tasks.total}
          detail={taskSummary}
          to="/tasks"
          linkLabel="View tasks"
        />
        <SummaryCard
          label="Focus time today"
          value={focus.available ? `${focus.today_minutes} min` : "Not tracked"}
          detail={
            focus.available
              ? focus.completed_focus_sessions === 0
                ? "No completed focus sessions today yet."
                : `${focus.completed_focus_sessions} completed focus session${focus.completed_focus_sessions === 1 ? "" : "s"} today`
              : "Focus session tracking isn’t available yet."
          }
          to="/focus"
          linkLabel="Open focus mode"
        />
        <SummaryCard
          label="Current mood"
          value={mood.latest?.mood || "No check-ins"}
          detail={
            mood.latest
              ? `Last recorded ${formatTimestamp(mood.latest.created_at)}`
              : "A check-in can help you pause and reflect."
          }
          to="/mood"
          linkLabel={mood.latest ? "View mood tracker" : "Record your mood"}
        />
        <SummaryCard
          label="Weekly progress"
          value={`${weeklyProgress.percentage}%`}
          detail={
            weeklyProgress.untracked
              ? `${weeklySummary} · ${weeklyProgress.untracked} without status`
              : weeklySummary
          }
          to="/progress"
          linkLabel="View progress"
        />
      </section>

      <div className="dashboard-content-grid">
        <TaskOverview
          tasks={tasks.today}
          error={taskError}
          updatingTaskId={updatingTaskId}
          onToggle={handleTaskToggle}
        />
        <MoodOverview mood={mood} />
        <WeeklyActivityChart activity={weeklyProgress.daily_activity} />
      </div>

      <QuickActions />
    </div>
  );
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
