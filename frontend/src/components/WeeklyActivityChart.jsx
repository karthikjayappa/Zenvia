import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  LinearScale,
  Tooltip,
} from "chart.js";
import { Bar } from "react-chartjs-2";
import { useAccessibility } from "./AccessibilityProvider.jsx";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

export default function WeeklyActivityChart({ activity }) {
  const { preferences } = useAccessibility();
  const highContrast = preferences.high_contrast;
  const fontScale = {
    small: 0.875,
    normal: 1,
    large: 1.125,
    "extra-large": 1.25,
  }[preferences.font_size];
  const chartTextColor = highContrast ? "#111111" : "#718078";
  const chartData = {
    labels: activity.map(({ date }) => formatDate(date)),
    datasets: [
      {
        label: "Tasks completed",
        data: activity.map(({ completed }) => completed),
        backgroundColor: highContrast ? "#004e98" : "#6d9d82",
        hoverBackgroundColor: highContrast ? "#003366" : "#39765e",
        borderColor: highContrast ? "#000000" : "transparent",
        borderWidth: highContrast ? 2 : 0,
        borderRadius: 6,
        maxBarThickness: 34,
      },
    ],
  };
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: highContrast ? "#ffffff" : undefined,
        titleColor: highContrast ? "#111111" : undefined,
        bodyColor: highContrast ? "#111111" : undefined,
        borderColor: highContrast ? "#111111" : undefined,
        borderWidth: highContrast ? 2 : 0,
        callbacks: {
          label: (context) => `${context.parsed.y} tasks completed`,
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: { color: chartTextColor, font: { size: 12 * fontScale } },
      },
      y: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: highContrast ? "#777777" : "#edf1ed" },
        ticks: {
          color: chartTextColor,
          precision: 0,
          stepSize: 1,
          font: { size: 12 * fontScale },
        },
      },
    },
  };

  return (
    <section className="dashboard-panel activity-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">YOUR LAST 7 DAYS</p>
          <h2>Weekly activity</h2>
        </div>
        <span className="chart-legend"><span /> Tasks completed</span>
      </div>
      <div className="activity-chart" role="img" aria-label="Tasks completed each day over the last seven days">
        <Bar data={chartData} options={options} />
      </div>
      <ul className="sr-only">
        {activity.map((day) => (
          <li key={day.date}>{day.date}: {day.completed} tasks completed</li>
        ))}
      </ul>
    </section>
  );
}

function formatDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: "short",
  });
}
