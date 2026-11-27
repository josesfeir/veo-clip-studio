"""Aggregación de routers de la API v1."""

from fastapi import APIRouter

from app.api.v1.endpoints import auth, matches, clips, publications, ia

api_router = APIRouter()

api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(matches.router, prefix="/matches", tags=["matches"])
api_router.include_router(clips.router, prefix="/clips", tags=["clips"])
api_router.include_router(publications.router, prefix="/publications", tags=["publications"])
api_router.include_router(ia.router, prefix="/ia", tags=["ia"])
