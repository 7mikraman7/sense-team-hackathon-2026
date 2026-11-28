"""Генерація iCalendar (.ics, RFC 5545) для експорту обраних сесій.

Час віддаємо в UTC (суфікс Z): так Google Calendar, Apple Calendar і Outlook
самі показують його в часовому поясі користувача, і нам не треба описувати VTIMEZONE.
"""
from datetime import datetime, timezone

from . import models

CRLF = "\r\n"


def escape_text(value: str) -> str:
    """Екранування TEXT-значень: \\ ; , і переноси рядків."""
    return (
        value.replace("\\", "\\\\")
        .replace(";", "\\;")
        .replace(",", "\\,")
        .replace("\r\n", "\\n")
        .replace("\n", "\\n")
        .replace("\r", "\\n")
    )


def fold(line: str) -> str:
    """Рядок не довший за 75 октетів; продовження починається з пробілу.
    Ріжемо по символах, щоб не розірвати багатобайтові UTF-8 (кирилицю, діакритику)."""
    if len(line.encode("utf-8")) <= 75:
        return line
    parts: list[str] = []
    current = ""
    limit = 75
    for ch in line:
        if len((current + ch).encode("utf-8")) > limit:
            parts.append(current)
            current = ch
            limit = 74  # продовження має ще пробіл на початку
        else:
            current += ch
    parts.append(current)
    return (CRLF + " ").join(parts)


def _utc(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def _event_lines(
    s: models.Session,
    room: models.Room | None,
    speaker: models.Speaker | None,
    stamp: str,
) -> list[str]:
    description = []
    if speaker:
        description.append(f"Speaker: {speaker.name}")
    if s.description:
        description.append(s.description)
    if s.presentation_url:
        description.append(f"Presentation: {s.presentation_url}")

    lines = [
        "BEGIN:VEVENT",
        f"UID:session-{s.id}@techforward",
        f"DTSTAMP:{stamp}",
        f"DTSTART:{_utc(s.start_time)}",
        f"DTEND:{_utc(s.end_time)}",
        f"SUMMARY:{escape_text(s.title)}",
    ]
    if room:
        place = room.name if not room.location else f"{room.name}, {room.location}"
        lines.append(f"LOCATION:{escape_text(place)}")
    if description:
        lines.append(f"DESCRIPTION:{escape_text(chr(10).join(description))}")
    lines.append("END:VEVENT")
    return lines


def build_ics(
    sessions: list[models.Session],
    rooms: dict[int, models.Room],
    speakers: dict[int, models.Speaker],
    calendar_name: str = "My Agenda",
    now: datetime | None = None,
) -> str:
    stamp = _utc(now or datetime.now(timezone.utc))
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Sense Team//Beyond the Agenda//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        f"X-WR-CALNAME:{escape_text(calendar_name)}",
    ]
    for s in sessions:
        lines += _event_lines(s, rooms.get(s.room_id), speakers.get(s.speaker_id), stamp)
    lines.append("END:VCALENDAR")
    return CRLF.join(fold(line) for line in lines) + CRLF
