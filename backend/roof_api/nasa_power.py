from __future__ import annotations

import os
import time
from typing import Dict, Tuple

import httpx

# Cache simple en memoria:
# key = (round(lat, 3), round(lng, 3), start_year, end_year)
# value = (expires_at_ts, hsp_annual)
_CACHE: Dict[Tuple[float, float, int, int], Tuple[float, float]] = {}

NASA_POWER_TIMEOUT = float(os.getenv("NASA_POWER_TIMEOUT_SECONDS", "12"))
NASA_POWER_CACHE_TTL_SECONDS = int(os.getenv("NASA_POWER_CACHE_TTL_SECONDS", str(60 * 60 * 24 * 30)))  # 30 días


def _cache_key(lat: float, lng: float, start_year: int, end_year: int) -> Tuple[float, float, int, int]:
    return (round(float(lat), 3), round(float(lng), 3), int(start_year), int(end_year))


def _extract_monthly_climatology_avg_daily_kwh_m2(payload: dict) -> float:
    """
    NASA POWER climatology suele devolver:
      properties.parameter.ALLSKY_SFC_SW_DWN = {
        "JAN": ..., "FEB": ..., ..., "ANN": ...
      }

    Para energía solar, ALLSKY_SFC_SW_DWN representa radiación diaria promedio
    en kWh/m²/día para el periodo consultado.
    """
    params = (
        payload.get("properties", {})
        .get("parameter", {})
        .get("ALLSKY_SFC_SW_DWN", {})
    )

    if not isinstance(params, dict) or not params:
        raise ValueError("Respuesta NASA POWER sin ALLSKY_SFC_SW_DWN")

    # Preferimos promedio anual si existe
    ann = params.get("ANN")
    if ann is not None:
        return float(ann)

    # Fallback: promedio mensual simple
    month_keys = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]
    vals = []
    for k in month_keys:
        v = params.get(k)
        if v is not None:
            vals.append(float(v))

    if not vals:
        raise ValueError("No se encontraron valores mensuales en NASA POWER")

    return sum(vals) / len(vals)


def get_hsp_annual_from_nasa_power(
    *,
    lat: float,
    lng: float,
    start_year: int = 2014,
    end_year: int = 2023,
) -> float:
    """
    Retorna HSP anual equivalente en h/año:
      HSP_anual = promedio_diario_kWh_m2_dia * 365

    Usamos climatología multi-anual (opción B).
    """
    key = _cache_key(lat, lng, start_year, end_year)
    now = time.time()

    cached = _CACHE.get(key)
    if cached and cached[0] > now:
        return cached[1]

    url = (
        "https://power.larc.nasa.gov/api/temporal/climatology/point"
        f"?parameters=ALLSKY_SFC_SW_DWN"
        f"&community=RE"
        f"&longitude={float(lng):.6f}"
        f"&latitude={float(lat):.6f}"
        f"&format=JSON"
        f"&start={int(start_year)}"
        f"&end={int(end_year)}"
    )

    with httpx.Client(timeout=NASA_POWER_TIMEOUT, follow_redirects=True) as client:
        resp = client.get(url)
        resp.raise_for_status()
        payload = resp.json()

    avg_daily_hsp = _extract_monthly_climatology_avg_daily_kwh_m2(payload)
    hsp_annual = float(avg_daily_hsp) * 365.0

    _CACHE[key] = (now + NASA_POWER_CACHE_TTL_SECONDS, hsp_annual)
    return hsp_annual