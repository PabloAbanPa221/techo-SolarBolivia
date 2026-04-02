export type AdminStatsResponse = {
  totalSimulations: number;
  totalLeads: number;
  totalSavingsCalculated: number;
  activeUsers: number;
  quotes_today: number;
  quotes_7d: number;
  weekly_quotes?: number[];
};

export type PvPricingRow = {
  id: number;
  tier: 'entry' | 'standard' | 'premium';
  size_band: 'lt10' | 'lt50' | 'lt500' | 'gte500';
  unit_cost_bs_per_kwp: number;
  tier_multiplier: number | null;
  updated_at?: string;
};

export type RoofFallbackConfig = {
  google_open_buildings_enabled: boolean;
  fallback_confidence_threshold: number;
};

const API_URL = (import.meta.env.VITE_ROOF_API_URL ?? '').replace(/\/+$/, '');
const ADMIN_KEY = (import.meta.env.VITE_ADMIN_API_KEY as string) || '';

function headers() {
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (ADMIN_KEY) {
    h['x-admin-key'] = ADMIN_KEY;
  }

  return h;
}

export async function fetchAdminStats(): Promise<AdminStatsResponse> {
  if (!API_URL) throw new Error('Falta VITE_ROOF_API_URL');

  const res = await fetch(`${API_URL}/admin/stats`, {
    headers: headers(),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Admin stats error: ${res.status} ${txt}`);
  }

  return await res.json();
}

export async function fetchPvPricing(): Promise<PvPricingRow[]> {
  if (!API_URL) throw new Error('Falta VITE_ROOF_API_URL');

  const res = await fetch(`${API_URL}/admin/pv-pricing`, {
    headers: headers(),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`PV pricing error: ${res.status} ${txt}`);
  }

  const json = await res.json();
  return (json?.rows ?? []) as PvPricingRow[];
}

export async function updatePvPricingRow(
  rowId: number,
  patch: {
    unit_cost_bs_per_kwp: number;
    tier_multiplier?: number | null;
  }
): Promise<PvPricingRow> {
  if (!API_URL) throw new Error('Falta VITE_ROOF_API_URL');

  const res = await fetch(`${API_URL}/admin/pv-pricing/${rowId}`, {
    method: 'PUT',
    headers: headers(),
    body: JSON.stringify({
      unit_cost_bs_per_kwp: patch.unit_cost_bs_per_kwp,
      tier_multiplier: patch.tier_multiplier ?? null,
    }),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`PV pricing update error: ${res.status} ${txt}`);
  }

  const json = await res.json();
  return json?.row as PvPricingRow;
}

export type DetectionConfigResponse = {
  use_open_buildings_fallback: boolean;
  open_buildings_min_confidence: number;
};

export async function fetchDetectionConfig(): Promise<DetectionConfigResponse> {
  if (!API_URL) throw new Error('Falta VITE_ROOF_API_URL');
  const res = await fetch(`${API_URL}/admin/detection-config`, { headers: headers() });
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    throw new Error(`Detection config error: ${res.status} ${t}`);
  }
  return await res.json();
}

export async function updateDetectionConfig(
  patch: DetectionConfigResponse
): Promise<DetectionConfigResponse> {
  if (!API_URL) throw new Error('Falta VITE_ROOF_API_URL');
  const res = await fetch(`${API_URL}/admin/detection-config`, {
    method: 'PUT',
    headers: headers(),
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    throw new Error(`Detection config update error: ${res.status} ${t}`);
  }
  return await res.json();
}
export async function fetchRoofFallbackConfig(): Promise<RoofFallbackConfig> {
  if (!API_URL) throw new Error('Falta VITE_ROOF_API_URL');

  const res = await fetch(`${API_URL}/admin/roof-fallback-config`, {
    headers: headers(),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Roof fallback config error: ${res.status} ${txt}`);
  }

  const json = await res.json();

  return {
    google_open_buildings_enabled: Boolean(json?.google_open_buildings_enabled),
    fallback_confidence_threshold: Number(json?.fallback_confidence_threshold ?? 0.65),
  };
}

export async function updateRoofFallbackConfig(
  payload: RoofFallbackConfig
): Promise<RoofFallbackConfig> {
  if (!API_URL) throw new Error('Falta VITE_ROOF_API_URL');

  const res = await fetch(`${API_URL}/admin/roof-fallback-config`, {
    method: 'PUT',
    headers: headers(),
    body: JSON.stringify({
      google_open_buildings_enabled: Boolean(payload.google_open_buildings_enabled),
      fallback_confidence_threshold: Number(payload.fallback_confidence_threshold),
    }),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Roof fallback config update error: ${res.status} ${txt}`);
  }

  const json = await res.json();

  return {
    google_open_buildings_enabled: Boolean(json?.google_open_buildings_enabled),
    fallback_confidence_threshold: Number(json?.fallback_confidence_threshold ?? 0.65),
  };
}