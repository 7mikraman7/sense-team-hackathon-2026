
import logging

import httpx

from .. import config


logger = logging.getLogger(__name__)


class PerunAPIError(Exception):
    """Raised when a request to the PERUN API fails."""


class PerunService:
    def __init__(self):
        self.api_key = config.PERUN_API_KEY
        self.base_url = config.PERUN_BASE_URL
        self.model = config.PERUN_MODEL

        if not self.api_key:
            raise RuntimeError("PERUN_API_KEY is not configured")

        if not self.base_url:
            raise RuntimeError("PERUN_BASE_URL is not configured")

        if not self.model:
            raise RuntimeError("PERUN_MODEL is not configured")

    async def generate_response(
        self,
        messages: list[dict],
        temperature: float = 0.4,
    ) -> str:
        url = f"{self.base_url}/chat/completions"

        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

        payload = {
            "model": self.model,
            "messages": messages,
            "temperature": temperature,
        }

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(
                    url,
                    headers=headers,
                    json=payload,
                )

            if response.is_error:
                logger.error(
                    "PERUN API error: status=%s body=%s",
                    response.status_code,
                    response.text[:1000],
                )
                raise PerunAPIError(
                    f"PERUN API returned HTTP {response.status_code}"
                )

            result = response.json()
            answer = result["choices"][0]["message"]["content"]

            if not isinstance(answer, str) or not answer.strip():
                raise PerunAPIError("PERUN returned an empty response")

            return answer.strip()

        except httpx.TimeoutException as exc:
            raise PerunAPIError("PERUN API request timed out") from exc

        except httpx.HTTPError as exc:
            raise PerunAPIError("Could not connect to PERUN API") from exc

        except (KeyError, IndexError, TypeError, ValueError) as exc:
            raise PerunAPIError(
                "Unexpected response format from PERUN API"
            ) from exc
