from io import BytesIO
import os
from pathlib import Path
import re
import uuid

from flask import current_app
from pypdf import PdfReader
from werkzeug.utils import secure_filename

from database import get_connection


class StudyReaderError(Exception):
    def __init__(self, message, status_code=400):
        self.message = message
        self.status_code = status_code
        super().__init__(message)


def save_uploaded_pdf(user_id, uploaded_file):
    filename = secure_filename(uploaded_file.filename or "")
    if not filename or len(filename) > 255 or Path(filename).suffix.lower() != ".pdf":
        raise StudyReaderError("Choose a PDF file with a .pdf extension.")

    max_bytes = current_app.config["STUDY_READER_MAX_UPLOAD_BYTES"]
    content = uploaded_file.stream.read(max_bytes + 1)
    if not content:
        raise StudyReaderError("The selected PDF is empty.")
    if len(content) > max_bytes:
        raise StudyReaderError(
            f"PDF files must be {current_app.config['STUDY_READER_MAX_UPLOAD_MB']} MB or smaller.",
            413,
        )
    if b"%PDF-" not in content[:1024]:
        raise StudyReaderError("The file content is not a valid PDF.")

    try:
        reader = PdfReader(BytesIO(content), strict=True)
        if reader.is_encrypted:
            raise StudyReaderError(
                "Password-protected PDFs are not supported. Remove the password and try again."
            )
        total_pages = len(reader.pages)
    except StudyReaderError:
        raise
    except Exception as error:
        current_app.logger.info(
            "Rejected unreadable PDF (parser_error=%s)",
            type(error).__name__,
        )
        raise StudyReaderError(
            "This PDF is corrupted or uses an unsupported format."
        ) from error

    if total_pages < 1:
        raise StudyReaderError("The PDF does not contain any pages.")
    if total_pages > current_app.config["STUDY_READER_MAX_PAGES"]:
        raise StudyReaderError(
            "This PDF has more pages than the reader supports."
        )

    document_id = str(uuid.uuid4())
    storage_dir = Path(current_app.config["STUDY_READER_STORAGE_DIR"])
    storage_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
    stored_path = storage_dir / f"{document_id}.pdf"
    descriptor = os.open(stored_path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    try:
        with os.fdopen(descriptor, "wb") as saved_file:
            saved_file.write(content)
        with get_connection() as connection:
            connection.execute(
                """
                INSERT INTO study_documents (
                    id, user_id, filename, file_size, total_pages
                ) VALUES (?, ?, ?, ?, ?)
                """,
                (document_id, user_id, filename, len(content), total_pages),
            )
    except Exception:
        stored_path.unlink(missing_ok=True)
        raise

    with get_connection() as connection:
        document = connection.execute(
            "SELECT id, filename, file_size, total_pages, uploaded_at "
            "FROM study_documents WHERE id = ? AND user_id = ?",
            (document_id, user_id),
        ).fetchone()
    return serialize_document(document)


def get_owned_document(user_id, document_id):
    with get_connection() as connection:
        return connection.execute(
            "SELECT id, user_id, filename, file_size, total_pages, uploaded_at "
            "FROM study_documents WHERE id = ? AND user_id = ?",
            (document_id, user_id),
        ).fetchone()


def list_documents(user_id):
    with get_connection() as connection:
        rows = connection.execute(
            """
            SELECT d.id, d.filename, d.file_size, d.total_pages, d.uploaded_at,
                   p.current_page, p.updated_at AS last_read_at
            FROM study_documents AS d
            LEFT JOIN study_reading_progress AS p
              ON p.document_id = d.id AND p.user_id = d.user_id
            WHERE d.user_id = ?
            ORDER BY COALESCE(p.updated_at, d.uploaded_at) DESC, d.id DESC
            """,
            (user_id,),
        ).fetchall()
    return [
        {
            "id": row["id"],
            "filename": row["filename"],
            "file_size": row["file_size"],
            "total_pages": row["total_pages"],
            "uploaded_at": row["uploaded_at"],
            "current_page": row["current_page"] or 1,
            "progress_percent": round(
                (row["current_page"] or 1) / row["total_pages"] * 100
            ),
            "last_read_at": row["last_read_at"],
        }
        for row in rows
    ]


def serialize_document(row):
    return {
        "id": row["id"],
        "filename": row["filename"],
        "file_size": row["file_size"],
        "total_pages": row["total_pages"],
        "uploaded_at": row["uploaded_at"],
    }


def normalize_quote(value):
    return re.sub(r"\s+", " ", value).strip()


def serialize_annotation(row):
    import json

    return {
        "id": row["id"],
        "page_number": row["page_number"],
        "selected_text": row["selected_text"],
        "annotation_type": row["annotation_type"],
        "annotation_color": row["annotation_color"],
        "anchor_data": json.loads(row["anchor_data"]),
        "note": row["note"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }
