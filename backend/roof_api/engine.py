from __future__ import annotations

import os
import uuid
from typing import Optional
import math


def _meters_to_deg_lat(m: float) -> float:
    # ~111,320 m por grado de latitud
    return m / 111_320.0


def _meters_to_deg_lng(m: float, lat: float) -> float:
    # longitud depende de cos(lat)
    return m / (111_320.0 * math.cos(math.radians(lat)))


def _square_around_point(lat: float, lng: float, side_m: float) -> list[tuple[float, float]]:
    """Square polygon around point in Leaflet format: [(lat,lng), ...]"""
    dlat = _meters_to_deg_lat(side_m / 2.0)
    dlng = _meters_to_deg_lng(side_m / 2.0, lat)

    return [
        (lat + dlat, lng + dlng),
        (lat + dlat, lng - dlng),
        (lat - dlat, lng - dlng),
        (lat - dlat, lng + dlng),
    ]


def _area_m2_from_square(side_m: float) -> float:
    return float(side_m * side_m)


def _to_geojson(poly_latlng: list[tuple[float, float]]):
    ring = [[lng, lat] for (lat, lng) in poly_latlng]
    if ring[0] != ring[-1]:
        ring.append(ring[0])
    return {"type": "Polygon", "coordinates": [ring]}


def detect_polygon(*, lat: float, lng: float, zoom: Optional[int], map_type: Optional[str]):
    engine = (os.getenv("ROOF_ENGINE") or "mock").lower().strip()

    if engine == "mock":
        side_m = 14.0
        if zoom is not None:
            side_m = max(10.0, min(22.0, 24.0 - (zoom - 14) * 2.0))

        poly = _square_around_point(lat, lng, side_m=side_m)
        area_m2 = _area_m2_from_square(side_m)
        geojson = _to_geojson(poly)

        return {
            "roof_id": f"roof_{uuid.uuid4().hex[:12]}",
            "confidence": 0.55,
            "area_m2": round(area_m2, 2),
            "polygon": poly,
            "geojson": geojson,
        }

    raise RuntimeError(
        f"ROOF_ENGINE='{engine}' no está implementado todavía. "
        "Usa ROOF_ENGINE=mock para validar integración."
    )
