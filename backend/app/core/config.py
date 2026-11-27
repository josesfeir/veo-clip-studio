"""Configuración de la aplicación vía variables de entorno (Pydantic Settings)."""

from functools import lru_cache
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # App
    app_name: str = "veo-clip-studio"
    app_env: str = "development"
    app_debug: bool = True
    app_secret_key: str = "change-me-in-production"
    app_host: str = "0.0.0.0"
    app_port: int = 8000
    frontend_url: str = "http://localhost:3000"
    backend_url: str = "http://localhost:8000"

    # PostgreSQL
    postgres_user: str = "veo_user"
    postgres_password: str = "veo_password"
    postgres_db: str = "veo_clip_studio"
    postgres_host: str = "db"
    postgres_port: int = 5432
    database_url: str = (
        "postgresql+psycopg2://veo_user:veo_password@db:5432/veo_clip_studio"
    )

    # Redis + Celery
    redis_url: str = "redis://redis:6379/0"
    celery_broker_url: str = "redis://redis:6379/0"
    celery_result_backend: str = "redis://redis:6379/0"

    # Veo (importación)
    veo_base_url: str = "https://app.veo.co"
    veo_email: str = ""
    veo_session_dir: str = "/app/storage/veo-session"

    # Postiz (publicación)
    postiz_api_url: str = "https://api.postiz.com"
    postiz_api_key: str = ""
    postiz_tiktok_channel_id: str = ""
    postiz_instagram_channel_id: str = ""
    postiz_youtube_channel_id: str = ""

    # FFmpeg
    ffmpeg_bin: str = "ffmpeg"
    ffprobe_bin: str = "ffprobe"
    storage_path: str = "/app/storage"
    clips_path: str = "/app/storage/clips"
    exports_path: str = "/app/storage/exports"
    uploads_path: str = "/app/storage/uploads"

    # Remotion
    remotion_render_url: str = "http://remotion:3001"

    # Claude / Anthropic (IA para edición de video)
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-3-5-sonnet-20241022"

    # Seguridad
    encryption_key: str = "change-me-32-byte-encryption-key"
    session_timeout_hours: int = 24

    model_config = {
        "env_file": ".env",
        "env_file_encoding": "utf-8",
        "extra": "ignore",
    }


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
