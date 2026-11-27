"""Endpoints de IA (Claude) para edición asistida de video.

Endpoints:
- POST   /ia/suggest-cuts      -> sugiere puntos de corte para un clip
- POST   /ia/title-description -> genera título y descripción para redes
- POST   /ia/recommend-template-> recomienda plantilla Remotion
- POST   /ia/enhance           -> sugiere mejoras de metadatos/edición
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.services.claude_service import claude_service

router = APIRouter(prefix="/ia", tags=["ia"])


# ----------------------------------------------------------------------
# Schemas de solicitud / respuesta
# ----------------------------------------------------------------------
class SuggestCutsRequest(BaseModel):
    duration_seconds: float = Field(..., gt=0, description="Duración del video en segundos")
    template: str = Field("highlight", description="Plantilla: goal | highlight | save")
    sport: str = Field("futbol", description="Deporte")


class SuggestCutsResponse(BaseModel):
    cuts: list[dict]


class TitleDescriptionRequest(BaseModel):
    title: str = Field(..., description="Título original del clip")
    template: str = Field("highlight")
    platform: str = Field("tiktok", description="tiktok | instagram | youtube")
    match_name: str | None = None
    competition: str | None = None


class TitleDescriptionResponse(BaseModel):
    title: str
    description: str


class RecommendTemplateRequest(BaseModel):
    action_type: str = Field(..., description="Tipo de acción: gol, parada, jugada, etc.")
    sport: str = Field("futbol")


class RecommendTemplateResponse(BaseModel):
    template: str
    reason: str


class EnhanceRequest(BaseModel):
    clip_title: str
    clip_description: str | None = None
    template: str = "highlight"
    crop_mode: str = "central"
    slow_motion: bool = False


class EnhanceResponse(BaseModel):
    title: str
    description: str
    template: str
    crop_mode: str
    slow_motion: bool
    reasoning: str


# ----------------------------------------------------------------------
# Endpoints
# ----------------------------------------------------------------------
@router.post("/suggest-cuts", response_model=SuggestCutsResponse)
async def suggest_cuts(req: SuggestCutsRequest):
    """Sugiere intervalos de tiempo (start/end) para recortar el video."""
    try:
        result = claude_service.suggest_cut_points(
            duration_seconds=req.duration_seconds,
            template=req.template,
            sport=req.sport,
        )
        return SuggestCutsResponse(cuts=result.get("cuts", []))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc))


@router.post("/title-description", response_model=TitleDescriptionResponse)
async def title_description(req: TitleDescriptionRequest):
    """Genera título y descripción optimizados para publicar en redes sociales."""
    try:
        result = claude_service.generate_title_and_description(
            title=req.title,
            template=req.template,
            platform=req.platform,
            match_name=req.match_name,
            competition=req.competition,
        )
        return TitleDescriptionResponse(
            title=result.get("title", req.title),
            description=result.get("description", ""),
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc))


@router.post("/recommend-template", response_model=RecommendTemplateResponse)
async def recommend_template(req: RecommendTemplateRequest):
    """Recomienda una plantilla Remotion según el tipo de acción."""
    try:
        result = claude_service.recommend_template(
            action_type=req.action_type,
            sport=req.sport,
        )
        return RecommendTemplateResponse(
            template=result.get("template", "highlight"),
            reason=result.get("reason", ""),
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc))


@router.post("/enhance", response_model=EnhanceResponse)
async def enhance(req: EnhanceRequest):
    """Sugiere mejoras de metadatos y configuración de edición para un clip."""
    try:
        result = claude_service.enhance_clip_metadata(
            clip_title=req.clip_title,
            clip_description=req.clip_description,
            template=req.template,
            crop_mode=req.crop_mode,
            slow_motion=req.slow_motion,
        )
        return EnhanceResponse(
            title=result.get("title", req.clip_title),
            description=result.get("description", req.clip_description or ""),
            template=result.get("template", req.template),
            crop_mode=result.get("crop_mode", req.crop_mode),
            slow_motion=bool(result.get("slow_motion", req.slow_motion)),
            reasoning=result.get("reasoning", ""),
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc))
