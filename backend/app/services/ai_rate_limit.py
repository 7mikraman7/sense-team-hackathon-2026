"""Обмеження частоти запитів до AI-асистента.

Використовує командний SlidingWindowLimiter (app.ratelimit). Лічильник окремий від
login_limiter з app.security, тому ліміт входу в адмінку не змінюється.
IP визначається через security.client_key, тобто TRUST_PROXY враховується так само,
як для входу в адмінку: X-Forwarded-For ігнорується, якщо TRUST_PROXY=false.
"""
from fastapi import Request

from .. import config
from ..errors import ApiError
from ..ratelimit import SlidingWindowLimiter
from ..security import client_key

ai_chat_limiter = SlidingWindowLimiter(
    config.AI_MAX_REQUESTS, config.AI_WINDOW_SECONDS
)


def enforce_ai_chat_limit(request: Request) -> None:
    """Фіксує запит у вікні; після ліміту -> 429 too_many_requests.

    Викликається всередині хендлера (як у /api/admin/login), щоб некоректні
    тіла (422) не витрачали квоту.
    """
    wait = ai_chat_limiter.hit(client_key(request))
    if wait:
        raise ApiError(
            429,
            "too_many_requests",
            f"Too many AI requests. Try again in {wait} seconds.",
            headers={"Retry-After": str(wait)},
        )
