
"""Application configuration loaded from environment variables."""
import logging
import os
from pathlib import Path

from dotenv import load_dotenv

logger = logging.getLogger("app.config")

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(os.getenv("ENV_FILE", BASE_DIR / ".env"))


def _env_number(name: str, default, cast):
    """Читає числову змінну середовища, не падаючи на порожньому значенні.

    Railway (і панелі хостингів загалом) дозволяє завести змінну з порожнім
    значенням. ``int("")`` і ``float("")`` кидають ValueError прямо під час
    імпорту модуля, тому застосунок не стартує взагалі — у логах деплою це
    виглядає як "Deployment failed" без жодного запиту. Порожнє або некоректне
    значення трактуємо як «не задано» і беремо дефолт.
    """
    raw = os.getenv(name)
    if raw is None:
        return default
    raw = raw.strip()
    if not raw:
        return default
    try:
        return cast(raw)
    except (TypeError, ValueError):
        logger.warning(
            "Змінна %s має некоректне значення %r — використовую дефолт %r.",
            name,
            raw,
            default,
        )
        return default


# Environment
ENV = os.getenv("ENV", "development").strip().lower()

# Database
DATABASE_URL = os.getenv(
    "DATABASE_URL",
    f"sqlite:///{BASE_DIR / 'app.db'}",
)

# Дозволені origin-и для CORS. За замовчуванням — Vite dev-сервер.
DEFAULT_CORS_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"


def parse_origins(raw: str) -> list[str]:
    """Розбирає список origin-ів: кома як розділювач, без пробілів і хвостових слешів.

    Starlette порівнює заголовок Origin точно, тому "https://x.app/" ніколи не
    збігається з "https://x.app" — браузер отримує відмову без жодного запису в
    логах. Нормалізуємо значення заздалегідь, щоб зайвий слеш у змінній
    середовища не ламав CORS. Дублікати прибираємо, порядок зберігаємо.
    """
    origins: list[str] = []
    for item in raw.split(","):
        origin = item.strip().rstrip("/")
        if origin and origin not in origins:
            origins.append(origin)
    return origins


CORS_ORIGINS = parse_origins(os.getenv("CORS_ORIGINS", DEFAULT_CORS_ORIGINS))

if ENV == "production" and "CORS_ORIGINS" not in os.environ:
    logger.warning(
        "CORS_ORIGINS не задано: дозволені лише локальні origin-и. "
        "Браузер на публічному домені отримає 'Disallowed CORS origin'. "
        "Задайте CORS_ORIGINS=https://<публічний-фронт>,... у змінних сервісу."
    )

# Admin authentication
ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "admin")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "admin")
JWT_SECRET = os.getenv("JWT_SECRET", "dev-only-secret-change-me-before-deploy-0123456789")
# Обмеження спроб входу: після LOGIN_MAX_ATTEMPTS невдалих спроб з однієї IP за LOGIN_WINDOW_SECONDS -> 429
LOGIN_MAX_ATTEMPTS = _env_number("LOGIN_MAX_ATTEMPTS", 5, int)
LOGIN_WINDOW_SECONDS = _env_number("LOGIN_WINDOW_SECONDS", 60, int)
# true лише якщо бекенд стоїть за reverse-proxy хостингу (тоді IP береться з X-Forwarded-For)
TRUST_PROXY = os.getenv("TRUST_PROXY", "false").strip().lower() in ("1", "true", "yes")

JWT_EXPIRE_SECONDS = _env_number("JWT_EXPIRE_SECONDS", 12 * 3600, int)

# Initial data
SEED_FILE = Path(
    os.getenv("SEED_FILE", str(BASE_DIR.parent / "data" / "techforward.json"))
)

# PERUN AI
PERUN_API_KEY = os.getenv("PERUN_API_KEY")
PERUN_BASE_URL = os.getenv("PERUN_BASE_URL", "").rstrip("/")
PERUN_MODEL = os.getenv("PERUN_MODEL", "").strip() or "deepseek-v4.1-flash-1017"
PERUN_TIMEOUT_SECONDS = _env_number("PERUN_TIMEOUT_SECONDS", 60.0, float)

# AI rate limiting
AI_MAX_REQUESTS = _env_number("AI_MAX_REQUESTS", 10, int)
AI_WINDOW_SECONDS = _env_number("AI_WINDOW_SECONDS", 60, int)
AI_HISTORY_MESSAGES = _env_number("AI_HISTORY_MESSAGES", 10, int)

# Production security checks
WEAK_PASSWORDS = {
    "admin",
    "password",
    "change-me",
    "changeme",
    "secret",
    "123456",
    "12345678",
}

DEFAULT_JWT_SECRET = "dev-only-secret-change-me-before-deploy-0123456789"


def production_problems(
    admin_password: str,
    jwt_secret: str,
    *,
    password_set: bool,
    secret_set: bool,
) -> list[str]:
    """Return configuration problems. Empty list means everything is OK."""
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
        ADMIN_PASSWORD,
        JWT_SECRET,
        password_set=_password_set,
        secret_set=_secret_set,
    )

    if _problems:
        raise RuntimeError(
            "Unsafe production configuration, refusing to start:\n- "
            + "\n- ".join(_problems)
        )

elif not (_password_set and _secret_set):
    logger.warning(
        "Використовуються дефолтні ADMIN_PASSWORD/JWT_SECRET (режим development). "
        "На сервері задайте свої значення і ENV=production."
    )
