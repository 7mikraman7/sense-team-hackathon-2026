"""Імпорт початкових даних з JSON.

Формат файлу:
{
  "event":    {"id": 1, "name": ..., "start_date": ..., "end_date": ..., "timezone": ..., "location": ...},
  "rooms":    [{"id": 1, "name": ..., "location": ...}],           # event_id підставляється автоматично
  "speakers": [{"id": 1, "name": ..., "bio": ..., "photo_url": ...}],
  "sessions": [{"id": 1, "title": ..., "description": ..., "start_time": ISO8601, "end_time": ISO8601,
                "room_id": 1, "speaker_id": 1|null, "presentation_url": ..., "photos_url": ...}]
}
Запуск вручну (очистити БД і завантажити):  python -m app.seed --reset [шлях/до/файлу.json]
"""
import json
import logging
import sys
from datetime import date
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from . import config, models
from .database import Base, SessionLocal, engine
from .serializers import get_zone, parse_dt

logger = logging.getLogger("app.seed")


def load_file(db: DbSession, path: Path) -> None:
    data = json.loads(path.read_text(encoding="utf-8"))
    ev = data["event"]
    zone = get_zone(ev.get("timezone", "Europe/Prague"))

    event = models.Event(
        id=ev.get("id", 1),
        name=ev["name"],
        start_date=date.fromisoformat(ev["start_date"]),
        end_date=date.fromisoformat(ev.get("end_date", ev["start_date"])),
        timezone=ev.get("timezone", "Europe/Prague"),
        location=ev.get("location"),
    )
    db.add(event)
    db.flush()

    for r in data.get("rooms", []):
        db.add(
            models.Room(
                id=r["id"], name=r["name"], location=r.get("location"), event_id=event.id
            )
        )
    for s in data.get("speakers", []):
        db.add(
            models.Speaker(
                id=s["id"], name=s["name"], bio=s.get("bio"), photo_url=s.get("photo_url")
            )
        )
    db.flush()
    for s in data.get("sessions", []):
        db.add(
            models.Session(
                id=s["id"],
                title=s["title"],
                description=s.get("description"),
                start_time=parse_dt(s["start_time"], zone, "start_time"),
                end_time=parse_dt(s["end_time"], zone, "end_time"),
                room_id=s["room_id"],
                speaker_id=s.get("speaker_id"),
                event_id=event.id,
                presentation_url=s.get("presentation_url"),
                photos_url=s.get("photos_url"),
            )
        )
    db.commit()


def seed_if_empty() -> None:
    """Викликається при старті: завантажує дані лише якщо БД порожня."""
    with SessionLocal() as db:
        if db.scalar(select(models.Event.id).limit(1)) is not None:
            return
        if not config.SEED_FILE.exists():
            logger.warning("Seed file not found: %s", config.SEED_FILE)
            return
        load_file(db, config.SEED_FILE)
        logger.info("Seeded database from %s", config.SEED_FILE)


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    path = Path(args[0]) if args else config.SEED_FILE
    if "--reset" in sys.argv:
        Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as session:
        load_file(session, path)
    print(f"Loaded {path}")
