from __future__ import annotations

import json
import math
import os
from datetime import datetime
from io import BytesIO
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
import requests
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from PIL import Image, UnidentifiedImageError

router = APIRouter()

# =========================
# Config dataset dirs
# =========================
BACKEND_DIR = Path(__file__).resolve().parents[1]  # .../backend
load_dotenv(BACKEND_DIR / ".env", override=False)

# ⚠️ AJUSTA ESTA RUTA SI TU DATASET REAL ES OTRO
DATASET_DIR = BACKEND_DIR / "dataset_cvat_v3"
IMAGES_DIR = DATASET_DIR / "images"
META_DIR = DATASET_DIR / "meta"
IMAGES_DIR.mkdir(parents=True, exist_ok=True)
META_DIR.mkdir(parents=True, exist_ok=True)

# =========================
# Mapbox token
# =========================
MAPBOX_TOKEN = os.getenv("MAPBOX_TOKEN", "").strip()
TILE_URL = (
    "https://api.mapbox.com/styles/v1/mapbox/satellite-v9/tiles/256/{z}/{x}/{y}"
    "?access_token={token}"
)

REQ_HEADERS = {"User-Agent": "TechoSolarBO/1.0 (dataset-exporter)"}

# =========================
# Request model
# =========================
class ChipRequest(BaseModel):
    lat: float = Field(..., description="Latitude WGS84")
    lng: float = Field(..., description="Longitude WGS84")
    zoom: Optional[float] = Field(
        None,
        description="Ignorado para dataset; se fuerza zoom 20"
    )
    size: Optional[int] = Field(
        512,
        ge=128,
        le=1024,
        description="Ignorado para dataset; se fuerza size 512"
    )

# =========================
# Helpers
# =========================
def _latlng_to_pixel_xy(lat: float, lng: float, z: int) -> tuple[float, float]:
    """WebMercator: lat/lng -> pixel coords at zoom z (256px tiles)."""
    lat = max(min(lat, 85.05112878), -85.05112878)
    n = 2**z
    x = (lng + 180.0) / 360.0 * n * 256.0
    lat_rad = math.radians(lat)
    y = (1.0 - (math.log(math.tan(lat_rad) + (1.0 / math.cos(lat_rad))) / math.pi)) / 2.0 * n * 256.0
    return x, y

def _blank_tile() -> Image.Image:
    return Image.new("RGB", (256, 256), (128, 128, 128))

def _download_tile(z: int, x: int, y: int) -> Image.Image:
    url = TILE_URL.format(z=z, x=x, y=y, token=MAPBOX_TOKEN)

    try:
        r = requests.get(url, headers=REQ_HEADERS, timeout=20)
    except Exception as e:
        print(f"[tile] request error: {type(e).__name__}: {e}")
        return _blank_tile()

    if r.status_code != 200:
        print(f"[tile] status={r.status_code} z={z} x={x} y={y} url={url[:120]}...")
        return _blank_tile()

    try:
        return Image.open(BytesIO(r.content)).convert("RGB")
    except UnidentifiedImageError:
        print(f"[tile] UnidentifiedImageError z={z} x={x} y={y}")
        return _blank_tile()

def fetch_mapbox_patch(lat: float, lng: float, zoom: int, size: int = 512) -> Image.Image:
    """Descarga 3x3 tiles alrededor del punto y recorta un patch size x size centrado."""
    px, py = _latlng_to_pixel_xy(lat, lng, zoom)
    center_tx = int(px // 256)
    center_ty = int(py // 256)
    off_x = int(px - center_tx * 256)
    off_y = int(py - center_ty * 256)

    mosaic = Image.new("RGB", (256 * 3, 256 * 3))
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            tx = center_tx + dx
            ty = center_ty + dy
            tile = _download_tile(zoom, tx, ty)
            mosaic.paste(tile, ((dx + 1) * 256, (dy + 1) * 256))

    cx = 256 + off_x
    cy = 256 + off_y

    half = size // 2
    left = cx - half
    top = cy - half
    right = left + size
    bottom = top + size

    return mosaic.crop((left, top, right, bottom))

def _next_id() -> str:
    """Genera id incremental robusto: 000001, 000002..."""
    max_id = 0
    for p in IMAGES_DIR.glob("*.png"):
        try:
            n = int(p.stem)
            max_id = max(max_id, n)
        except ValueError:
            continue
    return f"{max_id + 1:06d}"


def _normalize_zoom(z: Optional[float]) -> int:
    # Default 20. Si viene 19.5, lo redondeamos a 20.
    if z is None:
        zi = 20
    else:
        zi = int(round(float(z)))
    # clamp Mapbox 0..22
    zi = max(0, min(22, zi))
    return zi

# =========================
# Endpoint
# =========================
@router.post("/dataset/export-chip")
def export_chip(data: ChipRequest):
    try:
        # ✅ DATASET CONSISTENTE
        zoom = 19
        size = 512

        patch_img = fetch_mapbox_patch(
            lat=data.lat,
            lng=data.lng,
            zoom=zoom,
            size=size
        )

        chip_id = _next_id()
        image_path = IMAGES_DIR / f"{chip_id}.png"
        meta_path = META_DIR / f"{chip_id}.json"

        patch_img.save(image_path)

        meta = {
            "id": chip_id,
            "lat": float(data.lat),
            "lng": float(data.lng),
            "zoom": zoom,
            "size": size,
            "provider": "mapbox_satellite_v9",
            "tile_url_template": TILE_URL.replace("{token}", "<MAPBOX_TOKEN>"),
            "created_at": datetime.utcnow().isoformat() + "Z",
        }

        meta_path.write_text(
            json.dumps(meta, indent=2, ensure_ascii=False),
            encoding="utf-8"
        )

        return {
            "success": True,
            "id": chip_id,
            "image": str(image_path),
            "meta": str(meta_path),
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"{type(e).__name__}: {str(e)}")