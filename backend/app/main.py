"""Veo Clip Studio - Backend FastAPI application.

Punto de entrada de la API. Registra routers de v1, middleware CORS y eventos
de ciclo de vida (creación de tablas al arrancar en modo desarrollo).
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.api.v1.api import api_router


def create_app() -> FastAPI:
    app = FastAPI(
        title="Veo Clip Studio",
        description="Importa clips de Veo, edita en vertical 9:16 y publica en redes sociales vía Postiz.",
        version="1.0.0",
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
    )

    # CORS para el frontend Next.js
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.frontend_url, "http://localhost:3000"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Routers de la API v1
    app.include_router(api_router, prefix="/api/v1")

    @app.get("/health", tags=["health"])
    async def health():
        return {"status": "ok", "service": "veo-clip-studio-backend"}

    return app


app = create_app()
