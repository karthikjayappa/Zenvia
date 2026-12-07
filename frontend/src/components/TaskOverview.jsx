import { Link } from "react-router-dom";

export default function TaskOverview({
  tasks,
  error,
  updatingTaskId,
  onToggle,
}) {
  return (
    <section className="dashboard-panel task-overview">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">STAY ON TRACK</p>
          <h2>Today’s tasks</h2>
        </div>
        <Link className="text-link" to="/tasks">All tasks <span aria-hidden="true">→</span></Link>
      </div>
      {error && <p className="error-message" role="alert">{error}</p>}
      {tasks.length ? (
        <ul className="dashboard-task-list">
          {tasks.map((task) => (
            <li className={`dashboard-task${task.completed ? " is-complete" : ""}`} key={task.id}>
              <button
                type="button"
                className="task-completion"
                aria-label={`${task.completed ? "Mark as pending" : "Complete"}: ${task.title}`}
                aria-pressed={task.completed}
                disabled={updatingTaskId === task.id}
                onClick={() => onToggle(task)}
              >
                {task.completed ? "✓" : ""}
              </button>
              <div className="dashboard-task-copy">
                <span className="dashboard-task-title">{task.title}</span>
                <span className="dashboard-task-meta">
                  Due {formatDate(task.due_date)} · {formatPriority(task.priority)}
                </span>
              </div>
              <span className="task-status">
                {task.completed === null
                  ? "Status not set"
                  : task.completed ? "Completed" : "Pending"}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="dashboard-empty">
          <p>No tasks are due today.</p>
          <span>Add a due date to see a task in today’s overview.</span>
        </div>
      )}
      <Link className="panel-action" to="/tasks">+ Add a task</Link>
    </section>
  );
}

function formatDate(value) {
  if (!value) return "No due date";
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function formatPriority(value) {
  return value ? `${value} priority` : "Priority not set";
}
