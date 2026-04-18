from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Literal, Optional, List
from urllib import error as urlerror
from urllib import request as urlrequest

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from pyproj import Geod
from shapely.geometry import Polygon



from .engine import detect_polygon
from .onnx_engine import detect_polygon_onnx
from .pv_engine_basic import compute_basic_report
from .dataset_exporter import router as dataset_router
from .feedback_api import router as feedback_router
from .nasa_power import get_hsp_annual_from_nasa_power


from .supabase_quotes import (
    SimpleRateLimiter,
    fetch_quote_bundle_by_token,
    insert_quote_and_results,
    load_supabase_config,
    fetch_pv_pricing,
    fetch_avg_installed_kwp_price,
    compute_admin_stats,
    admin_list_pv_pricing_rows,
    admin_update_pv_pricing_row,
    get_detection_config,
    update_detection_config,
)
from .pdf_quote import build_quote_pdf


def _load_env() -> None:
    """Load environment variables for local dev."""
    load_dotenv(override=False)

    here = Path(__file__).resolve().parent
    backend_dir = here.parent
    project_dir = backend_dir.parent

    candidates = [
        backend_dir / ".env",
        backend_dir / ".env.local",
        here / ".env",
        here / ".env.local",
        project_dir / ".env",
        project_dir / ".env.local",
    ]

    for p in candidates:
        if p.exists() and p.is_file():
            load_dotenv(p, override=False)


_load_env()


# =====================
# Pydantic models
# =====================

class DetectRoofIn(BaseModel):
    lat: float = Field(..., description="Latitude (WGS84)")
    lng: float = Field(..., description="Longitude (WGS84)")
    zoom: Optional[int] = Field(None, description="Leaflet zoom (optional)")
    mapType: Optional[Literal["sat", "osm"]] = Field(None)


class GeoJSONPolygon(BaseModel):
    type: Literal["Polygon"]
    coordinates: list[list[list[float]]]


class DetectRoofOut(BaseModel):
    roof_id: str
    confidence: float
    area_m2: float
    polygon: list[tuple[float, float]]
    geojson: GeoJSONPolygon
    source: Optional[Literal["model", "fallback"]] = "model"
    fallback_note: Optional[str] = None


class DetectionConfigPatchIn(BaseModel):
    use_open_buildings_fallback: bool
    open_buildings_min_confidence: float = Field(..., ge=0.0, le=1.0)
    

class ManualRoofIn(BaseModel):
    polygon: List[List[float]] = Field(
        ...,
        description="Lista de puntos [lat, lng] del polígono manual"
    )


class ManualRoofOut(BaseModel):
    area_m2: float
    centroid_lat: float
    centroid_lng: float
    polygon_geojson: dict[str, Any]

   
class PvBasicIn(BaseModel):
    area_m2: float = Field(..., gt=0, description="Área útil de techo (m²)")
    bill_bs_month: float = Field(..., gt=0, description="Monto mensual pagado en Bs")
    consumption_kwh_month: float = Field(..., gt=0, description="Consumo mensual en kWh")

    lat: Optional[float] = Field(None, description="Latitud del techo detectado")
    lng: Optional[float] = Field(None, description="Longitud del techo detectado")

    hsp_annual: Optional[float] = Field(None, gt=0, description="Horas solares pico anuales")
    category: str = Field(
        "residential",
        description=(
            "Categoría rápida o exacta. Acepta valores como "
            "'residential' | 'commercial' | 'industrial' "
            "o una categoría exacta SETAR."
        ),
    )
    coverage_fraction: float = Field(1.0, gt=0, le=1.0, description="Fracción de consumo a cubrir (1=100%)")

    # Compatibilidad temporal
    tier: Optional[Literal["entry", "standard", "premium"]] = Field(None)

    unit_cost_bs_per_kwp: Optional[float] = Field(None, gt=0)


class PvBasicOut(BaseModel):
    kwp: float
    annual_kwh: float
    savings_bs_year: float
    estimated_cost_bs: float
    roi_years: Optional[float]
    hsp_annual_used: float

    tariff_bs_kwh: float
    tariff_valid: bool
    tariff_note: Optional[str] = None
    van_bs: float
    tir_pct: Optional[float]
    lcoe_bs_kwh: float

    area_m2: float
    category: str
    tier: str

    equivalent_years_of_current_bill: Optional[float]
    current_bill_annual_bs: float
    grid_cost_25y_bs: float
    solar_cost_25y_bs: float
    net_savings_25y_bs: float

    max_kwp_by_roof: float
    kwp_needed_for_100pct: float
    max_coverage_fraction_by_roof: float
    recommended_coverage_fraction: float
    guidance_note: str

    roof_limit_reached: bool
    required_area_m2: float
    usable_area_m2: float

    co2_avoided_annual_kg: float
    co2_avoided_25y_kg: float
    carbon_footprint_initial_kg: float
    net_co2_benefit_25y_kg: float
    trees_equivalent: float
    gasoline_equivalent_liters: float


class QuoteGuestIn(BaseModel):
    """Payload sent by the frontend when the user wants to SAVE a quote."""

    lat: Optional[float] = None
    lng: Optional[float] = None
    roof_id: Optional[str] = None
    roof_geojson: Optional[dict] = None

    roof_sketch_base64: Optional[str] = None

    area_m2: float = Field(..., gt=0)
    energy_value: float = Field(..., gt=0)
    energy_type: Literal["kwh", "bs"]
    coverage_fraction: float = Field(1.0, gt=0, le=1.0)
    category: str = Field("residential")

    # Compatibilidad con esquema actual
    tier: Literal["entry", "standard", "premium"] = Field("standard")

    # Compat nueva: guardar ambos valores reales
    bill_bs_month: Optional[float] = None
    consumption_kwh_month: Optional[float] = None

    # Guest lead
    lead_name: Optional[str] = None
    lead_phone: Optional[str] = None
    lead_city: Optional[str] = None

   # Results
    kwp: float
    annual_kwh: float
    savings_bs_year: float
    estimated_cost_bs: float
    roi_years: Optional[float] = None
    hsp_annual_used: Optional[float] = None

    tariff_bs_kwh: float
    tariff_valid: bool
    tariff_note: Optional[str] = None
    van_bs: float
    tir_pct: Optional[float] = None
    lcoe_bs_kwh: float

    equivalent_years_of_current_bill: Optional[float] = None
    current_bill_annual_bs: Optional[float] = None
    grid_cost_25y_bs: Optional[float] = None
    solar_cost_25y_bs: Optional[float] = None
    net_savings_25y_bs: Optional[float] = None

    # Environmental
    co2_avoided_annual_kg: Optional[float] = None
    co2_avoided_25y_kg: Optional[float] = None
    carbon_footprint_initial_kg: Optional[float] = None
    net_co2_benefit_25y_kg: Optional[float] = None
    trees_equivalent: Optional[float] = None
    gasoline_equivalent_liters: Optional[float] = None


class QuoteSavedOut(BaseModel):
    id: str
    public_token: str


class PvPricingPatchIn(BaseModel):
    unit_cost_bs_per_kwp: float = Field(..., gt=0)
    tier_multiplier: Optional[float] = Field(None, gt=0)


# =====================
# App init
# =====================

app = FastAPI(title="TechoSolar Roof API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(dataset_router)
app.include_router(feedback_router)

guest_rl = SimpleRateLimiter(max_requests=5, window_seconds=60 * 60)

ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]

extra = os.getenv("CORS_ORIGINS")
if extra:
    ALLOWED_ORIGINS.extend([o.strip() for o in extra.split(",") if o.strip()])


# =====================
# Health / debug
# =====================

@app.get("/health")
def health():
    return {"ok": True}


@app.get("/debug/pv")
def debug_pv():
    return {"pv_basic_present": True}




def _supabase_rest_headers(service_role_key: str) -> dict[str, str]:
    return {
        "apikey": service_role_key,
        "Authorization": f"Bearer {service_role_key}",
        "Content-Type": "application/json",
        "Prefer": "return=representation",
    }


# =====================
# Admin endpoints
# =====================

def _require_admin_secret(req: Request) -> None:
    expected = os.getenv("ADMIN_API_KEY")
    if not expected:
        return
    got = req.headers.get("x-admin-key")
    if got != expected:
        raise HTTPException(status_code=401, detail="Unauthorized")


@app.get("/admin/detection-config")
def admin_get_detection_config(req: Request):
    _require_admin_secret(req)
    cfg = load_supabase_config()
    if not cfg:
        raise HTTPException(status_code=500, detail="Faltan SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY")
    try:
        return get_detection_config(cfg)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"No se pudo cargar detection-config: {e}")


@app.put("/admin/detection-config")
def admin_put_detection_config(payload: DetectionConfigPatchIn, req: Request):
    _require_admin_secret(req)
    cfg = load_supabase_config()
    if not cfg:
        raise HTTPException(status_code=500, detail="Faltan SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY")
    try:
        updated = update_detection_config(
            cfg,
            {
                "use_open_buildings_fallback": payload.use_open_buildings_fallback,
                "open_buildings_min_confidence": payload.open_buildings_min_confidence,
            },
        )
        return updated
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"No se pudo actualizar detection-config: {e}")


@app.get("/admin/stats")
def admin_stats(req: Request):
    _require_admin_secret(req)
    cfg = load_supabase_config()
    if not cfg:
        raise HTTPException(status_code=500, detail="Faltan SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY")
    try:
        return compute_admin_stats(cfg)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"No se pudo calcular estadísticas: {e}")


@app.get("/admin/pv-pricing")
def admin_get_pv_pricing(req: Request):
    _require_admin_secret(req)
    cfg = load_supabase_config()
    if not cfg:
        raise HTTPException(status_code=500, detail="Faltan SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY")
    try:
        return {"rows": admin_list_pv_pricing_rows(cfg)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"No se pudo cargar pv_pricing: {e}")


@app.put("/admin/pv-pricing/{row_id}")
def admin_put_pv_pricing(row_id: int, payload: PvPricingPatchIn, req: Request):
    _require_admin_secret(req)
    cfg = load_supabase_config()
    if not cfg:
        raise HTTPException(status_code=500, detail="Faltan SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY")
    try:
        updated = admin_update_pv_pricing_row(
            cfg,
            row_id=row_id,
            patch={
                "unit_cost_bs_per_kwp": float(payload.unit_cost_bs_per_kwp),
                "tier_multiplier": float(payload.tier_multiplier) if payload.tier_multiplier is not None else None,
            },
        )
        return {"row": updated}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"No se pudo actualizar pv_pricing: {e}")
    
# =====================
# Roof detection
# =====================

@app.post("/roof/detect", response_model=DetectRoofOut)
def roof_detect(payload: DetectRoofIn):
    result = detect_polygon(
        lat=payload.lat,
        lng=payload.lng,
        zoom=payload.zoom,
        map_type=payload.mapType,
    )
    return result


@app.post("/roof/detect-onnx", response_model=DetectRoofOut)
def roof_detect_onnx(payload: DetectRoofIn):
    try:
        cfg = load_supabase_config()

        detection_cfg = {
            "use_open_buildings_fallback": False,
            "open_buildings_min_confidence": 0.65,
            "open_buildings_max_distance_m": 35.0,
        }

        if cfg:
            safe_cfg = {
                "url": cfg.get("url") or os.getenv("SUPABASE_URL"),
                "service_role_key": cfg.get("service_role_key") or cfg.get("key") or os.getenv("SUPABASE_SERVICE_ROLE_KEY"),
            }

            try:
                db_cfg = get_detection_config(safe_cfg)
                if isinstance(db_cfg, dict):
                    detection_cfg.update({
                        "use_open_buildings_fallback": bool(
                            db_cfg.get("use_open_buildings_fallback", detection_cfg["use_open_buildings_fallback"])
                        ),
                        "open_buildings_min_confidence": float(
                            db_cfg.get("open_buildings_min_confidence", detection_cfg["open_buildings_min_confidence"])
                        ),
                        "open_buildings_max_distance_m": float(
                            db_cfg.get("open_buildings_max_distance_m", detection_cfg["open_buildings_max_distance_m"])
                        ),
                    })
            except Exception as cfg_err:
                print(f"[roof_detect_onnx] detection config fallback to defaults: {cfg_err}")

        return detect_polygon_onnx(
            lat=payload.lat,
            lng=payload.lng,
            zoom=payload.zoom,
            size=512,
            thresh=0.5,
            detection_config=detection_cfg,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"{type(e).__name__}: {e}")
    
    
@app.post("/roof/manual-area", response_model=ManualRoofOut)
def roof_manual_area(payload: ManualRoofIn):
    """
    Calcula el área en m² de un polígono dibujado manualmente en el mapa.
    El frontend envía puntos en formato [lat, lng].
    """

    if len(payload.polygon) < 3:
        raise HTTPException(status_code=400, detail="El polígono debe tener al menos 3 puntos")

    # Convertir a (lng, lat) para GeoJSON / shapely / geodesia
    coords_lnglat = [(float(p[1]), float(p[0])) for p in payload.polygon]

    # Cerrar polígono si no viene cerrado
    if coords_lnglat[0] != coords_lnglat[-1]:
        coords_lnglat.append(coords_lnglat[0])

    try:
        # Área geodésica real sobre WGS84
        geod = Geod(ellps="WGS84")
        area, _ = geod.polygon_area_perimeter(
            [c[0] for c in coords_lnglat],
            [c[1] for c in coords_lnglat],
        )
        area_m2 = abs(area)

        # Centroide geométrico
        poly = Polygon(coords_lnglat)
        centroid = poly.centroid

        geojson = {
            "type": "Polygon",
            "coordinates": [[list(c) for c in coords_lnglat]],
        }

        return ManualRoofOut(
            area_m2=round(area_m2, 2),
            centroid_lat=round(float(centroid.y), 8),
            centroid_lng=round(float(centroid.x), 8),
            polygon_geojson=geojson,
        )

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"No se pudo calcular el área manual: {e}")   


# =====================
# PV basic
# =====================

@app.post("/pv/basic", response_model=PvBasicOut)
def pv_basic(payload: PvBasicIn):
    """Cálculo básico + irradiancia NASA POWER + precio promedio real de instaladores."""

    cfg = load_supabase_config()

    # -------------------------------------------------
    # Resolver costo por kWp
    # Prioridad:
    # 1) unit_cost_bs_per_kwp explícito
    # 2) promedio real de instaladores aprobados
    # 3) tabla pv_pricing como fallback legacy
    # 4) valor fijo de emergencia
    # -------------------------------------------------
    resolved_unit_cost_bs_per_kwp: float | None = None

    if payload.unit_cost_bs_per_kwp is not None:
        resolved_unit_cost_bs_per_kwp = float(payload.unit_cost_bs_per_kwp)
    else:
        avg_kwp_price = None
        if cfg:
            try:
                avg_kwp_price = fetch_avg_installed_kwp_price(cfg)
            except Exception:
                avg_kwp_price = None

        if avg_kwp_price is not None and avg_kwp_price > 0:
            resolved_unit_cost_bs_per_kwp = float(avg_kwp_price)

    pricing = None
    if resolved_unit_cost_bs_per_kwp is None and cfg:
        pricing = fetch_pv_pricing(cfg)

    if resolved_unit_cost_bs_per_kwp is None and pricing is None:
        resolved_unit_cost_bs_per_kwp = 8500.0

    # -------------------------------------------------
    # Resolver HSP
    # Prioridad:
    # 1) hsp_annual explícito
    # 2) NASA POWER con lat/lng
    # 3) fallback histórico fijo
    # -------------------------------------------------
    resolved_hsp_annual = payload.hsp_annual

    if resolved_hsp_annual is None:
        if payload.lat is not None and payload.lng is not None:
            try:
                resolved_hsp_annual = get_hsp_annual_from_nasa_power(
                    lat=payload.lat,
                    lng=payload.lng,
                    start_year=2014,
                    end_year=2023,
                )
            except Exception:
                resolved_hsp_annual = 1971.0
        else:
            resolved_hsp_annual = 1971.0

    out = compute_basic_report(
        area_m2=payload.area_m2,
        bill_bs_month=payload.bill_bs_month,
        consumption_kwh_month=payload.consumption_kwh_month,
        hsp_annual=float(resolved_hsp_annual),
        category=payload.category,
        coverage_fraction=payload.coverage_fraction,
        tier="standard",  # se mantiene solo por compatibilidad interna
        pricing=pricing,
        unit_cost_bs_per_kwp=resolved_unit_cost_bs_per_kwp,
    )
    return out


# =====================
# Quotes
# =====================

def _client_ip(req: Request) -> str:
    xff = req.headers.get("x-forwarded-for")
    if xff:
        return xff.split(",")[0].strip()
    return req.client.host if req.client else "unknown"


@app.post("/quotes/guest", response_model=QuoteSavedOut)
def create_guest_quote(payload: QuoteGuestIn, request: Request):
    """Save a quote for a guest user."""
    cfg = load_supabase_config()
    if not cfg:
        raise HTTPException(
            status_code=500,
            detail="Faltan SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY en el backend para guardar cotizaciones.",
        )

    ip = _client_ip(request)
    if not guest_rl.allow(ip):
        raise HTTPException(status_code=429, detail="Demasiadas cotizaciones. Intenta de nuevo más tarde.")

    quote_row = {
        "user_id": None,
        "lead_name": payload.lead_name,
        "lead_phone": payload.lead_phone,
        "lead_city": payload.lead_city,
        "lat": payload.lat,
        "lng": payload.lng,
        "roof_id": payload.roof_id,
        "roof_geojson": payload.roof_geojson,
        "roof_sketch_base64": payload.roof_sketch_base64,
        "area_m2": payload.area_m2,
        "energy_value": payload.energy_value,
        "energy_type": payload.energy_type,
        "bill_bs_month": payload.bill_bs_month,
        "consumption_kwh_month": payload.consumption_kwh_month,
        "coverage_fraction": payload.coverage_fraction,
        "tier": payload.tier,
        "category": payload.category,
        "hsp_annual_used": payload.hsp_annual_used,
        
    }

    results_row = {
        "kwp": payload.kwp,
        "annual_kwh": payload.annual_kwh,
        "savings_bs_year": payload.savings_bs_year,
        "estimated_cost_bs": payload.estimated_cost_bs,
        "roi_years": payload.roi_years,
        "tariff_bs_kwh": payload.tariff_bs_kwh,
        "tariff_valid": payload.tariff_valid,
        "tariff_note": payload.tariff_note,
        "van_bs": payload.van_bs,
        "tir_pct": payload.tir_pct,
        "lcoe_bs_kwh": payload.lcoe_bs_kwh,
        "co2_avoided_annual_kg": payload.co2_avoided_annual_kg,
        "co2_avoided_25y_kg": payload.co2_avoided_25y_kg,
        "carbon_footprint_initial_kg": payload.carbon_footprint_initial_kg,
        "net_co2_benefit_25y_kg": payload.net_co2_benefit_25y_kg,
        "trees_equivalent": payload.trees_equivalent,
        "gasoline_equivalent_liters": payload.gasoline_equivalent_liters,
        "hsp_annual_used": payload.hsp_annual_used,
        "equivalent_years_of_current_bill": payload.equivalent_years_of_current_bill,
        "current_bill_annual_bs": payload.current_bill_annual_bs,
        "grid_cost_25y_bs": payload.grid_cost_25y_bs,
        "solar_cost_25y_bs": payload.solar_cost_25y_bs,
        "net_savings_25y_bs": payload.net_savings_25y_bs,
    }

    bundle = insert_quote_and_results(cfg=cfg, quote_row=quote_row, results_row=results_row)
    quote = bundle["quote"]
    return QuoteSavedOut(id=quote["id"], public_token=quote["public_token"])


class QuotePdfIn(BaseModel):
    """Body opcional para el endpoint de descarga de PDF."""
    roof_image_base64: Optional[str] = None


@app.post("/quotes/{quote_id}/pdf")
async def download_quote_pdf(quote_id: str, token: str, payload: QuotePdfIn):
    """Download the quote PDF using the public token.
    
    El frontend puede enviar `roof_image_base64` en el body para garantizar
    que la imagen del techo aparezca en el PDF sin depender de Supabase Storage.
    """
    cfg = load_supabase_config()
    if not cfg:
        raise HTTPException(
            status_code=500,
            detail="Faltan SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY en el backend para generar el PDF.",
        )

    bundle = fetch_quote_bundle_by_token(
        cfg=cfg,
        quote_id=quote_id,
        token=token,
        roof_image_base64=payload.roof_image_base64,
    )
    if not bundle:
        raise HTTPException(status_code=404, detail="Cotización no encontrada o token inválido")

    pdf_bytes = build_quote_pdf(
        quote=bundle["quote"],
        results=bundle.get("results"),
        roof_png=bundle.get("roof_png"),
    )
    filename = f"cotizacion_{quote_id}.pdf"
    return StreamingResponse(
        iter([pdf_bytes]),
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )