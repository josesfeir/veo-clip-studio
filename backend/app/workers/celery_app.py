"""Aplicación Celery para tareas en segundo plano.

Tareas:
- importar_clip_veo: descarga un clip de Veo y lo guarda en storage
- procesar_clip: convierte un clip a formato vertical 9:16 con FFmpeg
- publicar_clip: publica un clip aprobado en redes sociales vía Postiz
"""

from celery import Celery

from app.core.config import settings

celery_app = Celery(
    "veo_clip_studio",
    broker=settings.celery_broker_url,
    backend=settings.celery_result_backend,
    include=["app.workers.tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    task_time_limit=3600,  # 1 hora máximo por tarea
    worker_max_tasks_per_child=10,
)
