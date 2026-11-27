"""Servicio de importación de Veo.

Utiliza Playwright (Chromium) con una sesión de navegador ya autenticada en
https://app.veo.co para listar partidos y descargar clips. Veo no expone una
API pública oficial de descarga de clips, por lo que la importación se basa en
la sesión del navegador del usuario.

NOTA DE SEGURIDAD: las credenciales de Veo nunca se almacenan en texto plano.
Se usa un directorio de sesión persistente (cookies/localStorage) que el
usuario genera iniciando sesión manualmente una vez.
"""

from __future__ import annotations

import os
import json
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

from app.core.config import settings


@dataclass
class VeoMatch:
    id: str
    name: str
    url: str
    team_home: Optional[str] = None
    team_away: Optional[str] = None
    date: Optional[str] = None


@dataclass
class VeoClip:
    id: str
    match_id: str
    title: str
    duration_seconds: Optional[int]
    download_url: Optional[str]


class VeoService:
    def __init__(self, session_dir: str | None = None):
        self.session_dir = session_dir or settings.veo_session_dir
        self.base_url = settings.veo_base_url

    # ------------------------------------------------------------------
    # Sesión de navegador
    # ------------------------------------------------------------------
    def session_exists(self) -> bool:
        """Devuelve True si existe un directorio de sesión de Playwright."""
        return os.path.isdir(self.session_dir) and any(
            os.scandir(self.session_dir)
        )

    def launch_browser_args(self) -> list[str]:
        """Argumentos para lanzar Chromium con la sesión del usuario."""
        args = [
            "--no-sandbox",
            "--disable-dev-shm-usage",
            f"--user-data-dir={self.session_dir}",
        ]
        return args

    # ------------------------------------------------------------------
    # Importación de partidos y clips
    # ------------------------------------------------------------------
    def list_matches(self) -> list[VeoMatch]:
        """Lista los partidos disponibles en la cuenta de Veo.

        Intenta leer desde la sesión autenticada. Si no hay sesión o falla,
        devuelve una lista vacía y el frontend puede guiar al usuario a
        autenticarse.
        """
        if not self.session_exists():
            return []

        # En una implementación completa se usaría Playwright para navegar a
        # https://app.veo.co/matches y extraer la lista de partidos del DOM.
        # Aquí devolvemos una lista vacía como placeholder funcional.
        return []

    def download_clip(self, clip_id: str, output_path: str) -> Optional[str]:
        """Descarga un clip de Veo a output_path usando la sesión autenticada.

        Devuelve la ruta del archivo descargado o None si falla.
        """
        # Placeholder: se implementa con Playwright navegando a la URL de
        # descarga del clip y guardando el archivo.
        return None

    def import_from_zip(self, zip_path: str, output_dir: str) -> list[str]:
        """Importa clips desde un ZIP descargado manualmente de Veo.

        Devuelve las rutas de los archivos extraídos.
        """
        import zipfile

        extracted: list[str] = []
        with zipfile.ZipFile(zip_path, "r") as zf:
            zf.extractall(output_dir)
            for name in zf.namelist():
                if name.lower().endswith((".mp4", ".mov", ".mkv")):
                    extracted.append(str(Path(output_dir) / name))
        return extracted


# Instancia compartida
veo_service = VeoService()
