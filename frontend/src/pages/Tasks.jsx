import { useEffect, useState } from "react";
import PageHeader from "../components/PageHeader.jsx";
import { createTask, getTasks } from "../services/api.js";

export default function Tasks() {
  const [tasks, setTasks] = useState([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getTasks()
      .then((data) => setTasks(data.tasks))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!title.trim()) return;
    setError("");
    try {
      const data = await createTask(title.trim());
      setTasks((current) => [...current, data.task]);
      setTitle("");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <PageHeader title="Your tasks" description="Keep your next steps simple and within reach." />
      <section className="card form-card">
        <form className="inline-form" onSubmit={handleSubmit}>
          <label className="sr-only" htmlFor="task-title">Add a task</label>
          <input id="task-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="What’s one thing you’d like to do?" maxLength={200} />
          <button type="submit">Add task</button>
        </form>
        {error && <p className="error-message" role="alert">{error}</p>}
        {loading ? <p className="muted">Loading your tasks…</p> : (
          tasks.length ? (
            <ul className="task-list">{tasks.map((task) => <li key={task.id}>{task.title}</li>)}</ul>
          ) : <p className="empty-state">No tasks yet. Add one small step to get started.</p>
        )}
      </section>
    </>
  );
}
