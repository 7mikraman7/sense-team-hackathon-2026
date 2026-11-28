"""Публічні read-only ендпоінти: події, сесії, зали, спікери."""
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from .. import models
from ..database import get_db
from ..errors import not_found, validation_error
from ..serializers import (
    ZoneCache,
    announcement_out,
    event_out,
    local_date,
    ok,
    ok_list,
    parse_dt,
    room_out,
    session_out,
    speaker_out,
)

router = APIRouter(prefix="/api")


# ---------- events ----------
@router.get("/events")
def list_events(db: DbSession = Depends(get_db)):
    rows = db.scalars(select(models.Event).order_by(models.Event.start_date, models.Event.id))
    return ok_list([event_out(e) for e in rows])


@router.get("/events/{event_id}")
def get_event(event_id: int, db: DbSession = Depends(get_db)):
    e = db.get(models.Event, event_id)
    if not e:
        raise not_found("Event")
    return ok(event_out(e))


# ---------- sessions ----------
def _ordered(q):
    return q.order_by(models.Session.start_time, models.Session.room_id, models.Session.id)


@router.get("/sessions")
def list_sessions(
    event_id: int | None = None,
    room_id: int | None = None,
    date_: str | None = Query(default=None, alias="date"),
    db: DbSession = Depends(get_db),
):
    day: date | None = None
    if date_:
        try:
            day = date.fromisoformat(date_)
        except ValueError:
            raise validation_error("date: expected format YYYY-MM-DD")

    q = select(models.Session)
    if event_id is not None:
        q = q.where(models.Session.event_id == event_id)
    if room_id is not None:
        q = q.where(models.Session.room_id == room_id)

    zones = ZoneCache(db)
    sessions = list(db.scalars(_ordered(q)))
    if day:
        # "день" рахується за місцевим часом події, а не UTC
        sessions = [
            s for s in sessions if local_date(s.start_time, zones.for_event(s.event_id)) == day
        ]
    return ok_list([session_out(s, zones) for s in sessions])


# ВАЖЛИВО: /sessions/now має бути оголошений ДО /sessions/{session_id},
# інакше FastAPI спробує розібрати "now" як числовий id.
@router.get("/sessions/now")
def sessions_now(
    event_id: int | None = None,
    at: str | None = Query(
        default=None,
        description="ISO 8601; підміна 'зараз' для демо/тестів. Без offset = час події.",
    ),
    db: DbSession = Depends(get_db),
):
    zones = ZoneCache(db)
    if at:
        zone = zones.for_event(event_id) if event_id is not None else None
        if zone is None:
            first = db.scalars(select(models.Event).order_by(models.Event.id)).first()
            zone = zones.for_event(first.id) if first else timezone.utc
        moment = parse_dt(at, zone, "at")
    else:
        moment = datetime.now(timezone.utc)

    q = select(models.Session).where(
        models.Session.start_time <= moment, moment < models.Session.end_time
    )
    if event_id is not None:
        q = q.where(models.Session.event_id == event_id)
    return ok_list([session_out(s, zones) for s in db.scalars(_ordered(q))])


@router.get("/sessions/{session_id}")
def get_session(session_id: int, db: DbSession = Depends(get_db)):
    s = db.get(models.Session, session_id)
    if not s:
        raise not_found("Session")
    return ok(session_out(s, ZoneCache(db)))


# ---------- rooms ----------
@router.get("/rooms")
def list_rooms(event_id: int | None = None, db: DbSession = Depends(get_db)):
    q = select(models.Room).order_by(models.Room.id)
    if event_id is not None:
        q = q.where(models.Room.event_id == event_id)
    return ok_list([room_out(r) for r in db.scalars(q)])


@router.get("/rooms/{room_id}")
def get_room(room_id: int, db: DbSession = Depends(get_db)):
    r = db.get(models.Room, room_id)
    if not r:
        raise not_found("Room")
    return ok(room_out(r))


# ---------- speakers ----------
@router.get("/speakers")
def list_speakers(db: DbSession = Depends(get_db)):
    rows = db.scalars(select(models.Speaker).order_by(models.Speaker.id))
    return ok_list([speaker_out(s) for s in rows])


@router.get("/speakers/{speaker_id}")
def get_speaker(speaker_id: int, db: DbSession = Depends(get_db)):
    s = db.get(models.Speaker, speaker_id)
    if not s:
        raise not_found("Speaker")
    return ok(speaker_out(s))


# ---------- announcements ----------
@router.get("/announcements")
def list_announcements(event_id: int | None = None, db: DbSession = Depends(get_db)):
    """Нові спочатку (created_at, потім id у спадному порядку)."""
    q = select(models.Announcement).order_by(
        models.Announcement.created_at.desc(), models.Announcement.id.desc()
    )
    if event_id is not None:
        q = q.where(models.Announcement.event_id == event_id)
    zones = ZoneCache(db)
    return ok_list([announcement_out(a, zones) for a in db.scalars(q)])
