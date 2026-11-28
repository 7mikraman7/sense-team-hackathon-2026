
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from .. import config
from ..services.perun_service import PerunService, PerunAPIError


router = APIRouter(prefix="/api/ai", tags=["AI"])


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)


@router.post("/chat")
async def chat(request: ChatRequest):

    try:
        perun = PerunService()

        answer = await perun.generate_response(
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are the AI assistant of the TECH FORWARD event. "
                        "Be helpful, concise and answer in the same language "
                        "as the user. If you do not know something, say so."
                    ),
                },
                {
                    "role": "user",
                    "content": request.message,
                },
            ]
        )

        return {"data": {"reply": answer}}

    except PerunAPIError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
