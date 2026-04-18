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


def _collect_geojson_files() -> list[Path]:
    """
    Busca todos los archivos open_buildings_*.geojson dentro de la carpeta configurada.
    Si OPEN_BUILDINGS_GEOJSON está definido y apunta a un archivo, usa solo ese archivo.
    """
    single_file = os.getenv("OPEN_BUILDINGS_GEOJSON")
    if single_file:
        p = Path(single_file)
        if not p.exists():
            raise FileNotFoundError(f"No existe el archivo definido en OPEN_BUILDINGS_GEOJSON: {p}")
        if p.is_dir():
            raise IsADirectoryError(f"OPEN_BUILDINGS_GEOJSON apunta a una carpeta, no a un archivo: {p}")
        return [p]

    base_dir = Path(
        os.getenv("OPEN_BUILDINGS_DIR", "backend/data/open_buildings")
    )

    if not base_dir.exists():
        raise FileNotFoundError(f"No existe la carpeta: {base_dir}")

    files = sorted(base_dir.glob("open_buildings_*.geojson"))
    if not files:
        raise RuntimeError(f"No se encontraron archivos open_buildings_*.geojson en {base_dir}")

    return files


def _extract_rows_from_geojson(geojson_path: Path) -> list[tuple[Any, Any, str]]:
    print(f"Leyendo: {geojson_path}")

    with geojson_path.open("r", encoding="utf-8") as f:
        data = json.load(f)

    features = data.get("features", [])
    if not features:
        print(f"Advertencia: {geojson_path.name} no tiene features")
        return []

    rows: list[tuple[Any, Any, str]] = []

    for ft in features:
        geom = ft.get("geometry")
        props = ft.get("properties", {}) or {}

        if not geom:
            continue

        geom_type = geom.get("type")
        if geom_type not in {"Polygon", "MultiPolygon"}:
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

    print(f"Features válidas en {geojson_path.name}: {len(rows)}")
    return rows


def main():
    load_dotenv()

    database_url = os.getenv("SUPABASE_DB_URL")
    if not database_url:
        raise RuntimeError("Falta SUPABASE_DB_URL en .env")

    geojson_files = _collect_geojson_files()
    print("Archivos a importar:")
    for f in geojson_files:
        print(f" - {f}")

    all_rows: list[tuple[Any, Any, str]] = []

    for geojson_path in geojson_files:
        rows = _extract_rows_from_geojson(geojson_path)
        all_rows.extend(rows)

    if not all_rows:
        raise RuntimeError("No se encontraron features válidas para insertar")

    print(f"Total de features válidas para insertar: {len(all_rows)}")

    conn = psycopg2.connect(database_url)
    conn.autocommit = False

    try:
        with conn.cursor() as cur:
            cur.execute("truncate table open_buildings_footprints restart identity;")

            sql = """
                insert into open_buildings_footprints (confidence, area_m2, geom)
                values (%s, %s, ST_SetSRID(ST_GeomFromGeoJSON(%s), 4326))
            """

            for i in range(0, len(all_rows), BATCH_SIZE):
                batch = all_rows[i:i + BATCH_SIZE]
                execute_batch(cur, sql, batch, page_size=BATCH_SIZE)
                conn.commit()
                print(f"Insertados: {min(i + BATCH_SIZE, len(all_rows))}/{len(all_rows)}")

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