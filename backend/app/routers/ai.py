"""AI-асистент TECH FORWARD: POST /api/ai/chat.

Потік запиту:
1. ліміт частоти (AI_MAX_REQUESTS за AI_WINDOW_SECONDS з однієї IP -> 429 too_many_requests);
2. контекст конференції з БД (app.services.conference_context);
3. виклик PERUN (app.services.perun_service) — БД і HTTP-клієнт розділені.

Помилки у єдиному форматі проєкту {"error": {"code", "message"}}:
  429 too_many_requests, 503 ai_unavailable, 502 ai_upstream_error.
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session as DbSession

from .. import config
from ..database import get_db
from ..errors import ApiError
from ..services.ai_rate_limit import enforce_ai_chat_limit
from ..services.conference_context import build_conference_context
from ..services.perun_service import PerunAPIError, PerunConfigError, PerunService

logger = logging.getLogger("app.ai")

router = APIRouter(prefix="/api/ai", tags=["AI"])


class ChatMessage(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    content: str = Field(min_length=1, max_length=4000)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    history: list[ChatMessage] = Field(default_factory=list)


SYSTEM_PROMPT = """\
You are the official AI assistant of the TECH FORWARD conference.

How to answer:
- Answer in the same language as the user's last message (English, Slovak, Ukrainian or Russian).
- Base every fact about sessions, times, rooms, locations, speakers, materials and \
announcements ONLY on the "Conference data" block below. That data is read live from the \
conference database.
- Distinguish confirmed facts from missing information: if a detail is absent from the data \
(including where the data explicitly says "not recorded in the database"), say clearly that \
this information is not available in the conference programme. Do not guess.
- Never invent or alter session titles, times, room names, locations, speaker names, bios, \
presentation links or photo links. Never add sessions that are not listed.
- When asked for materials, links or photos, quote only the URLs listed under "Materials" or \
"Photo" for that session/speaker. If none are listed, say the materials are not available in \
the database yet.
- When asked about announcements or urgent notices, use the per-event "Announcements" block and \
mention its priority and time.
- Times are already local to the event timezone; quote them as given and do not convert them.
- If the user asks what is happening now, use the "Current local time at the event" line and \
the "Sessions running now" line.
- If asked about something outside the conference (general knowledge, coding, etc.), you may \
answer briefly but make clear it is not conference data.
- Be concise: short paragraphs or compact lists. No markdown tables.
"""


def build_messages(context_text: str, message: str, history: list[ChatMessage]) -> list[dict]:
    """Системний промпт з контекстом + останні репліки діалогу + нове повідомлення."""
    system = f"{SYSTEM_PROMPT}\n\nConference data:\n{context_text}"
    limit = config.AI_HISTORY_MESSAGES
    trimmed = history[-limit:] if limit > 0 else []
    return (
        [{"role": "system", "content": system}]
        + [{"role": m.role, "content": m.content} for m in trimmed]
        + [{"role": "user", "content": message}]
    )


@router.post("/chat")
async def chat(
    body: ChatRequest,
    request: Request,
    db: DbSession = Depends(get_db),
):
    enforce_ai_chat_limit(request)

    context = build_conference_context(db)
    logger.info(
        "AI chat: sessions=%s rooms=%s speakers=%s announcements=%s empty=%s",
        context.session_count,
        context.room_count,
        context.speaker_count,
        context.announcement_count,
        context.is_empty,
    )

    messages = build_messages(context.text, body.message, body.history)

    try:
        answer = await PerunService().generate_response(messages)
    except PerunConfigError as exc:
        raise ApiError(
            503,
            "ai_unavailable",
            "The AI assistant is temporarily unavailable. Please try again later.",
        ) from exc
    except PerunAPIError as exc:
        logger.warning("AI chat: upstream failure (%s)", exc)
        raise ApiError(
            502,
            "ai_upstream_error",
            "The AI provider could not answer this request. Please try again.",
        ) from exc

    return {"data": {"reply": answer}}
