"""Endpoints de clips: CRUD, revisión (aprobar/rechazar) y metadatos de edición."""

from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
import uuid

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.models.clip import Clip
from app.models.match import Match
from app.schemas.clip import ClipCreate, ClipRead, ClipUpdate

router = APIRouter()


@router.post("/", response_model=ClipRead, status_code=status.HTTP_201_CREATED, tags=["clips"])
def create_clip(clip_in: ClipCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Crea un nuevo clip asociado a un partido."""
    if clip_in.match_id:
        match = db.query(Match).filter(Match.id == clip_in.match_id, Match.owner_id == current_user.id).first()
        if not match:
            raise HTTPException(status_code=404, detail="Partido no encontrado")
    clip = Clip(
        owner_id=current_user.id,
        **clip_in.model_dump(exclude={"match_id"}),
        match_id=clip_in.match_id,
        status="imported",
    )
    db.add(clip)
    db.commit()
    db.refresh(clip)
    return clip


@router.get("/", response_model=List[ClipRead], tags=["clips"])
def list_clips(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    skip: int = 0,
    limit: int = 100,
    status_filter: str | None = None,
):
    """Lista los clips del usuario, opcionalmente filtrados por estado."""
    query = db.query(Clip).filter(Clip.owner_id == current_user.id)
    if status_filter:
        query = query.filter(Clip.status == status_filter)
    return query.offset(skip).limit(limit).all()


@router.get("/{clip_id}", response_model=ClipRead, tags=["clips"])
def get_clip(
    clip_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Obtiene un clip por su ID."""
    clip = db.query(Clip).filter(Clip.id == clip_id, Clip.owner_id == current_user.id).first()
    if not clip:
        raise HTTPException(status_code=404, detail="Clip no encontrado")
    return clip


@router.patch("/{clip_id}", response_model=ClipRead, tags=["clips"])
def update_clip(
    clip_id: uuid.UUID,
    clip_in: ClipUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Actualiza metadatos de edición y opciones de un clip."""
    clip = db.query(Clip).filter(Clip.id == clip_id, Clip.owner_id == current_user.id).first()
    if not clip:
        raise HTTPException(status_code=404, detail="Clip no encontrado")
    for field, value in clip_in.model_dump(exclude_unset=True).items():
        setattr(clip, field, value)
    db.commit()
    db.refresh(clip)
    return clip


@router.post("/{clip_id}/approve", response_model=ClipRead, tags=["clips"])
def approve_clip(
    clip_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Aprueba un clip para publicación (revisión manual)."""
    from datetime import datetime, timezone
    clip = db.query(Clip).filter(Clip.id == clip_id, Clip.owner_id == current_user.id).first()
    if not clip:
        raise HTTPException(status_code=404, detail="Clip no encontrado")
    clip.status = "approved"
    clip.approved_by = current_user.id
    clip.approved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(clip)
    return clip


@router.post("/{clip_id}/reject", response_model=ClipRead, tags=["clips"])
def reject_clip(
    clip_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Rechaza un clip (no se publicará)."""
    clip = db.query(Clip).filter(Clip.id == clip_id, Clip.owner_id == current_user.id).first()
    if not clip:
        raise HTTPException(status_code=404, detail="Clip no encontrado")
    clip.status = "rejected"
    db.commit()
    db.refresh(clip)
    return clip
