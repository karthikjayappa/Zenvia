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

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

export default function MoodAnalytics({ analytics }) {
  const chartData = {
    labels: MOOD_OPTIONS.map(({ value }) => value),
    datasets: [
      {
        data: MOOD_OPTIONS.map(
          ({ value }) => analytics.distribution[value],
        ),
        backgroundColor: MOOD_OPTIONS.map(({ color }) => color),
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
        callbacks: {
          label: (context) => `${context.parsed.y} self-reported check-ins`,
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
        ticks: { color: "#718078", precision: 0, stepSize: 1 },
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
