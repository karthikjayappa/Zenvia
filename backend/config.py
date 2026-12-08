import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = Path(os.environ.get("ZENVIA_DATABASE_PATH", BASE_DIR / "zenvia.db"))
DEFAULT_OLLAMA_MODEL = "qwen3.5:2b"
ALLOWED_MOODS = {"Great", "Good", "Okay", "Low", "Stressed"}
FRONTEND_ORIGINS = tuple(
    origin.strip()
    for origin in os.environ.get(
        "FRONTEND_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
)
STUDY_READER_STORAGE_DIR = Path(
    os.environ.get(
        "STUDY_READER_STORAGE_DIR",
        BASE_DIR / "private_uploads" / "study_reader",
    )
)
