import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PageHeader from "../components/PageHeader.jsx";
import TaskCard from "../components/TaskCard.jsx";
import { useAuth } from "../components/AuthProvider.jsx";
import {
  createTask,
  deleteTask,
  getTasks,
  updateTask,
  updateTaskCompletion,
} from "../services/api.js";
import { filterAndSortTasks, getTaskStatus } from "../utils/taskFilters.js";

const EMPTY_FORM = {
  title: "",
  description: "",
  dueDate: "",
  priority: "medium",
};

export default function Tasks() {
  const { refreshUser } = useAuth();
  const formRef = useRef(null);
  const [tasks, setTasks] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [mutatingTaskId, setMutatingTaskId] = useState(null);
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [confirmDeleteTaskId, setConfirmDeleteTaskId] = useState(null);
  const [filters, setFilters] = useState({
    search: "",
    status: "",
    priority: "",
    sortBy: "dueDateAsc",
  });

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getTasks();
      setTasks(data.tasks);
    } catch (requestError) {
      if (requestError.status === 401) {
        await refreshUser();
        return;
      }
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [refreshUser]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const visibleTasks = useMemo(
    () => filterAndSortTasks(tasks, filters),
    [tasks, filters],
  );
  const taskStats = useMemo(
    () => tasks.reduce(
      (stats, task) => {
        stats[getTaskStatus(task)] += 1;
        return stats;
      },
      { pending: 0, completed: 0, untracked: 0 },
    ),
    [tasks],
  );

  function updateForm(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  function updateFilter(event) {
    const { name, value } = event.target;
    setFilters((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const title = form.title.trim();
    if (!title) return;

    setError("");
    setSaving(true);
    const payload = {
      title,
      description: form.description.trim(),
      due_date: form.dueDate || null,
      priority: form.priority,
    };
    try {
      if (editingTaskId === null) {
        const data = await createTask(title, {
          description: payload.description,
          dueDate: payload.due_date,
          priority: payload.priority,
        });
        setTasks((current) => [...current, data.task]);
      } else {
        const data = await updateTask(editingTaskId, payload);
        setTasks((current) =>
          current.map((task) => task.id === editingTaskId ? data.task : task),
        );
        setEditingTaskId(null);
      }
      setForm(EMPTY_FORM);
    } catch (requestError) {
      if (requestError.status === 401) {
        await refreshUser();
        return;
      }
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  function beginEdit(task) {
    setEditingTaskId(task.id);
    setForm({
      title: task.title,
      description: task.description || "",
      dueDate: task.due_date || "",
      priority: task.priority || "medium",
    });
    setError("");
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function cancelEdit() {
    setEditingTaskId(null);
    setForm(EMPTY_FORM);
  }

  async function handleCompletion(task) {
    setError("");
    setMutatingTaskId(task.id);
    try {
      const data = await updateTaskCompletion(task.id, !task.completed);
      setTasks((current) =>
        current.map((item) => item.id === task.id ? data.task : item),
      );
    } catch (requestError) {
      if (requestError.status === 401) {
        await refreshUser();
        return;
      }
      setError(requestError.message);
    } finally {
      setMutatingTaskId(null);
    }
  }

  async function handleDelete(taskId) {
    setError("");
    setMutatingTaskId(taskId);
    try {
      await deleteTask(taskId);
      setTasks((current) => current.filter((task) => task.id !== taskId));
      setConfirmDeleteTaskId(null);
      if (editingTaskId === taskId) cancelEdit();
    } catch (requestError) {
      if (requestError.status === 401) {
        await refreshUser();
        return;
      }
      setError(requestError.message);
    } finally {
      setMutatingTaskId(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Your tasks"
        description="Plan manageable steps, set priorities, and track your progress."
      />

      {error && (
        <div className="task-error" role="alert">
          <p>{error}</p>
          {tasks.length === 0 && !loading && (
            <button type="button" className="task-secondary-button" onClick={loadTasks}>
              Retry loading tasks
            </button>
          )}
        </div>
      )}

      {!loading && !error && (
        <section className="task-statistics" aria-label="Task statistics">
          <article className="task-stat-card">
            <span>Total tasks</span>
            <strong>{tasks.length}</strong>
          </article>
          <article className="task-stat-card">
            <span>Pending</span>
            <strong>{taskStats.pending}</strong>
          </article>
          <article className="task-stat-card">
            <span>Completed</span>
            <strong>{taskStats.completed}</strong>
          </article>
          <article className="task-stat-card">
            <span>Untracked</span>
            <strong>{taskStats.untracked}</strong>
          </article>
        </section>
      )}

      <section className="card form-card task-form-card" ref={formRef}>
        <div className="task-form-heading">
          <h2>{editingTaskId === null ? "Add a task" : "Edit task"}</h2>
          {editingTaskId !== null && (
            <button
              type="button"
              className="task-secondary-button"
              onClick={cancelEdit}
              disabled={saving}
            >
              Cancel editing
            </button>
          )}
        </div>
        <form className="task-create-form" onSubmit={handleSubmit}>
          <label className="field-label" htmlFor="task-title">Title</label>
          <input
            id="task-title"
            name="title"
            value={form.title}
            onChange={updateForm}
            placeholder="What’s one thing you’d like to do?"
            maxLength={200}
            required
          />
          <label className="field-label" htmlFor="task-description">
            Description <span className="muted">(optional)</span>
          </label>
          <textarea
            id="task-description"
            name="description"
            value={form.description}
            onChange={updateForm}
            maxLength={2000}
            rows={3}
            placeholder="Add a few helpful details."
          />
          <div className="task-form-options">
            <div>
              <label className="field-label" htmlFor="task-due-date">
                Due date <span className="muted">(optional)</span>
              </label>
              <input
                id="task-due-date"
                name="dueDate"
                type="date"
                value={form.dueDate}
                onChange={updateForm}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="task-priority">Priority</label>
              <select
                id="task-priority"
                name="priority"
                value={form.priority}
                onChange={updateForm}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>
          <div className="task-form-actions">
            <button type="submit" disabled={saving || !form.title.trim()}>
              {saving
                ? "Saving task…"
                : editingTaskId === null ? "Add task" : "Save changes"}
            </button>
            {editingTaskId !== null && (
              <span className="muted">Task status can be changed from its list item.</span>
            )}
          </div>
        </form>
      </section>

      <section className="section task-list-section" aria-labelledby="task-list-heading">
        <div className="task-list-heading">
          <div>
            <h2 className="section-title" id="task-list-heading">All tasks</h2>
            {!loading && (
              <p className="muted">
                Showing {visibleTasks.length} of {tasks.length} tasks
              </p>
            )}
          </div>
        </div>

        <div className="task-filters" aria-label="Search and filter tasks">
          <div>
            <label className="field-label" htmlFor="task-search">Search by title</label>
            <input
              id="task-search"
              name="search"
              type="search"
              value={filters.search}
              onChange={updateFilter}
              placeholder="Search tasks"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="task-status-filter">Status</label>
            <select
              id="task-status-filter"
              name="status"
              value={filters.status}
              onChange={updateFilter}
            >
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="completed">Completed</option>
              <option value="untracked">Untracked</option>
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="task-priority-filter">Priority</label>
            <select
              id="task-priority-filter"
              name="priority"
              value={filters.priority}
              onChange={updateFilter}
            >
              <option value="">All priorities</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
              <option value="unset">Not set</option>
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="task-sort">Sort by</label>
            <select
              id="task-sort"
              name="sortBy"
              value={filters.sortBy}
              onChange={updateFilter}
            >
              <option value="dueDateAsc">Due date (earliest first)</option>
              <option value="dueDateDesc">Due date (latest first)</option>
              <option value="createdAtDesc">Created (newest first)</option>
              <option value="createdAtAsc">Created (oldest first)</option>
            </select>
          </div>
        </div>

        {loading ? (
          <p className="muted" role="status">Loading your tasks…</p>
        ) : tasks.length === 0 ? (
          <p className="empty-state">No tasks yet. Add one small step to get started.</p>
        ) : visibleTasks.length === 0 ? (
          <p className="empty-state">No tasks match those search and filter settings.</p>
        ) : (
          <ul className="full-task-list">
            {visibleTasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                onToggle={handleCompletion}
                onEdit={beginEdit}
                onRequestDelete={setConfirmDeleteTaskId}
                onConfirmDelete={handleDelete}
                onCancelDelete={() => setConfirmDeleteTaskId(null)}
                confirmingDelete={confirmDeleteTaskId === task.id}
                mutating={mutatingTaskId !== null}
              />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
