"""Modelo de publicación: estado de envío de un clip a una red social vía Postiz."""

import uuid
from sqlalchemy import String, ForeignKey, Integer, Text, DateTime
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin


class Publication(Base, TimestampMixin):
    __tablename__ = "publications"

    id: Mapped[uuid.UUID] = mapped_column(
        primary_key=True, default=uuid.uuid4, server_default=func.gen_random_uuid()
    )

    owner_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    clip_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("clips.id", ondelete="CASCADE"), nullable=False, index=True
    )

    # Plataforma destino
    platform: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    # tiktok | instagram | youtube

    # Canal de Postiz
    channel_id: Mapped[str | None] = mapped_column(String(100), nullable=True)

    # Estado de publicación
    status: Mapped[str] = mapped_column(String(50), default="pending", nullable=False, index=True)
    # pending | sending | published | error | scheduled

    scheduled_at: Mapped[DateTime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    published_at: Mapped[DateTime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # Identificadores externos
    postiz_post_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    platform_post_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    platform_post_url: Mapped[str | None] = mapped_column(String(500), nullable=True)

    # Errores
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    error_code: Mapped[str | None] = mapped_column(String(50), nullable=True)

    # Relaciones
    owner: Mapped["User"] = relationship("User", back_populates="publications")
    clip: Mapped["Clip"] = relationship("Clip", back_populates="publications")

    def __repr__(self) -> str:
        return f"<Publication(platform={self.platform!r}, status={self.status!r})>"
