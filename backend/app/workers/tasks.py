"""Tareas Celery de Veo Clip Studio.

Cada tarea es idempotente y actualiza el estado de la base de datos para que
el frontend pueda consultar el progreso.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone
from pathlib import Path
import uuid

from app.core.config import settings
from app.core.database import SessionLocal
from app.models.clip import Clip
from app.models.publication import Publication
from app.services.video_service import video_service
from app.services.veo_service import veo_service
from app.services.postiz_service import postiz_service
from app.services.claude_service import claude_service
from app.workers.celery_app import celery_app

logger = logging.getLogger("veo.workers")


def _db():
    return SessionLocal()


# ----------------------------------------------------------------------
# Tarea: importar clip desde Veo
# ----------------------------------------------------------------------
@celery_app.task(bind=True, name="app.workers.tasks.importar_clip_veo")
def importar_clip_veo(self, clip_id: str, veo_clip_url: str, output_dir: str):
    """Descarga un clip de Veo y guarda el archivo localmente."""
    import uuid
    from sqlalchemy import update

    db = _db()
    try:
        clip = db.query(Clip).filter(Clip.id == clip_id).first()
        if not clip:
            logger.error("Clip %s no encontrado", clip_id)
            return {"status": "error", "error": "Clip no encontrado"}

        clip.status = "processing"
        db.commit()

        # Descargar con VeoService (Playwright)
        downloaded = veo_service.download_clip(veo_clip_url, output_dir)
        if not downloaded:
            clip.status = "error"
            db.commit()
            return {"status": "error", "error": "Fallo al descargar clip de Veo"}

        clip.source_file_path = downloaded
        clip.status = "imported"
        db.commit()
        return {"status": "imported", "file": downloaded}
    except Exception as exc:  # noqa: BLE001
        logger.exception("Error importando clip de Veo")
        try:
            clip = db.query(Clip).filter(Clip.id == clip_id).first()
            if clip:
                clip.status = "error"
                db.commit()
        except Exception:
            pass
        return {"status": "error", "error": str(exc)}
    finally:
        db.close()


# ----------------------------------------------------------------------
# Tarea: procesar clip (convertir a 9:16 con FFmpeg)
# ----------------------------------------------------------------------
@celery_app.task(bind=True, name="app.workers.tasks.procesar_clip")
def procesar_clip(self, clip_id: str):
    """Convierte un clip importado a formato vertical 9:16."""
    db = _db()
    try:
        clip = db.query(Clip).filter(Clip.id == clip_id).first()
        if not clip:
            logger.error("Clip %s no encontrado", clip_id)
            return {"status": "error", "error": "Clip no encontrado"}

        if not clip.source_file_path:
            clip.status = "error"
            db.commit()
            return {"status": "error", "error": "Clip sin archivo de origen"}

        clip.status = "processing"
        db.commit()

        # Asegurar que el output esté en exports
        out_name = Path(clip.source_file_path).stem + "_vertical.mp4"
        output_path = str(Path(settings.exports_path) / out_name)

        text = clip.title if clip.add_text_overlay else None
        video_service.to_vertical_9_16(
            input_path=clip.source_file_path,
            output_path=output_path,
            crop_mode=clip.crop_mode,
            slow_motion=clip.slow_motion,
            add_text_overlay=clip.add_text_overlay,
            text=text,
        )

        # Generar miniatura
        thumb_path = output_path.rsplit(".", 1)[0] + ".jpg"
        video_service.generate_thumbnail(output_path, thumb_path)

        # Actualizar metadatos
        info = video_service.probe(output_path)
        clip.processed_file_path = output_path
        clip.thumbnail_path = thumb_path
        clip.duration_seconds = int(info.duration) if info.duration else None
        clip.width = info.width
        clip.height = info.height
        clip.fps = info.fps
        clip.status = "processed"
        db.commit()

        return {
            "status": "processed",
            "file": output_path,
            "thumbnail": thumb_path,
        }
    except Exception as exc:  # noqa: BLE001
        logger.exception("Error procesando clip")
        try:
            clip = db.query(Clip).filter(Clip.id == clip_id).first()
            if clip:
                clip.status = "error"
                db.commit()
        except Exception:
            pass
        return {"status": "error", "error": str(exc)}
    finally:
        db.close()


# ----------------------------------------------------------------------
# Tarea: publicar clip en redes sociales (Postiz)
# ----------------------------------------------------------------------
@celery_app.task(bind=True, name="app.workers.tasks.publicar_clip")
def publicar_clip(self, publication_id: str):
    """Publica un clip aprobado en una red social vía Postiz."""
    db = _db()
    try:
        publication = (
            db.query(Publication).filter(Publication.id == publication_id).first()
        )
        if not publication:
            logger.error("Publicación %s no encontrada", publication_id)
            return {"status": "error", "error": "Publicación no encontrada"}

        clip = db.query(Clip).filter(Clip.id == publication.clip_id).first()
        if not clip or not clip.processed_file_path:
            publication.status = "error"
            publication.error_message = "Clip no tiene video procesado"
            db.commit()
            return {"status": "error", "error": "Clip sin video procesado"}

        publication.status = "sending"
        db.commit()

        result = asyncio.run(
            postiz_service.publish_video(
                platform=publication.platform,
                video_path=clip.processed_file_path,
                title=clip.title,
                description=clip.description or "",
                channel_id=publication.channel_id,
                scheduled_at=publication.scheduled_at.isoformat()
                if publication.scheduled_at
                else None,
            )
        )

        if result.error:
            publication.status = "error"
            publication.error_message = result.error
            publication.error_code = "postiz_error"
            db.commit()
            return {"status": "error", "error": result.error}

        publication.status = "published"
        publication.postiz_post_id = result.post_id
        publication.platform_post_id = result.platform_post_id
        publication.platform_post_url = result.platform_post_url
        publication.published_at = datetime.now(timezone.utc)
        db.commit()

        return {"status": "published", "post_id": result.post_id}
    except Exception as exc:  # noqa: BLE001
        logger.exception("Error publicando clip")
        try:
            publication = (
                db.query(Publication).filter(Publication.id == publication_id).first()
            )
            if publication:
                publication.status = "error"
                publication.error_message = str(exc)
                db.commit()
        except Exception:
            pass
        return {"status": "error", "error": str(exc)}
    finally:
        db.close()


# ----------------------------------------------------------------------
# Tarea: sugerir mejoras de IA para un clip (título, descripción, plantilla)
# ----------------------------------------------------------------------
@celery_app.task(bind=True, name="app.workers.tasks.ia_enhance_clip")
def ia_enhance_clip(self, clip_id: str):
    """Usa Claude para sugerir metadatos y configuración de edición de un clip."""
    from app.core.database import SessionLocal
    from app.models.clip import Clip

    db = SessionLocal()
    try:
        clip = db.query(Clip).filter(Clip.id == clip_id).first()
        if not clip:
            logger.error("Clip %s no encontrado para IA", clip_id)
            return {"status": "error", "error": "Clip no encontrado"}

        result = claude_service.enhance_clip_metadata(
            clip_title=clip.title,
            clip_description=clip.description,
            template=clip.template,
            crop_mode=clip.crop_mode,
            slow_motion=clip.slow_motion,
        )

        # Aplicar sugerencias al clip
        clip.title = result.get("title", clip.title)
        clip.description = result.get("description", clip.description)
        clip.template = result.get("template", clip.template)
        clip.crop_mode = result.get("crop_mode", clip.crop_mode)
        clip.slow_motion = bool(result.get("slow_motion", clip.slow_motion))
        db.commit()

        return {
            "status": "done",
            "clip_id": str(clip_id),
            "title": clip.title,
            "description": clip.description,
            "template": clip.template,
            "crop_mode": clip.crop_mode,
            "slow_motion": clip.slow_motion,
            "reasoning": result.get("reasoning", ""),
        }
    except Exception as exc:  # noqa: BLE001
        logger.exception("Error mejorando clip con IA")
        return {"status": "error", "error": str(exc)}
    finally:
        db.close()
