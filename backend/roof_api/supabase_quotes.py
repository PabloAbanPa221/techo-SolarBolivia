from __future__ import annotations

from datetime import datetime, timedelta, timezone
import os
import time
import secrets
import base64
import json
from typing import Dict, Optional, Any
from urllib import request as urlrequest
from urllib import error as urlerror

import requests


class SimpleRateLimiter:
    """In-memory rate limiter (MVP). Resets on restart."""
    def __init__(self, max_requests: int, window_seconds: int):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: Dict[str, list[float]] = {}

    def allow(self, key: str) -> bool:
        now = time.time()
        arr = self._hits.get(key, [])
        arr = [t for t in arr if now - t < self.window_seconds]
        if len(arr) >= self.max_requests:
            self._hits[key] = arr
            return False
        arr.append(now)
        self._hits[key] = arr
        return True


def load_supabase_config() -> Optional[dict]:
    url = os.getenv("SUPABASE_URL")
    service_role_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

    if not url or not service_role_key:
        return None

    return {
        "url": url.rstrip("/"),
        "service_role_key": service_role_key,
    }

def _cfg_parts(cfg: dict) -> tuple[str, str]:
    url = (cfg.get("url") or cfg.get("SUPABASE_URL") or "").rstrip("/")
    service_role_key = (
        cfg.get("service_role_key")
        or cfg.get("key")
        or cfg.get("SUPABASE_SERVICE_ROLE_KEY")
        or ""
    )

    if not url or not service_role_key:
        raise RuntimeError("Faltan url o service_role_key en la configuración de Supabase")

    return url, service_role_key

def _headers(cfg: dict) -> dict:
    _, service_role_key = _cfg_parts(cfg)
    return {
        "apikey": service_role_key,
        "Authorization": f"Bearer {service_role_key}",
        "Content-Type": "application/json",
        "Accept": "application/json",
        "Prefer": "return=representation",
    }

def _supabase_rest_headers(service_role_key: str) -> dict[str, str]:
    return {
        "apikey": service_role_key,
        "Authorization": f"Bearer {service_role_key}",
        "Content-Type": "application/json",
        "Accept": "application/json",
        "Prefer": "return=representation",
    }
    
def _rand_token() -> str:
    return secrets.token_urlsafe(24)


def insert_quote_and_results(cfg: dict, quote_row: dict, results_row: dict) -> dict:
    """Insert into public.quotes + public.quote_results (server-side) and return bundle."""
    base = cfg["url"]

    quote_row = dict(quote_row)

    # Optional: roof sketch/snapshot as base64 (frontend).
    roof_sketch_b64 = (
    quote_row.get("roof_sketch_base64")
    or quote_row.get("roof_snapshot_base64")
    )

    quote_row["public_token"] = quote_row.get("public_token") or _rand_token()

    r1 = requests.post(f"{base}/rest/v1/quotes", headers=_headers(cfg), json=quote_row, timeout=20)
    if r1.status_code >= 300:
        raise RuntimeError(f"Supabase insert quotes failed: {r1.status_code} {r1.text}")

    quote = r1.json()
    if isinstance(quote, list):
        quote = quote[0]
    quote_id = quote["id"]

    # Upload optional roof sketch into Storage (non-blocking for quote save).
    if roof_sketch_b64:
        try:
            png_bytes = decode_base64_data_url(roof_sketch_b64)
            upload_quote_roof_image(cfg, quote_id, png_bytes)
        except Exception as e:
            print(f"[insert_quote_and_results] roof image upload failed for quote {quote_id}: {e}")

    results_row = dict(results_row)
    results_row["quote_id"] = quote_id

    r2 = requests.post(f"{base}/rest/v1/quote_results", headers=_headers(cfg), json=results_row, timeout=20)
    if r2.status_code >= 300:
        raise RuntimeError(f"Supabase insert quote_results failed: {r2.status_code} {r2.text}")

    results = r2.json()
    if isinstance(results, list):
        results = results[0]

    return {"quote": quote, "results": results}


def fetch_quote_bundle_by_token(
    cfg: dict,
    quote_id: str,
    token: str,
    roof_image_base64: Optional[str] = None,
) -> Optional[dict]:
    """Fetch quote+results validating public_token (guest PDF download)."""
    base = cfg["url"]
    h = dict(_headers(cfg))

    params = {
        "select": "*",
        "id": f"eq.{quote_id}",
        "public_token": f"eq.{token}",
        "limit": 1,
    }
    r1 = requests.get(f"{base}/rest/v1/quotes", headers=h, params=params, timeout=20)
    if r1.status_code >= 300:
        raise RuntimeError(f"Supabase fetch quotes failed: {r1.status_code} {r1.text}")

    arr = r1.json()
    if not arr:
        return None
    quote = arr[0]

    # Normalizar ciudad para el PDF
    quote["lead_city"] = (
        quote.get("lead_city")
        or quote.get("city")
        or quote.get("location")
        or quote.get("lead_location")
        or quote.get("delivery_location")
        or "–"
    )

    params2 = {"select": "*", "quote_id": f"eq.{quote_id}", "limit": 1}
    r2 = requests.get(f"{base}/rest/v1/quote_results", headers=h, params=params2, timeout=20)
    if r2.status_code >= 300:
        raise RuntimeError(f"Supabase fetch quote_results failed: {r2.status_code} {r2.text}")

    arr2 = r2.json()
    results = arr2[0] if arr2 else None

    roof_png = None

    # 0) Imagen enviada directamente por el frontend — la más confiable
    if roof_image_base64:
        try:
            roof_png = decode_base64_data_url(roof_image_base64)
            print(f"[fetch_quote_bundle_by_token] roof_png desde frontend OK ({len(roof_png)} bytes)")
        except Exception as e:
            print(f"[fetch_quote_bundle_by_token] roof_image_base64 decode failed: {e}")

    # 1) Fallback: intentar desde Storage
    if roof_png is None:
        try:
            roof_png = download_quote_roof_image(cfg, quote_id)
        except Exception as e:
            print(f"[fetch_quote_bundle_by_token] storage roof download failed for {quote_id}: {e}")
            roof_png = None

    # 2) Fallback: columnas base64 guardadas en la fila de la DB
    if roof_png is None:
        roof_png = _extract_roof_png_from_quote(quote)

    # 3) Log para depurar si sigue vacío
    if roof_png is None:
        print(
            "[fetch_quote_bundle_by_token] roof_png is None. Available quote keys:",
            list(quote.keys())
        )

    return {
        "quote": quote,
        "results": results,
        "roof_png": roof_png,
    }


# =====================
# Storage helpers (optional)
# =====================

def _storage_headers(cfg: dict, content_type: Optional[str] = None) -> dict:
    _, service_role_key = _cfg_parts(cfg)
    h = {
        "apikey": service_role_key,
        "Authorization": f"Bearer {service_role_key}",
    }
    if content_type:
        h["Content-Type"] = content_type
    return h


def upload_quote_roof_image(cfg: dict, quote_id: str, png_bytes: bytes) -> None:
    """Upload (or upsert) a roof image to Supabase Storage.

    Expected bucket: `quote-assets`
    Path: {quote_id}/roof.png
    """
    base = cfg["url"]
    obj_path = f"quote-assets/{quote_id}/roof.png"
    url = f"{base}/storage/v1/object/{obj_path}"
    r = requests.put(
        url,
        headers=_storage_headers(cfg, "image/png"),
        params={"upsert": "true"},
        data=png_bytes,
        timeout=30,
    )
    if r.status_code >= 300:
        raise RuntimeError(f"Supabase storage upload failed: {r.status_code} {r.text}")


def download_quote_roof_image(cfg: dict, quote_id: str) -> Optional[bytes]:
    """
    Descarga la imagen del techo si existe.
    Intenta varias rutas de Storage porque según bucket/policies puede variar.
    """
    base = cfg["url"].rstrip("/")

    candidate_urls = [
        f"{base}/storage/v1/object/quote-assets/{quote_id}/roof.png",
        f"{base}/storage/v1/object/authenticated/quote-assets/{quote_id}/roof.png",
        f"{base}/storage/v1/object/sign/quote-assets/{quote_id}/roof.png",
    ]

    last_error = None

    for url in candidate_urls:
        try:
            r = requests.get(url, headers=_storage_headers(cfg), timeout=20)

            if r.status_code == 404:
                continue

            if r.status_code >= 300:
                last_error = f"{r.status_code} {r.text}"
                continue

            content_type = (r.headers.get("Content-Type") or "").lower()
            if "image" in content_type or r.content:
                return r.content
        except Exception as e:
            last_error = str(e)
            continue

    if last_error:
        print(f"[download_quote_roof_image] quote_id={quote_id} failed: {last_error}")

    return None


def decode_base64_data_url(data_url: str) -> bytes:
    """Decode 'data:image/png;base64,...' or raw base64."""
    if not data_url:
        raise ValueError("empty data")
    s = data_url.strip()
    if s.startswith("data:"):
        try:
            s = s.split(",", 1)[1]
        except Exception:
            raise ValueError("invalid data url")
    return base64.b64decode(s)

def _extract_roof_png_from_quote(quote: dict) -> Optional[bytes]:
    """
    Intenta obtener la imagen del techo desde varios campos posibles guardados en la quote.
    """
    candidate_keys = [
        "roof_sketch_base64",
        "roof_snapshot_base64",
        "roof_image_base64",
        "roof_png_base64",
    ]

    for key in candidate_keys:
        raw = quote.get(key)
        if raw:
            try:
                return decode_base64_data_url(raw)
            except Exception:
                continue

    return None


# =====================
# Pricing helpers (optional, admin-configurable)
# =====================

def fetch_pv_pricing(cfg: dict) -> Optional[dict[str, Any]]:
    """Fetch pricing configuration from `public.pv_pricing` (optional).

    If the table doesn't exist or has no rows, returns None.
    """
    base = cfg["url"]
    try:
        r = requests.get(
            f"{base}/rest/v1/pv_pricing",
            headers=_headers(cfg),
            params={"select": "tier,size_band,unit_cost_bs_per_kwp,tier_multiplier"},
            timeout=20,
        )
        if r.status_code == 404:
            return None
        if r.status_code >= 300:
            return None
        rows = r.json() or []
        if not rows:
            return None

        pricing: dict[str, Any] = {"tiers": {}, "multipliers": {}}
        for row in rows:
            tier = row.get("tier")
            band = row.get("size_band")
            cost = row.get("unit_cost_bs_per_kwp")
            mult = row.get("tier_multiplier")
            if tier and band and cost is not None:
                pricing.setdefault("tiers", {}).setdefault(str(tier), {})[str(band)] = float(cost)
            if tier and mult is not None:
                pricing.setdefault("multipliers", {})[str(tier)] = float(mult)
        return pricing
    except Exception:
        return None


# =====================
# Admin analytics helpers (server-side)
# =====================

def _count_exact(cfg: dict, table: str, filters: Optional[dict[str, str]] = None) -> int:
    """Return exact count for a table using PostgREST count headers."""
    base = cfg["url"]
    h = dict(_headers(cfg))
    # override Prefer for counting
    h["Prefer"] = "count=exact"
    params = {"select": "id"}
    if filters:
        params.update(filters)
    r = requests.get(f"{base}/rest/v1/{table}", headers=h, params=params, timeout=20)
    if r.status_code >= 300:
        raise RuntimeError(f"Supabase count failed ({table}): {r.status_code} {r.text}")
    # PostgREST exposes count in Content-Range: 0-0/123
    cr = r.headers.get("content-range") or r.headers.get("Content-Range")
    if not cr or "/" not in cr:
        return 0
    try:
        return int(cr.split("/")[-1])
    except Exception:
        return 0


def _sum_numeric(cfg: dict, table: str, column: str, filters: Optional[dict[str, str]] = None) -> float:
    """Sum a numeric column. Uses PostgREST aggregates when available, falls back to client sum."""
    base = cfg["url"]
    params = {"select": f"sum({column})"}
    if filters:
        params.update(filters)
    r = requests.get(f"{base}/rest/v1/{table}", headers=_headers(cfg), params=params, timeout=20)
    if r.status_code < 300:
        try:
            arr = r.json() or []
            if arr and ("sum" in arr[0]):
                v = arr[0].get("sum")
                return float(v or 0)
        except Exception:
            pass

    # Fallback: page through (MVP) - safe for small datasets.
    total = 0.0
    offset = 0
    limit = 1000
    while True:
        params2 = {"select": column, "limit": limit, "offset": offset}
        if filters:
            params2.update(filters)
        r2 = requests.get(f"{base}/rest/v1/{table}", headers=_headers(cfg), params=params2, timeout=20)
        if r2.status_code >= 300:
            break
        rows = r2.json() or []
        if not rows:
            break
        for row in rows:
            try:
                total += float(row.get(column) or 0)
            except Exception:
                continue
        if len(rows) < limit:
            break
        offset += limit
    return total



def _utc_date_start_iso(days_ago: int) -> str:
    base = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    dt = base - timedelta(days=days_ago)
    return dt.isoformat().replace("+00:00", "Z")


def _utc_date_start_iso_tomorrow() -> str:
    base = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    dt = base + timedelta(days=1)
    return dt.isoformat().replace("+00:00", "Z")

def compute_admin_stats(cfg: dict) -> dict:
    url, service_role_key = _cfg_parts(cfg)
    headers = _supabase_rest_headers(service_role_key)

    def _get_json(endpoint: str):
        req = urlrequest.Request(endpoint, headers=headers, method="GET")
        try:
            with urlrequest.urlopen(req, timeout=30) as resp:
                raw = resp.read().decode("utf-8")
                return json.loads(raw) if raw else []
        except urlerror.HTTPError as e:
            body = e.read().decode("utf-8", errors="ignore")
            raise RuntimeError(f"Supabase GET failed: {e.code} {body}")

    def _get_count(endpoint: str) -> int:
        req = urlrequest.Request(endpoint, headers={**headers, "Prefer": "count=exact"}, method="GET")
        try:
            with urlrequest.urlopen(req, timeout=30) as resp:
                content_range = resp.headers.get("Content-Range", "")
                if "/" in content_range:
                    return int(content_range.split("/")[-1])
                raw = resp.read().decode("utf-8")
                data = json.loads(raw) if raw else []
                return len(data) if isinstance(data, list) else 0
        except urlerror.HTTPError as e:
            body = e.read().decode("utf-8", errors="ignore")
            raise RuntimeError(f"Supabase count failed: {e.code} {body}")

    total_simulations = _get_count(f"{url}/rest/v1/quotes?select=id")
    total_leads = _get_count(f"{url}/rest/v1/quotes?select=id&lead_name=not.is.null")

    quote_results = _get_json(f"{url}/rest/v1/quote_results?select=savings_bs_year")
    total_savings_calculated = float(
        sum(float(r.get("savings_bs_year") or 0) for r in (quote_results or []))
    )

    quotes_today = _get_count(
        f"{url}/rest/v1/quotes?select=id&created_at=gte.{_utc_date_start_iso(0)}"
    )

    quotes_7d = _get_count(
        f"{url}/rest/v1/quotes?select=id&created_at=gte.{_utc_date_start_iso(6)}"
    )

    weekly_quotes = []
    for days_ago in range(6, -1, -1):
        start_iso = _utc_date_start_iso(days_ago)
        end_iso = _utc_date_start_iso(days_ago - 1) if days_ago > 0 else _utc_date_start_iso_tomorrow()
        c = _get_count(
            f"{url}/rest/v1/quotes?select=id&created_at=gte.{start_iso}&created_at=lt.{end_iso}"
        )
        weekly_quotes.append(c)

    return {
        "totalSimulations": total_simulations,
        "totalLeads": total_leads,
        "totalSavingsCalculated": total_savings_calculated,
        "activeUsers": quotes_7d,
        "quotes_today": quotes_today,
        "quotes_7d": quotes_7d,
        "weekly_quotes": weekly_quotes,
    }

# =====================
# Admin pricing helpers (server-side)
# =====================

def admin_list_pv_pricing_rows(cfg: dict) -> list[dict]:
    base = cfg["url"]
    r = requests.get(
        f"{base}/rest/v1/pv_pricing",
        headers=_headers(cfg),
        params={"select": "id,tier,size_band,unit_cost_bs_per_kwp,tier_multiplier,updated_at", "order": "tier.asc,size_band.asc"},
        timeout=20,
    )
    if r.status_code == 404:
        return []
    if r.status_code >= 300:
        raise RuntimeError(f"Supabase pv_pricing fetch failed: {r.status_code} {r.text}")
    return r.json() or []


def admin_update_pv_pricing_row(cfg: dict, row_id: int, patch: dict) -> dict:
    base = cfg["url"]
    r = requests.patch(
        f"{base}/rest/v1/pv_pricing",
        headers=_headers(cfg),
        params={"id": f"eq.{row_id}", "select": "id,tier,size_band,unit_cost_bs_per_kwp,tier_multiplier,updated_at"},
        json=patch,
        timeout=20,
    )
    if r.status_code >= 300:
        raise RuntimeError(f"Supabase pv_pricing update failed: {r.status_code} {r.text}")
    data = r.json()
    if isinstance(data, list) and data:
        return data[0]
    return data

def get_detection_config(cfg: dict) -> dict:
    url, service_role_key = _cfg_parts(cfg)

    endpoint = f"{url}/rest/v1/detection_config?select=use_open_buildings_fallback,open_buildings_min_confidence,open_buildings_max_distance_m&id=eq.1"

    req = urlrequest.Request(
        endpoint,
        headers=_supabase_rest_headers(service_role_key),
        method="GET",
    )

    try:
        with urlrequest.urlopen(req, timeout=20) as resp:
            raw = resp.read().decode("utf-8")
            rows = json.loads(raw) if raw else []
    except urlerror.HTTPError as e:
        body = e.read().decode("utf-8", errors="ignore")
        raise RuntimeError(f"Supabase detection_config GET failed: {e.code} {body}")
    except Exception as e:
        raise RuntimeError(f"Supabase detection_config GET failed: {e}")

    if rows and isinstance(rows, list):
        row = rows[0]
        return {
            "use_open_buildings_fallback": bool(row.get("use_open_buildings_fallback", False)),
            "open_buildings_min_confidence": float(row.get("open_buildings_min_confidence", 0.65)),
            "open_buildings_max_distance_m": float(row.get("open_buildings_max_distance_m", 35.0)),
        }

    return {
        "use_open_buildings_fallback": False,
        "open_buildings_min_confidence": 0.65,
        "open_buildings_max_distance_m": 35.0,
    }

def fetch_avg_installed_kwp_price(cfg: dict, city: str | None = None) -> float | None:
    base = cfg["url"]

    params = {
        "select": "installed_kwp_price_bs",
        "status": "eq.approved",
        "installed_kwp_price_bs": "not.is.null",
    }

    if city:
        params["city"] = f"eq.{city}"

    r = requests.get(
        f"{base}/rest/v1/installers",
        headers=_headers(cfg),
        params=params,
        timeout=20,
    )

    if r.status_code >= 300:
        return None

    rows = r.json() or []
    vals = []
    for row in rows:
        try:
            v = float(row.get("installed_kwp_price_bs") or 0)
            if v > 0:
                vals.append(v)
        except Exception:
            continue

    if not vals:
        return None

    return sum(vals) / len(vals)

def update_detection_config(cfg: dict, patch: dict) -> dict:
    url, service_role_key = _cfg_parts(cfg)

    payload = {
        "id": 1,
        "use_open_buildings_fallback": bool(patch.get("use_open_buildings_fallback", False)),
        "open_buildings_min_confidence": float(patch.get("open_buildings_min_confidence", 0.65)),
        "open_buildings_max_distance_m": float(patch.get("open_buildings_max_distance_m", 35.0)),
    }

    endpoint = f"{url}/rest/v1/detection_config?id=eq.1"

    req = urlrequest.Request(
        endpoint,
        data=json.dumps(payload).encode("utf-8"),
        headers=_supabase_rest_headers(service_role_key),
        method="PATCH",
    )

    try:
        with urlrequest.urlopen(req, timeout=20) as resp:
            raw = resp.read().decode("utf-8")
            rows = json.loads(raw) if raw else []
    except urlerror.HTTPError as e:
        body = e.read().decode("utf-8", errors="ignore")
        raise RuntimeError(f"Supabase detection_config PATCH failed: {e.code} {body}")
    except Exception as e:
        raise RuntimeError(f"Supabase detection_config PATCH failed: {e}")

    if rows and isinstance(rows, list):
        row = rows[0]
        return {
            "use_open_buildings_fallback": bool(row.get("use_open_buildings_fallback", False)),
            "open_buildings_min_confidence": float(row.get("open_buildings_min_confidence", 0.65)),
            "open_buildings_max_distance_m": float(row.get("open_buildings_max_distance_m", 35.0)),
        }

    return payload