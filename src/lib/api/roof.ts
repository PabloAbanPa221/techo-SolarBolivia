const API_URL = import.meta.env.VITE_ROOF_API_URL as string;

if (!API_URL) {
  console.warn('Falta VITE_ROOF_API_URL');
}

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
  polygon: Array<[number, number]>;
  geojson: {
    type: 'Polygon';
    coordinates: number[][][];
  };
  source?: 'model' | 'fallback';
  fallback_note?: string | null;
};

export type ExportRoofChipRequest = {
  lat: number;
  lng: number;
  zoom: number;
  size?: number;
};

export type ExportRoofChipResponse = {
  id: string;
  path?: string;
};

export type RoofFeedbackSourceType = 'model' | 'fallback' | 'manual';
export type RoofFeedbackValue = 'correct' | 'partial' | 'incorrect';
export type RoofFeedbackReviewStatus = 'pending' | 'approved' | 'rejected';
export type RoofFeedbackQualityTier = 'bronze' | 'silver' | 'gold_candidate' | 'gold';
export type TrainingSplit = 'train' | 'val' | 'test';

export type SaveRoofFeedbackRequest = {
  model_version?: string;
  feedback: RoofFeedbackValue;

  lat: number;
  lng: number;
  click_lat: number;
  click_lng: number;

  ui_zoom?: number;
  infer_zoom?: number;

  area_m2: number;
  confidence?: number;

  roof_id?: string;
  polygon_geojson: {
    type: 'Polygon';
    coordinates: number[][][];
  };

  bbox?: Record<string, any> | null;

  chip_id?: string | null;
  chip_path?: string | null;
  mask_path?: string | null;

  click_inside_polygon?: boolean;
  geom_score?: number;
  auto_passed?: boolean;
  notes?: string | null;

  source_type?: RoofFeedbackSourceType;
  city?: string | null;
  department?: string | null;
  manual_polygon_geojson?: {
    type: 'Polygon';
    coordinates: number[][][];
  } | null;
  chip_width?: number | null;
  chip_height?: number | null;
};

export type SaveRoofFeedbackResponse = {
  id: string;
  review_status: RoofFeedbackReviewStatus;
  quality_tier: RoofFeedbackQualityTier;
  approved_for_training: boolean;
};

export type RoofFeedbackAdminRecord = {
  id: string;
  created_at: string;
  updated_at?: string;

  model_version: string;
  feedback: RoofFeedbackValue;
  review_status: RoofFeedbackReviewStatus;
  quality_tier: RoofFeedbackQualityTier;
  approved_for_training: boolean;

  source_type?: RoofFeedbackSourceType | null;

  lat: number;
  lng: number;
  click_lat: number;
  click_lng: number;

  ui_zoom?: number | null;
  infer_zoom?: number | null;

  area_m2: number;
  confidence: number;

  roof_id?: string | null;
  polygon_geojson: {
    type: 'Polygon';
    coordinates: number[][][];
  };

  reviewed_polygon_geojson?: {
    type: 'Polygon';
    coordinates: number[][][];
  } | null;

  manual_polygon_geojson?: {
    type: 'Polygon';
    coordinates: number[][][];
  } | null;

  bbox?: Record<string, any> | null;

  chip_id?: string | null;
  chip_path?: string | null;
  mask_path?: string | null;
  reviewed_mask_path?: string | null;

  click_inside_polygon?: boolean;
  geom_score?: number;
  auto_passed?: boolean;

  city?: string | null;
  department?: string | null;

  reviewed_by?: string | null;
  reviewed_at?: string | null;
  export_batch_id?: string | null;
  exported_at?: string | null;
  training_split?: TrainingSplit | null;

  notes?: string | null;
  notes_admin?: string | null;

  chip_width?: number | null;
  chip_height?: number | null;
};

export type RoofFeedbackAdminListResponse = {
  items: RoofFeedbackAdminRecord[];
  total: number;
};

export type ReviewRoofFeedbackRequest = {
  review_status: RoofFeedbackReviewStatus;
  quality_tier?: RoofFeedbackQualityTier;
  approved_for_training?: boolean;
  notes_admin?: string | null;
  reviewed_polygon_geojson?: {
    type: 'Polygon';
    coordinates: number[][][];
  } | null;
  reviewed_mask_path?: string | null;
  training_split?: TrainingSplit;
};

export type RoofFeedbackMonthlyMetricsRow = {
  month_bucket: string;
  total_samples: number;
  total_correct: number;
  total_partial: number;
  total_incorrect: number;
  total_gold: number;
  total_gold_candidate: number;
  total_silver: number;
  total_bronze: number;
  total_model: number;
  total_fallback: number;
  total_manual: number;
  total_reviewed_approved: number;
  total_reviewed_rejected: number;
  total_reviewed_pending: number;
  total_approved_for_training: number;
};

export type RoofFeedbackMonthlyMetricsResponse = {
  rows: RoofFeedbackMonthlyMetricsRow[];
};

export type RoofFeedbackMonthlyByModelRow = {
  month_bucket: string;
  model_version: string;
  total_samples: number;
  total_correct: number;
  total_partial: number;
  total_incorrect: number;
  total_manual: number;
  total_fallback: number;
  total_model: number;
};

export type RoofFeedbackMonthlyByModelResponse = {
  rows: RoofFeedbackMonthlyByModelRow[];
};

export type ExportTrainingDatasetRequest = {
  name: string;
  notes?: string | null;
  include_gold?: boolean;
  include_silver?: boolean;
  include_gold_candidate?: boolean;
  only_approved_for_training?: boolean;
  month?: string;
  model_version?: string;
  source_type?: RoofFeedbackSourceType;
  limit?: number;
  val_ratio?: number;
  test_ratio?: number;
};

export type ExportTrainingDatasetResponse = {
  batch_id: string;
  name: string;
  total_items: number;
  export_dir: string;
};

function ensureApiUrl() {
  if (!API_URL) {
    throw new Error('Falta VITE_ROOF_API_URL en .env.local');
  }
}

function getAdminHeaders(): HeadersInit {
  const adminKey = import.meta.env.VITE_ADMIN_API_KEY as string | undefined;
  return adminKey ? { 'x-admin-key': adminKey } : {};
}

async function parseJsonSafe<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

async function parseErrorText(res: Response): Promise<string> {
  const txt = await res.text().catch(() => '');
  return txt || res.statusText || 'Error desconocido';
}

export async function detectRoof(req: DetectRoofRequest): Promise<DetectRoofResponse> {
  ensureApiUrl();

  const res = await fetch(`${API_URL}/roof/detect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });

  if (!res.ok) {
    throw new Error(`detectRoof error: ${res.status} ${await parseErrorText(res)}`);
  }

  return parseJsonSafe<DetectRoofResponse>(res);
}

export async function detectRoofONNX(req: DetectRoofRequest): Promise<DetectRoofResponse> {
  ensureApiUrl();

  const res = await fetch(`${API_URL}/roof/detect-onnx`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });

  if (!res.ok) {
    throw new Error(`detectRoofONNX error: ${res.status} ${await parseErrorText(res)}`);
  }

  return parseJsonSafe<DetectRoofResponse>(res);
}

export async function exportRoofChip(req: ExportRoofChipRequest): Promise<ExportRoofChipResponse> {
  ensureApiUrl();

  const res = await fetch(`${API_URL}/dataset/export-chip`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAdminHeaders() },
    body: JSON.stringify(req),
  });

  if (!res.ok) {
    throw new Error(`exportRoofChip error: ${res.status} ${await parseErrorText(res)}`);
  }

  return parseJsonSafe<ExportRoofChipResponse>(res);
}

export async function saveRoofFeedback(
  req: SaveRoofFeedbackRequest
): Promise<SaveRoofFeedbackResponse> {
  ensureApiUrl();

  const res = await fetch(`${API_URL}/feedback/roof`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model_version: req.model_version ?? 'v4',
      infer_zoom: req.infer_zoom ?? 19,
      confidence: req.confidence ?? 0,
      click_inside_polygon: req.click_inside_polygon ?? false,
      geom_score: req.geom_score ?? 0,
      auto_passed: req.auto_passed ?? false,
      source_type: req.source_type ?? 'model',
      ...req,
    }),
  });

  if (!res.ok) {
    throw new Error(`saveRoofFeedback error: ${res.status} ${await parseErrorText(res)}`);
  }

  return parseJsonSafe<SaveRoofFeedbackResponse>(res);
}

export async function listRoofFeedbackAdmin(params?: {
  month?: string;
  review_status?: RoofFeedbackReviewStatus;
  quality_tier?: RoofFeedbackQualityTier;
  source_type?: RoofFeedbackSourceType;
  model_version?: string;
  approved_for_training?: boolean;
  limit?: number;
}): Promise<RoofFeedbackAdminListResponse> {
  ensureApiUrl();

  const url = new URL(`${API_URL}/feedback/admin/roof`);
  if (params?.month) url.searchParams.set('month', params.month);
  if (params?.review_status) url.searchParams.set('review_status', params.review_status);
  if (params?.quality_tier) url.searchParams.set('quality_tier', params.quality_tier);
  if (params?.source_type) url.searchParams.set('source_type', params.source_type);
  if (params?.model_version) url.searchParams.set('model_version', params.model_version);
  if (typeof params?.approved_for_training === 'boolean') {
    url.searchParams.set('approved_for_training', String(params.approved_for_training));
  }
  if (params?.limit) url.searchParams.set('limit', String(params.limit));

  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...getAdminHeaders(),
    },
  });

  if (!res.ok) {
    throw new Error(`listRoofFeedbackAdmin error: ${res.status} ${await parseErrorText(res)}`);
  }

  return parseJsonSafe<RoofFeedbackAdminListResponse>(res);
}

export async function reviewRoofFeedbackAdmin(
  feedbackId: string,
  payload: ReviewRoofFeedbackRequest
): Promise<{ ok: boolean; updated: RoofFeedbackAdminRecord[] }> {
  ensureApiUrl();

  const res = await fetch(`${API_URL}/feedback/admin/roof/${encodeURIComponent(feedbackId)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...getAdminHeaders(),
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`reviewRoofFeedbackAdmin error: ${res.status} ${await parseErrorText(res)}`);
  }

  return parseJsonSafe<{ ok: boolean; updated: RoofFeedbackAdminRecord[] }>(res);
}

export async function getRoofFeedbackMonthlyMetrics(): Promise<RoofFeedbackMonthlyMetricsResponse> {
  ensureApiUrl();

  const res = await fetch(`${API_URL}/feedback/admin/metrics/monthly`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...getAdminHeaders(),
    },
  });

  if (!res.ok) {
    throw new Error(`getRoofFeedbackMonthlyMetrics error: ${res.status} ${await parseErrorText(res)}`);
  }

  return parseJsonSafe<RoofFeedbackMonthlyMetricsResponse>(res);
}

export async function getRoofFeedbackMonthlyByModel(): Promise<RoofFeedbackMonthlyByModelResponse> {
  ensureApiUrl();

  const res = await fetch(`${API_URL}/feedback/admin/metrics/monthly-by-model`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...getAdminHeaders(),
    },
  });

  if (!res.ok) {
    throw new Error(`getRoofFeedbackMonthlyByModel error: ${res.status} ${await parseErrorText(res)}`);
  }

  return parseJsonSafe<RoofFeedbackMonthlyByModelResponse>(res);
}

export async function exportTrainingDataset(
  payload: ExportTrainingDatasetRequest
): Promise<void> {
  ensureApiUrl();

  const res = await fetch(`${API_URL}/feedback/admin/export-training-dataset`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAdminHeaders(),
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(text || 'Error exportando dataset');
  }

  const blob = await res.blob();

  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${payload.name || 'dataset'}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();

  window.URL.revokeObjectURL(url);
}

export async function getRoofFeedbackPreview(feedbackId: string) {
  const API_URL = import.meta.env.VITE_ROOF_API_URL as string;
  if (!API_URL) throw new Error('Falta VITE_ROOF_API_URL en .env.local');

  const res = await fetch(`${API_URL}/feedback/admin/roof/${encodeURIComponent(feedbackId)}/preview`);
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`getRoofFeedbackPreview error: ${res.status} ${txt}`);
  }
  return await res.json();
}

export async function listVerifiedFootprints() {
  const API_URL = import.meta.env.VITE_ROOF_API_URL as string;
  if (!API_URL) throw new Error('Falta VITE_ROOF_API_URL en .env.local');

  const res = await fetch(`${API_URL}/feedback/admin/verified-footprints`);
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`listVerifiedFootprints error: ${res.status} ${txt}`);
  }
  return await res.json();
}

export async function approveFootprint(data: {
  feedback_id: string;
  lat: number;
  lng: number;
  area_m2: number;
  confidence?: number;
  geojson: any;
  source_origin?: string;
  model_version?: string;
  city?: string;
  notes?: string;
}) {
  const API_URL = import.meta.env.VITE_ROOF_API_URL as string;
  if (!API_URL) throw new Error('Falta VITE_ROOF_API_URL en .env.local');

  const res = await fetch(`${API_URL}/feedback/approve-footprint`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Approve footprint error: ${res.status} ${txt}`);
  }

  return await res.json();
}

