from __future__ import annotations

import json
import math
import os
import shutil
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from typing import Any, Optional
from urllib import error as urlerror
from urllib import request as urlrequest

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from PIL import Image, ImageDraw

from fastapi.responses import FileResponse, Response
from supabase import create_client


# =========================================================
# Router / config
# =========================================================

router = APIRouter(prefix="/dataset", tags=["dataset"])

DEFAULT_EXPORT_DIR = Path(os.getenv("DATASET_EXPORT_DIR", "backend/data/dataset_exports"))
DEFAULT_EXPORT_DIR.mkdir(parents=True, exist_ok=True)

DEFAULT_CHIPS_DIR = Path(os.getenv("DATASET_CHIPS_DIR", "backend/data/exported_chips"))
DEFAULT_CHIPS_DIR.mkdir(parents=True, exist_ok=True)


# =========================================================
# Models
# =========================================================

class ExportChipIn(BaseModel):
    lat: float
    lng: float
    zoom: int = Field(19, ge=1, le=23)
    size: int = Field(512, ge=128, le=1024)


class ExportChipOut(BaseModel):
    id: str
    path: str


# =========================================================
# General utils
# =========================================================

def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _safe_slug(value: str, fallback: str = "dataset_export") -> str:
    value = (value or "").strip().lower()
    out = []
    for ch in value:
        if ch.isalnum() or ch in ("_", "-"):
            out.append(ch)
        else:
            out.append("_")
    slug = "".join(out)
    while "__" in slug:
        slug = slug.replace("__", "_")
    slug = slug.strip("_")
    return slug or fallback


def _normalize_zoom(zoom: float | int | None, default: int = 19) -> int:
    """
    Compatibilidad con onnx_engine.py.
    """
    try:
        z = int(round(float(zoom))) if zoom is not None else default
    except Exception:
        z = default
    return max(1, min(23, z))


# =========================================================
# WebMercator helpers (compatibilidad con onnx_engine.py)
# =========================================================

def _latlng_to_pixel_xy(lat: float, lng: float, zoom: float) -> tuple[float, float]:
    """
    Convierte coordenadas WGS84 a pixel XY global en WebMercator.
    """
    siny = math.sin(math.radians(lat))
    siny = min(max(siny, -0.9999), 0.9999)
    scale = 256.0 * (2 ** zoom)

    x = ((lng + 180.0) / 360.0) * scale
    y = (0.5 - math.log((1 + siny) / (1 - siny)) / (4.0 * math.pi)) * scale
    return x, y


def _pixel_xy_to_latlng(x: float, y: float, zoom: float) -> tuple[float, float]:
    """
    Inversa de WebMercator pixel XY -> lat/lng.
    """
    scale = 256.0 * (2 ** zoom)
    lng = (x / scale) * 360.0 - 180.0

    n = math.pi - 2.0 * math.pi * y / scale
    lat = math.degrees(math.atan(math.sinh(n)))
    return lat, lng


# =========================================================
# Tile download (compatibilidad con onnx_engine.py)
# =========================================================

def _require_mapbox_token() -> str:
    token = os.getenv("MAPBOX_TOKEN") or os.getenv("VITE_MAPBOX_TOKEN")
    if not token:
        raise RuntimeError("Falta MAPBOX_TOKEN o VITE_MAPBOX_TOKEN en variables de entorno.")
    return token


def _build_mapbox_tile_url(zoom: int, tx: int, ty: int, style: str = "satellite-v9") -> str:
    token = _require_mapbox_token()
    return (
        f"https://api.mapbox.com/styles/v1/mapbox/{style}/tiles/256/"
        f"{zoom}/{tx}/{ty}?access_token={token}"
    )


def _download_tile(zoom: int, tx: int, ty: int, style: str = "satellite-v9", timeout: int = 20) -> Image.Image:
    """
    Compatibilidad con onnx_engine.py:
    recibe (zoom, tx, ty) y devuelve PIL.Image RGB.
    """
    url = _build_mapbox_tile_url(zoom, tx, ty, style=style)

    try:
        req = urlrequest.Request(
            url,
            headers={
                "User-Agent": "TechoSolar/1.0",
                "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
            },
        )
        with urlrequest.urlopen(req, timeout=timeout) as resp:
            raw = resp.read()

        img = Image.open(BytesIO(raw)).convert("RGB")
        return img

    except urlerror.HTTPError as e:
        raise RuntimeError(f"HTTP error descargando tile: {e.code} {e.reason}") from e
    except urlerror.URLError as e:
        raise RuntimeError(f"URL error descargando tile: {e.reason}") from e
    except Exception as e:
        raise RuntimeError(f"No se pudo descargar/abrir tile: {e}") from e


# =========================================================
# Chip export helpers
# =========================================================

def _fetch_mapbox_patch_rgb(lat: float, lng: float, zoom: int, size: int = 512) -> Image.Image:
    """
    Construye un patch centrado usando mosaico 3x3 de tiles Mapbox.
    Devuelve PIL.Image RGB.
    """
    zoom = _normalize_zoom(zoom, 19)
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
            x0 = (dx + 1) * 256
            y0 = (dy + 1) * 256
            mosaic.paste(tile, (x0, y0))

    cx = 256 + off_x
    cy = 256 + off_y
    half = size // 2

    left = cx - half
    top = cy - half
    right = left + size
    bottom = top + size

    patch = mosaic.crop((left, top, right, bottom))
    return patch



@router.get("/dataset/chip/{chip_id}")
def get_chip(chip_id: str):
    path = DEFAULT_EXPORT_DIR / f"{chip_id}.png"

    if not path.exists():
        return {"error": "not found"}

    return FileResponse(path)


@router.post("/export-chip", response_model=ExportChipOut)
def export_chip(payload: ExportChipIn):
    """
    Exporta un chip satelital real centrado en las coordenadas.
    """
    try:
        chip_id = f"chip_{datetime.now().strftime('%Y%m%d_%H%M%S_%f')}"
        patch = _fetch_mapbox_patch_rgb(
            lat=payload.lat,
            lng=payload.lng,
            zoom=payload.zoom,
            size=payload.size,
        )

        out_path = DEFAULT_CHIPS_DIR / f"{chip_id}.png"
        patch.save(out_path)

        meta_path = DEFAULT_CHIPS_DIR / f"{chip_id}.json"
        meta_path.write_text(
            json.dumps(
                {
                    "id": chip_id,
                    "lat": payload.lat,
                    "lng": payload.lng,
                    "zoom": payload.zoom,
                    "size": payload.size,
                    "image_path": str(out_path),
                    "created_at": _now_iso(),
                },
                ensure_ascii=False,
                indent=2,
            ),
            encoding="utf-8",
        )

        return ExportChipOut(id=chip_id, path=str(out_path))

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"No se pudo exportar chip: {e}")

@router.get("/chip/by-feedback/{feedback_id}")
def get_chip_by_feedback(feedback_id: str):
    item = _fetch_feedback_row(feedback_id)
    if not item:
        raise HTTPException(status_code=404, detail="Muestra no encontrada")

    chip_path = _resolve_chip_path(item)
    if not chip_path or not chip_path.exists():
        raise HTTPException(status_code=404, detail="La muestra no tiene chip disponible")

    return FileResponse(chip_path)


@router.get("/mask/{feedback_id}")
def get_mask_by_feedback(feedback_id: str, kind: str = "auto"):
    if kind not in {"auto", "manual", "reviewed"}:
        raise HTTPException(status_code=400, detail="kind debe ser auto | manual | reviewed")

    item = _fetch_feedback_row(feedback_id)
    if not item:
        raise HTTPException(status_code=404, detail="Muestra no encontrada")

    png = _mask_png_bytes_from_feedback_row(item, kind=kind)
    if not png:
        raise HTTPException(status_code=404, detail="No existe máscara disponible para esta variante")

    return Response(content=png, media_type="image/png")

# =========================================================
# Dataset export helpers
# =========================================================

def _ensure_polygon_coordinates(geojson: dict[str, Any] | None) -> list[list[float]]:
    if not geojson:
        return []
    if geojson.get("type") != "Polygon":
        return []
    coords = geojson.get("coordinates") or []
    if not coords or not isinstance(coords, list):
        return []
    outer = coords[0] if coords else []
    if not isinstance(outer, list):
        return []
    clean: list[list[float]] = []
    for pt in outer:
        if isinstance(pt, (list, tuple)) and len(pt) >= 2:
            try:
                x = float(pt[0])  # lng
                y = float(pt[1])  # lat
                clean.append([x, y])
            except Exception:
                continue
    return clean


def _choose_best_polygon(item: dict[str, Any]) -> dict[str, Any] | None:
    return (
        item.get("reviewed_polygon_geojson")
        or item.get("manual_polygon_geojson")
        or item.get("polygon_geojson")
    )


def _resolve_chip_path(item: dict[str, Any]) -> Path | None:
    raw = item.get("chip_path")
    if not raw:
        return None

    p = Path(str(raw))
    if p.exists():
        return p

    cwd_p = Path.cwd() / str(raw)
    if cwd_p.exists():
        return cwd_p

    return None


def _assign_split(index: int, total: int, val_ratio: float, test_ratio: float) -> str:
    if total <= 1:
        return "train"

    frac = (index + 1) / total
    if frac <= test_ratio:
        return "test"
    if frac <= test_ratio + val_ratio:
        return "val"
    return "train"


def _copy_image_to_split(src: Path, dst: Path) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dst)
    
def _get_supabase_admin():
    url = os.getenv("SUPABASE_URL")
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        raise RuntimeError("Faltan SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY")
    return create_client(url, key)


def _fetch_feedback_row(feedback_id: str) -> dict[str, Any] | None:
    sb = _get_supabase_admin()
    resp = (
        sb.table("roof_feedback")
        .select("*")
        .eq("id", feedback_id)
        .limit(1)
        .execute()
    )
    rows = resp.data or []
    return rows[0] if rows else None


def _mask_png_bytes_from_feedback_row(item: dict[str, Any], kind: str = "auto") -> bytes | None:
    if kind == "reviewed":
        polygon_geojson = item.get("reviewed_polygon_geojson")
    elif kind == "manual":
        polygon_geojson = item.get("manual_polygon_geojson")
    else:
        polygon_geojson = item.get("polygon_geojson")

    chip_path = _resolve_chip_path(item)
    width, height = _load_image_size(item, chip_path)

    center_lat = float(item.get("lat") or item.get("click_lat") or 0)
    center_lng = float(item.get("lng") or item.get("click_lng") or 0)
    infer_zoom = float(item.get("infer_zoom") or 19.0)

    pts = _project_polygon_to_pixels(
        polygon_geojson=polygon_geojson,
        center_lat=center_lat,
        center_lng=center_lng,
        width=width,
        height=height,
        zoom=infer_zoom,
    )
    if len(pts) < 3:
        return None

    img = Image.new("L", (width, height), 0)
    draw = ImageDraw.Draw(img)
    draw.polygon(pts, fill=255)

    buf = BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _default_chip_size(item: dict[str, Any]) -> tuple[int, int]:
    w = item.get("chip_width")
    h = item.get("chip_height")

    try:
        wi = int(w) if w is not None else 512
    except Exception:
        wi = 512

    try:
        hi = int(h) if h is not None else 512
    except Exception:
        hi = 512

    wi = max(64, wi)
    hi = max(64, hi)
    return wi, hi


def _load_image_size(item: dict[str, Any], chip_path: Path | None) -> tuple[int, int]:
    if chip_path and chip_path.exists():
        try:
            with Image.open(chip_path) as im:
                return im.size
        except Exception:
            pass
    return _default_chip_size(item)


def _project_polygon_to_pixels(
    polygon_geojson: dict[str, Any] | None,
    center_lat: float,
    center_lng: float,
    width: int,
    height: int,
    zoom: float = 19.0,
) -> list[tuple[float, float]]:
    """
    Proyecta coordenadas geográficas a pixeles de un chip centrado.
    """
    coords = _ensure_polygon_coordinates(polygon_geojson)
    if len(coords) < 3:
        return []

    cx, cy = _latlng_to_pixel_xy(center_lat, center_lng, zoom)
    half_w = width / 2.0
    half_h = height / 2.0

    pts_px: list[tuple[float, float]] = []
    for lng, lat in coords:
        px, py = _latlng_to_pixel_xy(lat, lng, zoom)
        x = (px - cx) + half_w
        y = (py - cy) + half_h
        pts_px.append((x, y))

    return pts_px


def _rasterize_mask(
    polygon_geojson: dict[str, Any] | None,
    center_lat: float,
    center_lng: float,
    width: int,
    height: int,
    dst_path: Path,
    zoom: float = 19.0,
) -> bool:
    pts = _project_polygon_to_pixels(
        polygon_geojson=polygon_geojson,
        center_lat=center_lat,
        center_lng=center_lng,
        width=width,
        height=height,
        zoom=zoom,
    )
    if len(pts) < 3:
        return False

    dst_path.parent.mkdir(parents=True, exist_ok=True)

    img = Image.new("L", (width, height), 0)
    draw = ImageDraw.Draw(img)
    draw.polygon(pts, fill=255)
    img.save(dst_path)
    return True


# =========================================================
# Public dataset export for Colab
# =========================================================

def export_feedback_dataset_to_colab(
    *,
    rows: list[dict[str, Any]],
    export_name: str,
    notes: str | None = None,
    val_ratio: float = 0.15,
    test_ratio: float = 0.10,
    export_dir_root: Path | None = None,
) -> dict[str, Any]:
    """
    Exporta dataset listo para entrenamiento:
      export_root/
        train/images
        train/masks
        val/images
        val/masks
        test/images
        test/masks
        metadata/manifest.json
    """
    root = export_dir_root or DEFAULT_EXPORT_DIR
    root.mkdir(parents=True, exist_ok=True)

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    export_slug = _safe_slug(export_name, fallback="dataset_export")
    export_dir = root / f"{timestamp}_{export_slug}"

    train_img = export_dir / "train" / "images"
    train_msk = export_dir / "train" / "masks"
    val_img = export_dir / "val" / "images"
    val_msk = export_dir / "val" / "masks"
    test_img = export_dir / "test" / "images"
    test_msk = export_dir / "test" / "masks"
    meta_dir = export_dir / "metadata"

    for p in [train_img, train_msk, val_img, val_msk, test_img, test_msk, meta_dir]:
        p.mkdir(parents=True, exist_ok=True)

    manifest_items: list[dict[str, Any]] = []
    exported_count = 0
    skipped_count = 0

    total = len(rows)

    for idx, item in enumerate(rows):
        chip_path = _resolve_chip_path(item)

        #  SI NO HAY CHIP → GENERARLO AUTOMÁTICAMENTE
        if not chip_path or not chip_path.exists():
            try:
                center_lat = float(item.get("lat") or item.get("click_lat"))
                center_lng = float(item.get("lng") or item.get("click_lng"))
                infer_zoom = int(item.get("infer_zoom") or 19)

                patch = _fetch_mapbox_patch_rgb(
                    lat=center_lat,
                    lng=center_lng,
                    zoom=infer_zoom,
                    size=512,
                )

                # guardar chip temporal
                tmp_chip = DEFAULT_CHIPS_DIR / f"auto_chip_{item['id']}.png"
                patch.save(tmp_chip)

                chip_path = tmp_chip

            except Exception:
                skipped_count += 1
                continue

        split = item.get("training_split") or _assign_split(idx, total, val_ratio, test_ratio)
        split = split if split in {"train", "val", "test"} else "train"

        if split == "train":
            dst_img_dir = train_img
            dst_msk_dir = train_msk
        elif split == "val":
            dst_img_dir = val_img
            dst_msk_dir = val_msk
        else:
            dst_img_dir = test_img
            dst_msk_dir = test_msk

        stem = f"{idx + 1:05d}_{item['id']}"
        ext = chip_path.suffix.lower() or ".png"

        dst_img = dst_img_dir / f"{stem}{ext}"
        dst_msk = dst_msk_dir / f"{stem}.png"

        _copy_image_to_split(chip_path, dst_img)

        width, height = _load_image_size(item, chip_path)
        center_lat = float(item.get("lat") or item.get("click_lat") or 0)
        center_lng = float(item.get("lng") or item.get("click_lng") or 0)
        infer_zoom = float(item.get("infer_zoom") or 19.0)

        chosen_polygon = _choose_best_polygon(item)
        ok = _rasterize_mask(
            polygon_geojson=chosen_polygon,
            center_lat=center_lat,
            center_lng=center_lng,
            width=width,
            height=height,
            dst_path=dst_msk,
            zoom=infer_zoom,
        )
        if not ok:
            try:
                dst_img.unlink(missing_ok=True)
            except Exception:
                pass
            skipped_count += 1
            continue

        meta_item = {
            "id": item["id"],
            "split": split,
            "image": str(dst_img.relative_to(export_dir)).replace("\\", "/"),
            "mask": str(dst_msk.relative_to(export_dir)).replace("\\", "/"),
            "model_version": item.get("model_version"),
            "source_type": item.get("source_type"),
            "feedback": item.get("feedback"),
            "review_status": item.get("review_status"),
            "quality_tier": item.get("quality_tier"),
            "approved_for_training": item.get("approved_for_training"),
            "created_at": item.get("created_at"),
            "area_m2": item.get("area_m2"),
            "confidence": item.get("confidence"),
            "lat": item.get("lat"),
            "lng": item.get("lng"),
            "click_lat": item.get("click_lat"),
            "click_lng": item.get("click_lng"),
            "city": item.get("city"),
            "department": item.get("department"),
            "chip_path_original": item.get("chip_path"),
            "mask_path_original": item.get("mask_path"),
            "reviewed_mask_path": item.get("reviewed_mask_path"),
        }
        manifest_items.append(meta_item)
        exported_count += 1

    manifest = {
        "name": export_name,
        "notes": notes,
        "created_at": _now_iso(),
        "total_requested": len(rows),
        "total_exported": exported_count,
        "total_skipped": skipped_count,
        "splits": {
            "train": sum(1 for x in manifest_items if x["split"] == "train"),
            "val": sum(1 for x in manifest_items if x["split"] == "val"),
            "test": sum(1 for x in manifest_items if x["split"] == "test"),
        },
        "items": manifest_items,
    }

    manifest_path = meta_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    return {
        "export_dir": str(export_dir),
        "manifest_path": str(manifest_path),
        "total_exported": exported_count,
        "total_skipped": skipped_count,
        "items": manifest_items,
    }