def serialize_task(row):
    completed = row["completed"]
    return {
        "id": row["id"],
        "title": row["title"],
        "description": row["description"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"] or row["created_at"],
        "due_date": row["due_date"],
        "priority": row["priority"],
        "completed": bool(completed) if completed is not None else None,
        "status": (
            "untracked"
            if completed is None
            else "completed" if completed else "pending"
        ),
        "completed_at": row["completed_at"],
    }


def serialize_mood(row):
    return {
        "id": row["id"],
        "mood": row["mood"],
        "note": row["note"],
        "created_at": row["created_at"],
    }
