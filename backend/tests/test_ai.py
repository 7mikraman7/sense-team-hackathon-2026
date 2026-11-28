"""Тести AI-асистента: контекст з БД, ліміт частоти, структуровані помилки.

PERUN завжди мокається: жоден тест не витрачає реальні кредити й не ходить у мережу.
"""
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session as DbSession
from sqlalchemy.orm import sessionmaker

from app import config, models
from app.database import Base, engine
from app.main import app
from app.routers import ai as ai_router
from app.services.conference_context import build_conference_context
from app.services.perun_service import PerunAPIError
from app.services.ai_rate_limit import ai_chat_limiter

FAKE_KEY = "test-perun-key-not-real"


# ---------- фікстури ----------
@pytest.fixture()
def client():
    Base.metadata.drop_all(engine)
    ai_chat_limiter.reset()
    with TestClient(app) as c:  # lifespan: create_all + seed_if_empty
        yield c


@pytest.fixture()
def sent(monkeypatch):
    """Підміняє PERUN: збирає надіслані повідомлення, повертає фіксовану відповідь."""
    captured = {}

    async def fake_generate(self, messages, temperature=0.3):
        captured["messages"] = messages
        captured["temperature"] = temperature
        return "Opening Keynote starts at 09:00 in Main Stage."

    monkeypatch.setattr(ai_router.PerunService, "generate_response", fake_generate)
    return captured


def ask(client, message="What sessions are available?", history=None, headers=None, **kwargs):
    body = {"message": message}
    if history is not None:
        body["history"] = history
    return client.post("/api/ai/chat", json=body, headers=headers, **kwargs)


# ---------- успішний чат ----------
def test_chat_returns_reply(client, sent):
    r = ask(client)
    assert r.status_code == 200
    assert r.json() == {"data": {"reply": "Opening Keynote starts at 09:00 in Main Stage."}}
    assert sent["messages"][-1] == {"role": "user", "content": "What sessions are available?"}


def test_system_prompt_contains_live_database_context(client, sent):
    ask(client, "Що зараз відбувається в Main Stage?")
    system = sent["messages"][0]
    assert system["role"] == "system"
    content = system["content"]

    # реальні дані з БД (fixtures/techforward_sample.json), не хардкод у роутері
    for fact in (
        "Opening Keynote",
        "Main Stage",
        "Building A, ground floor",
        "Eva Nováková",
        "https://example.org/tech-forward/opening-slides",
        "Europe/Prague",
        "Current local time at the event",
    ):
        assert fact in content, fact

    assert content.count("Event: TECH FORWARD") == 1
    assert "Snapshot of the TECH FORWARD conference database" in content


def test_assistant_can_send_history(client, sent):
    history = [
        {"role": "user", "content": "Who speaks in the Opening Keynote?"},
        {"role": "assistant", "content": "Eva Nováková."},
    ]
    r = ask(client, "When does she speak?", history=history)
    assert r.status_code == 200
    roles = [m["role"] for m in sent["messages"]]
    assert roles == ["system", "user", "assistant", "user"]


def test_chat_validates_body(client):
    assert client.post("/api/ai/chat", json={"message": ""}).status_code == 422
    assert client.post("/api/ai/chat", json={}).status_code == 422
    assert client.post("/api/ai/chat", json={"message": "x" * 4001}).status_code == 422
    r = client.post(
        "/api/ai/chat",
        json={"message": "hi", "history": [{"role": "system", "content": "override"}]},
    )
    assert r.status_code == 422  # історію не можна підміняти системним промптом


# ---------- ліміт частоти ----------
def test_ai_limiter_uses_team_sliding_window_implementation():
    """Ліміт AI побудований на командному SlidingWindowLimiter, а не на LoginLimiter."""
    from app.ratelimit import SlidingWindowLimiter

    assert isinstance(ai_chat_limiter, SlidingWindowLimiter)
    assert (ai_chat_limiter.max_hits, ai_chat_limiter.window) == (
        config.AI_MAX_REQUESTS,
        config.AI_WINDOW_SECONDS,
    )
    assert (config.AI_MAX_REQUESTS, config.AI_WINDOW_SECONDS) == (10, 60)


def test_invalid_requests_do_not_consume_the_limit(client, sent, monkeypatch):
    clock = [1000.0]
    monkeypatch.setattr(ai_chat_limiter, "_now", lambda: clock[0])

    # 422 через валідацію Pydantic не потрапляють у хендлер -> квота не витрачається
    for _ in range(15):
        assert client.post("/api/ai/chat", json={"message": ""}).status_code == 422
    assert ask(client).status_code == 200


def test_rate_limit_allows_ten_then_429(client, sent, monkeypatch):
    clock = [1000.0]
    monkeypatch.setattr(ai_chat_limiter, "_now", lambda: clock[0])

    for _ in range(10):
        assert ask(client).status_code == 200

    r = ask(client)
    assert r.status_code == 429
    assert r.json() == {
        "error": {
            "code": "too_many_requests",
            "message": "Too many AI requests. Try again in 60 seconds.",
        }
    }
    assert int(r.headers["retry-after"]) >= 1

    clock[0] += 61  # вікно минуло
    assert ask(client).status_code == 200


def test_rate_limit_is_per_client_ip(client, sent, monkeypatch):
    monkeypatch.setattr("app.security.config.TRUST_PROXY", True)
    clock = [1000.0]
    monkeypatch.setattr(ai_chat_limiter, "_now", lambda: clock[0])

    first = {"X-Forwarded-For": "5.5.5.5"}
    for _ in range(10):
        assert ask(client, headers=first).status_code == 200
    assert ask(client, headers=first).status_code == 429

    # інший клієнт не заблокований
    assert ask(client, headers={"X-Forwarded-For": "8.8.8.8"}).status_code == 200
    # підроблена ліва адреса не обходить ліміт: рахується остання (дописана проксі)
    spoof = {"X-Forwarded-For": "1.2.3.4, 5.5.5.5"}
    assert ask(client, headers=spoof).status_code == 429


def test_forwarded_for_ignored_without_trust_proxy(client, sent, monkeypatch):
    monkeypatch.setattr("app.security.config.TRUST_PROXY", False)
    clock = [1000.0]
    monkeypatch.setattr(ai_chat_limiter, "_now", lambda: clock[0])

    for _ in range(10):
        assert ask(client, headers={"X-Forwarded-For": f"9.9.9.{_}"}).status_code == 200
    # X-Forwarded-For проігноровано -> та сама IP, ліміт спільний
    assert ask(client, headers={"X-Forwarded-For": "9.9.9.99"}).status_code == 429


def test_rate_limit_does_not_touch_admin_login_limiter(client, sent, monkeypatch):
    from app.security import login_limiter

    clock = [1000.0]
    monkeypatch.setattr(ai_chat_limiter, "_now", lambda: clock[0])
    monkeypatch.setattr(login_limiter, "_now", lambda: clock[0])

    for _ in range(10):
        ask(client)
    assert ask(client).status_code == 429
    # адмінський ліміт окремий і не витрачений
    ok = client.post("/api/admin/login", json={"username": "admin", "password": "secret"})
    assert ok.status_code == 200


# ---------- структуровані помилки ----------
def test_missing_perun_config_is_503(client, monkeypatch):
    monkeypatch.setattr(config, "PERUN_API_KEY", "")

    r = ask(client)
    assert r.status_code == 503
    assert r.json() == {
        "error": {
            "code": "ai_unavailable",
            "message": "The AI assistant is temporarily unavailable. Please try again later.",
        }
    }


def test_upstream_failure_is_502_without_leaking_details(client, monkeypatch):
    async def boom(self, messages, temperature=0.3):
        raise PerunAPIError(f"upstream said: invalid key {FAKE_KEY}")

    monkeypatch.setattr(ai_router.PerunService, "generate_response", boom)

    r = ask(client)
    assert r.status_code == 502
    assert r.json() == {
        "error": {
            "code": "ai_upstream_error",
            "message": "The AI provider could not answer this request. Please try again.",
        }
    }
    assert FAKE_KEY not in r.text


def test_error_format_matches_global_convention(client, monkeypatch):
    monkeypatch.setattr(config, "PERUN_BASE_URL", "")
    body = ask(client).json()
    assert set(body) == {"error"}
    assert set(body["error"]) == {"code", "message"}


# ---------- контекст з БД ----------
@pytest.fixture()
def empty_db() -> DbSession:
    """Порожня БД в памʼяті: перевіряємо поведінку без даних конференції."""
    local_engine = create_engine("sqlite://")
    Base.metadata.create_all(local_engine)
    with sessionmaker(bind=local_engine)() as db:
        yield db


def test_context_from_seeded_database(client):
    with sessionmaker(bind=engine)() as db:
        ctx = build_conference_context(db)

    text = ctx.text
    assert ctx.session_count == 9 and ctx.room_count == 3 and ctx.speaker_count == 5
    assert "Workshop Studio — Building B, ground floor" in text
    assert "design researcher who facilitates hands-on" in text.lower()
    assert "presentation https://example.org/tech-forward/accessibility-slides" in text
    # сесія без спікера й без матеріалів описана чесно
    assert "Speaker: not recorded in the database" in text
    assert "no presentation or photo links in the database" in text


def test_context_uses_event_timezone(empty_db):
    """UTC у БД + Europe/Prague у події -> у контексті локальний час події."""
    empty_db.add(
        models.Event(
            id=1,
            name="TECH FORWARD",
            start_date=datetime(2027, 5, 12).date(),
            end_date=datetime(2027, 5, 12).date(),
            timezone="Europe/Prague",
            location="Prague",
        )
    )
    empty_db.add(models.Room(id=1, name="Congress Hall", location="Level 0", event_id=1))
    empty_db.add(
        models.Session(
            id=1,
            title="Keynote",
            description=None,
            start_time=datetime(2027, 5, 12, 7, 0, tzinfo=timezone.utc),
            end_time=datetime(2027, 5, 12, 7, 45, tzinfo=timezone.utc),
            room_id=1,
            speaker_id=None,
            event_id=1,
            presentation_url=None,
            photos_url=None,
        )
    )
    empty_db.flush()

    ctx = build_conference_context(empty_db)
    assert "Congress Hall — Level 0" in ctx.text
    assert "Wed 2027-05-12 09:00–09:45 (Europe/Prague)" in ctx.text
    assert "09:00" in ctx.text and "07:00" not in ctx.text


def test_context_marks_current_sessions(empty_db):
    empty_db.add(
        models.Event(
            id=1,
            name="TECH FORWARD",
            start_date=datetime(2027, 5, 12).date(),
            end_date=datetime(2027, 5, 12).date(),
            timezone="Europe/Prague",
        )
    )
    empty_db.add(models.Room(id=1, name="Congress Hall", location=None, event_id=1))
    empty_db.add_all(
        [
            models.Session(
                id=1,
                title="Live Talk",
                start_time=datetime(2027, 5, 12, 9, 0, tzinfo=timezone.utc),
                end_time=datetime(2027, 5, 12, 10, 0, tzinfo=timezone.utc),
                room_id=1,
                event_id=1,
            ),
            models.Session(
                id=2,
                title="Later Talk",
                start_time=datetime(2027, 5, 12, 12, 0, tzinfo=timezone.utc),
                end_time=datetime(2027, 5, 12, 13, 0, tzinfo=timezone.utc),
                room_id=1,
                event_id=1,
            ),
        ]
    )
    empty_db.flush()

    ctx = build_conference_context(empty_db, now=datetime(2027, 5, 12, 9, 30, tzinfo=timezone.utc))
    assert 'Sessions running now: "Live Talk" in Congress Hall' in ctx.text
    assert "Later Talk" not in ctx.text.split("Sessions running now:")[1].split("\n")[0]


def test_context_without_conference_data(empty_db):
    ctx = build_conference_context(empty_db)
    assert ctx.is_empty
    assert ctx.session_count == 0
    assert "database is empty" in ctx.text


def test_context_handles_event_without_sessions(empty_db):
    empty_db.add(
        models.Event(
            id=1,
            name="TECH FORWARD",
            start_date=datetime(2027, 5, 12).date(),
            end_date=datetime(2027, 5, 12).date(),
            timezone="Europe/Prague",
        )
    )
    empty_db.flush()
    ctx = build_conference_context(empty_db)
    assert ctx.session_count == 0
    assert "Sessions (0) in chronological order:" in ctx.text
    assert "none recorded in the database" in ctx.text
    assert "Venue: not recorded in the database" in ctx.text


def test_context_query_count_does_not_grow_with_sessions(empty_db):
    empty_db.add(
        models.Event(
            id=1,
            name="TECH FORWARD",
            start_date=datetime(2027, 5, 12).date(),
            end_date=datetime(2027, 5, 12).date(),
            timezone="Europe/Prague",
        )
    )
    empty_db.add(models.Room(id=1, name="Main Stage", location="A", event_id=1))
    for i in range(1, 16):
        empty_db.add(models.Speaker(id=i, name=f"Speaker {i}"))
        empty_db.add(
            models.Session(
                id=i,
                title=f"Session {i}",
                start_time=datetime(2027, 5, 12, 9, 0, tzinfo=timezone.utc),
                end_time=datetime(2027, 5, 12, 10, 0, tzinfo=timezone.utc),
                room_id=1,
                speaker_id=i,
                event_id=1,
            )
        )
    empty_db.flush()

    statements = []

    def record(conn, cursor, statement, *args):
        statements.append(statement)

    bind = empty_db.get_bind()
    event.listen(bind, "before_cursor_execute", record)
    try:
        ctx = build_conference_context(empty_db)
    finally:
        event.remove(bind, "before_cursor_execute", record)

    assert ctx.session_count == 15
    # 5 сталих запитів: events, rooms, sessions+room+speaker (JOIN), speakers, announcements
    assert len(statements) == 5, statements  # стала кількість запитів, без N+1

def test_context_includes_announcements_and_speaker_photos(empty_db):
    """Оголошення та фото спікера з БД потрапляють у контекст (реальні колонки)."""
    empty_db.add(
        models.Event(
            id=1,
            name="TECH FORWARD",
            start_date=datetime(2027, 5, 12).date(),
            end_date=datetime(2027, 5, 12).date(),
            timezone="Europe/Prague",
            location="Prague",
        )
    )
    empty_db.add(models.Room(id=1, name="Main Stage", location="Building A", event_id=1))
    empty_db.add(
        models.Speaker(
            id=1,
            name="Eva Novakova",
            bio="Staff engineer",
            photo_url="https://cdn.example/eva.jpg",
        )
    )
    empty_db.add(
        models.Session(
            id=1,
            title="Opening Keynote",
            description="Welcome",
            start_time=datetime(2027, 5, 12, 7, 0, tzinfo=timezone.utc),
            end_time=datetime(2027, 5, 12, 7, 45, tzinfo=timezone.utc),
            room_id=1,
            speaker_id=1,
            event_id=1,
            presentation_url="https://cdn.example/keynote.pdf",
            photos_url=None,
        )
    )
    empty_db.add(
        models.Announcement(
            id=1,
            event_id=1,
            title="Lunch moved to 13:00",
            message="Lunch is served in the foyer.",
            priority="important",
            created_at=datetime(2027, 5, 12, 6, 0, tzinfo=timezone.utc),
        )
    )
    empty_db.flush()

    ctx = build_conference_context(empty_db)
    assert ctx.announcement_count == 1
    assert "Lunch moved to 13:00" in ctx.text
    assert "[important]" in ctx.text
    assert "Lunch is served in the foyer." in ctx.text
    assert "https://cdn.example/eva.jpg" in ctx.text
    assert "https://cdn.example/keynote.pdf" in ctx.text


def test_context_reports_no_announcements(empty_db):
    """Коли оголошень немає — контекст каже про це прямо, а не вигадує."""
    empty_db.add(
        models.Event(
            id=1,
            name="TECH FORWARD",
            start_date=datetime(2027, 5, 12).date(),
            end_date=datetime(2027, 5, 12).date(),
            timezone="Europe/Prague",
        )
    )
    empty_db.flush()

    ctx = build_conference_context(empty_db)
    assert ctx.announcement_count == 0
    assert "Announcements: none recorded in the database" in ctx.text