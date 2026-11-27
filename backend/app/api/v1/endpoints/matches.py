"""Endpoints de partidos (Match): CRUD y listado."""

from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
import uuid

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.models.match import Match
from app.schemas.match import MatchCreate, MatchRead

router = APIRouter()


@router.post("/", response_model=MatchRead, status_code=status.HTTP_201_CREATED, tags=["matches"])
def create_match(match_in: MatchCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Crea un nuevo partido importado de Veo."""
    match = Match(
        owner_id=current_user.id,
        **match_in.model_dump(),
    )
    db.add(match)
    db.commit()
    db.refresh(match)
    return match


@router.get("/", response_model=List[MatchRead], tags=["matches"])
def list_matches(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    skip: int = 0,
    limit: int = 50,
):
    """Lista los partidos del usuario autenticado."""
    return (
        db.query(Match)
        .filter(Match.owner_id == current_user.id)
        .offset(skip)
        .limit(limit)
        .all()
    )


@router.get("/{match_id}", response_model=MatchRead, tags=["matches"])
def get_match(
    match_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Obtiene un partido por su ID."""
    match = db.query(Match).filter(Match.id == match_id, Match.owner_id == current_user.id).first()
    if not match:
        raise HTTPException(status_code=404, detail="Partido no encontrado")
    return match
