"""Налаштування з змінних середовища (див. .env.example)."""
import logging
import os
from pathlib import Path

from dotenv import load_dotenv

logger = logging.getLogger("app.config")

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")  # необов'язковий файл backend/.env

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
JWT_EXPIRE_SECONDS = int(os.getenv("JWT_EXPIRE_SECONDS", str(12 * 3600)))

# Файл з початковими даними; імпортується, якщо БД порожня.
SEED_FILE = Path(
    os.getenv("SEED_FILE", str(BASE_DIR.parent / "data" / "techforward.json"))
)

if "ADMIN_PASSWORD" not in os.environ or "JWT_SECRET" not in os.environ:
    logger.warning(
        "Використовуються дефолтні ADMIN_PASSWORD/JWT_SECRET. "
        "На деплої обов'язково задайте свої значення."
    )
