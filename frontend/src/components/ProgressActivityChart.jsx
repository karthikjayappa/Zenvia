import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from "chart.js";
import { Bar } from "react-chartjs-2";
import { useAccessibility } from "./AccessibilityProvider.jsx";
import { useTheme } from "./ThemeProvider.jsx";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

export default function ProgressActivityChart({
  activity,
  granularity,
  period,
}) {
  const { preferences } = useAccessibility();
  const { theme } = useTheme();
  const hasActivity = activity.some(
    (day) =>
      day.tasks_completed ||
      day.focus_sessions ||
      day.mood_checkins,
  );
  const highContrast = preferences.high_contrast;
  const chartTextColor = highContrast
    ? "#111111"
    : theme === "dark" ? "#B0BEB2" : "#68766B";
  const chartGridColor = highContrast
    ? "#777777"
    : theme === "dark" ? "#34453A" : "#edf1ed";
  const seriesColors = theme === "dark"
    ? ["#91B49A", "#89B8C2", "#D8B477"]
    : ["#6d9d82", "#91b5bd", "#c89b5b"];
  const fontScale = {
    small: 0.875,
    normal: 1,
    large: 1.125,
    "extra-large": 1.25,
  }[preferences.font_size];
  const chartData = {
    labels: activity.map((day) => formatBucket(day.date, granularity)),
    datasets: [
      {
        label: "Tasks completed",
        data: activity.map((day) => day.tasks_completed),
        backgroundColor: highContrast ? "#004e98" : seriesColors[0],
        borderColor: highContrast ? "#000000" : "transparent",
        borderWidth: highContrast ? 2 : 0,
        borderRadius: 5,
      },
      {
        label: "Focus sessions completed",
        data: activity.map((day) => day.focus_sessions),
        backgroundColor: highContrast ? "#7a3e00" : seriesColors[1],
        borderColor: highContrast ? "#000000" : "transparent",
        borderWidth: highContrast ? 2 : 0,
        borderRadius: 5,
      },
      {
        label: "Mood check-ins",
        data: activity.map((day) => day.mood_checkins),
        backgroundColor: highContrast ? "#7c2d5a" : seriesColors[2],
        borderColor: highContrast ? "#000000" : "transparent",
        borderWidth: highContrast ? 2 : 0,
        borderRadius: 5,
      },
    ],
  };
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "bottom",
        labels: {
          color: chartTextColor,
          boxWidth: 10,
          font: { size: 12 * fontScale },
        },
      },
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
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: {
          autoSkip: true,
          maxTicksLimit: 9,
          color: chartTextColor,
          font: { size: 11 * fontScale },
        },
      },
      y: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: chartGridColor },
        ticks: {
          color: chartTextColor,
          precision: 0,
          stepSize: 1,
          font: { size: 11 * fontScale },
        },
      },
    },
  };

  return (
    <section className="dashboard-panel progress-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">{periodLabel(period)}</p>
          <h2>Activity over time</h2>
        </div>
      </div>
      {hasActivity ? (
        <>
          <div
            className="progress-chart"
            role="img"
            aria-label={`Task completions, completed focus sessions, and mood check-ins for ${periodLabel(period).toLowerCase()}`}
          >
            <Bar data={chartData} options={options} />
          </div>
          <ul className="sr-only">
            {activity.map((day) => (
              <li key={day.date}>
                {formatBucket(day.date, granularity)}: {day.tasks_completed} tasks
                completed, {day.focus_sessions} focus sessions completed,{" "}
                {day.focus_minutes} focus minutes, {day.mood_checkins} mood
                check-ins.
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="progress-empty">No activity recorded in this period yet.</p>
      )}
    </section>
  );
}

function periodLabel(period) {
  if (period === "7d") return "LAST 7 DAYS";
  if (period === "30d") return "LAST 30 DAYS";
  return "ALL TIME";
}

function formatBucket(value, granularity) {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day || 1);
  return date.toLocaleDateString(undefined, granularity === "month"
    ? { month: "short", year: "2-digit" }
    : { month: "short", day: "numeric" });
}
