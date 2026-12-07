import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../components/AuthProvider.jsx";
import MoodAnalytics from "../components/MoodAnalytics.jsx";
import PageHeader from "../components/PageHeader.jsx";
import { createMood, getMoods } from "../services/api.js";
import { buildMoodAnalytics, MOOD_OPTIONS } from "../utils/moodAnalytics.js";

export default function MoodTracker() {
  const { refreshUser } = useAuth();
  const [selected, setSelected] = useState("");
  const [note, setNote] = useState("");
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [notice, setNotice] = useState("");
  const analytics = useMemo(() => buildMoodAnalytics(entries), [entries]);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const data = await getMoods();
      setEntries(data.moods);
    } catch (requestError) {
      if (requestError.status === 401) {
        await refreshUser();
        return;
      }
      setLoadError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [refreshUser]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!selected || saving) return;
    setSaving(true);
    setSubmitError("");
    setNotice("");
    try {
      const data = await createMood(selected, note.trim());
      setEntries((current) => [data.mood, ...current]);
      setSelected("");
      setNote("");
      setNotice("Your check-in was saved privately.");
    } catch (requestError) {
      if (requestError.status === 401) {
        await refreshUser();
        return;
      }
      setSubmitError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="How are you feeling today?"
        description="There’s no right or wrong way to feel. Take a moment to notice."
      />

      <section className="card mood-checkin-card" aria-labelledby="mood-options-title">
        <form onSubmit={handleSubmit}>
          <fieldset className="mood-options" disabled={saving}>
            <legend id="mood-options-title">Choose a mood</legend>
            <div className="mood-choice-grid">
              {MOOD_OPTIONS.map(({ value, emoji }) => (
                <label
                  className={`mood-choice${selected === value ? " selected" : ""}`}
                  key={value}
                >
                  <input
                    type="radio"
                    name="mood"
                    value={value}
                    checked={selected === value}
                    onChange={() => setSelected(value)}
                  />
                  <span className="mood-choice-emoji" aria-hidden="true">{emoji}</span>
                  <span className="mood-choice-label">{value}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <label className="field-label" htmlFor="mood-note">
            Would you like to share what’s affecting your mood today?
            <span className="muted"> (optional)</span>
          </label>
          <textarea
            id="mood-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={1000}
            rows={4}
            placeholder="Write a little, or leave this blank."
            aria-describedby="mood-note-help"
            disabled={saving}
          />
          <div className="mood-reflection-meta" id="mood-note-help">
            <span>Your reflection is private and optional.</span>
            <span>{note.length}/1000</span>
          </div>

          <button type="submit" disabled={!selected || saving}>
            {saving ? "Saving…" : "Save mood"}
          </button>
        </form>

        <p className="mood-safety-note">
          Mood tracking is for self-reflection, not a medical assessment.
        </p>
        {notice && <p className="success-message" role="status">{notice}</p>}
        {submitError && <p className="error-message" role="alert">{submitError}</p>}
      </section>

      <section className="section" aria-labelledby="mood-history-title">
        <h2 className="section-title" id="mood-history-title">Your mood history</h2>
        {loading ? (
          <p className="card mood-state" role="status">Loading your private check-ins…</p>
        ) : loadError ? (
          <div className="card mood-state">
            <p className="error-message" role="alert">
              We couldn’t load your mood history: {loadError}
            </p>
            <button type="button" onClick={loadEntries}>Try again</button>
          </div>
        ) : (
          <MoodAnalytics analytics={analytics} />
        )}
      </section>
    </>
  );
}
