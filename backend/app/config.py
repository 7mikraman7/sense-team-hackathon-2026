"""Налаштування з змінних середовища (див. .env.example)."""
import logging
import os
from pathlib import Path

from dotenv import load_dotenv

logger = logging.getLogger("app.config")

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(os.getenv("ENV_FILE", BASE_DIR / ".env"))  # необов'язковий файл backend/.env

# "development" (за замовчуванням) або "production" (на сервері: суворіші перевірки)
ENV = os.getenv("ENV", "development").strip().lower()

DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'app.db'}")

# Дозволені origin-и для CORS (через кому). За замовчуванням — Vite dev-сервер.
CORS_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000",
    ).split(",")
    if o.strip()
]

ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "admin")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "admin")
JWT_SECRET = os.getenv("JWT_SECRET", "dev-only-secret-change-me-before-deploy-0123456789")
# Обмеження спроб входу: після LOGIN_MAX_ATTEMPTS невдалих спроб з однієї IP за LOGIN_WINDOW_SECONDS -> 429
LOGIN_MAX_ATTEMPTS = int(os.getenv("LOGIN_MAX_ATTEMPTS", "5"))
LOGIN_WINDOW_SECONDS = int(os.getenv("LOGIN_WINDOW_SECONDS", "60"))
# true лише якщо бекенд стоїть за reverse-proxy хостингу (тоді IP береться з X-Forwarded-For)
TRUST_PROXY = os.getenv("TRUST_PROXY", "false").strip().lower() in ("1", "true", "yes")

JWT_EXPIRE_SECONDS = int(os.getenv("JWT_EXPIRE_SECONDS", str(12 * 3600)))

# Файл з початковими даними; імпортується, якщо БД порожня.
SEED_FILE = Path(
    os.getenv("SEED_FILE", str(BASE_DIR.parent / "data" / "techforward.json"))
)

WEAK_PASSWORDS = {"admin", "password", "change-me", "changeme", "secret", "123456", "12345678"}
DEFAULT_JWT_SECRET = "dev-only-secret-change-me-before-deploy-0123456789"


def production_problems(admin_password: str, jwt_secret: str, *, password_set: bool, secret_set: bool) -> list[str]:
    """Повертає список проблем із секретами (порожній = усе гаразд)."""
    problems = []
    if not password_set:
        problems.append("ADMIN_PASSWORD is not set")
    elif admin_password.lower() in WEAK_PASSWORDS or "change-me" in admin_password.lower():
        problems.append("ADMIN_PASSWORD is a default/weak value")
    elif len(admin_password) < 10:
        problems.append("ADMIN_PASSWORD must be at least 10 characters")
    if not secret_set:
        problems.append("JWT_SECRET is not set")
    elif jwt_secret == DEFAULT_JWT_SECRET or "change-me" in jwt_secret.lower():
        problems.append("JWT_SECRET is a default/example value")
    elif len(jwt_secret) < 32:
        problems.append("JWT_SECRET must be at least 32 characters")
    return problems


_password_set = "ADMIN_PASSWORD" in os.environ
_secret_set = "JWT_SECRET" in os.environ

if ENV == "production":
    _problems = production_problems(
        ADMIN_PASSWORD, JWT_SECRET, password_set=_password_set, secret_set=_secret_set
    )
    if _problems:
        raise RuntimeError(
            "Unsafe production configuration, refusing to start:\n- " + "\n- ".join(_problems)
        )
elif not (_password_set and _secret_set):
    logger.warning(
        "Використовуються дефолтні ADMIN_PASSWORD/JWT_SECRET (режим development). "
        "На сервері задайте свої значення і ENV=production."
    )
