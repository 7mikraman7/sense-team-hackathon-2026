import os
import tempfile

_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["ADMIN_USERNAME"] = "admin"
os.environ["ADMIN_PASSWORD"] = "secret"
os.environ["SEED_FILE"] = os.path.join(
    os.path.dirname(__file__), "fixtures", "techforward_sample.json"
)
os.environ["JWT_SECRET"] = "test-secret-test-secret-test-secret-0123456789"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.security import login_limiter  # noqa: E402


@pytest.fixture()
def client():
    Base.metadata.drop_all(engine)
    login_limiter.reset()
    with TestClient(app) as c:  # lifespan: create_all + seed
        yield c


@pytest.fixture()
def auth(client):
    r = client.post("/api/admin/login", json={"username": "admin", "password": "secret"})
    return {"Authorization": f"Bearer {r.json()['data']['access_token']}"}


def ids(resp):
    return [s["id"] for s in resp.json()["data"]]


# ---------- публічне читання ----------
def test_list_sessions_format(client):
    body = client.get("/api/sessions").json()
    assert body["count"] == 9 and len(body["data"]) == 9
    first = body["data"][0]
    assert first["start_time"] == "2027-05-12T09:00:00+02:00"
    assert set(first) == {
        "id", "title", "description", "start_time", "end_time",
        "room_id", "speaker_id", "event_id", "presentation_url", "photos_url",
    }


def test_filters_combine(client):
    assert ids(client.get("/api/sessions?event_id=1&room_id=2&date=2027-05-12")) == [3, 5]
    assert ids(client.get("/api/sessions?room_id=3")) == [4, 7]
    assert ids(client.get("/api/sessions?date=2027-05-13")) == []
    assert client.get("/api/sessions?date=bad").status_code == 422


def test_now_before_id_and_parallel(client):
    r = client.get("/api/sessions/now?event_id=1&at=2027-05-12T10:15:00%2B02:00")
    assert r.status_code == 200
    assert ids(r) == [2, 3]  # два паралельні, різні зали
    assert ids(client.get("/api/sessions/now?at=2027-05-12T10:45:00%2B02:00")) == [4]  # end не входить
    assert ids(client.get("/api/sessions/now?at=2027-05-12T11:00:00%2B02:00")) == [4, 5]
    assert ids(client.get("/api/sessions/now?at=2027-05-12T09:45:00%2B02:00")) == []  # перерва
    assert ids(client.get("/api/sessions/now?at=2027-05-12T08:59:59%2B02:00")) == []
    # без offset = час події; інший offset порівнюється як момент часу
    assert ids(client.get("/api/sessions/now?at=2027-05-12T09:30:00")) == [1]
    assert ids(client.get("/api/sessions/now?at=2027-05-12T08:15:00%2B00:00")) == [2, 3]
    assert client.get("/api/sessions/now?at=garbage").status_code == 422
    # без at = реальний час (подія в майбутньому)
    assert client.get("/api/sessions/now").json() == {"data": [], "count": 0}


def test_get_by_id_and_404(client):
    assert client.get("/api/sessions/1").json()["data"]["title"] == "Opening Keynote"
    r = client.get("/api/sessions/999")
    assert r.status_code == 404
    assert r.json() == {"error": {"code": "not_found", "message": "Session not found"}}
    assert client.get("/api/rooms/1").json()["data"]["name"] == "Main Stage"
    assert client.get("/api/rooms?event_id=1").json()["count"] == 3
    assert client.get("/api/rooms?event_id=2").json()["count"] == 0
    assert client.get("/api/speakers").json()["count"] == 5
    assert client.get("/api/speakers/2").status_code == 200
    assert client.get("/api/events/1").json()["data"]["timezone"] == "Europe/Prague"


# ---------- обрані ----------
def test_favorites_and_conflicts(client):
    u = "user-1"
    r = client.post("/api/favorites", json={"user_id": u, "session_id": 4})
    assert r.status_code == 201 and r.json()["data"]["id"] == 4  # повертає сесію
    client.post("/api/favorites", json={"user_id": u, "session_id": 3})
    client.post("/api/favorites", json={"user_id": u, "session_id": 2})
    r = client.post("/api/favorites", json={"user_id": u, "session_id": 2})  # повтор
    assert r.status_code == 200 and r.json()["data"]["id"] == 2

    fav = client.get(f"/api/favorites?user_id={u}").json()
    assert fav["count"] == 3 and [x["id"] for x in fav["data"]] == [2, 3, 4]

    conf = client.get(f"/api/favorites/conflicts?user_id={u}").json()
    assert conf["count"] == 1  # 4 починається рівно коли закінчуються 2 і 3 — не конфлікт
    assert conf["data"][0]["session_a"]["id"] == 2 and conf["data"][0]["session_b"]["id"] == 3

    assert client.get("/api/favorites?user_id=other").json()["count"] == 0

    r = client.delete(f"/api/favorites/3?user_id={u}")
    assert r.status_code == 204 and r.content == b""
    assert client.delete(f"/api/favorites/3?user_id={u}").status_code == 204  # ідемпотентно
    assert client.get(f"/api/favorites/conflicts?user_id={u}").json() == {"data": [], "count": 0}
    assert client.post("/api/favorites", json={"user_id": u, "session_id": 99}).status_code == 404
    assert client.get("/api/favorites").status_code == 422  # user_id обов'язковий


def test_conflict_pairs_ordered_by_id(client):
    u = "u2"
    # 7 (13:00-14:15) і 8 (13:30-14:15) перетинаються; додаємо в зворотному порядку
    for sid in (8, 7, 6):
        client.post("/api/favorites", json={"user_id": u, "session_id": sid})
    pairs = client.get(f"/api/favorites/conflicts?user_id={u}").json()["data"]
    assert [(p["session_a"]["id"], p["session_b"]["id"]) for p in pairs] == [(7, 8)]


# ---------- адмін ----------
def test_admin_auth(client, auth):
    assert client.post("/api/admin/login", json={"username": "admin", "password": "x"}).status_code == 401
    body = {"name": "Room X", "location": "L", "event_id": 1}
    assert client.post("/api/admin/rooms", json=body).status_code == 401
    assert client.post("/api/admin/rooms", json=body, headers={"Authorization": "Bearer junk"}).status_code == 401
    r = client.post("/api/admin/rooms", json=body, headers=auth)
    assert r.status_code == 201 and r.json()["data"]["id"] > 3


def test_admin_session_crud(client, auth):
    new = {
        "title": "Workshop", "description": "d",
        "start_time": "2027-05-12T16:00:00+02:00", "end_time": "2027-05-12T17:00:00+02:00",
        "room_id": 1, "speaker_id": 1, "event_id": 1,
        "presentation_url": "https://example.com/s.pdf", "photos_url": None,
    }
    r = client.post("/api/admin/sessions", json=new, headers=auth)
    assert r.status_code == 201
    sid = r.json()["data"]["id"]
    assert r.json()["data"]["presentation_url"] == "https://example.com/s.pdf"

    new["title"] = "Workshop v2"
    new["start_time"] = "2027-05-12T16:00:00"  # без offset = час події
    r = client.put(f"/api/admin/sessions/{sid}", json=new, headers=auth)
    assert r.status_code == 200
    assert r.json()["data"]["title"] == "Workshop v2"
    assert r.json()["data"]["start_time"] == "2027-05-12T16:00:00+02:00"

    client.post("/api/favorites", json={"user_id": "u", "session_id": sid})
    r = client.delete(f"/api/admin/sessions/{sid}", headers=auth)
    assert r.status_code == 204 and r.content == b""
    assert client.get(f"/api/sessions/{sid}").status_code == 404
    assert client.get("/api/favorites?user_id=u").json()["count"] == 0


def test_admin_validation_and_conflicts(client, auth):
    base = {
        "title": "T", "start_time": "2027-05-12T10:30:00+02:00",
        "end_time": "2027-05-12T11:30:00+02:00",
        "room_id": 2, "speaker_id": None, "event_id": 1,
    }
    r = client.post("/api/admin/sessions", json=base, headers=auth)  # перетинає сесію 3 у залі 2
    assert r.status_code == 409 and r.json()["error"]["code"] == "room_conflict"

    bad = {**base, "room_id": 1, "start_time": "2027-05-12T18:00:00+02:00", "end_time": "2027-05-12T17:00:00+02:00"}
    r = client.post("/api/admin/sessions", json=bad, headers=auth)
    assert r.status_code == 422 and r.json()["error"]["code"] == "validation_error"

    assert client.post("/api/admin/sessions", json={**base, "room_id": 99}, headers=auth).status_code == 422
    assert client.post("/api/admin/sessions", json={**base, "speaker_id": 99, "room_id": 1,
                       "start_time": "2027-05-12T18:00:00+02:00", "end_time": "2027-05-12T19:00:00+02:00"}, headers=auth).status_code == 422
    assert client.post("/api/admin/sessions", json={"title": "x"}, headers=auth).status_code == 422

    # змінити сесію саму на себе не конфліктує
    ok = {**base, "start_time": "2027-05-12T10:00:00+02:00", "end_time": "2027-05-12T10:30:00+02:00"}
    assert client.put("/api/admin/sessions/3", json=ok, headers=auth).status_code == 200
    assert client.put("/api/admin/sessions/999", json=ok, headers=auth).status_code == 404


def test_admin_in_use_and_event_crud(client, auth):
    r = client.delete("/api/admin/rooms/1", headers=auth)
    assert r.status_code == 409 and r.json()["error"]["code"] == "in_use"
    assert client.delete("/api/admin/speakers/1", headers=auth).status_code == 409
    assert client.delete("/api/admin/events/1", headers=auth).status_code == 409
    assert client.delete("/api/admin/rooms/999", headers=auth).status_code == 404

    ev = {"name": "Next", "start_date": "2028-05-10", "end_date": "2028-05-10", "timezone": "Europe/Prague"}
    r = client.post("/api/admin/events", json=ev, headers=auth)
    eid = r.json()["data"]["id"]
    assert client.put(f"/api/admin/events/{eid}", json={**ev, "name": "Next 2"}, headers=auth).json()["data"]["name"] == "Next 2"
    assert client.post("/api/admin/events", json={**ev, "timezone": "Mars/Base"}, headers=auth).status_code == 422
    assert client.delete(f"/api/admin/events/{eid}", headers=auth).status_code == 204


def test_announcements(client, auth):
    assert client.get("/api/announcements").json() == {"data": [], "count": 0}

    body = {"event_id": 1, "title": "Lunch moved", "message": "Lunch starts at 12:15.", "priority": "important"}
    assert client.post("/api/admin/announcements", json=body).status_code == 401  # потрібен JWT
    r = client.post("/api/admin/announcements", json=body, headers=auth)
    assert r.status_code == 201
    a1 = r.json()["data"]
    assert set(a1) == {"id", "event_id", "title", "message", "priority", "created_at"}
    assert a1["priority"] == "important"
    assert a1["created_at"].endswith("+01:00") or a1["created_at"].endswith("+02:00")  # час події

    r = client.post("/api/admin/announcements", json={"event_id": 1, "title": "Welcome", "message": "Hi"}, headers=auth)
    a2 = r.json()["data"]
    assert a2["priority"] == "normal"  # значення за замовчуванням

    lst = client.get("/api/announcements?event_id=1").json()
    assert lst["count"] == 2 and [x["id"] for x in lst["data"]] == [a2["id"], a1["id"]]  # нові спочатку
    assert client.get("/api/announcements?event_id=2").json()["count"] == 0

    # PUT змінює поля, created_at лишається
    r = client.put(f"/api/admin/announcements/{a1['id']}", json={**body, "title": "Lunch moved v2", "priority": "urgent"}, headers=auth)
    assert r.status_code == 200
    assert r.json()["data"]["title"] == "Lunch moved v2" and r.json()["data"]["created_at"] == a1["created_at"]

    # валідація і помилки
    assert client.post("/api/admin/announcements", json={**body, "priority": "low"}, headers=auth).status_code == 422
    assert client.post("/api/admin/announcements", json={**body, "event_id": 99}, headers=auth).status_code == 422
    assert client.post("/api/admin/announcements", json={**body, "title": ""}, headers=auth).status_code == 422
    assert client.put("/api/admin/announcements/999", json=body, headers=auth).status_code == 404
    assert client.delete("/api/admin/announcements/999", headers=auth).status_code == 404

    # захід з оголошеннями не видаляється
    assert client.delete("/api/admin/events/1", headers=auth).json()["error"]["code"] == "in_use"

    r = client.delete(f"/api/admin/announcements/{a1['id']}", headers=auth)
    assert r.status_code == 204 and r.content == b""
    assert client.get("/api/announcements").json()["count"] == 1


def test_url_validation(client, auth):
    base = {
        "title": "T", "start_time": "2027-05-12T16:00:00+02:00", "end_time": "2027-05-12T17:00:00+02:00",
        "room_id": 1, "speaker_id": None, "event_id": 1,
    }
    for bad in ("javascript:alert(1)", "data:text/html,<script>1</script>", "ftp://example.com/x",
                "//example.com/x", "https://", "not a url", "https://example.com/" + "a" * 500):
        r = client.post("/api/admin/sessions", json={**base, "presentation_url": bad}, headers=auth)
        assert r.status_code == 422, bad
        assert r.json()["error"]["code"] == "validation_error"
        assert client.post("/api/admin/sessions", json={**base, "photos_url": bad}, headers=auth).status_code == 422
        assert client.post("/api/admin/speakers", json={"name": "X", "photo_url": bad}, headers=auth).status_code == 422

    r = client.post("/api/admin/sessions", json={**base, "presentation_url": "  https://example.com/s.pdf ", "photos_url": ""}, headers=auth)
    assert r.status_code == 201
    assert r.json()["data"]["presentation_url"] == "https://example.com/s.pdf"  # обрізані пробіли
    assert r.json()["data"]["photos_url"] is None  # порожній рядок -> null
    r = client.post("/api/admin/speakers", json={"name": "X", "photo_url": "http://example.com/p.jpg"}, headers=auth)
    assert r.status_code == 201 and r.json()["data"]["photo_url"] == "http://example.com/p.jpg"


def test_production_guard():
    import subprocess
    import sys

    from app.config import production_problems

    ok = production_problems("a-strong-password-1", "x" * 40, password_set=True, secret_set=True)
    assert ok == []
    assert production_problems("admin", "x" * 40, password_set=True, secret_set=True)
    assert production_problems("short", "x" * 40, password_set=True, secret_set=True)
    assert production_problems("a-strong-password-1", "short", password_set=True, secret_set=True)
    assert production_problems("a-strong-password-1", "change-me-" + "x" * 40, password_set=True, secret_set=True)
    assert len(production_problems("", "", password_set=False, secret_set=False)) == 2

    backend_dir = os.path.dirname(os.path.dirname(__file__))
    base_env = {k: v for k, v in os.environ.items() if k not in ("ADMIN_PASSWORD", "JWT_SECRET", "ENV")}
    base_env["ENV_FILE"] = os.path.join(_tmp, "no-such.env")  # не читати реальний backend/.env

    def run(extra):
        return subprocess.run(
            [sys.executable, "-c", "import app.config"],
            cwd=backend_dir, env={**base_env, **extra}, capture_output=True, text=True,
        )

    bad = run({"ENV": "production"})  # секрети не задані
    assert bad.returncode != 0 and "refusing to start" in bad.stderr
    weak = run({"ENV": "production", "ADMIN_PASSWORD": "admin", "JWT_SECRET": "x" * 40})
    assert weak.returncode != 0
    good = run({"ENV": "production", "ADMIN_PASSWORD": "a-strong-password-1", "JWT_SECRET": "x" * 40})
    assert good.returncode == 0, good.stderr
    dev = run({})  # development працює з дефолтами
    assert dev.returncode == 0


def test_login_rate_limit(client, monkeypatch):
    clock = [1000.0]
    monkeypatch.setattr(login_limiter, "_now", lambda: clock[0])
    bad = {"username": "admin", "password": "wrong"}
    good = {"username": "admin", "password": "secret"}

    for _ in range(4):  # 4 невдалі, потім успіх скидає лічильник
        assert client.post("/api/admin/login", json=bad).status_code == 401
    assert client.post("/api/admin/login", json=good).status_code == 200
    for _ in range(5):
        assert client.post("/api/admin/login", json=bad).status_code == 401

    r = client.post("/api/admin/login", json=bad)  # 6-та підряд -> блок
    assert r.status_code == 429
    assert r.json()["error"]["code"] == "too_many_attempts"
    assert int(r.headers["retry-after"]) >= 1
    assert client.post("/api/admin/login", json=good).status_code == 429  # навіть правильний пароль

    clock[0] += 61  # вікно минуло
    assert client.post("/api/admin/login", json=good).status_code == 200
    assert client.post("/api/admin/login", json=bad).status_code == 401  # знову рахується з нуля


def test_login_limit_is_per_ip(client, monkeypatch):
    monkeypatch.setattr("app.security.config.TRUST_PROXY", True)
    bad = {"username": "admin", "password": "wrong"}
    for _ in range(5):
        client.post("/api/admin/login", json=bad, headers={"X-Forwarded-For": "6.6.6.6"})
    assert client.post("/api/admin/login", json=bad, headers={"X-Forwarded-For": "6.6.6.6"}).status_code == 429
    # інша адреса не заблокована; підроблена ліва адреса не допомагає обійти ліміт
    assert client.post("/api/admin/login", json=bad, headers={"X-Forwarded-For": "7.7.7.7"}).status_code == 401
    spoof = {"X-Forwarded-For": "1.2.3.4, 6.6.6.6"}
    assert client.post("/api/admin/login", json=bad, headers=spoof).status_code == 429


def test_cors_for_vite(client):
    r = client.options(
        "/api/sessions",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"},
    )
    assert r.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_parse_origins_strips_whitespace_and_trailing_slash():
    """Забудь-слеш у CORS_ORIGINS не має ламати CORS: нормалізуємо значення."""
    from app.config import parse_origins

    assert parse_origins(" https://a.example/ , https://b.example ") == [
        "https://a.example",
        "https://b.example",
    ]


def test_parse_origins_drops_empty_and_duplicates():
    from app.config import parse_origins

    assert parse_origins("https://a.example,, https://a.example/ ,") == ["https://a.example"]
    assert parse_origins("   ") == []

