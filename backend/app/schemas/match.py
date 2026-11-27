"""Esquemas Pydantic para partidos."""

from pydantic import BaseModel
from typing import Optional
from datetime import datetime
import uuid


class MatchBase(BaseModel):
    name: str
    competition: Optional[str] = None
    match_date: Optional[datetime] = None
    venue: Optional[str] = None
    veo_match_id: Optional[str] = None
    veo_match_url: Optional[str] = None
    veo_team_home: Optional[str] = None
    veo_team_away: Optional[str] = None


class MatchCreate(MatchBase):
    pass


class MatchRead(MatchBase):
    id: uuid.UUID
    owner_id: uuid.UUID
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
