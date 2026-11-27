"""Endpoints de publicaciones: crear, listar y consultar estado de publicación."""

from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
import uuid

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.models.clip import Clip
from app.models.publication import Publication
from app.schemas.publication import PublicationCreate, PublicationRead

router = APIRouter()


@router.post("/", response_model=PublicationRead, status_code=status.HTTP_201_CREATED, tags=["publications"])
def create_publication(
    pub_in: PublicationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Crea una solicitud de publicación de un clip en una red social vía Postiz."""
    clip = db.query(Clip).filter(Clip.id == pub_in.clip_id, Clip.owner_id == current_user.id).first()
    if not clip:
        raise HTTPException(status_code=404, detail="Clip no encontrado")
    if clip.status != "approved":
        raise HTTPException(status_code=400, detail="El clip debe estar aprobado antes de publicarse")

    publication = Publication(
        owner_id=current_user.id,
        clip_id=pub_in.clip_id,
        platform=pub_in.platform,
        channel_id=pub_in.channel_id,
        scheduled_at=pub_in.scheduled_at,
        status="pending",
    )
    db.add(publication)
    db.commit()
    db.refresh(publication)
    return publication


@router.get("/", response_model=List[PublicationRead], tags=["publications"])
def list_publications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    skip: int = 0,
    limit: int = 100,
    platform: str | None = None,
    status_filter: str | None = None,
):
    """Lista las publicaciones del usuario, con filtros opcionales por plataforma y estado."""
    query = db.query(Publication).filter(Publication.owner_id == current_user.id)
    if platform:
        query = query.filter(Publication.platform == platform)
    if status_filter:
        query = query.filter(Publication.status == status_filter)
    return query.offset(skip).limit(limit).all()


@router.get("/{publication_id}", response_model=PublicationRead, tags=["publications"])
def get_publication(
    publication_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Obtiene una publicación por su ID."""
    publication = (
        db.query(Publication)
        .filter(Publication.id == publication_id, Publication.owner_id == current_user.id)
        .first()
    )
    if not publication:
        raise HTTPException(status_code=404, detail="Publicación no encontrada")
    return publication
