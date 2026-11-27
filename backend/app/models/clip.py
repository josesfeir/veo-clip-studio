"""Modelo de clip: un segmento de video extraído de un partido, listo para editar y publicar."""

import uuid
from sqlalchemy import String, ForeignKey, Integer, Text, Boolean, DateTime
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin


class Clip(Base, TimestampMixin):
    __tablename__ = "clips"

    id: Mapped[uuid.UUID] = mapped_column(
        primary_key=True, default=uuid.uuid4, server_default=func.gen_random_uuid()
    )

    owner_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    match_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("matches.id", ondelete="SET NULL"), nullable=True, index=True
    )

    # Metadatos del clip
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    template: Mapped[str] = mapped_column(String(50), default="highlight", nullable=False)  # goal | highlight | save

    # Archivos
    source_file_path: Mapped[str | None] = mapped_column(String(500), nullable=True)  # clip original importado de Veo
    processed_file_path: Mapped[str | None] = mapped_column(String(500), nullable=True)  # clip editado 9:16
    thumbnail_path: Mapped[str | None] = mapped_column(String(500), nullable=True)

    # Información de video (FFprobe)
    duration_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    fps: Mapped[float | None] = mapped_column(nullable=True)

    # Estado del procesamiento
    status: Mapped[str] = mapped_column(String(50), default="imported", nullable=False, index=True)
    # imported | processing | processed | error | approved | rejected | published

    # Opciones de edición (configuración del usuario)
    crop_mode: Mapped[str] = mapped_column(String(50), default="central", nullable=False)
    # central | configurable | dynamic | blurred-background
    slow_motion: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    add_music: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    add_text_overlay: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    # Revisión manual
    approved_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    approved_at: Mapped[DateTime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    review_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Relaciones
    owner: Mapped["User"] = relationship("User", back_populates="clips", foreign_keys=[owner_id])
    match: Mapped["Match | None"] = relationship("Match", back_populates="clips")
    approver: Mapped["User | None"] = relationship("User", foreign_keys=[approved_by])
    publications: Mapped[list["Publication"]] = relationship(
        "Publication", back_populates="clip", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<Clip(title={self.title!r}, status={self.status!r})>"
