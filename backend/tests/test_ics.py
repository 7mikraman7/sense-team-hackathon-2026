from datetime import datetime, timezone
from types import SimpleNamespace

from app.ics import build_ics, escape_text, fold

from .test_api import client  # noqa: F401  (fixture)


def unfold(text: str) -> str:
    return text.replace("\r\n ", "")


def test_export_ics_favorites(client):  # noqa: F811
    u = "ics-user"
    for sid in (3, 2):
        client.post("/api/favorites", json={"user_id": u, "session_id": sid})
    r = client.get(f"/api/favorites/export.ics?user_id={u}")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/calendar")
    assert "my-agenda.ics" in r.headers["content-disposition"]
    body = unfold(r.text)
    assert body.startswith("BEGIN:VCALENDAR\r\n") and body.endswith("END:VCALENDAR\r\n")
    assert body.count("BEGIN:VEVENT") == 2 == body.count("END:VEVENT")
    assert "UID:session-2@techforward" in body and "UID:session-3@techforward" in body
    assert body.index("session-2@") < body.index("session-3@")  # за часом початку
    # сесія 2: 09:00 за Прагою (UTC+2) = 07:00Z
    s2 = client.get("/api/sessions/2").json()["data"]
    assert s2["start_time"].endswith("+02:00")
    start = datetime.fromisoformat(s2["start_time"]).astimezone(timezone.utc)
    assert f"DTSTART:{start.strftime('%Y%m%dT%H%M%SZ')}" in body
    assert "LOCATION:" in body and "SUMMARY:" in body


def test_export_ics_empty_and_validation(client):  # noqa: F811
    r = client.get("/api/favorites/export.ics?user_id=nobody")
    assert r.status_code == 200
    assert "BEGIN:VCALENDAR" in r.text and "BEGIN:VEVENT" not in r.text
    assert client.get("/api/favorites/export.ics").status_code == 422  # user_id обов'язковий
    # чужі обрані не потрапляють
    client.post("/api/favorites", json={"user_id": "a", "session_id": 2})
    assert "BEGIN:VEVENT" not in client.get("/api/favorites/export.ics?user_id=b").text


def test_ics_escape_and_fold():
    assert escape_text("a,b;c\\d\ne") == r"a\,b\;c\\d\ne"
    long = "SUMMARY:" + "Привіт, світе " * 20
    folded = fold(long)
    for line in folded.split("\r\n"):
        assert len(line.encode("utf-8")) <= 75
    assert folded.replace("\r\n ", "") == long


def test_build_ics_special_chars():
    t = datetime(2027, 5, 12, 7, 0, tzinfo=timezone.utc)
    s = SimpleNamespace(id=1, title="Dev; Ops, AI", description="Line1\nLine2",
                        start_time=t, end_time=t, room_id=1, speaker_id=None,
                        presentation_url="https://example.com/a.pdf")
    room = SimpleNamespace(id=1, name="Main Stage", location="Hall A")
    out = build_ics([s], {1: room}, {}, now=t)
    assert r"SUMMARY:Dev\; Ops\, AI" in out
    assert r"LOCATION:Main Stage\, Hall A" in out
    assert r"DESCRIPTION:Line1\nLine2\nPresentation: https://example.com/a.pdf" in out
    assert "DTSTAMP:20270512T070000Z" in out
