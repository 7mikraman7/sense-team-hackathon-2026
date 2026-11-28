import hmac
import math
import threading
import time
from collections import deque

import jwt
from fastapi import Header, Request

from . import config
from .errors import ApiError

ALGORITHM = "HS256"


def check_credentials(username: str, password: str) -> bool:
    # hmac.compare_digest — порівняння за сталий час
    return hmac.compare_digest(
        username.encode(), config.ADMIN_USERNAME.encode()
    ) & hmac.compare_digest(password.encode(), config.ADMIN_PASSWORD.encode())


def create_token(username: str) -> str:
    now = int(time.time())
    payload = {"sub": username, "iat": now, "exp": now + config.JWT_EXPIRE_SECONDS}
    return jwt.encode(payload, config.JWT_SECRET, algorithm=ALGORITHM)


def require_admin(authorization: str | None = Header(default=None)) -> str:
    """Залежність для адмін-ендпоінтів: перевіряє заголовок Authorization: Bearer <token>."""
    unauthorized = ApiError(401, "unauthorized", "Invalid or missing token")
    if not authorization or not authorization.lower().startswith("bearer "):
        raise unauthorized
    token = authorization[7:].strip()
    try:
        payload = jwt.decode(token, config.JWT_SECRET, algorithms=[ALGORITHM])
    except jwt.PyJWTError:
        raise unauthorized
    return payload.get("sub", "")


class LoginLimiter:
    """Рахує НЕВДАЛІ спроби входу за ключем (IP) у ковзному вікні. Пам'ять процесу:
    після перезапуску лічильники скидаються, а при кількох процесах кожен рахує окремо.
    Для хакатону цього достатньо."""

    MAX_KEYS = 10_000  # захист від розростання пам'яті

    def __init__(self, max_attempts: int, window_seconds: int, time_fn=time.monotonic):
        self.max_attempts = max_attempts
        self.window = window_seconds
        self._now = time_fn
        self._fails: dict[str, deque] = {}
        self._lock = threading.Lock()

    def _purge(self, key: str, now: float) -> deque:
        q = self._fails.setdefault(key, deque())
        while q and now - q[0] >= self.window:
            q.popleft()
        return q

    def retry_after(self, key: str) -> int:
        """0, якщо вхід дозволений; інакше скільки секунд чекати."""
        with self._lock:
            now = self._now()
            q = self._purge(key, now)
            if len(q) < self.max_attempts:
                if not q:
                    self._fails.pop(key, None)
                return 0
            return max(1, math.ceil(self.window - (now - q[0])))

    def record_failure(self, key: str) -> None:
        with self._lock:
            now = self._now()
            if len(self._fails) >= self.MAX_KEYS:
                self._fails = {k: q for k, q in self._fails.items() if q and now - q[-1] < self.window}
            self._purge(key, now).append(now)

    def reset(self, key: str | None = None) -> None:
        with self._lock:
            if key is None:
                self._fails.clear()
            else:
                self._fails.pop(key, None)


login_limiter = LoginLimiter(config.LOGIN_MAX_ATTEMPTS, config.LOGIN_WINDOW_SECONDS)


def client_key(request: Request) -> str:
    """IP клієнта. За reverse-proxy (TRUST_PROXY=true) беремо ОСТАННЮ адресу з X-Forwarded-For,
    її дописав наш проксі; ліві адреси клієнт може підробити."""
    if config.TRUST_PROXY:
        forwarded = request.headers.get("x-forwarded-for", "")
        parts = [p.strip() for p in forwarded.split(",") if p.strip()]
        if parts:
            return parts[-1]
    return request.client.host if request.client else "unknown"
