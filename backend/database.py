from contextlib import contextmanager
import sqlite3

from config import DATABASE_PATH


@contextmanager
def get_connection():
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    try:
        with connection:
            yield connection
    finally:
        connection.close()


def init_db():
    with get_connection() as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
                email TEXT NOT NULL COLLATE NOCASE UNIQUE,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%f', 'now'))
            );
            CREATE TABLE IF NOT EXISTS tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200),
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%f', 'now'))
            );
            CREATE TABLE IF NOT EXISTS moods (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                mood TEXT NOT NULL CHECK(mood IN ('Great', 'Good', 'Okay', 'Low', 'Stressed')),
                note TEXT NOT NULL DEFAULT '' CHECK(length(note) <= 1000),
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%f', 'now'))
            );
            """
        )
        migrations = {
            "tasks": {
                "user_id": "INTEGER REFERENCES users(id) ON DELETE CASCADE",
                "description": "TEXT NOT NULL DEFAULT '' CHECK(length(description) <= 2000)",
                "due_date": "TEXT",
                "priority": (
                    "TEXT CHECK(priority IS NULL OR priority IN ('low', 'medium', 'high'))"
                ),
                "completed": (
                    "INTEGER CHECK(completed IS NULL OR completed IN (0, 1))"
                ),
                "completed_at": "TEXT",
                "updated_at": "TEXT",
            },
            "moods": {
                "user_id": "INTEGER REFERENCES users(id) ON DELETE CASCADE",
            },
        }
        for table, columns_to_add in migrations.items():
            columns = {
                row["name"]
                for row in connection.execute(f"PRAGMA table_info({table})")
            }
            for name, definition in columns_to_add.items():
                if name not in columns:
                    connection.execute(
                        f"ALTER TABLE {table} ADD COLUMN {name} {definition}"
                    )

        connection.execute(
            "UPDATE tasks SET updated_at = created_at WHERE updated_at IS NULL"
        )
        connection.execute(
            "CREATE INDEX IF NOT EXISTS idx_tasks_user_due_date "
            "ON tasks(user_id, due_date)"
        )
        connection.execute(
            "CREATE INDEX IF NOT EXISTS idx_tasks_user_completed_at "
            "ON tasks(user_id, completed_at)"
        )
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS focus_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                duration_minutes INTEGER NOT NULL
                    CHECK(duration_minutes IN (5, 15, 25)),
                session_type TEXT NOT NULL
                    CHECK(session_type IN ('focus', 'short_break', 'long_break')),
                status TEXT NOT NULL
                    CHECK(status IN ('running', 'paused', 'completed', 'cancelled')),
                started_at TEXT NOT NULL,
                ends_at TEXT,
                remaining_seconds INTEGER NOT NULL CHECK(remaining_seconds >= 0),
                completed_at TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                CHECK(
                    (session_type = 'focus' AND duration_minutes = 25) OR
                    (session_type = 'short_break' AND duration_minutes = 5) OR
                    (session_type = 'long_break' AND duration_minutes = 15)
                )
            )
            """
        )
        connection.execute(
            "CREATE INDEX IF NOT EXISTS idx_focus_sessions_user_completed "
            "ON focus_sessions(user_id, status, session_type, completed_at)"
        )
        connection.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_focus_sessions_one_active "
            "ON focus_sessions(user_id) WHERE status IN ('running', 'paused')"
        )
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS chatbot_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                conversation_id TEXT NOT NULL CHECK(length(conversation_id) = 36),
                role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
                content TEXT NOT NULL CHECK(length(content) BETWEEN 1 AND 4000),
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%f', 'now')),
                expires_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_chatbot_messages_owner_conversation
                ON chatbot_messages(user_id, conversation_id, id);
            CREATE INDEX IF NOT EXISTS idx_chatbot_messages_expiry
                ON chatbot_messages(expires_at);
            """
        )
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS accessibility_preferences (
                user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                font_size TEXT NOT NULL DEFAULT 'normal'
                    CHECK(font_size IN ('small', 'normal', 'large', 'extra-large')),
                high_contrast INTEGER NOT NULL DEFAULT 0
                    CHECK(high_contrast IN (0, 1)),
                distraction_free INTEGER NOT NULL DEFAULT 0
                    CHECK(distraction_free IN (0, 1)),
                simplified_reading INTEGER NOT NULL DEFAULT 0
                    CHECK(simplified_reading IN (0, 1)),
                updated_at TEXT NOT NULL DEFAULT
                    (strftime('%Y-%m-%dT%H:%M:%f', 'now'))
            )
            """
        )
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS study_documents (
                id TEXT PRIMARY KEY CHECK(length(id) = 36),
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                filename TEXT NOT NULL CHECK(length(filename) BETWEEN 1 AND 255),
                file_size INTEGER NOT NULL CHECK(file_size > 0),
                total_pages INTEGER NOT NULL CHECK(total_pages > 0),
                uploaded_at TEXT NOT NULL DEFAULT
                    (strftime('%Y-%m-%dT%H:%M:%f', 'now')),
                UNIQUE(user_id, id)
            );
            CREATE INDEX IF NOT EXISTS idx_study_documents_owner_recent
                ON study_documents(user_id, uploaded_at DESC);

            CREATE TABLE IF NOT EXISTS study_reading_progress (
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                document_id TEXT NOT NULL,
                current_page INTEGER NOT NULL CHECK(current_page > 0),
                updated_at TEXT NOT NULL DEFAULT
                    (strftime('%Y-%m-%dT%H:%M:%f', 'now')),
                PRIMARY KEY(user_id, document_id),
                FOREIGN KEY(user_id, document_id)
                    REFERENCES study_documents(user_id, id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS study_annotations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                document_id TEXT NOT NULL,
                page_number INTEGER NOT NULL CHECK(page_number > 0),
                selected_text TEXT NOT NULL
                    CHECK(length(selected_text) BETWEEN 1 AND 3000),
                annotation_type TEXT NOT NULL
                    CHECK(annotation_type IN ('highlight', 'underline', 'note')),
                annotation_color TEXT NOT NULL DEFAULT 'yellow'
                    CHECK(annotation_color IN ('yellow', 'blue', 'pink', 'green')),
                anchor_data TEXT NOT NULL CHECK(length(anchor_data) <= 8192),
                note TEXT NOT NULL DEFAULT '' CHECK(length(note) <= 1000),
                created_at TEXT NOT NULL DEFAULT
                    (strftime('%Y-%m-%dT%H:%M:%f', 'now')),
                updated_at TEXT NOT NULL DEFAULT
                    (strftime('%Y-%m-%dT%H:%M:%f', 'now')),
                FOREIGN KEY(user_id, document_id)
                    REFERENCES study_documents(user_id, id) ON DELETE CASCADE
            );
            CREATE INDEX IF NOT EXISTS idx_study_annotations_document_page
                ON study_annotations(user_id, document_id, page_number, id);

            CREATE TABLE IF NOT EXISTS study_bookmarks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                document_id TEXT NOT NULL,
                page_number INTEGER NOT NULL CHECK(page_number > 0),
                created_at TEXT NOT NULL DEFAULT
                    (strftime('%Y-%m-%dT%H:%M:%f', 'now')),
                UNIQUE(user_id, document_id, page_number),
                FOREIGN KEY(user_id, document_id)
                    REFERENCES study_documents(user_id, id) ON DELETE CASCADE
            );
            CREATE INDEX IF NOT EXISTS idx_study_bookmarks_document
                ON study_bookmarks(user_id, document_id, page_number);
            """
        )
        connection.execute(
            "DELETE FROM chatbot_messages WHERE expires_at <= "
            "strftime('%Y-%m-%dT%H:%M:%f', 'now')"
        )
