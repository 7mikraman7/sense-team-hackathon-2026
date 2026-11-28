"""Адмін-ендпоінти (потрібен JWT): вхід і CRUD для подій, сесій, залів, спікерів.
Презентації та фото — це поля presentation_url / photos_url сесії (редагуються через PUT сесії)."""
from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session as DbSession

from .. import config, models
from ..database import get_db
from ..errors import ApiError, not_found, validation_error
from ..schemas import AnnouncementIn, EventIn, LoginIn, RoomIn, SessionIn, SpeakerIn
from ..security import (
    check_credentials,
    client_key,
    create_token,
    login_limiter,
    require_admin,
)
from ..serializers import (
    ZoneCache,
    announcement_out,
    event_out,
    get_zone,
    ok,
    room_out,
    session_out,
    speaker_out,
)

login_router = APIRouter(prefix="/api/admin")
router = APIRouter(prefix="/api/admin", dependencies=[Depends(require_admin)])


@login_router.post("/login")
def login(body: LoginIn, request: Request):
    key = client_key(request)
    wait = login_limiter.retry_after(key)
    if wait:  # заблоковано: навіть правильний пароль не перевіряємо
        raise ApiError(
            429,
            "too_many_attempts",
            f"Too many failed login attempts. Try again in {wait} seconds.",
            headers={"Retry-After": str(wait)},
        )
    if not check_credentials(body.username, body.password):
        login_limiter.record_failure(key)
        raise ApiError(401, "unauthorized", "Invalid username or password")
    login_limiter.reset(key)  # успішний вхід скидає лічильник
    return ok(
        {
            "access_token": create_token(body.username),
            "token_type": "bearer",
            "expires_in": config.JWT_EXPIRE_SECONDS,
        }
    )


def _in_use(what: str, count: int):
    if count:
        raise ApiError(409, "in_use", f"{what} is still referenced by {count} record(s)")


def _count(db: DbSession, model, column, value) -> int:
    return db.scalar(select(func.count()).select_from(model).where(column == value)) or 0


# ---------- events ----------
@router.post("/events", status_code=201)
def create_event(body: EventIn, db: DbSession = Depends(get_db)):
    get_zone(body.timezone)
    e = models.Event(**body.model_dump())
    db.add(e)
    db.commit()
    return ok(event_out(e))


@router.put("/events/{event_id}")
def update_event(event_id: int, body: EventIn, db: DbSession = Depends(get_db)):
    e = db.get(models.Event, event_id)
    if not e:
        raise not_found("Event")
    get_zone(body.timezone)
    for k, v in body.model_dump().items():
        setattr(e, k, v)
    db.commit()
    return ok(event_out(e))


@router.delete("/events/{event_id}", status_code=204)
def delete_event(event_id: int, db: DbSession = Depends(get_db)):
    e = db.get(models.Event, event_id)
    if not e:
        raise not_found("Event")
    _in_use(
        "Event",
        _count(db, models.Session, models.Session.event_id, event_id)
        + _count(db, models.Room, models.Room.event_id, event_id)
        + _count(db, models.Announcement, models.Announcement.event_id, event_id),
    )
    db.delete(e)
    db.commit()
    return Response(status_code=204)


# ---------- rooms ----------
def _check_event(db: DbSession, event_id: int) -> models.Event:
    e = db.get(models.Event, event_id)
    if not e:
        raise validation_error(f"event_id: event {event_id} does not exist")
    return e


@router.post("/rooms", status_code=201)
def create_room(body: RoomIn, db: DbSession = Depends(get_db)):
    _check_event(db, body.event_id)
    r = models.Room(**body.model_dump())
    db.add(r)
    db.commit()
    return ok(room_out(r))


@router.put("/rooms/{room_id}")
def update_room(room_id: int, body: RoomIn, db: DbSession = Depends(get_db)):
    r = db.get(models.Room, room_id)
    if not r:
        raise not_found("Room")
    _check_event(db, body.event_id)
    for k, v in body.model_dump().items():
        setattr(r, k, v)
    db.commit()
    return ok(room_out(r))


@router.delete("/rooms/{room_id}", status_code=204)
def delete_room(room_id: int, db: DbSession = Depends(get_db)):
    r = db.get(models.Room, room_id)
    if not r:
        raise not_found("Room")
    _in_use("Room", _count(db, models.Session, models.Session.room_id, room_id))
    db.delete(r)
    db.commit()
    return Response(status_code=204)


# ---------- speakers ----------
@router.post("/speakers", status_code=201)
def create_speaker(body: SpeakerIn, db: DbSession = Depends(get_db)):
    s = models.Speaker(**body.model_dump())
    db.add(s)
    db.commit()
    return ok(speaker_out(s))


@router.put("/speakers/{speaker_id}")
def update_speaker(speaker_id: int, body: SpeakerIn, db: DbSession = Depends(get_db)):
    s = db.get(models.Speaker, speaker_id)
    if not s:
        raise not_found("Speaker")
    for k, v in body.model_dump().items():
        setattr(s, k, v)
    db.commit()
    return ok(speaker_out(s))


@router.delete("/speakers/{speaker_id}", status_code=204)
def delete_speaker(speaker_id: int, db: DbSession = Depends(get_db)):
    s = db.get(models.Speaker, speaker_id)
    if not s:
        raise not_found("Speaker")
    _in_use("Speaker", _count(db, models.Session, models.Session.speaker_id, speaker_id))
    db.delete(s)
    db.commit()
    return Response(status_code=204)


# ---------- sessions ----------
def _validated_session_fields(db: DbSession, body: SessionIn, exclude_id: int | None) -> dict:
    event = _check_event(db, body.event_id)
    zone = get_zone(event.timezone)

    start = body.start_time if body.start_time.tzinfo else body.start_time.replace(tzinfo=zone)
    end = body.end_time if body.end_time.tzinfo else body.end_time.replace(tzinfo=zone)
    if end <= start:
        raise validation_error("end_time: must be later than start_time")

    room = db.get(models.Room, body.room_id)
    if not room:
        raise validation_error(f"room_id: room {body.room_id} does not exist")
    if room.event_id != body.event_id:
        raise validation_error("room_id: room belongs to a different event")
    if body.speaker_id is not None and not db.get(models.Speaker, body.speaker_id):
        raise validation_error(f"speaker_id: speaker {body.speaker_id} does not exist")

    # зал не може проводити дві сесії одночасно
    q = select(models.Session).where(
        models.Session.room_id == body.room_id,
        models.Session.start_time < end,
        start < models.Session.end_time,
    )
    if exclude_id is not None:
        q = q.where(models.Session.id != exclude_id)
    clash = db.scalars(q).first()
    if clash:
        raise ApiError(
            409,
            "room_conflict",
            f"Room is already used by session {clash.id} ('{clash.title}') at this time",
        )

    data = body.model_dump()
    data["start_time"], data["end_time"] = start, end
    return data


@router.post("/sessions", status_code=201)
def create_session(body: SessionIn, db: DbSession = Depends(get_db)):
    s = models.Session(**_validated_session_fields(db, body, None))
    db.add(s)
    db.commit()
    return ok(session_out(s, ZoneCache(db)))


@router.put("/sessions/{session_id}")
def update_session(session_id: int, body: SessionIn, db: DbSession = Depends(get_db)):
    s = db.get(models.Session, session_id)
    if not s:
        raise not_found("Session")
    for k, v in _validated_session_fields(db, body, session_id).items():
        setattr(s, k, v)
    db.commit()
    return ok(session_out(s, ZoneCache(db)))


@router.delete("/sessions/{session_id}", status_code=204)
def delete_session(session_id: int, db: DbSession = Depends(get_db)):
    s = db.get(models.Session, session_id)
    if not s:
        raise not_found("Session")
    db.execute(delete(models.Favorite).where(models.Favorite.session_id == session_id))
    db.delete(s)
    db.commit()
    return Response(status_code=204)


# ---------- announcements ----------
@router.post("/announcements", status_code=201)
def create_announcement(body: AnnouncementIn, db: DbSession = Depends(get_db)):
    _check_event(db, body.event_id)
    a = models.Announcement(**body.model_dump())  # created_at ставить сервер
    db.add(a)
    db.commit()
    return ok(announcement_out(a, ZoneCache(db)))


@router.put("/announcements/{announcement_id}")
def update_announcement(
    announcement_id: int, body: AnnouncementIn, db: DbSession = Depends(get_db)
):
    a = db.get(models.Announcement, announcement_id)
    if not a:
        raise not_found("Announcement")
    _check_event(db, body.event_id)
    for k, v in body.model_dump().items():  # created_at не змінюється
        setattr(a, k, v)
    db.commit()
    return ok(announcement_out(a, ZoneCache(db)))


@router.delete("/announcements/{announcement_id}", status_code=204)
def delete_announcement(announcement_id: int, db: DbSession = Depends(get_db)):
    a = db.get(models.Announcement, announcement_id)
    if not a:
        raise not_found("Announcement")
    db.delete(a)
    db.commit()
    return Response(status_code=204)
