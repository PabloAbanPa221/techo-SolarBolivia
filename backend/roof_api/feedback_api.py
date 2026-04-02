from __future__ import annotations

import json
import math
import os
from pathlib import Path
from typing import Any, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from dotenv import load_dotenv
import requests

router = APIRouter()

BASE_DIR = Path(__file__).resolve().parent
BACKEND_DIR = BASE_DIR.parent
load_dotenv(BACKEND_DIR / ".env", override=False)

SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()

if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
    print("[feedback_api] WARNING: Falta SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY")


class RoofFeedbackRequest(BaseModel):
    model_version: str = Field(default="v4")
    feedback: str = Field(..., pattern="^(correct|partial|incorrect)$")

    lat: float
    lng: float
    ui_zoom: Optional[int] = None
    infer_zoom: int = 19

    click_lat: float
    click_lng: float

    area_m2: float = 0.0
    confidence: float = 0.0

    roof_id: Optional[str] = None
    polygon_geojson: dict[str, Any]

    chip_id: Optional[str] = None
    chip_path: Optional[str] = None
    mask_path: Optional[str] = None

    notes: Optional[str] = None


def _point_in_ring(point_lng: float, point_lat: float, ring: list[list[float]]) -> bool:
    inside = False
    n = len(ring)
    if n < 3:
        return False

    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]

        intersects = ((yi > point_lat) != (yj > point_lat)) and (
            point_lng < (xj - xi) * (point_lat - yi) / ((yj - yi) + 1e-12) + xi
        )
        if intersects:
            inside = not inside
        j = i

    return inside


def _bbox_from_ring(ring: list[list[float]]) -> dict[str, float]:
    xs = [p[0] for p in ring]
    ys = [p[1] for p in ring]
    return {
        "min_lng": min(xs),
        "min_lat": min(ys),
        "max_lng": max(xs),
        "max_lat": max(ys),
    }


def _polygon_geom_score(ring: list[list[float]], area_m2: float) -> float:
    # Score simple 0..1 para filtrar formas absurdas
    if len(ring) < 4:
        return 0.0

    # área aproximada en grados², solo para score geométrico relativo
    poly_area = 0.0
    for i in range(len(ring) - 1):
        x1, y1 = ring[i]
        x2, y2 = ring[i + 1]
        poly_area += x1 * y2 - x2 * y1
    poly_area = abs(poly_area) / 2.0

    bbox = _bbox_from_ring(ring)
    bbox_area = max((bbox["max_lng"] - bbox["min_lng"]) * (bbox["max_lat"] - bbox["min_lat"]), 1e-12)

    extent = poly_area / bbox_area
    vertices = len(ring) - 1 if ring[0] == ring[-1] else len(ring)

    score = 1.0

    if area_m2 < 10:
        score -= 0.35
    if area_m2 > 1500:
        score -= 0.25
    if extent < 0.20:
        score -= 0.25
    if vertices > 20:
        score -= 0.20

    return max(0.0, min(1.0, score))


def _classify_quality(
    feedback: str,
    confidence: float,
    area_m2: float,
    click_inside_polygon: bool,
    geom_score: float,
) -> tuple[str, bool]:
    """
    Devuelve: (quality_tier, auto_passed)
    """
    if feedback == "incorrect":
        return "bronze", False

    if feedback == "partial":
        if confidence >= 0.70 and click_inside_polygon and geom_score >= 0.60:
            return "silver", True
        return "bronze", False

    # feedback == correct
    if (
        confidence >= 0.78
        and 15 <= area_m2 <= 1200
        and click_inside_polygon
        and geom_score >= 0.72
    ):
        return "gold_candidate", True

    if (
        confidence >= 0.68
        and 12 <= area_m2 <= 1500
        and click_inside_polygon
        and geom_score >= 0.55
    ):
        return "silver", True

    return "bronze", False


def _supabase_headers() -> dict[str, str]:
    return {
        "apikey": SUPABASE_SERVICE_ROLE_KEY,
        "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "return=representation",
    }


@router.post("/roof/feedback")
def save_roof_feedback(payload: RoofFeedbackRequest):
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        raise HTTPException(status_code=500, detail="Supabase no está configurado para roof feedback")

    geojson = payload.polygon_geojson
    coords = geojson.get("coordinates", [])
    if not coords or not isinstance(coords, list) or not coords[0]:
        raise HTTPException(status_code=400, detail="polygon_geojson inválido")

    ring = coords[0]
    click_inside = _point_in_ring(payload.click_lng, payload.click_lat, ring)
    bbox = _bbox_from_ring(ring)
    geom_score = _polygon_geom_score(ring, payload.area_m2)
    quality_tier, auto_passed = _classify_quality(
        payload.feedback,
        payload.confidence,
        payload.area_m2,
        click_inside,
        geom_score,
    )

    row = {
        "model_version": payload.model_version,
        "feedback": payload.feedback,
        "lat": payload.lat,
        "lng": payload.lng,
        "ui_zoom": payload.ui_zoom,
        "infer_zoom": payload.infer_zoom,
        "click_lat": payload.click_lat,
        "click_lng": payload.click_lng,
        "area_m2": payload.area_m2,
        "confidence": payload.confidence,
        "roof_id": payload.roof_id,
        "polygon_geojson": payload.polygon_geojson,
        "bbox": bbox,
        "chip_id": payload.chip_id,
        "chip_path": payload.chip_path,
        "mask_path": payload.mask_path,
        "click_inside_polygon": click_inside,
        "geom_score": geom_score,
        "quality_tier": quality_tier,
        "auto_passed": auto_passed,
        "notes": payload.notes,
    }

    url = f"{SUPABASE_URL}/rest/v1/roof_feedback"
    res = requests.post(url, headers=_supabase_headers(), data=json.dumps(row), timeout=20)

    if res.status_code >= 300:
        raise HTTPException(status_code=500, detail=f"Error guardando feedback: {res.text}")

    data = res.json()
    saved = data[0] if isinstance(data, list) and data else None

    return {
        "success": True,
        "quality_tier": quality_tier,
        "auto_passed": auto_passed,
        "click_inside_polygon": click_inside,
        "geom_score": geom_score,
        "saved": saved,
    }