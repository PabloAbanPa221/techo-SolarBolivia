export type PvCategory = 'residential' | 'commercial' | 'industrial';

export type PvBasicRequest = {
  area_m2: number;
  bill_bs_month: number;
  consumption_kwh_month: number;

  lat?: number;
  lng?: number;

  hsp_annual?: number;
  category?: PvCategory;
  coverage_fraction?: number;
  unit_cost_bs_per_kwp?: number;
};

export type PvBasicResponse = {
  kwp: number;
  annual_kwh: number;
  savings_bs_year: number;
  estimated_cost_bs: number;
  roi_years: number | null;
  hsp_annual_used: number;

  tariff_bs_kwh: number;
  tariff_valid: boolean;
  tariff_note?: string | null;
  van_bs: number;
  tir_pct: number | null;
  lcoe_bs_kwh: number;

  area_m2?: number;
  category?: string;
  tier?: string;

  equivalent_years_of_current_bill?: number | null;
  current_bill_annual_bs?: number;
  grid_cost_25y_bs?: number;
  solar_cost_25y_bs?: number;
  net_savings_25y_bs?: number;

  max_kwp_by_roof?: number;
  kwp_needed_for_100pct?: number;
  max_coverage_fraction_by_roof?: number;
  recommended_coverage_fraction?: number;
  guidance_note?: string;

  roof_limit_reached?: boolean;
  required_area_m2?: number;
  usable_area_m2?: number;

  co2_avoided_annual_kg?: number;
  co2_avoided_25y_kg?: number;
  carbon_footprint_initial_kg?: number;
  net_co2_benefit_25y_kg?: number;
  trees_equivalent?: number;
  gasoline_equivalent_liters?: number;
};

const API_URL = import.meta.env.VITE_ROOF_API_URL as string;

export async function pvBasic(req: PvBasicRequest): Promise<PvBasicResponse> {
  if (!API_URL) {
    throw new Error('Falta VITE_ROOF_API_URL en .env.local');
  }

  const res = await fetch(`${API_URL}/pv/basic`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`PV API error: ${res.status} ${txt}`);
  }

  return (await res.json()) as PvBasicResponse;
}