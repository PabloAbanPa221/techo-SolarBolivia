const API_URL = (import.meta.env.VITE_ROOF_API_URL ?? '').replace(/\/+$/, '');

export type DetectRoofRequest = {
  lat: number;
  lng: number;
  zoom?: number;
  mapType?: 'sat' | 'osm';
};

export type DetectRoofResponse = {
  roof_id: string;
  confidence: number;
  area_m2: number;
  polygon: [number, number][];
  geojson: {
    type: 'Polygon';
    coordinates: number[][][];
  };
  source?: 'model' | 'fallback';
  fallback_note?: string | null;
};

export async function detectRoof(req: DetectRoofRequest): Promise<DetectRoofResponse> {
  if (!API_URL) throw new Error('Falta VITE_ROOF_API_URL en .env.local');

  const payload: DetectRoofRequest = {
    lat: Number(req.lat),
    lng: Number(req.lng),
    zoom: typeof req.zoom === 'number' ? req.zoom : undefined,
    mapType: req.mapType,
  };

  const res = await fetch(`${API_URL}/roof/detect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Roof API error: ${res.status} ${txt}`);
  }

  return await res.json();
}

export async function detectRoofONNX(req: DetectRoofRequest): Promise<DetectRoofResponse> {
  if (!API_URL) throw new Error('Falta VITE_ROOF_API_URL en .env.local');

  const payload: DetectRoofRequest = {
    lat: Number(req.lat),
    lng: Number(req.lng),
    zoom: typeof req.zoom === 'number' ? req.zoom : undefined,
    mapType: req.mapType,
  };

  const res = await fetch(`${API_URL}/roof/detect-onnx`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Roof ONNX API error: ${res.status} ${txt}`);
  }

  return await res.json();
}

export type ExportChipRequest = {
  lat: number;
  lng: number;
  zoom?: number;
  size?: number;
};

export type ExportChipResponse = {
  success: boolean;
  id: string;
  image?: string;
  meta?: string;
};

export async function exportRoofChip(req: ExportChipRequest): Promise<ExportChipResponse> {
  if (!API_URL) throw new Error('Falta VITE_ROOF_API_URL en .env.local');

  const payload: ExportChipRequest = {
    lat: Number(req.lat),
    lng: Number(req.lng),
    zoom: typeof req.zoom === 'number' ? req.zoom : 19,
    size: typeof req.size === 'number' ? req.size : 512,
  };

  const res = await fetch(`${API_URL}/dataset/export-chip`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Dataset export error: ${res.status} ${txt}`);
  }

  return await res.json();
}

export type RoofFeedbackRequest = {
  model_version?: string;
  feedback: 'correct' | 'partial' | 'incorrect';

  lat: number;
  lng: number;
  ui_zoom?: number;
  infer_zoom?: number;

  click_lat: number;
  click_lng: number;

  area_m2: number;
  confidence: number;

  roof_id?: string;
  polygon_geojson: {
    type: 'Polygon';
    coordinates: number[][][];
  };

  chip_id?: string;
  chip_path?: string;
  mask_path?: string;

  notes?: string;
};

export type RoofFeedbackResponse = {
  success: boolean;
  quality_tier: 'bronze' | 'silver' | 'gold_candidate' | 'gold';
  auto_passed: boolean;
  click_inside_polygon: boolean;
  geom_score: number;
  saved?: any;
};

export async function saveRoofFeedback(payload: RoofFeedbackRequest): Promise<RoofFeedbackResponse> {
  if (!API_URL) throw new Error('Falta VITE_ROOF_API_URL en .env.local');

  const res = await fetch(`${API_URL}/roof/feedback`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Roof feedback API error: ${res.status} ${txt}`);
  }

  return await res.json();
}