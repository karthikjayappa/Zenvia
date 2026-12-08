import { useAccessibility } from "../AccessibilityProvider.jsx";

const FONT_SIZES = [
  ["small", "Small"],
  ["normal", "Normal"],
  ["large", "Large"],
  ["extra-large", "Extra large"],
];

export default function StudyReaderDisplaySettings() {
  const {
    preferences,
    preferencesLoading,
    preferencesError,
    savingPreferences,
    savePreferences,
  } = useAccessibility();

  function updatePreference(name, value) {
    savePreferences({ [name]: value }).catch(() => {});
  }

  function resetPreferences() {
    savePreferences({
      font_size: "normal",
      high_contrast: false,
      distraction_free: false,
      simplified_reading: false,
    }).catch(() => {});
  }

  return (
    <details className="study-tool-group study-display-settings">
      <summary>Application display settings</summary>
      {preferencesLoading ? (
        <p role="status">Loading your saved display settings…</p>
      ) : (
        <div className="study-tool-grid">
          <label>
            Application text size
            <select
              value={preferences.font_size}
              disabled={savingPreferences}
              onChange={(event) =>
                updatePreference("font_size", event.target.value)
              }
            >
              {FONT_SIZES.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label className="study-tool-check">
            <input
              type="checkbox"
              checked={preferences.high_contrast}
              disabled={savingPreferences}
              onChange={(event) =>
                updatePreference("high_contrast", event.target.checked)
              }
            />
            High contrast throughout Zenvia
          </label>
          <label className="study-tool-check">
            <input
              type="checkbox"
              checked={preferences.distraction_free}
              disabled={savingPreferences}
              onChange={(event) =>
                updatePreference("distraction_free", event.target.checked)
              }
            />
            Reduce decorative UI and motion
          </label>
          <label className="study-tool-check">
            <input
              type="checkbox"
              checked={preferences.simplified_reading}
              disabled={savingPreferences}
              onChange={(event) =>
                updatePreference("simplified_reading", event.target.checked)
              }
            />
            Simplified layout (original text unchanged)
          </label>
          <button
            type="button"
            className="study-secondary-button"
            disabled={savingPreferences}
            onClick={resetPreferences}
          >
            Reset application display settings
          </button>
          {savingPreferences && <p role="status">Saving display settings…</p>}
          {preferencesError && (
            <p className="error-message" role="alert">{preferencesError}</p>
          )}
        </div>
      )}
    </details>
  );
}
