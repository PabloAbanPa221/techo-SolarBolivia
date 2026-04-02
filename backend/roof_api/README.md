# Roof API (FastAPI) — detección de techo

Este microservicio es el **punto de integración** entre el click del mapa (React+Leaflet) y tu modelo (U‑Net / segmentación).

En este repo lo dejamos funcionando **desde ya** con un modo `mock` (genera un polígono cuadrado alrededor del click) para validar la integración end‑to‑end.
Luego, cuando tengas el modelo, solo cambias el "engine" en `engine.py`.

## 1) Requisitos

- Python 3.10+

Instala dependencias:

```bash
cd backend/roof_api
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\\Scripts\\activate
pip install -r requirements.txt
```

## 2) Configuración

Variables (opcional):

- `ROOF_API_PORT` (default 8008)
- `ROOF_ENGINE` (`mock` por defecto)
- `MODEL_PATH` (cuando uses un modelo real)

## 3) Ejecutar

```bash
cd backend/roof_api
uvicorn main:app --host 0.0.0.0 --port 8008 --reload
```

Probar:

```bash
curl -X POST http://localhost:8008/roof/detect \
  -H "Content-Type: application/json" \
  -d '{"lat":-16.5,"lng":-68.15,"zoom":17,"mapType":"sat"}'
```

## 4) Conectar con el Frontend

En `.env.local` (en la raíz del proyecto):

```ini
VITE_ROOF_API_URL=http://localhost:8008
```

Arranca el front (`npm run dev`) y haz click en el mapa.

## 5) Cambiar a modelo real

Cuando tengas tu U‑Net listo (Torch / ONNX), edita:

- `engine.py` → implementa `detect_polygon()` usando tu máscara → contorno → polígono.

Mantén el mismo contrato de salida para que el Frontend no cambie.
