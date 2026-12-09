from __future__ import annotations

import uuid
from typing import Generic, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")


class Meta(BaseModel):
    request_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    next_cursor: str | None = None


class Envelope(BaseModel, Generic[T]):
    data: T
    meta: Meta = Field(default_factory=Meta)


def ok(data: T, next_cursor: str | None = None, request_id: str | None = None) -> dict:
    return {
        "data": data,
        "meta": {
            "request_id": request_id or str(uuid.uuid4()),
            "next_cursor": next_cursor,
        },
    }
