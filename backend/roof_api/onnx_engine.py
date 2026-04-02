from __future__ import annotations

import json
import math
import os
from pathlib import Path
from typing import Optional, Dict, Any, Tuple, List, Literal

import cv2
import numpy as np
import onnxruntime as ort
import psycopg2
from psycopg2.extras import RealDictCursor

from .dataset_exporter import (
    _latlng_to_pixel_xy,
    _normalize_zoom,
    _download_tile,
)

# ============================================================
# WebMercator reverse: pixel -> lat/lng
# ============================================================

def _pixel_xy_to_latlng(px: float, py: float, z: int) -> tuple[float, float]:
    n = 2 ** z
    lng = (px / (256.0 * n)) * 360.0 - 180.0
    y = 1.0 - (py / (256.0 * n)) * 2.0
    lat = math.degrees(math.atan(math.sinh(y * math.pi)))
    return lat, lng


def _meters_per_pixel(lat: float, z: int) -> float:
    r = 6378137.0
    return (math.cos(math.radians(lat)) * 2.0 * math.pi * r) / (256.0 * (2 ** z))


def _softmax_2ch(logits_2hw: np.ndarray) -> np.ndarray:
    """
    logits_2hw: [2,H,W]
    retorna probabilidad del canal 1 (techo): [H,W]
    """
    x = logits_2hw.astype(np.float32)
    x = x - np.max(x, axis=0, keepdims=True)
    e = np.exp(x)
    s = np.sum(e, axis=0, keepdims=True) + 1e-9
    p = e / s
    return p[1]

# ============================================================
# Open Buildings / PostGIS helpers
# ============================================================

_DB_CONN_CACHE: Optional[str] = None


def _get_db_conn_str() -> Optional[str]:
    global _DB_CONN_CACHE
    if _DB_CONN_CACHE:
        return _DB_CONN_CACHE

    db_url = os.getenv("SUPABASE_DB_URL")
    if db_url:
        _DB_CONN_CACHE = db_url
        return _DB_CONN_CACHE

    return None


def _ring_area_approx_m2(coords: List[List[float]]) -> float:
    """
    Área aproximada en m² a partir de un anillo [lng, lat].
    Usa proyección local simple suficiente para fallback.
    """
    if not coords or len(coords) < 4:
        return 0.0

    lons = [float(p[0]) for p in coords]
    lats = [float(p[1]) for p in coords]
    mean_lat = sum(lats) / max(len(lats), 1)

    m_per_deg_lat = 111320.0
    m_per_deg_lng = 111320.0 * math.cos(math.radians(mean_lat))

    pts = [(lon * m_per_deg_lng, lat * m_per_deg_lat) for lon, lat in zip(lons, lats)]

    area2 = 0.0
    for i in range(len(pts) - 1):
        x1, y1 = pts[i]
        x2, y2 = pts[i + 1]
        area2 += (x1 * y2) - (x2 * y1)

    return abs(area2) * 0.5


def _feature_to_detection(feature: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """
    Convierte una fila devuelta por PostGIS a formato de respuesta del detector.
    Espera una geometría GeoJSON Polygon.
    """
    geom = feature.get("geom_geojson")
    if isinstance(geom, str):
        geom = json.loads(geom)

    if not geom or geom.get("type") != "Polygon":
        return None

    coords = geom.get("coordinates") or []
    if not coords or not coords[0]:
        return None

    outer_ring = coords[0]
    leaflet_poly: List[tuple[float, float]] = []

    for pt in outer_ring[:-1] if len(outer_ring) > 1 and outer_ring[0] == outer_ring[-1] else outer_ring:
        lng = float(pt[0])
        lat = float(pt[1])
        leaflet_poly.append((lat, lng))

    area_m2 = feature.get("area_m2")
    if area_m2 is None:
        area_m2 = _ring_area_approx_m2(outer_ring)

    confidence = feature.get("confidence")
    if confidence is None:
        confidence = 0.70

    return {
        "roof_id": f"open_buildings_{feature.get('id')}",
        "confidence": float(confidence),
        "area_m2": float(area_m2 or 0.0),
        "polygon": leaflet_poly,
        "geojson": geom,
        "source": "fallback",
        "fallback_note": "Se usó Open Buildings como apoyo por baja confianza o ausencia de polígono en el modelo.",
    }


def _query_open_buildings_candidate(
    lat: float,
    lng: float,
    *,
    max_distance_m: float = 35.0,
    min_confidence: float = 0.0,
) -> Optional[Dict[str, Any]]:
    """
    Busca el footprint más cercano al clic dentro de una distancia razonable.
    Prioriza si el punto cae dentro del polígono; si no, usa cercanía.
    """
    db_url = _get_db_conn_str()
    if not db_url:
        return None

    sql = """
    with click_pt as (
      select ST_SetSRID(ST_MakePoint(%s, %s), 4326) as geom
    )
    select
      ob.id,
      ob.confidence,
      ob.area_m2,
      ST_AsGeoJSON(ob.geom)::json as geom_geojson,
      ST_Contains(ob.geom, click_pt.geom) as contains_click,
      ST_Distance(
        ob.geom::geography,
        click_pt.geom::geography
      ) as dist_m
    from open_buildings_footprints ob
    cross join click_pt
    where
      (%s <= 0 or coalesce(ob.confidence, 0) >= %s)
      and ST_DWithin(
        ob.geom::geography,
        click_pt.geom::geography,
        %s
      )
    order by
      ST_Contains(ob.geom, click_pt.geom) desc,
      dist_m asc,
      coalesce(ob.confidence, 0) desc
    limit 1
    """

    conn = None
    try:
        conn = psycopg2.connect(db_url)
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(sql, (lng, lat, min_confidence, min_confidence, max_distance_m))
            row = cur.fetchone()
            if not row:
                return None
            return dict(row)
    except Exception:
        return None
    finally:
        if conn is not None:
            conn.close()

# ============================================================
# Patch fetch (3x3 mosaic + crop) + georef
# ============================================================

def fetch_mapbox_patch_with_georef(
    lat: float,
    lng: float,
    zoom: int,
    size: int = 512,
) -> Tuple[np.ndarray, float, float]:
    """
    Devuelve:
      - patch_bgr: np.ndarray [size,size,3] BGR uint8
      - top_left_px, top_left_py: pixel global WebMercator del TOP-LEFT del patch
    """
    px, py = _latlng_to_pixel_xy(lat, lng, zoom)
    center_tx = int(px // 256)
    center_ty = int(py // 256)
    off_x = int(px - center_tx * 256)
    off_y = int(py - center_ty * 256)

    mosaic = np.zeros((256 * 3, 256 * 3, 3), dtype=np.uint8)

    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            tx = center_tx + dx
            ty = center_ty + dy
            tile_pil = _download_tile(zoom, tx, ty)  # PIL RGB
            tile = np.array(tile_pil)                # RGB uint8
            y0 = (dy + 1) * 256
            x0 = (dx + 1) * 256
            mosaic[y0:y0 + 256, x0:x0 + 256, :] = tile

    cx = 256 + off_x
    cy = 256 + off_y

    half = size // 2
    left = cx - half
    top = cy - half
    right = left + size
    bottom = top + size

    patch_rgb = mosaic[top:bottom, left:right, :]
    patch_bgr = cv2.cvtColor(patch_rgb, cv2.COLOR_RGB2BGR)

    mosaic_origin_px = (center_tx - 1) * 256
    mosaic_origin_py = (center_ty - 1) * 256
    top_left_px = mosaic_origin_px + left
    top_left_py = mosaic_origin_py + top

    return patch_bgr, float(top_left_px), float(top_left_py)


# ============================================================
# ONNX session (cache por path)
# ============================================================

_SESSION_CACHE: Dict[str, ort.InferenceSession] = {}


def _load_onnx_session(model_path: str) -> ort.InferenceSession:
    providers = ["CPUExecutionProvider"]
    return ort.InferenceSession(model_path, providers=providers)


def _get_session(model_path: str) -> ort.InferenceSession:
    if model_path not in _SESSION_CACHE:
        _SESSION_CACHE[model_path] = _load_onnx_session(model_path)
    return _SESSION_CACHE[model_path]


# ============================================================
# Pre/Post
# ============================================================

def _preprocess_bgr_to_nchw(patch_bgr: np.ndarray) -> np.ndarray:
    """
    Convierte patch BGR uint8 a tensor 1x3xHxW float32 normalizado tipo ImageNet.
    """
    rgb = cv2.cvtColor(patch_bgr, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0

    mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
    rgb = (rgb - mean) / (std + 1e-9)

    x = np.transpose(rgb, (2, 0, 1))[None, ...]
    return x.astype(np.float32)


def _postprocess_mask(prob_roof: np.ndarray, thresh: float = 0.65) -> np.ndarray:
    """
    Postproceso clásico binario.
    Se deja por compatibilidad, aunque el flujo principal usa segmentación guiada por click.
    """
    mask = (prob_roof >= thresh).astype(np.uint8) * 255
    m = (mask > 127).astype(np.uint8)

    kernel = np.ones((3, 3), np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, kernel, iterations=1)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, kernel, iterations=1)

    return (m * 255).astype(np.uint8)


# ============================================================
# Click-guided instance separation
# ============================================================

def _click_guided_hysteresis_component(
    prob_roof: np.ndarray,
    click_xy: tuple[float, float],
    *,
    strong_thr: float = 0.68,
    weak_thr: float = 0.52,
    max_radius_px: int = 115,
) -> np.ndarray:
    """
    Construye una máscara SOLO del techo conectado al click.
    """
    h, w = prob_roof.shape[:2]
    cx = int(round(click_xy[0]))
    cy = int(round(click_xy[1]))
    cx = max(0, min(w - 1, cx))
    cy = max(0, min(h - 1, cy))

    strong = (prob_roof >= strong_thr).astype(np.uint8)
    weak = (prob_roof >= weak_thr).astype(np.uint8)

    if weak[cy, cx] == 0:
        rr = 14
        y0, y1 = max(0, cy - rr), min(h, cy + rr + 1)
        x0, x1 = max(0, cx - rr), min(w, cx + rr + 1)
        patch = strong[y0:y1, x0:x1]

        if patch.sum() == 0:
            return np.zeros((h, w), dtype=np.uint8)

        ys, xs = np.where(patch > 0)
        ys = ys + y0
        xs = xs + x0
        d2 = (xs - cx) ** 2 + (ys - cy) ** 2
        k = int(np.argmin(d2))
        cx, cy = int(xs[k]), int(ys[k])

    comp = np.zeros((h, w), dtype=np.uint8)
    r2 = float(max_radius_px * max_radius_px)

    q: list[tuple[int, int]] = [(cx, cy)]
    comp[cy, cx] = 1

    nbrs = [
        (-1, -1), (0, -1), (1, -1),
        (-1,  0),          (1,  0),
        (-1,  1), (0,  1), (1,  1),
    ]

    while q:
        x, y = q.pop()
        for dx, dy in nbrs:
            nx = x + dx
            ny = y + dy

            if nx < 0 or nx >= w or ny < 0 or ny >= h:
                continue
            if comp[ny, nx]:
                continue
            if weak[ny, nx] == 0:
                continue
            if (nx - cx) * (nx - cx) + (ny - cy) * (ny - cy) > r2:
                continue

            comp[ny, nx] = 1
            q.append((nx, ny))

    kernel = np.ones((3, 3), np.uint8)
    comp = cv2.morphologyEx(comp, cv2.MORPH_OPEN, kernel, iterations=1)
    comp = cv2.morphologyEx(comp, cv2.MORPH_CLOSE, kernel, iterations=1)

    return (comp * 255).astype(np.uint8)


def _mask_is_too_big(mask_255: np.ndarray, *, max_fill_ratio: float = 0.18) -> bool:
    """
    Si la máscara ocupa demasiado del patch, seguramente agarró varios techos.
    """
    m = (mask_255 > 127)
    if m.size == 0:
        return True
    ratio = float(np.mean(m))
    return ratio > max_fill_ratio


def _all_contours(mask_255: np.ndarray, min_area_px: int = 500):
    m = (mask_255 > 127).astype(np.uint8)
    contours, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    out = []
    for c in contours:
        a = cv2.contourArea(c)
        if a >= min_area_px:
            out.append(c)
    return out


def _pick_contour_by_click(contours, click_xy, max_dist_px: float = 110.0):
    """
    Selector robusto:
      1) Si algún contorno contiene el click -> elige el de mayor área.
      2) Si ninguno contiene -> el contorno más cercano al click.
      3) Si la distancia mínima es muy grande -> None
    """
    if not contours:
        return None

    x, y = float(click_xy[0]), float(click_xy[1])

    inside = []
    for c in contours:
        if cv2.pointPolygonTest(c, (x, y), False) >= 0:
            inside.append(c)

    if inside:
        inside.sort(key=cv2.contourArea, reverse=True)
        return inside[0]

    best = None
    best_dist = 1e9
    for c in contours:
        d = abs(cv2.pointPolygonTest(c, (x, y), True))
        if d < best_dist:
            best_dist = d
            best = c

    if best_dist > max_dist_px:
        return None

    return best


# ============================================================
# Crop interno + resize a 512
# ============================================================

def _center_crop(bgr: np.ndarray, crop_size: int) -> tuple[np.ndarray, int, int]:
    """
    Hace un crop centrado dentro del patch original.
    """
    h, w = bgr.shape[:2]
    if crop_size >= min(h, w):
        return bgr, 0, 0

    x0 = (w - crop_size) // 2
    y0 = (h - crop_size) // 2
    return bgr[y0:y0 + crop_size, x0:x0 + crop_size], x0, y0


def _infer_prob_roof_512(
    sess: ort.InferenceSession,
    inp_name: str,
    patch_bgr: np.ndarray,
    out_size: int,
) -> np.ndarray:
    """
    Corre inferencia en imagen cualquiera, la adapta a 512x512 para el modelo
    y devuelve la probabilidad de techo en tamaño out_size x out_size.
    """
    model_input = cv2.resize(patch_bgr, (512, 512), interpolation=cv2.INTER_LINEAR)
    x = _preprocess_bgr_to_nchw(model_input)

    logits = sess.run(None, {inp_name: x})[0]  # [1,2,h,w]
    logits_2hw = logits[0]

    h, w = int(logits_2hw.shape[1]), int(logits_2hw.shape[2])
    if (h, w) != (512, 512):
        ch0 = cv2.resize(logits_2hw[0], (512, 512), interpolation=cv2.INTER_LINEAR)
        ch1 = cv2.resize(logits_2hw[1], (512, 512), interpolation=cv2.INTER_LINEAR)
        logits_2hw = np.stack([ch0, ch1], axis=0).astype(np.float32)

    prob_512 = _softmax_2ch(logits_2hw)

    if out_size != 512:
        prob_out = cv2.resize(prob_512, (out_size, out_size), interpolation=cv2.INTER_LINEAR)
        return prob_out.astype(np.float32)

    return prob_512.astype(np.float32)


# ============================================================
# Model path resolution + external data validation
# ============================================================

def _resolve_model_path(model_relpath: str) -> str:
    base_dir = Path(__file__).resolve().parent
    p = (base_dir / model_relpath).resolve()
    if p.exists():
        return str(p)

    models_dir = (base_dir / "models").resolve()
    candidates = sorted(models_dir.glob("*.onnx"), key=lambda x: x.stat().st_mtime, reverse=True)
    if candidates:
        return str(candidates[0].resolve())

    raise FileNotFoundError(f"No hay modelos ONNX en: {models_dir}")


def _validate_external_data_pair(model_path: str) -> None:
    p = Path(model_path)
    data_path = Path(str(p) + ".data")

    try:
        size_mb = p.stat().st_size / (1024 * 1024)
    except Exception:
        size_mb = 999

    if data_path.exists():
        return

    if size_mb < 30:
        return

    sibling_datas = list(p.parent.glob("*.onnx.data"))
    if sibling_datas:
        names = ", ".join([d.name for d in sibling_datas[:5]])
        raise FileNotFoundError(
            "ONNXRuntime no encuentra el external data esperado.\n"
            f"Modelo: {p.name}\n"
            f"Falta: {data_path.name}\n"
            f"Pero existen estos .onnx.data: {names}\n\n"
            "Solución: el .onnx y su .onnx.data deben tener el MISMO nombre base.\n"
            "Ejemplo: segformer_roof_v2.onnx + segformer_roof_v2.onnx.data"
        )

    raise FileNotFoundError(
        f"Modelo ONNX parece usar external data pero falta: {data_path}\n"
        "Solución: copia/descarga también el archivo .onnx.data junto al .onnx."
    )


# ============================================================
# Watershed helpers
# ============================================================

def _find_nearest_positive(mask01: np.ndarray, cx: int, cy: int, radius: int = 18) -> tuple[int, int] | None:
    h, w = mask01.shape[:2]
    y0, y1 = max(0, cy - radius), min(h, cy + radius + 1)
    x0, x1 = max(0, cx - radius), min(w, cx + radius + 1)

    patch = mask01[y0:y1, x0:x1]
    ys, xs = np.where(patch > 0)
    if len(xs) == 0:
        return None

    ys = ys + y0
    xs = xs + x0
    d2 = (xs - cx) ** 2 + (ys - cy) ** 2
    k = int(np.argmin(d2))
    return int(xs[k]), int(ys[k])


def _find_nearest_marker(markers: np.ndarray, cx: int, cy: int, radius: int = 25) -> int:
    h, w = markers.shape[:2]
    y0, y1 = max(0, cy - radius), min(h, cy + radius + 1)
    x0, x1 = max(0, cx - radius), min(w, cx + radius + 1)

    patch = markers[y0:y1, x0:x1]
    ys, xs = np.where(patch > 1)
    if len(xs) == 0:
        return -1

    ys = ys + y0
    xs = xs + x0
    d2 = (xs - cx) ** 2 + (ys - cy) ** 2
    k = int(np.argmin(d2))
    return int(markers[ys[k], xs[k]])


def _watershed_click_instance(
    patch_bgr: np.ndarray,
    prob_roof: np.ndarray,
    click_xy: tuple[float, float],
    *,
    weak_thr: float = 0.52,
    seed_thr: float = 0.70,
    max_radius_px: int = 115,
) -> np.ndarray:
    """
    Separa instancias de techo con watershed, eligiendo solo la instancia
    asociada al click del usuario.
    """
    h, w = prob_roof.shape[:2]
    cx = int(round(click_xy[0]))
    cy = int(round(click_xy[1]))
    cx = max(0, min(w - 1, cx))
    cy = max(0, min(h - 1, cy))

    weak = (prob_roof >= weak_thr).astype(np.uint8)

    yy, xx = np.ogrid[:h, :w]
    r2 = float(max_radius_px * max_radius_px)
    radial = (((xx - cx) ** 2 + (yy - cy) ** 2) <= r2).astype(np.uint8)
    weak = weak * radial

    if weak[cy, cx] == 0:
        p = _find_nearest_positive(weak, cx, cy, radius=18)
        if p is None:
            return np.zeros((h, w), dtype=np.uint8)
        cx, cy = p

    _, labels = cv2.connectedComponents(weak)
    lab = labels[cy, cx]
    if lab == 0:
        return np.zeros((h, w), dtype=np.uint8)

    comp = (labels == lab).astype(np.uint8)

    strong = ((prob_roof >= seed_thr).astype(np.uint8) * comp).astype(np.uint8)

    dist = cv2.distanceTransform(comp, cv2.DIST_L2, 5)
    if float(dist.max()) > 0:
        sure_fg = (dist >= 0.35 * float(dist.max())).astype(np.uint8)
        sure_fg = (sure_fg * comp).astype(np.uint8)
        sure_fg = np.maximum(sure_fg, strong)
    else:
        sure_fg = strong.copy()

    if sure_fg.sum() == 0:
        sure_fg = strong.copy()

    if sure_fg.sum() == 0:
        return np.zeros((h, w), dtype=np.uint8)

    sure_bg = comp.copy()
    unknown = cv2.subtract(sure_bg, sure_fg)

    _, markers = cv2.connectedComponents(sure_fg)
    markers = markers + 1
    markers[unknown == 1] = 0

    ws_img = patch_bgr.copy()
    markers = cv2.watershed(ws_img, markers.astype(np.int32))

    chosen = int(markers[cy, cx])
    if chosen <= 1:
        chosen = _find_nearest_marker(markers, cx, cy, radius=25)

    if chosen <= 1:
        return np.zeros((h, w), dtype=np.uint8)

    out = (markers == chosen).astype(np.uint8)
    out = (out * comp).astype(np.uint8)

    kernel = np.ones((3, 3), np.uint8)
    out = cv2.morphologyEx(out, cv2.MORPH_OPEN, kernel, iterations=1)
    out = cv2.morphologyEx(out, cv2.MORPH_CLOSE, kernel, iterations=1)

    return (out * 255).astype(np.uint8)


def _maybe_large_roof_mask(
    patch_bgr: np.ndarray,
    prob_roof: np.ndarray,
    click_xy: tuple[float, float],
) -> np.ndarray:
    """
    Modo especial para techos grandes:
    más permisivo que v3 puro, pero más conservador que v4.
    """
    mass_045 = int(np.count_nonzero(prob_roof >= 0.45))
    mass_050 = int(np.count_nonzero(prob_roof >= 0.50))

    if mass_045 < 8500 and mass_050 < 6500:
        return np.zeros(prob_roof.shape, dtype=np.uint8)

    mask_255 = _click_guided_hysteresis_component(
        prob_roof,
        click_xy,
        strong_thr=0.58,
        weak_thr=0.43,
        max_radius_px=155,
    )

    if np.count_nonzero(mask_255) == 0:
        mask_255 = _watershed_click_instance(
            patch_bgr,
            prob_roof,
            click_xy,
            weak_thr=0.43,
            seed_thr=0.58,
            max_radius_px=155,
        )

    return mask_255

# ============================================================
# Fallback helpers
# ============================================================

def _empty_detection(
    confidence: float = 0.0,
    fallback_note: Optional[str] = None,
    source: Literal["model", "fallback"] = "model",
) -> Dict[str, Any]:
    return {
        "roof_id": "onnx_none",
        "confidence": float(confidence),
        "area_m2": 0.0,
        "polygon": [],
        "geojson": {"type": "Polygon", "coordinates": [[]]},
        "source": source,
        "fallback_note": fallback_note,
    }


def _should_try_fallback(
    *,
    use_fallback: bool,
    confidence: float,
    fallback_confidence_threshold: float,
    area_m2: float,
    polygon: List[tuple[float, float]],
) -> bool:
    """
    Decide si conviene intentar apoyo externo.
    """
    if not use_fallback:
        return False

    if not polygon or area_m2 <= 0:
        return True

    if confidence < fallback_confidence_threshold:
        return True

    return False


def _try_external_roof_fallback(
    lat: float,
    lng: float,
    zoom: int,
    *,
    min_confidence: float = 0.0,
    max_distance_m: float = 35.0,
) -> Optional[Dict[str, Any]]:
    """
    Busca un polígono alternativo desde Open Buildings cargado en PostGIS.
    """
    _ = zoom

    row = _query_open_buildings_candidate(
        lat=lat,
        lng=lng,
        max_distance_m=max_distance_m,
        min_confidence=min_confidence,
    )
    if not row:
        return None

    detection = _feature_to_detection(row)
    if not detection:
        return None

    if detection["area_m2"] <= 0:
        return None

    return detection

# ============================================================
# Public API
# ============================================================

def detect_polygon_onnx(
    lat: float,
    lng: float,
    zoom: Optional[float],
    size: int = 512,
    model_relpath: str = "models/segformer_roof_v3.onnx",
    thresh: float = 0.65,
    detection_config: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Detecta el techo clickeado usando:
      1) click del usuario en cualquier zoom visual
      2) inferencia SIEMPRE a zoom fijo 19
      3) patch principal más pequeño (384)
      4) hysteresis guiado por click
      5) watershed por click para separar techos pegados
      6) large roof mode moderado
      7) fallback opcional a Open Buildings
    """
    detection_config = detection_config or {}
    use_fallback = bool(detection_config.get("use_open_buildings_fallback", False))
    fallback_confidence_threshold = float(detection_config.get("open_buildings_min_confidence", 0.65))
    fallback_max_distance_m = float(detection_config.get("open_buildings_max_distance_m", 35.0))

    _ = size
    _ = thresh

    ui_zoom = _normalize_zoom(zoom) if zoom is not None else 19
    _ = ui_zoom
    z = 19

    model_path = _resolve_model_path(model_relpath)
    _validate_external_data_pair(model_path)

    sess = _get_session(model_path)
    inp_name = sess.get_inputs()[0].name

    # ============================================================
    # Paso 1: patch principal
    # ============================================================
    base_size = 384
    patch_bgr, top_left_px, top_left_py = fetch_mapbox_patch_with_georef(
        lat, lng, z, size=base_size
    )

    prob_roof = _infer_prob_roof_512(sess, inp_name, patch_bgr, out_size=base_size)
    work_size = base_size
    click_xy = (work_size / 2.0, work_size / 2.0)

    mask_255 = _click_guided_hysteresis_component(
        prob_roof,
        click_xy,
        strong_thr=0.68,
        weak_thr=0.52,
        max_radius_px=115,
    )

    if (mask_255 is None) or (np.count_nonzero(mask_255) == 0) or _mask_is_too_big(mask_255, max_fill_ratio=0.18):
        ws_mask = _watershed_click_instance(
            patch_bgr,
            prob_roof,
            click_xy,
            weak_thr=0.52,
            seed_thr=0.70,
            max_radius_px=115,
        )
        if (np.count_nonzero(ws_mask) > 0) and (not _mask_is_too_big(ws_mask, max_fill_ratio=0.18)):
            mask_255 = ws_mask

    if (mask_255 is None) or (np.count_nonzero(mask_255) == 0):
        large_mask = _maybe_large_roof_mask(
            patch_bgr,
            prob_roof,
            click_xy,
        )
        if np.count_nonzero(large_mask) > 0:
            mask_255 = large_mask

    # ============================================================
    # Paso 2: fallbacks urbanos del modelo
    # ============================================================
    if (mask_255 is None) or (np.count_nonzero(mask_255) == 0) or _mask_is_too_big(mask_255, max_fill_ratio=0.18):

        MODES = [
            {
                "name": "urban_strict",
                "strong_thr": 0.72,
                "weak_thr": 0.56,
                "seed_thr": 0.74,
                "max_radius_320": 90,
                "max_radius_256": 75,
                "max_fill": 0.14,
            },
            {
                "name": "urban_medium",
                "strong_thr": 0.68,
                "weak_thr": 0.52,
                "seed_thr": 0.70,
                "max_radius_320": 100,
                "max_radius_256": 85,
                "max_fill": 0.16,
            },
        ]

        accepted = False

        for crop_size in (320, 256):
            crop_bgr, offx, offy = _center_crop(patch_bgr, crop_size)
            prob_crop = _infer_prob_roof_512(sess, inp_name, crop_bgr, out_size=crop_size)
            click_crop = (crop_size / 2.0, crop_size / 2.0)

            for mode in MODES:
                max_radius_px = mode["max_radius_320"] if crop_size == 320 else mode["max_radius_256"]

                mask_crop = _click_guided_hysteresis_component(
                    prob_crop,
                    click_crop,
                    strong_thr=mode["strong_thr"],
                    weak_thr=mode["weak_thr"],
                    max_radius_px=max_radius_px,
                )

                if (np.count_nonzero(mask_crop) == 0) or _mask_is_too_big(mask_crop, max_fill_ratio=mode["max_fill"]):
                    mask_crop = _watershed_click_instance(
                        crop_bgr,
                        prob_crop,
                        click_crop,
                        weak_thr=mode["weak_thr"],
                        seed_thr=mode["seed_thr"],
                        max_radius_px=max_radius_px,
                    )

                if np.count_nonzero(mask_crop) == 0:
                    mask_crop = _maybe_large_roof_mask(
                        crop_bgr,
                        prob_crop,
                        click_crop,
                    )

                if (np.count_nonzero(mask_crop) > 0) and (not _mask_is_too_big(mask_crop, max_fill_ratio=mode["max_fill"])):
                    mask_255 = mask_crop
                    prob_roof = prob_crop
                    work_size = crop_size
                    click_xy = click_crop
                    patch_bgr = crop_bgr
                    top_left_px = top_left_px + offx
                    top_left_py = top_left_py + offy
                    accepted = True
                    break

            if accepted:
                break

    # ============================================================
    # Paso 3: contornos
    # ============================================================
    contours = _all_contours(mask_255, min_area_px=220 if work_size < 384 else 380)
    cnt = _pick_contour_by_click(contours, click_xy, max_dist_px=90.0 if work_size < 384 else 110.0)

    if cnt is None:
        conf = float(np.mean(prob_roof))

        if _should_try_fallback(
            use_fallback=use_fallback,
            confidence=conf,
            fallback_confidence_threshold=fallback_confidence_threshold,
            area_m2=0.0,
            polygon=[],
        ):
            fb = _try_external_roof_fallback(
                lat=lat,
                lng=lng,
                zoom=z,
                min_confidence=0.0,
                max_distance_m=fallback_max_distance_m,
            )
            if fb:
                return fb

        return _empty_detection(
            confidence=conf,
            source="model",
            fallback_note=(
                "No se detectó un polígono válido con el modelo principal."
                if use_fallback else None
            ),
        )

    # ============================================================
    # Paso 4: simplificación a polígono
    # ============================================================
    eps = 0.01 * cv2.arcLength(cnt, True)
    approx = cv2.approxPolyDP(cnt, eps, True)
    poly_px = approx.reshape(-1, 2).astype(np.float32)

    if poly_px.shape[0] < 3:
        conf = float(np.mean(prob_roof))

        if _should_try_fallback(
            use_fallback=use_fallback,
            confidence=conf,
            fallback_confidence_threshold=fallback_confidence_threshold,
            area_m2=0.0,
            polygon=[],
        ):
            fb = _try_external_roof_fallback(
                lat=lat,
                lng=lng,
                zoom=z,
                min_confidence=0.0,
                max_distance_m=fallback_max_distance_m,
            )
            if fb:
                return fb

        return _empty_detection(
            confidence=conf,
            source="model",
            fallback_note=(
                "El contorno detectado no tuvo suficientes vértices para formar un techo válido."
                if use_fallback else None
            ),
        )

    # ============================================================
    # Paso 5: área en m²
    # ============================================================
    area_px = float(cv2.contourArea(poly_px.reshape(-1, 1, 2)))
    mpp = _meters_per_pixel(lat, z)
    area_m2 = area_px * (mpp ** 2)

    if area_m2 > 1200:
        conf = float(np.mean(prob_roof)) * 0.6

        if _should_try_fallback(
            use_fallback=use_fallback,
            confidence=conf,
            fallback_confidence_threshold=fallback_confidence_threshold,
            area_m2=0.0,
            polygon=[],
        ):
            fb = _try_external_roof_fallback(
                lat=lat,
                lng=lng,
                zoom=z,
                min_confidence=0.0,
                max_distance_m=fallback_max_distance_m,
            )
            if fb:
                return fb

        return _empty_detection(
            confidence=conf,
            source="model",
            fallback_note=(
                "El polígono detectado fue descartado porque el área estimada resultó demasiado grande."
                if use_fallback else None
            ),
        )

    # ============================================================
    # Paso 6: convertir a Leaflet + GeoJSON
    # ============================================================
    leaflet_poly: List[tuple[float, float]] = []
    geojson_ring: List[list[float]] = []

    for x_px, y_px in poly_px:
        gx = top_left_px + float(x_px)
        gy = top_left_py + float(y_px)
        plat, plng = _pixel_xy_to_latlng(gx, gy, z)
        leaflet_poly.append((plat, plng))
        geojson_ring.append([plng, plat])

    if geojson_ring and geojson_ring[0] != geojson_ring[-1]:
        geojson_ring.append(geojson_ring[0])

    pos = (mask_255 > 127)
    confidence = float(np.mean(prob_roof[pos])) if np.any(pos) else float(np.mean(prob_roof))

    if _should_try_fallback(
        use_fallback=use_fallback,
        confidence=confidence,
        fallback_confidence_threshold=fallback_confidence_threshold,
        area_m2=float(area_m2),
        polygon=leaflet_poly,
    ):
        fb = _try_external_roof_fallback(
            lat=lat,
            lng=lng,
            zoom=z,
            min_confidence=0.0,
            max_distance_m=fallback_max_distance_m,
        )
        if fb:
            return fb

    return {
        "roof_id": "onnx_v3",
        "confidence": confidence,
        "area_m2": float(area_m2),
        "polygon": leaflet_poly,
        "geojson": {"type": "Polygon", "coordinates": [geojson_ring]},
        "source": "model",
        "fallback_note": (
            f"La confianza del modelo fue {confidence:.2f}, por debajo del umbral "
            f"{fallback_confidence_threshold:.2f}. Se intentó apoyo externo, pero no se encontró "
            "una geometría alternativa válida."
            if confidence < fallback_confidence_threshold and use_fallback
            else None
        ),
    }