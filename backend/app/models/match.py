"""Modelo de partido (Match): un encuentro de fútbol importado de Veo."""

import uuid
from sqlalchemy import String, ForeignKey, DateTime
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin


class Match(Base, TimestampMixin):
    __tablename__ = "matches"

    id: Mapped[uuid.UUID] = mapped_column(
        primary_key=True, default=uuid.uuid4, server_default=func.gen_random_uuid()
    )

    owner_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )

    # Datos del partido
    name: Mapped[str] = mapped_column(String(255), nullable=False)  # ej. "Real Madrid - Barcelona"
    competition: Mapped[str | None] = mapped_column(String(100), nullable=True)
    match_date: Mapped[DateTime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    venue: Mapped[str | None] = mapped_column(String(255), nullable=True)

    # Veo
    veo_match_id: Mapped[str | None] = mapped_column(String(100), nullable=True, index=True)
    veo_match_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    veo_team_home: Mapped[str | None] = mapped_column(String(100), nullable=True)
    veo_team_away: Mapped[str | None] = mapped_column(String(100), nullable=True)

    # Relaciones
    owner: Mapped["User"] = relationship("User", back_populates="matches")
    clips: Mapped[list["Clip"]] = relationship(
        "Clip", back_populates="match", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<Match(name={self.name!r})>"
