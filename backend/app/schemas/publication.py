"""Esquemas Pydantic para publicaciones."""

from pydantic import BaseModel
from typing import Optional
from datetime import datetime
import uuid


class PublicationBase(BaseModel):
    platform: str  # tiktok | instagram | youtube
    channel_id: Optional[str] = None
    scheduled_at: Optional[datetime] = None


class PublicationCreate(PublicationBase):
    clip_id: uuid.UUID


class PublicationRead(PublicationBase):
    id: uuid.UUID
    owner_id: uuid.UUID
    clip_id: uuid.UUID
    status: str
    postiz_post_id: Optional[str] = None
    platform_post_id: Optional[str] = None
    platform_post_url: Optional[str] = None
    error_message: Optional[str] = None
    error_code: Optional[str] = None
    published_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
