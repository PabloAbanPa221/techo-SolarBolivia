from __future__ import annotations

import base64
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal, Optional
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from supabase import create_client, Client

from .dataset_exporter import export_feedback_dataset_to_colab

import shutil
from fastapi.responses import FileResponse


router = APIRouter(prefix="/feedback", tags=["feedback"])


# =========================================================
# ENV / CLIENT
# =========================================================

def _load_env() -> None:
    load_dotenv(override=False)

    here = Path(__file__).resolve().parent
    backend_dir = here.parent
    project_dir = backend_dir.parent

    for p in [
        backend_dir / ".env",
        backend_dir / ".env.local",
        here / ".env",
        here / ".env.local",
        project_dir / ".env",
        project_dir / ".env.local",
    ]:
        if p.exists() and p.is_file():
            load_dotenv(p, override=False)


_load_env()


def _get_supabase_admin() -> Client:
    url = os.getenv("SUPABASE_URL")
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        raise RuntimeError("Faltan SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY")
    return create_client(url, key)


def _require_admin_secret(req: Request) -> None:
    expected = os.getenv("ADMIN_API_KEY")
    if not expected:
        return
    got = req.headers.get("x-admin-key")
    if got != expected:
        raise HTTPException(status_code=401, detail="Unauthorized")


# =========================================================
# HELPERS
# =========================================================

def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _safe_slug(value: str, fallback: str = "export") -> str:
    value = (value or "").strip().lower()
    value = re.sub(r"[^a-z0-9_\-]+", "_", value)
    value = re.sub(r"_+", "_", value).strip("_")
    return value or fallback


def _storage_bucket() -> str:
    return os.getenv("TRAINING_DATASET_BUCKET", "training-datasets")


def _feedback_assets_bucket() -> str:
    return os.getenv("FEEDBACK_ASSETS_BUCKET", "roof-feedback-assets")


def _dataset_exports_dir() -> Path:
    p = Path(os.getenv("DATASET_EXPORT_DIR", "backend/data/dataset_exports"))
    p.mkdir(parents=True, exist_ok=True)
    return p


def _decode_base64_image(data_url_or_b64: str) -> bytes:
    raw = data_url_or_b64.strip()
    if "," in raw and raw.startswith("data:"):
        raw = raw.split(",", 1)[1]
    return base64.b64decode(raw)


def _write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


# =========================================================
# MODELS
# =========================================================

FeedbackValue = Literal["correct", "partial", "incorrect"]
ReviewStatus = Literal["pending", "approved", "rejected"]
QualityTier = Literal["bronze", "silver", "gold_candidate", "gold"]
SourceType = Literal["model", "fallback", "manual"]
TrainingSplit = Literal["train", "val", "test"]


class SaveRoofFeedbackIn(BaseModel):
    model_version: str = Field("v4")
    feedback: FeedbackValue

    lat: float
    lng: float
    click_lat: float
    click_lng: float

    ui_zoom: Optional[int] = None
    infer_zoom: int = 19

    area_m2: float = Field(..., ge=0)
    confidence: float = Field(0, ge=0)

    roof_id: Optional[str] = None
    polygon_geojson: dict[str, Any]
    bbox: Optional[dict[str, Any]] = None

    chip_id: Optional[str] = None
    chip_path: Optional[str] = None
    mask_path: Optional[str] = None

    click_inside_polygon: bool = False
    geom_score: float = 0
    auto_passed: bool = False
    notes: Optional[str] = None

    source_type: SourceType = "model"
    city: Optional[str] = None
    department: Optional[str] = None
    manual_polygon_geojson: Optional[dict[str, Any]] = None
    chip_width: Optional[int] = None
    chip_height: Optional[int] = None


class SaveRoofFeedbackOut(BaseModel):
    id: str
    review_status: ReviewStatus
    quality_tier: QualityTier
    approved_for_training: bool


class FeedbackAdminListOut(BaseModel):
    items: list[dict[str, Any]]
    total: int


class ReviewRoofFeedbackIn(BaseModel):
    review_status: ReviewStatus
    quality_tier: Optional[QualityTier] = None
    approved_for_training: Optional[bool] = None
    notes_admin: Optional[str] = None
    reviewed_polygon_geojson: Optional[dict[str, Any]] = None
    reviewed_mask_path: Optional[str] = None
    training_split: Optional[TrainingSplit] = None


class ExportTrainingDatasetIn(BaseModel):
    name: str
    notes: Optional[str] = None
    include_gold: bool = True
    include_silver: bool = False
    include_gold_candidate: bool = True
    only_approved_for_training: bool = True
    month: Optional[str] = None  # "2026-04"
    model_version: Optional[str] = None
    source_type: Optional[SourceType] = None
    limit: int = Field(500, ge=1, le=5000)
    val_ratio: float = Field(0.15, ge=0, le=0.4)
    test_ratio: float = Field(0.1, ge=0, le=0.3)


class ExportTrainingDatasetOut(BaseModel):
    batch_id: str
    name: str
    total_items: int
    export_dir: str
    
    
class RoofFeedbackPreviewOut(BaseModel):
    id: str
    chip_url: Optional[str] = None
    auto_mask_url: Optional[str] = None
    manual_mask_url: Optional[str] = None
    reviewed_mask_url: Optional[str] = None
    polygon_geojson: Optional[dict[str, Any]] = None
    manual_polygon_geojson: Optional[dict[str, Any]] = None
    reviewed_polygon_geojson: Optional[dict[str, Any]] = None
    chip_id: Optional[str] = None
    chip_path: Optional[str] = None
    source_type: Optional[str] = None
    model_version: Optional[str] = None
    area_m2: Optional[float] = None
    confidence: Optional[float] = None


class VerifiedRoofFootprintOut(BaseModel):
    id: str
    feedback_id: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None
    area_m2: Optional[float] = None
    confidence: Optional[float] = None
    geom: dict[str, Any]
    source_origin: Optional[str] = None
    model_version: Optional[str] = None
    approved_at: Optional[str] = None
    city: Optional[str] = None
    notes: Optional[str] = None


class ApproveFootprintRequest(BaseModel):
    feedback_id: str
    lat: float
    lng: float
    area_m2: float
    confidence: Optional[float] = None
    geojson: dict[str, Any]
    source_origin: Optional[str] = "model"
    model_version: Optional[str] = "v4"
    city: Optional[str] = None
    notes: Optional[str] = None


# =========================================================
# QUALITY RULES
# =========================================================

def _infer_initial_quality(payload: SaveRoofFeedbackIn) -> tuple[QualityTier, bool]:
    if payload.source_type == "manual":
        return "gold_candidate", False

    if payload.feedback == "correct":
        return "silver", False

    if payload.feedback == "partial":
        return "bronze", False
    
    return "bronze", False


# =========================================================
# ROUTES - SAVE FEEDBACK
# =========================================================

@router.post("/roof", response_model=SaveRoofFeedbackOut)
def save_roof_feedback(payload: SaveRoofFeedbackIn):
    sb = _get_supabase_admin()

    quality_tier, approved_for_training = _infer_initial_quality(payload)

    row = {
        "model_version": payload.model_version,
        "feedback": payload.feedback,
        "review_status": "pending",
        "quality_tier": quality_tier,
        "approved_for_training": approved_for_training,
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
        "bbox": payload.bbox,
        "chip_id": payload.chip_id,
        "chip_path": payload.chip_path,
        "mask_path": payload.mask_path,
        "click_inside_polygon": payload.click_inside_polygon,
        "geom_score": payload.geom_score,
        "auto_passed": payload.auto_passed,
        "notes": payload.notes,
        "source_type": payload.source_type,
        "city": payload.city,
        "department": payload.department,
        "manual_polygon_geojson": payload.manual_polygon_geojson,
        "chip_width": payload.chip_width,
        "chip_height": payload.chip_height,
    }

    try:
        resp = sb.table("roof_feedback").insert(row).execute()
        data = resp.data or []
        if not data:
            raise HTTPException(status_code=500, detail="No se pudo guardar roof_feedback")

        item = data[0]
        return SaveRoofFeedbackOut(
            id=item["id"],
            review_status=item["review_status"],
            quality_tier=item["quality_tier"],
            approved_for_training=item["approved_for_training"],
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"No se pudo guardar feedback: {e}")


# =========================================================
# ROUTES - ADMIN LIST / REVIEW
# =========================================================

@router.get("/admin/roof", response_model=FeedbackAdminListOut)
def list_roof_feedback_admin(
    req: Request,
    month: Optional[str] = None,
    review_status: Optional[ReviewStatus] = None,
    quality_tier: Optional[QualityTier] = None,
    source_type: Optional[SourceType] = None,
    model_version: Optional[str] = None,
    approved_for_training: Optional[bool] = None,
    limit: int = 100,
):
    _require_admin_secret(req)
    sb = _get_supabase_admin()

    q = (
        sb.table("roof_feedback")
        .select("*", count="exact")
        .order("created_at", desc=True)
        .limit(limit)
    )

    if month:
        try:
            dt = datetime.strptime(month, "%Y-%m")
            start = dt.replace(day=1, hour=0, minute=0, second=0, microsecond=0, tzinfo=timezone.utc)
            if dt.month == 12:
                end = dt.replace(year=dt.year + 1, month=1, day=1, tzinfo=timezone.utc)
            else:
                end = dt.replace(month=dt.month + 1, day=1, tzinfo=timezone.utc)
            q = q.gte("created_at", start.isoformat()).lt("created_at", end.isoformat())
        except ValueError:
            raise HTTPException(status_code=400, detail="month debe tener formato YYYY-MM")

    if review_status:
        q = q.eq("review_status", review_status)
    if quality_tier:
        q = q.eq("quality_tier", quality_tier)
    if source_type:
        q = q.eq("source_type", source_type)
    if model_version:
        q = q.eq("model_version", model_version)
    if approved_for_training is not None:
        q = q.eq("approved_for_training", approved_for_training)

    try:
        resp = q.execute()
        return FeedbackAdminListOut(
            items=resp.data or [],
            total=resp.count or 0,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"No se pudo listar feedback: {e}")


@router.patch("/admin/roof/{feedback_id}")
def review_roof_feedback(feedback_id: str, payload: ReviewRoofFeedbackIn, req: Request):
    _require_admin_secret(req)
    sb = _get_supabase_admin()

    patch: dict[str, Any] = {
        "review_status": payload.review_status,
        "reviewed_at": _now_iso(),
    }

    if payload.quality_tier is not None:
        patch["quality_tier"] = payload.quality_tier

    if payload.approved_for_training is not None:
        patch["approved_for_training"] = payload.approved_for_training

    if payload.notes_admin is not None:
        patch["notes_admin"] = payload.notes_admin

    if payload.reviewed_polygon_geojson is not None:
        patch["reviewed_polygon_geojson"] = payload.reviewed_polygon_geojson

    if payload.reviewed_mask_path is not None:
        patch["reviewed_mask_path"] = payload.reviewed_mask_path

    if payload.training_split is not None:
        patch["training_split"] = payload.training_split

    try:
        resp = (
            sb.table("roof_feedback")
            .update(patch)
            .eq("id", feedback_id)
            .execute()
        )
        return {"ok": True, "updated": resp.data or []}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"No se pudo revisar feedback: {e}")


# =========================================================
# ROUTES - METRICS
# =========================================================

@router.get("/admin/metrics/monthly")
def get_roof_feedback_monthly_metrics(req: Request):
    _require_admin_secret(req)
    sb = _get_supabase_admin()

    try:
        resp = (
            sb.table("roof_feedback_monthly_metrics")
            .select("*")
            .order("month_bucket", desc=True)
            .execute()
        )
        return {"rows": resp.data or []}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"No se pudieron cargar métricas mensuales: {e}")


@router.get("/admin/metrics/monthly-by-model")
def get_roof_feedback_monthly_by_model(req: Request):
    _require_admin_secret(req)
    sb = _get_supabase_admin()

    try:
        resp = (
            sb.table("roof_feedback_monthly_by_model")
            .select("*")
            .order("month_bucket", desc=True)
            .execute()
        )
        return {"rows": resp.data or []}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"No se pudieron cargar métricas por modelo: {e}")

@router.get("/admin/roof/{feedback_id}/preview", response_model=RoofFeedbackPreviewOut)
def get_roof_feedback_preview(feedback_id: str, req: Request):
    _require_admin_secret(req)
    sb = _get_supabase_admin()

    try:
        resp = (
            sb.table("roof_feedback")
            .select("*")
            .eq("id", feedback_id)
            .limit(1)
            .execute()
        )
        rows = resp.data or []
        if not rows:
            raise HTTPException(status_code=404, detail="Muestra no encontrada")

        item = rows[0]
        base = os.getenv("BACKEND_PUBLIC_BASE_URL", "http://127.0.0.1:8008")

        return RoofFeedbackPreviewOut(
            id=item["id"],
            chip_url=f"{base}/dataset/chip/by-feedback/{item['id']}",
            auto_mask_url=f"{base}/dataset/mask/{item['id']}?kind=auto",
            manual_mask_url=f"{base}/dataset/mask/{item['id']}?kind=manual",
            reviewed_mask_url=f"{base}/dataset/mask/{item['id']}?kind=reviewed",
            polygon_geojson=item.get("polygon_geojson"),
            manual_polygon_geojson=item.get("manual_polygon_geojson"),
            reviewed_polygon_geojson=item.get("reviewed_polygon_geojson"),
            chip_id=item.get("chip_id"),
            chip_path=item.get("chip_path"),
            source_type=item.get("source_type"),
            model_version=item.get("model_version"),
            area_m2=item.get("area_m2"),
            confidence=item.get("confidence"),
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"No se pudo construir preview: {e}")


@router.get("/admin/verified-footprints")
def list_verified_footprints(req: Request):
    _require_admin_secret(req)
    sb = _get_supabase_admin()

    try:
        resp = (
            sb.table("verified_roof_footprints")
            .select("*")
            .order("approved_at", desc=True)
            .limit(2000)
            .execute()
        )
        return {"items": resp.data or []}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"No se pudieron cargar footprints verificados: {e}")


@router.post("/approve-footprint")
async def approve_footprint(req: ApproveFootprintRequest):
    sb = _get_supabase_admin()

    try:
        data = {
            "feedback_id": req.feedback_id,
            "lat": req.lat,
            "lng": req.lng,
            "area_m2": req.area_m2,
            "confidence": req.confidence,
            "geom": req.geojson,
            "source_origin": req.source_origin,
            "model_version": req.model_version,
            "city": req.city,
            "notes": req.notes,
            "approved_at": _now_iso(),
        }

        insert_resp = sb.table("verified_roof_footprints").insert(data).execute()

        update_resp = sb.table("roof_feedback").update({
            "review_status": "approved",
            "quality_tier": "gold",
            "approved_for_training": True,
            "reviewed_at": _now_iso()
        }).eq("id", req.feedback_id).execute()

        return {
            "ok": True,
            "inserted": insert_resp.data or [],
            "updated": update_resp.data or [],
        }

    except Exception as e:
        print("[approve_footprint] ERROR:", repr(e))
        print("[approve_footprint] PAYLOAD:", {
            "feedback_id": req.feedback_id,
            "lat": req.lat,
            "lng": req.lng,
            "area_m2": req.area_m2,
            "confidence": req.confidence,
            "geojson": req.geojson,
            "source_origin": req.source_origin,
            "model_version": req.model_version,
            "city": req.city,
            "notes": req.notes,
        })
        raise HTTPException(
            status_code=500,
            detail=f"Error guardando footprint: {e}"
        )
# =========================================================
# EXPORT DATASET
# =========================================================

def _pick_training_items(
    sb: Client,
    payload: ExportTrainingDatasetIn,
) -> list[dict[str, Any]]:
    q = (
        sb.table("roof_feedback")
        .select("*")
        .order("created_at", desc=False)
        .limit(payload.limit)
    )

    if payload.only_approved_for_training:
        q = q.eq("approved_for_training", True)

    if payload.model_version:
        q = q.eq("model_version", payload.model_version)

    if payload.source_type:
        q = q.eq("source_type", payload.source_type)

    if payload.month:
        try:
            dt = datetime.strptime(payload.month, "%Y-%m")
            start = dt.replace(day=1, hour=0, minute=0, second=0, microsecond=0, tzinfo=timezone.utc)
            if dt.month == 12:
                end = dt.replace(year=dt.year + 1, month=1, day=1, tzinfo=timezone.utc)
            else:
                end = dt.replace(month=dt.month + 1, day=1, tzinfo=timezone.utc)
            q = q.gte("created_at", start.isoformat()).lt("created_at", end.isoformat())
        except ValueError:
            raise HTTPException(status_code=400, detail="month debe tener formato YYYY-MM")

    resp = q.execute()
    rows = resp.data or []

    allowed_tiers: set[str] = set()
    if payload.include_gold:
        allowed_tiers.add("gold")
    if payload.include_silver:
        allowed_tiers.add("silver")
    if payload.include_gold_candidate:
        allowed_tiers.add("gold_candidate")

    rows = [r for r in rows if r.get("quality_tier") in allowed_tiers]
    return rows


def _assign_split(index: int, total: int, val_ratio: float, test_ratio: float) -> str:
    if total <= 1:
        return "train"

    frac = (index + 1) / total
    if frac <= test_ratio:
        return "test"
    if frac <= test_ratio + val_ratio:
        return "val"
    return "train"


       
@router.post("/admin/export-training-dataset")
def export_training_dataset(payload: ExportTrainingDatasetIn, req: Request):
    _require_admin_secret(req)
    sb = _get_supabase_admin()

    rows = _pick_training_items(sb, payload)
    if not rows:
        raise HTTPException(status_code=400, detail="No hay muestras que cumplan el filtro de exportación")

    batch_resp = (
        sb.table("dataset_export_batches")
        .insert({
            "name": payload.name,
            "notes": payload.notes,
            "total_items": len(rows),
            "total_gold": sum(1 for r in rows if r.get("quality_tier") == "gold"),
            "total_silver": sum(1 for r in rows if r.get("quality_tier") == "silver"),
            "total_manual": sum(1 for r in rows if r.get("source_type") == "manual"),
        })
        .execute()
    )
    batch_data = batch_resp.data or []
    if not batch_data:
        raise HTTPException(status_code=500, detail="No se pudo crear dataset_export_batch")

    batch = batch_data[0]
    batch_id = batch["id"]

    export_result = export_feedback_dataset_to_colab(
        rows=rows,
        export_name=payload.name,
        notes=payload.notes,
        val_ratio=payload.val_ratio,
        test_ratio=payload.test_ratio,
        export_dir_root=_dataset_exports_dir(),
    )

    items = export_result.get("items", [])
    export_dir = export_result["export_dir"]

    if not items:
        raise HTTPException(
            status_code=400,
            detail="Se encontraron registros, pero ninguna muestra pudo exportarse. Revisa chip_path o la generación automática de chips en dataset_exporter.py"
        )

    for item in items:
        roof_feedback_id = item["id"]
        split = item["split"]
        image_path = str(Path(export_dir) / item["image"])
        mask_path = str(Path(export_dir) / item["mask"])
        meta_path = str(Path(export_dir) / "metadata" / "manifest.json")

        sb.table("dataset_export_items").insert({
            "batch_id": batch_id,
            "roof_feedback_id": roof_feedback_id,
            "split": split,
            "image_path": image_path,
            "mask_path": mask_path,
            "meta_path": meta_path,
        }).execute()

        sb.table("roof_feedback").update({
            "export_batch_id": batch_id,
            "exported_at": _now_iso(),
            "training_split": split,
        }).eq("id", roof_feedback_id).execute()

    zip_path = shutil.make_archive(
        base_name=str(export_dir),
        format="zip",
        root_dir=export_dir,
    )

    return FileResponse(
        path=zip_path,
        filename=f"{payload.name}.zip",
        media_type="application/zip",
    )