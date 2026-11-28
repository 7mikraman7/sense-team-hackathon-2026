"""Схеми вхідних даних (тіла POST/PUT)."""
from datetime import date, datetime
from typing import Literal
from urllib.parse import urlparse

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


def clean_http_url(value):
    """Порожнє -> None. Дозволені лише http:// і https:// з хостом.
    Це захищає від посилань типу javascript:... або data:..., якщо фронтенд виведе їх як <a href>."""
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError("must be a string")
    value = value.strip()
    if not value:
        return None
    if len(value) > 500:
        raise ValueError("URL is too long (max 500 characters)")
    parsed = urlparse(value)
    if parsed.scheme.lower() not in ("http", "https") or not parsed.netloc:
        raise ValueError("must be an http:// or https:// URL")
    return value


class _In(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class EventIn(_In):
    name: str = Field(min_length=1, max_length=200)
    start_date: date
    end_date: date
    timezone: str = "Europe/Prague"
    location: str | None = None

    @model_validator(mode="after")
    def _dates(self):
        if self.end_date < self.start_date:
            raise ValueError("end_date must not be before start_date")
        return self


class RoomIn(_In):
    name: str = Field(min_length=1, max_length=200)
    location: str | None = None
    event_id: int


class SpeakerIn(_In):
    name: str = Field(min_length=1, max_length=200)
    bio: str | None = None
    photo_url: str | None = None

    @field_validator("photo_url", mode="before")
    @classmethod
    def _check_photo_url(cls, v):
        return clean_http_url(v)


class SessionIn(_In):
    title: str = Field(min_length=1, max_length=300)
    description: str | None = None
    start_time: datetime
    end_time: datetime
    room_id: int
    speaker_id: int | None = None
    event_id: int
    presentation_url: str | None = None
    photos_url: str | None = None

    @field_validator("presentation_url", "photos_url", mode="before")
    @classmethod
    def _check_urls(cls, v):
        return clean_http_url(v)


class LoginIn(_In):
    username: str
    password: str


class FavoriteIn(_In):
    user_id: str = Field(min_length=1, max_length=100)
    session_id: int


class AnnouncementIn(_In):
    event_id: int
    title: str = Field(min_length=1, max_length=200)
    message: str = Field(min_length=1)
    priority: Literal["normal", "important", "urgent"] = "normal"
