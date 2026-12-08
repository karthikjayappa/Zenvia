import { useRef, useState } from "react";
import { formatFileSize } from "../../utils/studyReader.js";
import StudyReaderDisplaySettings from "./StudyReaderDisplaySettings.jsx";

export default function StudyReaderLibrary({
  documents,
  configuration,
  loading,
  uploading,
  error,
  onUpload,
  onOpen,
  onDelete,
}) {
  const fileInputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  function chooseFile(file) {
    if (file) onUpload(file);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);
    chooseFile(event.dataTransfer.files?.[0]);
  }

  return (
    <div className="study-reader-library">
      <section className="card study-reader-welcome" aria-labelledby="study-reader-welcome">
        <div>
          <p className="eyebrow">YOUR STUDY SPACE</p>
          <h2 id="study-reader-welcome">Read at a pace that works for you</h2>
          <p>
            Keep your study PDFs together, make personal notes, and choose a
            reading view that feels comfortable. Your files stay in Zenvia and
            are never sent to the chatbot automatically.
          </p>
        </div>
      </section>

      <StudyReaderDisplaySettings />

      <section
        className={`study-reader-dropzone${dragging ? " is-dragging" : ""}`}
        aria-label="Upload a study PDF"
        onDragEnter={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
        }}
        onDrop={handleDrop}
      >
        <span className="study-reader-upload-icon" aria-hidden="true">PDF</span>
        <div>
          <h2>Bring your study material</h2>
          <p>
            Drag a PDF here, or choose one from your device. The reader accepts
            standard, unencrypted PDFs up to{" "}
            {configuration?.max_upload_mb ?? 20} MB.
          </p>
        </div>
        <input
          ref={fileInputRef}
          className="study-reader-file-input"
          type="file"
          accept=".pdf,application/pdf"
          aria-label="Choose a PDF file"
          disabled={uploading}
          onChange={(event) => chooseFile(event.target.files?.[0])}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
        >
          {uploading ? "Checking PDF…" : "Choose PDF"}
        </button>
        <p className="study-reader-format-note">
          Files are stored privately for your account. Scanned pages can be
          viewed, but need OCR before their text can be selected or read in the
          accessible text view.
        </p>
      </section>

      {error && <p className="error-message" role="alert">{error}</p>}

      <section className="section" aria-labelledby="study-library-heading">
        <div className="study-library-heading">
          <div>
            <p className="eyebrow">YOUR DOCUMENTS</p>
            <h2 id="study-library-heading">Recently read and uploaded</h2>
          </div>
          <span>{documents.length} {documents.length === 1 ? "PDF" : "PDFs"}</span>
        </div>
        {loading ? (
          <p className="card" role="status">Loading your study documents…</p>
        ) : documents.length === 0 ? (
          <p className="card study-reader-empty">
            Your library is empty. Choose a PDF above to begin.
          </p>
        ) : (
          <ul className="study-document-list">
            {documents.map((document) => (
              <li className="card study-document-card" key={document.id}>
                <div className="study-document-main">
                  <span className="study-document-icon" aria-hidden="true">PDF</span>
                  <div className="study-document-copy">
                    <h3>{document.filename}</h3>
                    <p>
                      {document.total_pages}{" "}
                      {document.total_pages === 1 ? "page" : "pages"} ·{" "}
                      {formatFileSize(document.file_size)}
                    </p>
                    <div className="study-progress-row">
                      <progress
                        max="100"
                        value={document.progress_percent}
                        aria-label={`${document.filename} reading progress`}
                      />
                      <span>{document.progress_percent}% read</span>
                    </div>
                  </div>
                </div>
                <div className="study-document-actions">
                  <button type="button" onClick={() => onOpen(document)}>
                    Open PDF
                  </button>
                  <button
                    type="button"
                    className="study-secondary-button"
                    onClick={() => onDelete(document)}
                    aria-label={`Delete ${document.filename}`}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
