import { Link } from "react-router-dom";

export default function MoodOverview({ mood }) {
  return (
    <section className="dashboard-panel mood-overview">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">CHECK IN WITH YOU</p>
          <h2>Mood overview</h2>
        </div>
        <Link className="text-link" to="/mood">Mood tracker <span aria-hidden="true">→</span></Link>
      </div>
      {mood.latest ? (
        <>
          <div className="latest-mood">
            <span className="mood-mark" aria-hidden="true">◌</span>
            <div>
              <span className="summary-label">Latest check-in</span>
              <strong>{mood.latest.mood}</strong>
            </div>
          </div>
          <p className="mood-note-privacy">
            Your written reflections stay in your mood tracker.
          </p>
          <ul className="recent-moods" aria-label="Recent mood check-ins">
            {mood.recent.map((entry) => (
              <li key={entry.id}>
                <span>{entry.mood}</span>
                <time dateTime={entry.created_at}>{formatDate(entry.created_at)}</time>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="dashboard-empty">
          <p>No mood check-ins yet.</p>
          <span>Take a moment to notice how you’re feeling.</span>
        </div>
      )}
      <Link className="panel-action" to="/mood">+ Record today’s mood</Link>
    </section>
  );
}

function formatDate(timestamp) {
  const value = timestamp.endsWith("Z") ? timestamp : `${timestamp}Z`;
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}
