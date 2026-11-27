"""Servicio de publicación en redes sociales vía Postiz API.

Postiz es el gestor de redes sociales que conecta los canales de TikTok,
Instagram y YouTube del usuario. Este servicio:

1. Lista los canales conectados (GET /channels)
2. Sube un video y crea una publicación (POST /posts)
3. Consulta el estado de una publicación (GET /posts/{id})

Todas las peticiones autentican con la API key de Postiz en el header
`Authorization: Bearer <api_key>`.

NOTA: los endpoints exactos de la API pública de Postiz pueden variar según
la versión. Ajustar las URLs y payloads a la documentación oficial:
https://docs.postiz.com/public-api
"""

from __future__ import annotations

import httpx
from dataclasses import dataclass
from typing import Optional

from app.core.config import settings


@dataclass
class PostizChannel:
    id: str
    name: str
    platform: str  # tiktok | instagram | youtube
    connected: bool


@dataclass
class PostizPostResult:
    post_id: str
    status: str
    platform_post_id: Optional[str] = None
    platform_post_url: Optional[str] = None
    error: Optional[str] = None


class PostizService:
    def __init__(self):
        self.api_url = settings.postiz_api_url.rstrip("/")
        self.api_key = settings.postiz_api_key
        self.tiktok_channel_id = settings.postiz_tiktok_channel_id
        self.instagram_channel_id = settings.postiz_instagram_channel_id
        self.youtube_channel_id = settings.postiz_youtube_channel_id

    # ------------------------------------------------------------------
    # Cliente HTTP autenticado
    # ------------------------------------------------------------------
    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

    # ------------------------------------------------------------------
    # Canales
    # ------------------------------------------------------------------
    async def list_channels(self) -> list[PostizChannel]:
        """Lista los canales conectados en Postiz."""
        if not self.api_key:
            return []
        async with httpx.AsyncClient(timeout=30.0) as client:
            try:
                resp = await client.get(f"{self.api_url}/channels", headers=self._headers())
                resp.raise_for_status()
                data = resp.json()
                channels = []
                for item in data.get("data", data if isinstance(data, list) else []):
                    channels.append(
                        PostizChannel(
                            id=str(item.get("id", "")),
                            name=str(item.get("name", "")),
                            platform=str(item.get("platform", "")),
                            connected=bool(item.get("connected", True)),
                        )
                    )
                return channels
            except httpx.HTTPError:
                return []

    def get_channel_id(self, platform: str) -> Optional[str]:
        """Devuelve el ID de canal configurado para la plataforma."""
        mapping = {
            "tiktok": self.tiktok_channel_id,
            "instagram": self.instagram_channel_id,
            "youtube": self.youtube_channel_id,
        }
        return mapping.get(platform)

    # ------------------------------------------------------------------
    # Publicación
    # ------------------------------------------------------------------
    async def publish_video(
        self,
        platform: str,
        video_path: str,
        title: str,
        description: str = "",
        channel_id: Optional[str] = None,
        scheduled_at: Optional[str] = None,
    ) -> PostizPostResult:
        """Publica un video en la plataforma dada mediante Postiz.

        Devuelve un PostizPostResult con el estado de la publicación.
        """
        if not self.api_key:
            return PostizPostResult(
                post_id="", status="error", error="Postiz API key no configurada"
            )

        channel = channel_id or self.get_channel_id(platform)
        if not channel:
            return PostizPostResult(
                post_id="",
                status="error",
                error=f"No hay canal configurado para {platform}",
            )

        payload = {
            "channelId": channel,
            "platform": platform,
            "text": f"{title}\n{description}".strip(),
            "media": [{"type": "video", "path": video_path}],
        }
        if scheduled_at:
            payload["scheduledAt"] = scheduled_at

        async with httpx.AsyncClient(timeout=60.0) as client:
            try:
                resp = await client.post(
                    f"{self.api_url}/posts",
                    headers=self._headers(),
                    json=payload,
                )
                resp.raise_for_status()
                data = resp.json()
                return PostizPostResult(
                    post_id=str(data.get("id", data.get("postId", ""))),
                    status=str(data.get("status", "pending")),
                    platform_post_id=str(data.get("platformPostId", "")) or None,
                    platform_post_url=str(data.get("platformPostUrl", "")) or None,
                )
            except httpx.HTTPError as exc:
                return PostizPostResult(
                    post_id="",
                    status="error",
                    error=str(exc),
                )


# Instancia compartida
postiz_service = PostizService()
