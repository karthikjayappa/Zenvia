import { useEffect, useState } from "react";
import PageHeader from "../components/PageHeader.jsx";
import { createMood, getMoods } from "../services/api.js";

const moods = ["Great", "Good", "Okay", "Low", "Stressed"];

export default function MoodTracker() {
  const [selected, setSelected] = useState("");
  const [note, setNote] = useState("");
  const [entries, setEntries] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    getMoods()
      .then((data) => setEntries(data.moods))
      .catch((err) => setError(err.message));
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!selected) return;
    setError("");
    try {
      const data = await createMood(selected, note.trim());
      setEntries((current) => [data.mood, ...current]);
      setSelected("");
      setNote("");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <PageHeader title="Mood check-in" description="There’s no right or wrong way to feel. Take a moment to notice." />
      <section className="card form-card">
        <form onSubmit={handleSubmit}>
          <fieldset className="mood-options">
            <legend>How are you feeling?</legend>
            {moods.map((mood) => (
              <label className={`mood-option${selected === mood ? " selected" : ""}`} key={mood}>
                <input type="radio" name="mood" value={mood} checked={selected === mood} onChange={() => setSelected(mood)} />
                {mood}
              </label>
            ))}
          </fieldset>
          <label className="field-label" htmlFor="mood-note">Anything you’d like to note? <span className="muted">(optional)</span></label>
          <textarea id="mood-note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} rows="3" placeholder="Write a little, or leave this blank." />
          <button type="submit" disabled={!selected}>Save check-in</button>
        </form>
        {error && <p className="error-message" role="alert">{error}</p>}
      </section>
      <section className="section">
        <h2 className="section-title">Recent check-ins</h2>
        {entries.length ? <ul className="entry-list">{entries.map((entry) => (
          <li className="card entry-card" key={entry.id}>
            <strong>{entry.mood}</strong><time>{new Date(entry.created_at + "Z").toLocaleString()}</time>
            {entry.note && <p>{entry.note}</p>}
          </li>
        ))}</ul> : <p className="muted">Your check-ins will appear here.</p>}
      </section>
    </>
  );
}
