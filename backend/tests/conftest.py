"""Спільне налаштування тестів: env для app.config ДО імпорту застосунку.

app.config читає змінні середовища один раз при імпорті, тому всі тестові
модулі мають бачити тимчасову БД і фікстури. Значення збігаються з тими,
що задає test_api.py, щоб поведінка існуючих тестів не змінилася.
"""
import os
import tempfile

_TMP = tempfile.mkdtemp()

os.environ["DATABASE_URL"] = f"sqlite:///{_TMP}/test.db"
os.environ["ADMIN_USERNAME"] = "admin"
os.environ["ADMIN_PASSWORD"] = "secret"
os.environ["JWT_SECRET"] = "test-secret-test-secret-test-secret-0123456789"
os.environ["SEED_FILE"] = os.path.join(
    os.path.dirname(__file__), "fixtures", "techforward_sample.json"
)
# PERUN ніколи не викликається у тестах по-справжньому (лише мокається),
# але валідна конфігурація потрібна для перевірки «налаштовано/не налаштовано».
os.environ.setdefault("PERUN_API_KEY", "test-perun-key-not-real")
os.environ.setdefault("PERUN_BASE_URL", "https://perun.invalid/v1")
os.environ.setdefault("PERUN_MODEL", "deepseek-v4.1-flash-1017")
