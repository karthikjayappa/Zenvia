import { Link } from "react-router-dom";

const actions = [
  { label: "Add a task", detail: "Plan one next step", to: "/tasks" },
  { label: "Start focus mode", detail: "Take a mindful pause", to: "/focus" },
  { label: "Record your mood", detail: "Check in with yourself", to: "/mood" },
  { label: "Open chatbot", detail: "Explore a supportive space", to: "/chatbot" },
];

export default function QuickActions() {
  return (
    <section className="quick-actions-section" aria-labelledby="quick-actions-title">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">A LITTLE HELP TO GET STARTED</p>
          <h2 id="quick-actions-title">Quick actions</h2>
        </div>
      </div>
      <div className="quick-actions">
        {actions.map((action) => (
          <Link className="quick-action" to={action.to} key={action.to}>
            <span>
              <strong>{action.label}</strong>
              <small>{action.detail}</small>
            </span>
            <span className="quick-action-arrow" aria-hidden="true">→</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
