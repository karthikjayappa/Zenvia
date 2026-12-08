import { useState } from "react";

export default function StudyReaderNotes({
  annotations,
  bookmarks,
  selectedText,
  noteRequested,
  saving,
  onSaveNote,
  onCancelNote,
  onRemoveAnnotation,
  onGoToPage,
  onRemoveBookmark,
}) {
  const [note, setNote] = useState("");

  async function submitNote(event) {
    event.preventDefault();
    const saved = await onSaveNote(note);
    if (saved) setNote("");
  }

  return (
    <aside className="study-reader-notes" aria-label="Personal notes and bookmarks">
      {noteRequested && (
        <form className="card study-note-form" onSubmit={submitNote}>
          <h2>Add a note to this selection</h2>
          <blockquote>{selectedText}</blockquote>
          <label htmlFor="study-reader-note">Personal note</label>
          <textarea
            id="study-reader-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={1000}
            rows={4}
            required
            aria-describedby="study-note-privacy"
          />
          <p id="study-note-privacy">
            Notes are private to your account and stay with this PDF.
          </p>
          <div className="study-document-actions">
            <button type="submit" disabled={saving || !note.trim()}>
              {saving ? "Saving note…" : "Save note"}
            </button>
            <button
              type="button"
              className="study-secondary-button"
              onClick={onCancelNote}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <section className="card" aria-labelledby="study-bookmarks-heading">
        <h2 id="study-bookmarks-heading">Bookmarks</h2>
        {bookmarks.length ? (
          <ul className="study-saved-list">
            {bookmarks.map((bookmark) => (
              <li key={bookmark.id}>
                <button
                  type="button"
                  className="study-list-link"
                  onClick={() => onGoToPage(bookmark.page_number)}
                >
                  Page {bookmark.page_number}
                </button>
                <button
                  type="button"
                  className="study-remove-link"
                  onClick={() => onRemoveBookmark(bookmark)}
                  aria-label={`Remove bookmark for page ${bookmark.page_number}`}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p>No bookmarks yet. Save a page to find it quickly later.</p>
        )}
      </section>

      <section className="card" aria-labelledby="study-annotations-heading">
        <h2 id="study-annotations-heading">Highlights and notes</h2>
        {annotations.length ? (
          <ul className="study-annotation-list">
            {annotations.map((annotation) => (
              <li key={annotation.id}>
                <button
                  type="button"
                  className="study-list-link"
                  onClick={() => onGoToPage(annotation.page_number)}
                >
                  <span className="study-annotation-type">
                    {typeLabel(annotation.annotation_type)} · Page {annotation.page_number}
                  </span>
                  <q>{annotation.selected_text}</q>
                  {annotation.note && <span>{annotation.note}</span>}
                </button>
                <button
                  type="button"
                  className="study-remove-link"
                  onClick={() => onRemoveAnnotation(annotation)}
                  aria-label={`Remove ${typeLabel(annotation.annotation_type)} on page ${annotation.page_number}`}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p>No saved annotations yet. Select text in the PDF to mark it or add a note.</p>
        )}
      </section>
    </aside>
  );
}

function typeLabel(type) {
  return type === "highlight" ? "Highlight" : type === "underline" ? "Underline" : "Note";
}
