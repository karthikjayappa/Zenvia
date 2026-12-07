import { getTaskStatus } from "../utils/taskFilters.js";

export default function TaskCard({
  task,
  onToggle,
  onEdit,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
  confirmingDelete,
  mutating,
}) {
  const status = getTaskStatus(task);
  const priority = task.priority || "unset";

  return (
    <li className={`full-task-item${status === "completed" ? " is-complete" : ""}`}>
      <div className="task-card-main">
        <button
          type="button"
          className="task-completion"
          aria-label={`${status === "completed" ? "Mark as pending" : "Complete"}: ${task.title}`}
          aria-pressed={status === "completed"}
          disabled={mutating}
          onClick={() => onToggle(task)}
        >
          {status === "completed" ? "✓" : ""}
        </button>
        <div className="task-card-copy">
          <h3 className="task-card-title">{task.title}</h3>
          <div className="task-card-meta">
            <span className={`task-priority-badge priority-${priority}`}>
              {priority === "unset" ? "Priority not set" : `${priority} priority`}
            </span>
            <span>{task.due_date ? `Due ${formatDate(task.due_date)}` : "No due date"}</span>
            <span className={`task-status-badge task-status-${status}`}>
              {formatStatus(status)}
            </span>
          </div>
          <details className="task-details">
            <summary>View details</summary>
            <p>{task.description || "No description provided."}</p>
            <dl>
              <div>
                <dt>Created</dt>
                <dd>{formatTimestamp(task.created_at)}</dd>
              </div>
              <div>
                <dt>Last updated</dt>
                <dd>{formatTimestamp(task.updated_at)}</dd>
              </div>
            </dl>
          </details>
        </div>
      </div>
      <div className="task-card-actions">
        <button
          type="button"
          className="task-secondary-button"
          onClick={() => onEdit(task)}
          disabled={mutating}
        >
          Edit
        </button>
        {confirmingDelete ? (
          <div className="task-delete-confirmation" role="group" aria-label={`Delete ${task.title}?`}>
            <span>Delete this task?</span>
            <button
              type="button"
              className="task-danger-button"
              onClick={() => onConfirmDelete(task.id)}
              disabled={mutating}
            >
              Delete
            </button>
            <button
              type="button"
              className="task-secondary-button"
              onClick={onCancelDelete}
              disabled={mutating}
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="task-secondary-button"
            onClick={() => onRequestDelete(task.id)}
            disabled={mutating}
          >
            Delete
          </button>
        )}
      </div>
    </li>
  );
}

function formatStatus(status) {
  if (status === "untracked") return "Status not set";
  return status === "completed" ? "Completed" : "Pending";
}

function formatDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatTimestamp(value) {
  if (!value) return "Not available";
  const timestamp = value.endsWith("Z") ? value : `${value}Z`;
  return new Date(timestamp).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
