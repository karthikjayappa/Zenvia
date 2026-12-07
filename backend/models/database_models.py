def serialize_task(row):
    return {"id": row["id"], "title": row["title"], "created_at": row["created_at"]}


def serialize_mood(row):
    return {
        "id": row["id"],
        "mood": row["mood"],
        "note": row["note"],
        "created_at": row["created_at"],
    }
