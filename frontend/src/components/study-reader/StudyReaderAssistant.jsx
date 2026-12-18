import StudyReaderNotes from "./StudyReaderNotes.jsx";

export default function StudyReaderAssistant({
  selectedText,
  currentPageText,
  simplifiedPassage,
  simplifying,
  maxChars,
  hidden = false,
  annotations,
  bookmarks,
  noteRequested,
  savingAnnotation,
  onSimplify,
  onReturnToOriginal,
  onSaveNote,
  onCancelNote,
  onRemoveAnnotation,
  onGoToPage,
  onRemoveBookmark,
}) {
  const sourceText = selectedText || currentPageText?.text || "";
  const sourceLabel = selectedText ? "Selected text" : "Current page";
  const exceedsLimit = sourceText.length > maxChars;

  return (
    <aside
      className="study-assistant-panel"
      id="study-reader-assistant"
      aria-label="Study assistant"
      hidden={hidden}
    >
      <header className="study-assistant-heading">
        <div>
          <p className="eyebrow">UNDERSTAND</p>
          <h2>Study assistant</h2>
        </div>
        <span className="study-assistant-mark" aria-hidden="true">AI</span>
      </header>

      <p className="study-assistant-intro">
        Simplify a passage into clearer language. Select text in the document,
        or use the current page.
      </p>

      <div className="study-assistant-source">
        <span>Using</span>
        <strong>{sourceText ? sourceLabel : "Select text or open a readable page"}</strong>
        {selectedText && <blockquote>{selectedText}</blockquote>}
      </div>

      {exceedsLimit && (
        <p className="study-assistant-limit" role="status">
          This text is over {maxChars.toLocaleString()} characters. Select a shorter passage.
        </p>
      )}

      <button
        type="button"
        className="study-assistant-action"
        onClick={onSimplify}
        disabled={!sourceText.trim() || exceedsLimit || simplifying}
        aria-busy={simplifying}
      >
        {simplifying
          ? "Simplifying…"
          : `Simplify ${selectedText ? "selection" : "current page"}`}
      </button>
      <p className="study-assistant-privacy">
        The selected passage or current page is sent only when you choose to
        simplify it. It uses local Ollama and is not added to chatbot history.
      </p>

      {simplifying && (
        <p className="study-assistant-loading" role="status">
          Preparing a clearer version of your text…
        </p>
      )}

      {simplifiedPassage && (
        <section className="study-assistant-result" aria-live="polite">
          <div className="study-assistant-result-heading">
            <div>
              <p className="eyebrow">AI-SIMPLIFIED</p>
              <h3>{simplifiedPassage.label}</h3>
            </div>
            <button
              type="button"
              className="study-secondary-button"
              onClick={onReturnToOriginal}
            >
              Close
            </button>
          </div>
          <article>
            <h4>Simplified passage</h4>
            <p>{simplifiedPassage.simplified}</p>
          </article>
          <details>
            <summary>View original text</summary>
            <p className="study-assistant-original">{simplifiedPassage.original}</p>
          </details>
        </section>
      )}

      <details className="study-reader-organize" open={noteRequested}>
        <summary>Organize · notes and bookmarks</summary>
        <StudyReaderNotes
          annotations={annotations}
          bookmarks={bookmarks}
          selectedText={selectedText}
          noteRequested={noteRequested}
          saving={savingAnnotation}
          onSaveNote={onSaveNote}
          onCancelNote={onCancelNote}
          onRemoveAnnotation={onRemoveAnnotation}
          onGoToPage={onGoToPage}
          onRemoveBookmark={onRemoveBookmark}
        />
      </details>
    </aside>
  );
}
