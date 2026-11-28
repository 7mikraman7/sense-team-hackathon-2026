"""Обрані сесії для анонімного user_id (генерується на фронті, лежить у localStorage)."""
from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from .. import models
from ..ics import build_ics
from ..database import get_db
from ..errors import not_found
from ..schemas import FavoriteIn
from ..serializers import ZoneCache, ok, ok_list, session_out

router = APIRouter(prefix="/api/favorites")

UserId = Query(min_length=1, max_length=100)


def _favorite_sessions(db: DbSession, user_id: str) -> list[models.Session]:
    q = (
        select(models.Session)
        .join(models.Favorite, models.Favorite.session_id == models.Session.id)
        .where(models.Favorite.user_id == user_id)
        .order_by(models.Session.start_time, models.Session.room_id, models.Session.id)
    )
    return list(db.scalars(q))


@router.get("")
def list_favorites(user_id: str = UserId, db: DbSession = Depends(get_db)):
    zones = ZoneCache(db)
    return ok_list([session_out(s, zones) for s in _favorite_sessions(db, user_id)])


@router.post("", status_code=201)
def add_favorite(body: FavoriteIn, response: Response, db: DbSession = Depends(get_db)):
    """Повертає збережену сесію. Перше додавання — 201, повторне — 200 (дубля не створює)."""
    session = db.get(models.Session, body.session_id)
    if not session:
        raise not_found("Session")
    exists = db.scalar(
        select(models.Favorite).where(
            models.Favorite.user_id == body.user_id,
            models.Favorite.session_id == body.session_id,
        )
    )
    if exists:
        response.status_code = 200
    else:
        db.add(models.Favorite(user_id=body.user_id, session_id=body.session_id))
        db.commit()
    return ok(session_out(session, ZoneCache(db)))


@router.get("/export.ics")
def export_favorites_ics(user_id: str = UserId, db: DbSession = Depends(get_db)):
    """Обрані сесії як календарний файл .ics (Google/Apple Calendar, Outlook).
    Немає обраних — валідний порожній календар, не помилка."""
    sessions = _favorite_sessions(db, user_id)
    room_ids = {s.room_id for s in sessions}
    speaker_ids = {s.speaker_id for s in sessions if s.speaker_id}
    rooms = {r.id: r for r in db.scalars(select(models.Room).where(models.Room.id.in_(room_ids)))}
    speakers = {
        sp.id: sp
        for sp in db.scalars(select(models.Speaker).where(models.Speaker.id.in_(speaker_ids)))
    }
    return Response(
        content=build_ics(sessions, rooms, speakers),
        media_type="text/calendar; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="my-agenda.ics"'},
    )


# /conflicts оголошено до /{session_id}, щоб шляхи не перетиналися
@router.get("/conflicts")
def favorite_conflicts(user_id: str = UserId, db: DbSession = Depends(get_db)):
    """Пари обраних сесій, що перетинаються в часі.
    Сесії, де одна закінчується рівно тоді, коли починається інша, — НЕ конфлікт.
    session_a.id < session_b.id, пари впорядковані за (id_a, id_b), кожна пара один раз."""
    zones = ZoneCache(db)
    sessions = sorted(_favorite_sessions(db, user_id), key=lambda x: x.id)
    pairs = []
    for i, a in enumerate(sessions):
        for b in sessions[i + 1 :]:
            if a.start_time < b.end_time and b.start_time < a.end_time:
                pairs.append(
                    {"session_a": session_out(a, zones), "session_b": session_out(b, zones)}
                )
    return ok_list(pairs)


@router.delete("/{session_id}", status_code=204)
def remove_favorite(session_id: int, user_id: str = UserId, db: DbSession = Depends(get_db)):
    """Ідемпотентно: якщо такої обраної сесії вже немає, теж 204."""
    fav = db.scalar(
        select(models.Favorite).where(
            models.Favorite.user_id == user_id, models.Favorite.session_id == session_id
        )
    )
    if fav:
        db.delete(fav)
        db.commit()
    return Response(status_code=204)
