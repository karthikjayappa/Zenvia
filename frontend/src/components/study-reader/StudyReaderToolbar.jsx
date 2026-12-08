import StudyReaderDisplaySettings from "./StudyReaderDisplaySettings.jsx";

export default function StudyReaderToolbar({
  readingMode,
  onReadingModeChange,
  settings,
  onSettingsChange,
  selectedText,
  speechAvailable,
  speechState,
  speechStatus,
  voices,
  onReadSelection,
  onReadParagraph,
  onReadPage,
  onReadDocument,
  onPause,
  onResume,
  onStop,
  onCreateAnnotation,
  onRequestNote,
  onToggleBookmark,
  isBookmarked,
  onSimplify,
  simplifying,
  selectionMessage,
}) {
  return (
    <section className="study-reader-tools" aria-label="Reading controls">
      <div className="study-reading-modes" role="group" aria-label="Reading view">
        <button
          type="button"
          className={readingMode === "original" ? "" : "study-secondary-button"}
          aria-pressed={readingMode === "original"}
          onClick={() => onReadingModeChange("original")}
        >
          Original PDF
        </button>
        <button
          type="button"
          className={readingMode === "accessible" ? "" : "study-secondary-button"}
          aria-pressed={readingMode === "accessible"}
          onClick={() => onReadingModeChange("accessible")}
        >
          Accessible text
        </button>
        <button
          type="button"
          className="study-secondary-button"
          onClick={onToggleBookmark}
          aria-pressed={isBookmarked}
        >
          {isBookmarked ? "Remove bookmark" : "Bookmark page"}
        </button>
      </div>

      <details className="study-tool-group" open>
        <summary>Text appearance and access</summary>
        <div className="study-tool-grid">
          <div className="study-tool-size-control" role="group" aria-label="Reader text size">
            <span>Reader text size · {Math.round(settings.fontScale * 100)}%</span>
            <div>
              <button
                type="button"
                className="study-secondary-button"
                onClick={() =>
                  onSettingsChange({
                    fontScale: Math.max(0.8, Math.round((settings.fontScale - 0.1) * 10) / 10),
                  })
                }
                disabled={settings.fontScale <= 0.8}
                aria-label="Decrease reader text size"
              >
                A−
              </button>
              <button
                type="button"
                className="study-secondary-button"
                onClick={() =>
                  onSettingsChange({
                    fontScale: Math.min(1.8, Math.round((settings.fontScale + 0.1) * 10) / 10),
                  })
                }
                disabled={settings.fontScale >= 1.8}
                aria-label="Increase reader text size"
              >
                A+
              </button>
            </div>
          </div>
          <label>
            Reader font
            <select
              value={settings.fontFamily}
              onChange={(event) =>
                onSettingsChange({ fontFamily: event.target.value })
              }
            >
              <option value="system">System sans serif</option>
              <option value="verdana">Verdana</option>
              <option value="serif">Serif</option>
            </select>
          </label>
          <label>
            Line spacing · {settings.lineSpacing.toFixed(1)}
            <input
              type="range"
              min="1.2"
              max="2.2"
              step="0.1"
              value={settings.lineSpacing}
              onChange={(event) =>
                onSettingsChange({ lineSpacing: Number(event.target.value) })
              }
            />
          </label>
          <label>
            Letter spacing · {settings.letterSpacing}px
            <input
              type="range"
              min="0"
              max="3"
              step="0.5"
              value={settings.letterSpacing}
              onChange={(event) =>
                onSettingsChange({ letterSpacing: Number(event.target.value) })
              }
            />
          </label>
          <label>
            Paragraph spacing · {settings.paragraphSpacing}px
            <input
              type="range"
              min="8"
              max="32"
              step="4"
              value={settings.paragraphSpacing}
              onChange={(event) =>
                onSettingsChange({ paragraphSpacing: Number(event.target.value) })
              }
            />
          </label>
          <label>
            Page background
            <select
              value={settings.background}
              onChange={(event) =>
                onSettingsChange({ background: event.target.value })
              }
            >
              <option value="light">Light</option>
              <option value="sepia">Sepia</option>
              <option value="dark">Dark</option>
            </select>
          </label>
          <label>
            Highlight colour
            <select
              value={settings.highlightColor}
              onChange={(event) =>
                onSettingsChange({ highlightColor: event.target.value })
              }
            >
              <option value="yellow">Yellow</option>
              <option value="blue">Blue</option>
              <option value="pink">Pink</option>
              <option value="green">Green</option>
            </select>
          </label>
          <label className="study-tool-check">
            <input
              type="checkbox"
              checked={settings.focusReading}
              onChange={(event) =>
                onSettingsChange({ focusReading: event.target.checked })
              }
            />
            Focus reading mode
          </label>
          <label className="study-tool-check">
            <input
              type="checkbox"
              checked={settings.readingRuler}
              onChange={(event) =>
                onSettingsChange({ readingRuler: event.target.checked })
              }
            />
            Reading ruler
          </label>
          {settings.readingRuler && (
            <label>
              Reading ruler position · {Math.round(settings.rulerPosition)}%
              <input
                type="range"
                min="0"
                max="100"
                value={settings.rulerPosition}
                onChange={(event) =>
                  onSettingsChange({ rulerPosition: Number(event.target.value) })
                }
              />
            </label>
          )}
          <label className="study-tool-check">
            <input
              type="checkbox"
              checked={settings.sentenceHighlighting}
              onChange={(event) =>
                onSettingsChange({ sentenceHighlighting: event.target.checked })
              }
            />
            Highlight the spoken sentence
          </label>
          <label className="study-tool-check">
            <input
              type="checkbox"
              checked={settings.paragraphHighlighting}
              onChange={(event) =>
                onSettingsChange({ paragraphHighlighting: event.target.checked })
              }
            />
            Highlight a selected paragraph
          </label>
        </div>
      </details>
      <StudyReaderDisplaySettings />

      <details className="study-tool-group">
        <summary>Listen and study this text</summary>
        <div className="study-speech-controls">
          <div className="study-speech-buttons">
            <button
              type="button"
              onClick={onReadSelection}
              disabled={!speechAvailable || !selectedText}
            >
              Read selected text
            </button>
            <button
              type="button"
              className="study-secondary-button"
              onClick={onReadParagraph}
              disabled={!speechAvailable}
            >
              Read current paragraph
            </button>
            <button
              type="button"
              className="study-secondary-button"
              onClick={onReadPage}
              disabled={!speechAvailable}
            >
              Read current page
            </button>
            <button
              type="button"
              className="study-secondary-button"
              onClick={onReadDocument}
              disabled={!speechAvailable}
            >
              Read document
            </button>
          </div>
          <label>
            Voice
            <select
              value={settings.voiceURI}
              onChange={(event) =>
                onSettingsChange({ voiceURI: event.target.value })
              }
              disabled={!speechAvailable}
            >
              <option value="">Device default</option>
              {voices.map((voice) => (
                <option key={`${voice.voiceURI}-${voice.lang}`} value={voice.voiceURI}>
                  {voice.name} ({voice.lang})
                </option>
              ))}
            </select>
          </label>
          <label>
            Speech rate · {settings.speechRate.toFixed(2)}×
            <input
              type="range"
              min="0.75"
              max="1.25"
              step="0.05"
              value={settings.speechRate}
              disabled={!speechAvailable}
              onChange={(event) =>
                onSettingsChange({ speechRate: Number(event.target.value) })
              }
            />
          </label>
          <div className="study-speech-buttons">
            <button
              type="button"
              className="study-secondary-button"
              onClick={onPause}
              disabled={!speechAvailable || speechState !== "speaking"}
            >
              Pause
            </button>
            <button
              type="button"
              className="study-secondary-button"
              onClick={onResume}
              disabled={!speechAvailable || speechState !== "paused"}
            >
              Resume
            </button>
            <button
              type="button"
              className="study-secondary-button"
              onClick={onStop}
              disabled={!speechAvailable || speechState === "idle"}
            >
              Stop
            </button>
            <button
              type="button"
              onClick={onSimplify}
              disabled={simplifying}
              aria-label="Simplify the selected passage or current page using local Qwen"
            >
              {simplifying ? "Simplifying…" : "Simplify Text"}
            </button>
          </div>
          <p className="study-privacy-note">
            Text is sent to your configured local Ollama model only when you
            choose “Simplify Text.” It is not added to chatbot history.
          </p>
          {selectionMessage && <p role="status">{selectionMessage}</p>}
          <p className="study-speech-status" role="status" aria-live="polite">
            {speechStatus || (!speechAvailable
              ? "Speech is unavailable in this browser; the text remains available."
              : voices.length === 0
                ? "No named voices are available; the browser default voice can still be used."
                : "")}
          </p>
        </div>
      </details>

      <div className="study-annotation-actions" role="group" aria-label="Annotate selection">
        <span>{selectedText ? `${selectedText.length} characters selected` : "Select text to annotate"}</span>
        <button
          type="button"
          className="study-secondary-button"
          disabled={!selectedText}
          onClick={() => onCreateAnnotation("highlight", settings.highlightColor)}
        >
          Highlight selection
        </button>
        <button
          type="button"
          className="study-secondary-button"
          disabled={!selectedText}
          onClick={() => onCreateAnnotation("underline", settings.highlightColor)}
        >
          Underline selection
        </button>
        <button
          type="button"
          className="study-secondary-button"
          disabled={!selectedText}
          onClick={onRequestNote}
        >
          Add personal note
        </button>
      </div>
    </section>
  );
}

