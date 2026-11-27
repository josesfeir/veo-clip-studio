"""Servicio de IA con Claude (Anthropic) para edición asistida de video.

Proporciona:
- Sugerencia de puntos de corte (timestamp) basados en duración y tipo de contenido
- Generación de título y descripción para publicación en redes sociales
- Recomendación de plantilla Remotion según el tipo de jugada (gol, parada, jugada destacada)
"""

from __future__ import annotations

import json
import logging
from typing import Any

import anthropic

from app.core.config import settings

logger = logging.getLogger("veo.claude")


class ClaudeService:
    """Wrapper ligero sobre el SDK de Anthropic para generar sugerencias de edición."""

    def __init__(self):
        self.api_key = settings.anthropic_api_key
        self.model = settings.anthropic_model
        self._client: anthropic.Anthropic | None = None

    @property
    def client(self) -> anthropic.Anthropic:
        if self._client is None:
            if not self.api_key:
                raise RuntimeError("ANTHROPIC_API_KEY no configurada")
            self._client = anthropic.Anthropic(api_key=self.api_key)
        return self._client

    # ------------------------------------------------------------------
    # Utilidad interna: llamada a Claude con JSON estricto
    # ------------------------------------------------------------------
    def _ask_json(self, system_prompt: str, user_prompt: str) -> dict[str, Any]:
        """Envía un prompt a Claude y espera un objeto JSON válido en la respuesta."""
        try:
            message = self.client.messages.create(
                model=self.model,
                max_tokens=1024,
                temperature=0.3,
                system=system_prompt,
                messages=[
                    {
                        "role": "user",
                        "content": user_prompt,
                    }
                ],
            )
            text = "".join(
                block.text for block in message.content if block.type == "text"
            )
            # Extraer bloque JSON si viene envuelto en markdown
            start = text.find("{")
            end = text.rfind("}")
            if start == -1 or end == -1:
                raise ValueError("No se encontró JSON en la respuesta de Claude")
            return json.loads(text[start : end + 1])
        except Exception as exc:  # noqa: BLE001
            logger.exception("Error llamando a Claude API")
            raise RuntimeError(f"IA no disponible: {exc}") from exc

    # ------------------------------------------------------------------
    # Sugerencias de edición
    # ------------------------------------------------------------------
    def suggest_cut_points(
        self,
        duration_seconds: int | float,
        template: str = "highlight",
        sport: str = "futbol",
    ) -> dict[str, Any]:
        """Sugiere intervalos de tiempo (start, end) para recortar el video.

        Devuelve un dict con claves: cuts (lista de {start, end, reason}).
        """
        system_prompt = (
            "Eres un experto editor de video deportivo. "
            "Dada la duración de un clip y el tipo de plantilla, sugiere puntos de corte "
            "para extraer los momentos más emocionantes en formato vertical 9:16. "
            "Responde SOLO con JSON válido, sin explicaciones adicionales. "
            'Formato: {"cuts": [{"start": <segundos>, "end": <segundos>, "reason": "<texto>"}]}'
        )
        user_prompt = (
            f"Duración del video: {duration_seconds} segundos\n"
            f"Plantilla: {template}\n"
            f"Deporte: {sport}\n"
            "Sugiere entre 1 y 3 cortes que capturen los mejores momentos para redes sociales."
        )
        return self._ask_json(system_prompt, user_prompt)

    def generate_title_and_description(
        self,
        title: str,
        template: str = "highlight",
        platform: str = "tiktok",
        match_name: str | None = None,
        competition: str | None = None,
    ) -> dict[str, Any]:
        """Genera título y descripción optimizados para publicar en redes sociales."""
        system_prompt = (
            "Eres un community manager experto en contenido deportivo vertical. "
            "Dado un título de clip, plantilla y plataforma, genera un título atractivo "
            "y una descripción con hashtags relevantes. "
            "Responde SOLO con JSON válido. "
            'Formato: {"title": "<título>", "description": "<descripción con hashtags>"}'
        )
        contexto = f"Partido: {match_name}" if match_name else ""
        if competition:
            contexto += f" | Competición: {competition}"
        user_prompt = (
            f"Título original: {title}\n"
            f"Plantilla: {template}\n"
            f"Plataforma: {platform}\n"
            f"{contexto}\n"
            "Crea un título corto y pegadizo y una descripción con emojis y hashtags."
        )
        return self._ask_json(system_prompt, user_prompt)

    def recommend_template(
        self,
        action_type: str,
        sport: str = "futbol",
    ) -> dict[str, Any]:
        """Recomienda una plantilla Remotion (goal | highlight | save) según el tipo de acción."""
        system_prompt = (
            "Eres un experto en plantillas de video deportivo para redes sociales. "
            "Dado el tipo de acción (gol, parada, jugada destacada, etc.) y el deporte, "
            "recomienda la plantilla más adecuada entre: goal, highlight, save. "
            "Responde SOLO con JSON válido. "
            'Formato: {"template": "<plantilla>", "reason": "<justificación>"}'
        )
        user_prompt = (
            f"Tipo de acción: {action_type}\n"
            f"Deporte: {sport}\n"
            "Recomienda la plantilla más adecuada y explica por qué."
        )
        return self._ask_json(system_prompt, user_prompt)

    def enhance_clip_metadata(
        self,
        clip_title: str,
        clip_description: str | None,
        template: str,
        crop_mode: str,
        slow_motion: bool,
    ) -> dict[str, Any]:
        """Sugiere mejoras de metadatos y configuración de edición para un clip."""
        system_prompt = (
            "Eres un editor de video asistido por IA para contenido deportivo vertical. "
            "Dado un clip con sus metadatos actuales, sugiere mejoras: "
            "título, descripción, plantilla, modo de recorte y si aplicar cámara lenta. "
            "Responde SOLO con JSON válido. "
            'Formato: {"title": "<...>", "description": "<...>", "template": "<...>", "crop_mode": "<...>", "slow_motion": <bool>, "reasoning": "<...>"}'
        )
        user_prompt = (
            f"Título actual: {clip_title}\n"
            f"Descripción actual: {clip_description or '(sin descripción)'}\n"
            f"Plantilla actual: {template}\n"
            f"Modo de recorte actual: {crop_mode}\n"
            f"Cámara lenta actual: {slow_motion}\n"
            "Sugiere una configuración óptima para publicación en redes sociales verticales."
        )
        return self._ask_json(system_prompt, user_prompt)


# Instancia compartida
claude_service = ClaudeService()
