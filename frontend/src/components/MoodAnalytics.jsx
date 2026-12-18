import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  LinearScale,
  Tooltip,
} from "chart.js";
import { Bar } from "react-chartjs-2";
import {
  formatMoodTimestamp,
  getMoodOption,
  MOOD_OPTIONS,
} from "../utils/moodAnalytics.js";
import { useAccessibility } from "./AccessibilityProvider.jsx";
import { useTheme } from "./ThemeProvider.jsx";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

export default function MoodAnalytics({ analytics }) {
  const { preferences } = useAccessibility();
  const { theme } = useTheme();
  const highContrast = preferences.high_contrast;
  const fontScale = {
    small: 0.875,
    normal: 1,
    large: 1.125,
    "extra-large": 1.25,
  }[preferences.font_size];
  const chartTextColor = highContrast
    ? "#111111"
    : theme === "dark" ? "#A8B6AA" : "#68766B";
  const chartGridColor = highContrast
    ? "#777777"
    : theme === "dark" ? "#34453A" : "#edf1ed";
  const moodColors = theme === "dark"
    ? ["#91B49A", "#B6CF9F", "#8EC2C5", "#9FB5D5", "#D8B477"]
    : MOOD_OPTIONS.map(({ color }) => color);
  const chartData = {
    labels: MOOD_OPTIONS.map(({ value }) => value),
    datasets: [
      {
        data: MOOD_OPTIONS.map(
          ({ value }) => analytics.distribution[value],
        ),
        backgroundColor: highContrast
          ? ["#111111", "#004e98", "#006b3c", "#8a3200", "#6a1b9a"]
          : moodColors,
        borderColor: highContrast ? "#000000" : "transparent",
        borderWidth: highContrast ? 2 : 0,
        borderRadius: 6,
        maxBarThickness: 46,
      },
    ],
  };
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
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
        callbacks: {
          label: (context) => `${context.parsed.y} self-reported check-ins`,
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
        grid: { color: chartGridColor },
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
    <div className="mood-history-content">
      <section className="card mood-analytics-card" aria-labelledby="mood-week-title">
        <div className="mood-section-heading">
          <div>
            <p className="eyebrow">YOUR LAST 7 DAYS</p>
            <h3 id="mood-week-title">Mood check-ins</h3>
          </div>
          <p className="mood-checkin-count">
            <strong>{analytics.checkinCount}</strong>
            <span>{analytics.checkinCount === 1 ? "check-in" : "check-ins"}</span>
          </p>
        </div>
        <p className="mood-safety-note">
          These charts show your self-reported check-ins, not a clinical score or diagnosis.
        </p>
        {analytics.checkinCount === 0 && (
          <p className="muted mood-no-weekly-data">
            No check-ins in the last seven days. Your entries will appear here.
          </p>
        )}
        <div
          className="mood-chart"
          role="img"
          aria-label={`Self-reported mood distribution over the last seven days, with ${analytics.checkinCount} check-ins. Not a medical assessment.`}
        >
          <Bar data={chartData} options={chartOptions} />
        </div>
        <ul className="sr-only">
          {MOOD_OPTIONS.map(({ value }) => (
            <li key={value}>
              {value}: {analytics.distribution[value]} self-reported check-ins
            </li>
          ))}
        </ul>
      </section>

      <section className="section mood-calendar-section" aria-labelledby="mood-calendar-title">
        <h3 className="section-title" id="mood-calendar-title">This week at a glance</h3>
        <ol className="mood-calendar">
          {analytics.days.map((day) => (
            <li className="mood-day-card" key={day.date}>
              <time className="mood-day-date" dateTime={day.date}>
                <span>{day.weekday}</span>
                <strong>{day.dayNumber}</strong>
                <span>{day.month}</span>
              </time>
              {day.entries.length ? (
                <ul className="mood-day-entries">
                  {day.entries.map((entry) => {
                    const option = getMoodOption(entry.mood);
                    return (
                      <li
                        key={entry.id}
                        aria-label={`${entry.mood} mood`}
                        title={entry.mood}
                      >
                        <span aria-hidden="true">{option.emoji}</span>
                        <span className="mood-day-entry-label">{entry.mood}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <span className="mood-day-empty">No check-in</span>
              )}
            </li>
          ))}
        </ol>
      </section>

      <section className="section" aria-labelledby="recent-moods-title">
        <h3 className="section-title" id="recent-moods-title">Previous check-ins</h3>
        {analytics.recentEntries.length ? (
          <ul className="mood-history-list">
            {analytics.recentEntries.map((entry) => {
              const option = getMoodOption(entry.mood);
              return (
                <li className="card mood-history-entry" key={entry.id}>
                  <div className="mood-history-heading">
                    <span className="mood-history-emoji" aria-hidden="true">
                      {option.emoji}
                    </span>
                    <div>
                      <h4>{entry.mood}</h4>
                      <time dateTime={entry.created_at}>
                        {formatMoodTimestamp(entry.created_at)}
                      </time>
                    </div>
                  </div>
                  <p className={entry.note ? "mood-reflection" : "mood-no-reflection"}>
                    {entry.note || "No reflection added."}
                  </p>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="card empty-state mood-empty-history">
            No mood check-ins yet. When you save one, your private history will appear here.
          </p>
        )}
      </section>
    </div>
  );
}
