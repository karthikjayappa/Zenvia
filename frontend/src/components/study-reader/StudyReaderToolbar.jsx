import StudyReaderDisplaySettings from "./StudyReaderDisplaySettings.jsx";

export default function StudyReaderToolbar({
  readingMode,
  onReadingModeChange,
  settings,
  onSettingsChange,
  selectedText,
  speechAvailable,
  speechControlsAvailable,
  speechState,
  speechStatus,
  speechPosition,
  speechCanMovePrevious,
  speechCanMoveNext,
  speechMode,
  speechPreparing,
  canStartSpeech,
  voices,
  onSpeechModeChange,
  onPlay,
  onReadSelection,
  onPause,
  onResume,
  onStop,
  onPreviousParagraph,
  onNextParagraph,
  onCreateAnnotation,
  onRequestNote,
  onToggleBookmark,
  isBookmarked,
  selectionMessage,
}) {
  return (
    <section className="study-reader-tools" aria-label="Reading controls">
      <details className="study-tool-group">
        <summary>Read and display</summary>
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
        <details className="study-tool-group">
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
              max="1"
              step="0.25"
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
      </details>

      <details className="study-tool-group">
        <summary>Listen to text</summary>
        <div className="study-speech-controls">
          <label className="study-speech-mode">
            Reading mode
            <select
              value={speechMode}
              onChange={onSpeechModeChange}
              disabled={!speechAvailable || speechPreparing}
            >
              <option value="selected-paragraph">Selected paragraph</option>
              <option value="current-page">Current page</option>
              <option value="full-document">Full document</option>
            </select>
          </label>
          <p className="study-speech-hint">
            Focus a paragraph in Accessible text to choose the starting point.
            Playback follows along in that view.
          </p>
          <div className="study-speech-buttons">
            <button
              type="button"
              onClick={
                speechState === "speaking"
                  ? onPause
                  : speechState === "paused"
                    ? onResume
                    : onPlay
              }
              disabled={
                speechPreparing ||
                !speechAvailable ||
                ((speechState === "speaking" || speechState === "paused") &&
                  !speechControlsAvailable) ||
                (speechState !== "speaking" &&
                  speechState !== "paused" &&
                  !canStartSpeech)
              }
              title={
                speechState === "speaking"
                  ? "Pause reading"
                  : speechState === "paused"
                    ? "Resume reading"
                    : "Start reading"
              }
            >
              {speechPreparing
                ? "Preparing…"
                : speechState === "speaking"
                  ? "Pause"
                  : speechState === "paused"
                    ? "Resume"
                    : "Play"}
            </button>
            <button
              type="button"
              className="study-secondary-button"
              onClick={onPreviousParagraph}
              disabled={!speechAvailable || speechPreparing || !speechCanMovePrevious}
              aria-label="Previous paragraph"
              title="Read previous paragraph"
            >
              Previous paragraph
            </button>
            <button
              type="button"
              className="study-secondary-button"
              onClick={onNextParagraph}
              disabled={!speechAvailable || speechPreparing || !speechCanMoveNext}
              aria-label="Next paragraph"
              title="Read next paragraph"
            >
              Next paragraph
            </button>
            <button
              type="button"
              className="study-secondary-button"
              onClick={onStop}
              disabled={!speechAvailable || (!speechPosition && !speechPreparing)}
              title="Stop and clear the current reading position"
            >
              Stop
            </button>
            {selectedText && (
              <button
                type="button"
                className="study-secondary-button"
                onClick={onReadSelection}
                disabled={!speechAvailable || speechPreparing}
                title="Read only the selected text"
              >
                Read selected text
              </button>
            )}
          </div>
          {speechPosition && (
            <p className="study-speech-position">
              Paragraph {speechPosition.paragraph_number} of{" "}
              {speechPosition.paragraph_count} · Page {speechPosition.page_number}
            </p>
          )}
          <label>
            Voice
            <select
              value={settings.voiceURI}
              onChange={(event) =>
                onSettingsChange({ voiceURI: event.target.value })
              }
              disabled={
                !speechAvailable ||
                speechState === "speaking" ||
                speechState === "paused"
              }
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
              disabled={
                !speechAvailable ||
                speechState === "speaking" ||
                speechState === "paused"
              }
              onChange={(event) =>
                onSettingsChange({ speechRate: Number(event.target.value) })
              }
            />
          </label>
          {selectionMessage && <p role="status">{selectionMessage}</p>}
          <p
            className="study-speech-status"
            role="status"
            aria-live="polite"
            aria-atomic="true"
          >
            {speechPreparing
              ? "Preparing document text for speech…"
              : speechStatus || (!speechAvailable
                ? "Speech is unavailable in this browser; the text remains available."
                : !speechControlsAvailable
                  ? "This browser can read text, but pause and resume controls are unavailable."
                  : voices.length === 0
                    ? "No named voices are available; the browser default voice can still be used."
                    : speechState === "idle"
                      ? "Ready to read."
                      : "")}
          </p>
        </div>
      </details>

      <details className="study-tool-group">
        <summary>Organize a selection</summary>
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
      </details>
    </section>
  );
}

