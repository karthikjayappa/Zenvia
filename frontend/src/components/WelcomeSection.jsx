export default function WelcomeSection({ name }) {
  const now = new Date();
  const hour = now.getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <section className="dashboard-welcome">
      <div>
        <p className="eyebrow">{formatDate(now)}</p>
        <h2>{greeting}, {name}</h2>
        <p>One small step at a time is still progress. Make today yours.</p>
      </div>
      <span className="welcome-symbol" aria-hidden="true">✦</span>
    </section>
  );
}

function formatDate(date) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(date);
}
