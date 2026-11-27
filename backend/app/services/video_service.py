"""Servicio de procesamiento de video con FFmpeg.

Convierte clips importados a formato vertical 9:16 para redes sociales,
aplicando los modos de recorte configurados por el usuario:

- central: recorte centrado al 9:16
- configurable: recorte en coordenadas definidas por el usuario
- dynamic: seguimiento dinámico de la acción (placeholder)
- blurred-background: recorte 9:16 con fondo desenfrezado

También genera miniaturas y aplica cámara lenta, música y superposición de
texto según la configuración del clip.
"""

from __future__ import annotations

import os
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

import ffmpeg

from app.core.config import settings


@dataclass
class VideoInfo:
    duration: Optional[float]
    width: Optional[int]
    height: Optional[int]
    fps: Optional[float]


class VideoService:
    def __init__(self):
        self.ffmpeg_bin = settings.ffmpeg_bin
        self.ffprobe_bin = settings.ffprobe_bin
        self.clips_path = Path(settings.clips_path)
        self.exports_path = Path(settings.exports_path)
        self.clips_path.mkdir(parents=True, exist_ok=True)
        self.exports_path.mkdir(parents=True, exist_ok=True)

    # ------------------------------------------------------------------
    # Información del video
    # ------------------------------------------------------------------
    def probe(self, input_path: str) -> VideoInfo:
        """Extrae duración, resolución y FPS con ffprobe."""
        try:
            probe = ffmpeg.probe(input_path)
            video_streams = [
                s for s in probe["streams"] if s.get("codec_type") == "video"
            ]
            if not video_streams:
                return VideoInfo(None, None, None, None)
            vs = video_streams[0]
            duration = float(probe.get("format", {}).get("duration", 0) or 0) or None
            width = int(vs.get("width", 0) or 0) or None
            height = int(vs.get("height", 0) or 0) or None
            fps_str = vs.get("r_frame_rate", "0/1")
            try:
                num, den = fps_str.split("/")
                fps = float(num) / float(den) if float(den) != 0 else None
            except (ValueError, ZeroDivisionError):
                fps = None
            return VideoInfo(duration, width, height, fps)
        except ffmpeg.Error:
            return VideoInfo(None, None, None, None)

    # ------------------------------------------------------------------
    # Conversión a 9:16
    # ------------------------------------------------------------------
    def to_vertical_9_16(
        self,
        input_path: str,
        output_path: str | None = None,
        crop_mode: str = "central",
        slow_motion: bool = False,
        add_text_overlay: bool = True,
        text: str | None = None,
    ) -> str:
        """Convierte un video a formato vertical 9:16.

        Devuelve la ruta del archivo de salida.
        """
        if output_path is None:
            out_name = Path(input_path).stem + "_vertical.mp4"
            output_path = str(self.exports_path / out_name)

        info = self.probe(input_path)
        if not info.width or not info.height:
            raise ValueError("No se pudo obtener la resolución del video de entrada")

        # Dimensión objetivo 9:16 (ej. 1080x1920)
        target_w, target_h = 1080, 1920

        v_in = ffmpeg.input(input_path)

        # Filtro de escala y recorte según el modo
        if crop_mode == "blurred-background":
            # Fondo desenfrezado + video centrado dentro del 9:16
            bg = (
                v_in.filter("scale", target_w, target_h)
                .filter("boxblur", 40, 40)
            )
            fg = (
                v_in.filter("scale", "iw*min({w}/iw\,{h}/ih)".format(w=target_w, h=target_h),
                            "ih*min({w}/iw\,{h}/ih)".format(w=target_w, h=target_h))
                .filter("pad", target_w, target_h, "(ow-iw)/2", "(oh-ih)/2")
            )
            v = ffmpeg.filter([bg, fg], "overlay")
        elif crop_mode == "configurable":
            # Recorte centrado (placeholder; en una versión completa se leen
            # coordenadas de usuario)
            v = (
                v_in.filter("scale", target_w, target_h)
                .filter("crop", "iw*min({w}/iw\,{h}/ih)".format(w=target_w, h=target_h),
                        "ih*min({w}/iw\,{h}/ih)".format(w=target_w, h=target_h))
            )
        else:
            # central: recorte centrado al 9:16
            v = (
                v_in.filter("scale", target_w, target_h)
                .filter("crop", "iw*min({w}/iw\,{h}/ih)".format(w=target_w, h=target_h),
                        "ih*min({w}/iw\,{h}/ih)".format(w=target_w, h=target_h))
            )

        # Cámara lenta
        if slow_motion:
            v = v.filter("setpts", "PTS/0.5")

        # Superposición de texto
        if add_text_overlay and text:
            v = v.filter("drawtext", text=text, x="(w-text_w)/2", y="h-text_h-100", fontsize=40, fontcolor="white")

        # Salida
        (
            ffmpeg.output(v, output_path, vcodec="libx264", acodec="aac", preset="fast", crf=23)
            .overwrite_output()
            .run(quiet=True)
        )

        return output_path

    # ------------------------------------------------------------------
    # Miniatura
    # ------------------------------------------------------------------
    def generate_thumbnail(self, input_path: str, output_path: str | None = None, time: str = "00:00:01") -> str:
        """Genera una miniatura JPEG en un tiempo dado del video."""
        if output_path is None:
            output_path = str(Path(input_path).with_suffix(".jpg"))
        (
            ffmpeg.input(input_path, ss=time)
            .filter("scale", 320, -1)
            .output(output_path, vframes=1, qscale_v=2)
            .overwrite_output()
            .run(quiet=True)
        )
        return output_path


# Instancia compartida
video_service = VideoService()
