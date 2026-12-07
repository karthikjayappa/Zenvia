from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = BASE_DIR / "zenvia.db"
ALLOWED_MOODS = {"Great", "Good", "Okay", "Low", "Stressed"}
