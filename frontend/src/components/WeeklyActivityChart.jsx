import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  LinearScale,
  Tooltip,
} from "chart.js";
import { Bar } from "react-chartjs-2";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

export default function WeeklyActivityChart({ activity }) {
  const chartData = {
    labels: activity.map(({ date }) => formatDate(date)),
    datasets: [
      {
        label: "Tasks completed",
        data: activity.map(({ completed }) => completed),
        backgroundColor: "#6d9d82",
        hoverBackgroundColor: "#39765e",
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
        callbacks: {
          label: (context) => `${context.parsed.y} tasks completed`,
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: { color: "#718078" },
      },
      y: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: "#edf1ed" },
        ticks: {
          color: "#718078",
          precision: 0,
          stepSize: 1,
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
