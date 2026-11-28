
"""Application configuration loaded from environment variables."""
import logging
import os
from pathlib import Path

from dotenv import load_dotenv

logger = logging.getLogger("app.config")

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(os.getenv("ENV_FILE", BASE_DIR / ".env"))

# Environment
ENV = os.getenv("ENV", "development").strip().lower()

# Database
DATABASE_URL = os.getenv(
    "DATABASE_URL",
    f"sqlite:///{BASE_DIR / 'app.db'}",
)

# CORS
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000",
    ).split(",")
    if origin.strip()
]

# Admin authentication
ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "admin")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "admin")

JWT_SECRET = os.getenv(
    "JWT_SECRET",
    "dev-only-secret-change-me-before-deploy-0123456789",
)
JWT_EXPIRE_SECONDS = int(os.getenv("JWT_EXPIRE_SECONDS", str(12 * 3600)))

# Login rate limiting
LOGIN_MAX_ATTEMPTS = int(os.getenv("LOGIN_MAX_ATTEMPTS", "5"))
LOGIN_WINDOW_SECONDS = int(os.getenv("LOGIN_WINDOW_SECONDS", "60"))
TRUST_PROXY = os.getenv("TRUST_PROXY", "false").strip().lower() in (
    "1", "true", "yes"
)

# Initial data
SEED_FILE = Path(
    os.getenv("SEED_FILE", str(BASE_DIR.parent / "data" / "techforward.json"))
)

# PERUN AI
PERUN_API_KEY = os.getenv("PERUN_API_KEY")
PERUN_BASE_URL = os.getenv("PERUN_BASE_URL", "").rstrip("/")
PERUN_MODEL = os.getenv("PERUN_MODEL", "deepseek-v4.1-flash-1017").strip()
PERUN_TIMEOUT_SECONDS = float(os.getenv("PERUN_TIMEOUT_SECONDS", "60"))

# AI rate limiting
AI_MAX_REQUESTS = int(os.getenv("AI_MAX_REQUESTS", "10"))
AI_WINDOW_SECONDS = int(os.getenv("AI_WINDOW_SECONDS", "60"))
AI_HISTORY_MESSAGES = int(os.getenv("AI_HISTORY_MESSAGES", "10"))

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
        "Using default ADMIN_PASSWORD/JWT_SECRET (development mode). "
        "Set secure values and ENV=production on the server."
    )
