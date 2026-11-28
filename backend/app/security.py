import hmac
import time

import jwt
from fastapi import Header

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
