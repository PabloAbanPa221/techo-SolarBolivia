import json
import os
from pathlib import Path
from typing import Any

import psycopg2
from psycopg2.extras import execute_batch
from dotenv import load_dotenv


BATCH_SIZE = 1000


def _get_prop(props: dict[str, Any], *keys: str, default=None):
    for k in keys:
        if k in props and props[k] is not None:
            return props[k]
    return default


def main():
    load_dotenv()

    geojson_path = Path(
        os.getenv("OPEN_BUILDINGS_GEOJSON", "backend/data/open_buildings/open_buildings_tarija.geojson")
    )

    database_url = os.getenv("SUPABASE_DB_URL")
    if not database_url:
        raise RuntimeError("Falta SUPABASE_DB_URL en .env")

    if not geojson_path.exists():
        raise FileNotFoundError(f"No existe el archivo: {geojson_path}")

    print(f"Leyendo: {geojson_path}")
    with geojson_path.open("r", encoding="utf-8") as f:
        data = json.load(f)

    features = data.get("features", [])
    if not features:
        raise RuntimeError("El GeoJSON no tiene features")

    rows: list[tuple[Any, Any, str]] = []

    for ft in features:
        geom = ft.get("geometry")
        props = ft.get("properties", {}) or {}

        if not geom:
            continue
        if geom.get("type") != "Polygon":
            continue

        confidence = _get_prop(
            props,
            "confidence",
            "score",
            "confidence_score",
            "probability",
            default=None,
        )

        area_m2 = _get_prop(
            props,
            "area_m2",
            "area_in_meters",
            "area",
            default=None,
        )

        rows.append(
            (
                float(confidence) if confidence is not None else None,
                float(area_m2) if area_m2 is not None else None,
                json.dumps(geom),
            )
        )

    print(f"Features válidas para insertar: {len(rows)}")

    conn = psycopg2.connect(database_url)
    conn.autocommit = False

    try:
        with conn.cursor() as cur:
            cur.execute("truncate table open_buildings_footprints restart identity;")

            sql = """
                insert into open_buildings_footprints (confidence, area_m2, geom)
                values (%s, %s, ST_SetSRID(ST_GeomFromGeoJSON(%s), 4326))
            """

            for i in range(0, len(rows), BATCH_SIZE):
                batch = rows[i:i + BATCH_SIZE]
                execute_batch(cur, sql, batch, page_size=BATCH_SIZE)
                conn.commit()
                print(f"Insertados: {min(i + BATCH_SIZE, len(rows))}/{len(rows)}")

        print("Importación completada correctamente.")

        with conn.cursor() as cur:
            cur.execute("select count(*) from open_buildings_footprints;")
            total = cur.fetchone()[0]
            print(f"Total en tabla: {total}")

    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


if __name__ == "__main__":
    main()