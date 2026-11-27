"""Esquemas Pydantic para clips."""

from pydantic import BaseModel
from typing import Optional
from datetime import datetime
import uuid


class ClipBase(BaseModel):
    title: str
    description: Optional[str] = None
    template: str = "highlight"
    crop_mode: str = "central"
    slow_motion: bool = False
    add_music: bool = False
    add_text_overlay: bool = True


class ClipCreate(ClipBase):
    match_id: Optional[uuid.UUID] = None


class ClipUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    template: Optional[str] = None
    crop_mode: Optional[str] = None
    slow_motion: Optional[bool] = None
    add_music: Optional[bool] = None
    add_text_overlay: Optional[bool] = None
    status: Optional[str] = None
    review_notes: Optional[str] = None


class ClipRead(ClipBase):
    id: uuid.UUID
    owner_id: uuid.UUID
    match_id: Optional[uuid.UUID] = None
    source_file_path: Optional[str] = None
    processed_file_path: Optional[str] = None
    thumbnail_path: Optional[str] = None
    duration_seconds: Optional[int] = None
    width: Optional[int] = None
    height: Optional[int] = None
    fps: Optional[float] = None
    status: str
    approved_by: Optional[uuid.UUID] = None
    approved_at: Optional[datetime] = None
    review_notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
