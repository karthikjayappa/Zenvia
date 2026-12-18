import {
  ArcElement,
  Chart as ChartJS,
  Legend,
  Tooltip,
} from "chart.js";
import { Doughnut } from "react-chartjs-2";
import { MOOD_OPTIONS } from "../utils/moodAnalytics.js";
import { useAccessibility } from "./AccessibilityProvider.jsx";
import { useTheme } from "./ThemeProvider.jsx";

ChartJS.register(ArcElement, Tooltip, Legend);

export default function MoodDistributionChart({ mood, period }) {
  const { preferences } = useAccessibility();
  const { theme } = useTheme();
  const highContrast = preferences.high_contrast;
  const colors = highContrast
    ? ["#004e98", "#006b45", "#525252", "#7a3e00", "#7c2d5a"]
    : theme === "dark"
      ? ["#91B49A", "#B6CF9F", "#8EC2C5", "#9FB5D5", "#D8B477"]
      : MOOD_OPTIONS.map(({ color }) => color);
  const chartData = {
    labels: MOOD_OPTIONS.map(({ value }) => value),
    datasets: [
      {
        data: MOOD_OPTIONS.map(({ value }) => mood.distribution[value] || 0),
        backgroundColor: colors,
        borderColor: highContrast
          ? "#111111"
          : theme === "dark" ? "#1C2921" : "#FFFFFF",
        borderWidth: 2,
      },
    ],
  };
  const hasCheckins = mood.checkin_count > 0;
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "62%",
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: highContrast
          ? "#ffffff"
          : theme === "dark" ? "#24342A" : "#29352D",
        titleColor: highContrast ? "#111111" : "#EDF3ED",
        bodyColor: highContrast ? "#111111" : "#EDF3ED",
        borderColor: highContrast ? "#111111" : theme === "dark" ? "#34453A" : "#E4E9E0",
        borderWidth: 1,
      },
    },
  };

  return (
    <section className="dashboard-panel progress-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">{periodLabel(period)}</p>
          <h2>Mood check-ins</h2>
        </div>
        <p className="progress-checkin-count">
          <strong>{mood.checkin_count}</strong>
          <span> check-ins</span>
        </p>
      </div>
      <p className="progress-privacy-note">
        These are your self-reported check-ins, not a clinical assessment. Private
        reflections are not shown here.
      </p>
      {hasCheckins ? (
        <div className="mood-progress-layout">
          <div
            className="mood-progress-chart"
            role="img"
            aria-label="Distribution of self-reported mood check-ins"
          >
            <Doughnut data={chartData} options={options} />
          </div>
          <div className="mood-progress-details">
            <ul className="mood-progress-legend">
              {MOOD_OPTIONS.map(({ value }, index) => (
                <li key={value}>
                  <span
                    className="mood-progress-swatch"
                    style={{ backgroundColor: colors[index] }}
                    aria-hidden="true"
                  />
                  <span>{value}</span>
                  <strong>{mood.distribution[value] || 0}</strong>
                </li>
              ))}
            </ul>
            <h3>Recent check-ins</h3>
            <ul className="progress-recent-moods">
              {mood.recent.map((entry) => (
                <li key={entry.id}>
                  <span>{entry.mood}</span>
                  <time dateTime={entry.created_at}>
                    {formatTimestamp(entry.created_at)}
                  </time>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <p className="progress-empty">
          No mood check-ins recorded in this period.
        </p>
      )}
    </section>
  );
}

function periodLabel(period) {
  if (period === "7d") return "LAST 7 DAYS";
  if (period === "30d") return "LAST 30 DAYS";
  return "ALL TIME";
}

function formatTimestamp(timestamp) {
  const value = timestamp.endsWith("Z") ? timestamp : `${timestamp}Z`;
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}
