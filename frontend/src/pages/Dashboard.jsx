import PageHeader from "../components/PageHeader.jsx";
import DashboardCard from "../components/DashboardCard.jsx";

const shortcuts = [
  { title: "Plan your day", detail: "Capture a small, manageable task.", to: "/tasks", label: "Open tasks" },
  { title: "Take a mindful pause", detail: "Make a little room to reset.", to: "/focus", label: "Start a pause" },
  { title: "Check in with yourself", detail: "Notice how you are feeling today.", to: "/mood", label: "Track your mood" },
];

export default function Dashboard() {
  return (
    <>
      <PageHeader title="A calmer day starts here" description="Welcome to your personal space for focus, reflection, and steady progress." />
      <section className="welcome-card">
        <div>
          <p className="eyebrow">A GENTLE REMINDER</p>
          <h2>You don’t have to do it all at once.</h2>
          <p>Choose one small thing that feels right for you today.</p>
        </div>
        <span className="welcome-symbol" aria-hidden="true">✦</span>
      </section>
      <section className="section">
        <h2 className="section-title">Make space for what matters</h2>
        <div className="card-grid">
          {shortcuts.map((item) => (
            <DashboardCard
              key={item.title}
              title={item.title}
              detail={item.detail}
              to={item.to}
              label={item.label}
            />
          ))}
        </div>
      </section>
    </>
  );
}
