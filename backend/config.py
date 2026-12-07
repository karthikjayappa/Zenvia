import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = Path(os.environ.get("ZENVIA_DATABASE_PATH", BASE_DIR / "zenvia.db"))
ALLOWED_MOODS = {"Great", "Good", "Okay", "Low", "Stressed"}
FRONTEND_ORIGINS = tuple(
    origin.strip()
    for origin in os.environ.get(
        "FRONTEND_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
)
