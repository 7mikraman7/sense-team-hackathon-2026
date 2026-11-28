"""Перетворення моделей у JSON. Час віддається в часовому поясі події (ISO 8601 з offset)."""
from datetime import date, datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy.orm import Session as DbSession

from . import models
from .errors import validation_error


def get_zone(name: str) -> ZoneInfo:
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        raise validation_error(f"Unknown timezone: {name}")


class ZoneCache:
    """Кеш часових поясів подій в межах одного запиту."""

    def __init__(self, db: DbSession):
        self.db = db
        self._zones: dict[int, ZoneInfo] = {}

    def for_event(self, event_id: int) -> ZoneInfo:
        if event_id not in self._zones:
            ev = self.db.get(models.Event, event_id)
            self._zones[event_id] = get_zone(ev.timezone) if ev else ZoneInfo("UTC")
        return self._zones[event_id]


def iso(dt: datetime, zone: ZoneInfo) -> str:
    return dt.astimezone(zone).isoformat(timespec="seconds")


def event_out(e: models.Event) -> dict:
    return {
        "id": e.id,
        "name": e.name,
        "start_date": e.start_date.isoformat(),
        "end_date": e.end_date.isoformat(),
        "timezone": e.timezone,
        "location": e.location,
    }


def room_out(r: models.Room) -> dict:
    return {"id": r.id, "name": r.name, "location": r.location, "event_id": r.event_id}


def speaker_out(s: models.Speaker) -> dict:
    return {"id": s.id, "name": s.name, "bio": s.bio, "photo_url": s.photo_url}


def session_out(s: models.Session, zones: ZoneCache) -> dict:
    zone = zones.for_event(s.event_id)
    return {
        "id": s.id,
        "title": s.title,
        "description": s.description,
        "start_time": iso(s.start_time, zone),
        "end_time": iso(s.end_time, zone),
        "room_id": s.room_id,
        "speaker_id": s.speaker_id,
        "event_id": s.event_id,
        "presentation_url": s.presentation_url,
        "photos_url": s.photos_url,
    }


def announcement_out(a: models.Announcement, zones: ZoneCache) -> dict:
    return {
        "id": a.id,
        "event_id": a.event_id,
        "title": a.title,
        "message": a.message,
        "priority": a.priority,
        "created_at": iso(a.created_at, zones.for_event(a.event_id)),
    }


def local_date(dt: datetime, zone: ZoneInfo) -> date:
    return dt.astimezone(zone).date()


def parse_dt(value: str, zone: ZoneInfo, field: str = "datetime") -> datetime:
    """ISO 8601 -> aware datetime. Без offset вважаємо локальним часом події."""
    try:
        dt = datetime.fromisoformat(value)
    except ValueError:
        raise validation_error(f"{field}: invalid ISO 8601 datetime")
    return dt if dt.tzinfo else dt.replace(tzinfo=zone)


def ok(data) -> dict:
    return {"data": data}


def ok_list(items: list) -> dict:
    return {"data": items, "count": len(items)}
