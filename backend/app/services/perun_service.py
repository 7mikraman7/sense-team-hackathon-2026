from __future__ import annotations

import logging

import httpx

from .. import config


logger = logging.getLogger(__name__)


class PerunError(Exception):
    """Базова помилка PERUN."""


class PerunConfigError(PerunError):
    """PERUN не налаштований (немає ключа, базової адреси або моделі)."""


class PerunAPIError(PerunError):
    """Провайдер недоступний, повернув помилку або некоректну відповідь."""


class PerunService:
    def __init__(self) -> None:
        self.api_key = config.PERUN_API_KEY
        self.base_url = config.PERUN_BASE_URL
        self.model = config.PERUN_MODEL
        self.timeout = config.PERUN_TIMEOUT_SECONDS

    def validate(self) -> None:
        """Перевіряє конфігурацію перед зверненням до провайдера."""
        missing = [
            name
            for name, value in (
                ("PERUN_API_KEY", self.api_key),
                ("PERUN_BASE_URL", self.base_url),
                ("PERUN_MODEL", self.model),
            )
            if not value
        ]
        if missing:
            logger.error("PERUN is not configured: missing %s", ", ".join(missing))
            raise PerunConfigError("The AI assistant is not configured on the server.")

    async def generate_response(
        self,
        messages: list[dict],
        temperature: float = 0.3,
    ) -> str:
        self.validate()

        url = f"{self.base_url}/chat/completions"
        payload = {
            "model": self.model,
            "messages": messages,
            "temperature": temperature,
        }
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(self.timeout)) as client:
                response = await client.post(url, headers=headers, json=payload)
        except httpx.TimeoutException as exc:
            logger.warning("PERUN request timed out after %ss", self.timeout)
            raise PerunAPIError("The AI provider timed out.") from exc
        except httpx.HTTPError as exc:
            logger.warning("PERUN connection failed: %s", type(exc).__name__)
            raise PerunAPIError("Could not reach the AI provider.") from exc

        if response.is_error:
            # Тіло може містити деталі провайдера: лише короткий фрагмент у логи,
            # ніколи у відповідь клієнту.
            logger.error(
                "PERUN returned HTTP %s: %s",
                response.status_code,
                response.text[:500],
            )
            raise PerunAPIError(f"The AI provider returned HTTP {response.status_code}.")

        try:
            data = response.json()
            answer = data["choices"][0]["message"]["content"]
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            logger.error("PERUN response has an unexpected shape")
            raise PerunAPIError("The AI provider returned an unexpected response.") from exc

        if not isinstance(answer, str) or not answer.strip():
            logger.error("PERUN returned an empty answer")
            raise PerunAPIError("The AI provider returned an empty answer.")

        return answer.strip()
