"""Контекст конференції для AI-асистента: актуальні дані з бази.

Дані читаються з БД на кожен запит (обсяг даних маленький, кеш не потрібен —
так відповіді завжди відповідають адмінці). Кількість запитів стала:
події, зали, сесії разом зі спікерами через JOIN і оголошення, тому N+1 немає.

Нічого не вигадується: якщо поле в БД порожнє, у контексті це прямо сказано.
"""
from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from .. import models

logger = logging.getLogger("app.ai.context")

# Межі, щоб системний промпт не розрісся на великій базі.
MAX_SESSIONS = 200
MAX_DESCRIPTION_CHARS = 600
MAX_BIO_CHARS = 300
MAX_ANNOUNCEMENTS = 20
MAX_ANNOUNCEMENT_CHARS = 300

WEEKDAYS = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")

NOT_RECORDED = "not recorded in the database"


@dataclass(frozen=True)
class ConferenceContext:
    """Готовий текст контексту + статистика для логів і тестів."""

    text: str
    event_names: tuple[str, ...]
    session_count: int
    room_count: int
    speaker_count: int
    announcement_count: int = 0

    @property
    def is_empty(self) -> bool:
        return self.session_count == 0 and self.room_count == 0


def _zone(name: str | None) -> ZoneInfo:
    """Часовий пояс події з БД. Невідомий пояс -> UTC (контекст не має падати)."""
    if not name:
        return ZoneInfo("UTC")
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        logger.warning("AI context: unknown event timezone %r, using UTC", name)
        return ZoneInfo("UTC")


def _clip(value: str | None, limit: int) -> str:
    text = " ".join((value or "").split())
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def _when(start: datetime, end: datetime, zone: ZoneInfo) -> str:
    local_start = start.astimezone(zone)
    local_end = end.astimezone(zone)
    day = f"{WEEKDAYS[local_start.weekday()]} {local_start:%Y-%m-%d}"
    return f"{day} {local_start:%H:%M}–{local_end:%H:%M} ({zone.key})"


def _now_line(now: datetime, zone: ZoneInfo) -> str:
    local = now.astimezone(zone)
    return (
        "Current local time at the event: "
        f"{WEEKDAYS[local.weekday()]} {local:%Y-%m-%d %H:%M} ({zone.key})"
    )


def _room_text(room: models.Room) -> str:
    return room.name + (f" — {room.location}" if room.location else "")


def _running_now_line(
    event_rows: list[tuple[models.Session, models.Room, models.Speaker | None]],
    now: datetime,
) -> str:
    live = [
        f'"{session.title}" in {_room_text(room)}'
        for session, room, _ in event_rows
        if session.start_time <= now < session.end_time
    ]
    return "Sessions running now: " + ("; ".join(live) if live else "none")


def _materials_line(session: models.Session) -> str:
    materials = []
    if session.presentation_url:
        materials.append(f"presentation {session.presentation_url}")
    if session.photos_url:
        materials.append(f"photos {session.photos_url}")
    if materials:
        return "   Materials: " + "; ".join(materials)
    return "   Materials: no presentation or photo links in the database"


def _speaker_line(speaker: models.Speaker | None) -> str:
    if speaker is None:
        return f"   Speaker: {NOT_RECORDED}"
    bio = _clip(speaker.bio, MAX_BIO_CHARS)
    if bio:
        return f"   Speaker: {speaker.name} — {bio}"
    return f"   Speaker: {speaker.name}"


def build_conference_context(
    db: DbSession,
    *,
    event_id: int | None = None,
    now: datetime | None = None,
) -> ConferenceContext:
    """Збирає текстовий контекст конференції з БД.

    Args:
        db: сесія SQLAlchemy (залежність get_db).
        event_id: обмежити контекст однією подією (None = усі події).
        now: момент "зараз" для позначення сесій, що тривають (для тестів).
    """
    now = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)

    events_q = select(models.Event).order_by(models.Event.start_date, models.Event.id)
    if event_id is not None:
        events_q = events_q.where(models.Event.id == event_id)
    events = list(db.scalars(events_q))

    if not events:
        logger.info("AI context: no events in database (event_id=%s)", event_id)
        return ConferenceContext(
            text=(
                "The conference database is empty: no events, rooms, speakers "
                "or sessions are recorded yet."
            ),
            event_names=(),
            session_count=0,
            room_count=0,
            speaker_count=0,
        )

    event_ids = [e.id for e in events]

    rooms = list(
        db.scalars(
            select(models.Room)
            .where(models.Room.event_id.in_(event_ids))
            .order_by(models.Room.event_id, models.Room.id)
        )
    )

    # Один JOIN: сесія + зал + подія + спікер (спікер необов'язковий).
    rows = list(
        db.execute(
            select(models.Session, models.Room, models.Speaker)
            .join(models.Room, models.Session.room_id == models.Room.id)
            .outerjoin(models.Speaker, models.Session.speaker_id == models.Speaker.id)
            .where(models.Session.event_id.in_(event_ids))
            .order_by(
                models.Session.start_time,
                models.Session.room_id,
                models.Session.id,
            )
        ).all()
    )

    speaker_ids = {s.speaker_id for s, _, _ in rows if s.speaker_id is not None}
    speakers = (
        list(
            db.scalars(
                select(models.Speaker)
                .where(models.Speaker.id.in_(speaker_ids))
                .order_by(models.Speaker.id)
            )
        )
        if speaker_ids
        else []
    )

    announcements = list(
        db.scalars(
            select(models.Announcement)
            .where(models.Announcement.event_id.in_(event_ids))
            .order_by(
                models.Announcement.created_at.desc(), models.Announcement.id.desc()
            )
            .limit(MAX_ANNOUNCEMENTS)
        )
    )

    lines: list[str] = [
        "Snapshot of the TECH FORWARD conference database (the only source of truth).",
        "All times below are local times in the timezone of the event.",
    ]

    total_sessions = len(rows)
    shown = rows[:MAX_SESSIONS]

    for event in events:
        zone = _zone(event.timezone)
        event_rows = [row for row in shown if row[0].event_id == event.id]
        event_rooms = [room for room in rooms if room.event_id == event.id]
        event_speaker_ids = {s.speaker_id for s, _, _ in event_rows}
        event_speakers = [sp for sp in speakers if sp.id in event_speaker_ids]
        event_announcements = [a for a in announcements if a.event_id == event.id]

        lines += [
            "",
            f"Event: {event.name} (id {event.id})",
            f"Dates: {event.start_date.isoformat()} to {event.end_date.isoformat()}",
            f"Timezone: {zone.key}",
            f"Venue: {event.location}" if event.location else f"Venue: {NOT_RECORDED}",
            _now_line(now, zone),
        ]

        lines.append(_running_now_line(event_rows, now))

        lines += ["", f"Rooms ({len(event_rooms)}):"]
        if event_rooms:
            lines += [
                f"- {room.name} — {room.location or NOT_RECORDED}" for room in event_rooms
            ]
        else:
            lines.append("- none recorded in the database")

        lines += ["", f"Speakers ({len(event_speakers)}):"]
        if event_speakers:
            for speaker in event_speakers:
                bio = _clip(speaker.bio, MAX_BIO_CHARS) or "no bio in the database"
                lines.append(f"- {speaker.name} — {bio}")
                if speaker.photo_url:
                    lines.append(f"   Photo: {speaker.photo_url}")
        else:
            lines.append("- none recorded in the database")

        if event_announcements:
            lines += ["", f"Announcements ({len(event_announcements)}), newest first:"]
            for item in event_announcements:
                created = item.created_at.astimezone(zone).strftime("%Y-%m-%d %H:%M")
                lines.append(
                    f"- [{item.priority}] {item.title} ({created}): "
                    f"{_clip(item.message, MAX_ANNOUNCEMENT_CHARS)}"
                )
        else:
            lines += ["", "Announcements: none recorded in the database"]

        lines += ["", f"Sessions ({len(event_rows)}) in chronological order:"]
        if not event_rows:
            lines.append("   none recorded in the database")
        for session, room, speaker in event_rows:
            description = _clip(session.description, MAX_DESCRIPTION_CHARS)
            lines += [
                f'{session.id}. "{session.title}"',
                f"   When: {_when(session.start_time, session.end_time, zone)}",
                f"   Room: {_room_text(room)}",
                _speaker_line(speaker),
                f"   Description: {description}" if description else f"   Description: {NOT_RECORDED}",
                _materials_line(session),
            ]

    if total_sessions > len(shown):
        lines += ["", f"(Only the first {len(shown)} of {total_sessions} sessions are listed.)"]

    logger.info(
        "AI context built: events=%s sessions=%s rooms=%s speakers=%s announcements=%s",
        len(events),
        total_sessions,
        len(rooms),
        len(speakers),
        len(announcements),
    )
    return ConferenceContext(
        text="\n".join(lines),
        event_names=tuple(e.name for e in events),
        session_count=total_sessions,
        room_count=len(rooms),
        speaker_count=len(speakers),
        announcement_count=len(announcements),
    )
