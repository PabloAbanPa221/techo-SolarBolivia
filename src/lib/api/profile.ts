// src/lib/api/profile.ts
// ─────────────────────────────────────────────────
// Funciones para el perfil de usuario y su historial
// de simulaciones guardadas en Supabase.
// ─────────────────────────────────────────────────
import { supabase } from '../supabaseClient';
import { QuoteHistory } from '../../types';

/**
 * Trae todas las simulaciones (quotes + resultados) del usuario logueado.
 * Requiere que RLS esté activado en la tabla `quotes`.
 */
export async function fetchMyQuotes(): Promise<QuoteHistory[]> {
  const { data: session } = await supabase.auth.getSession();
  const uid = session.session?.user?.id;
  if (!uid) return [];

  const { data, error } = await supabase
    .from('quotes')
    .select(`
      id,
      created_at,
      public_token,
      lead_name,
      lead_city,
      lat,
      lng,
      area_m2,
      category,
      coverage_fraction,
      bill_bs_month,
      consumption_kwh_month,
      quote_results (
        kwp,
        annual_kwh,
        savings_bs_year,
        estimated_cost_bs,
        roi_years,
        co2_avoided_annual_kg,
        van_bs,
        tir_pct
      )
    `)
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) throw error;

  return (data ?? []).map((row: any) => ({
    id: row.id,
    createdAt: row.created_at,
    publicToken: row.public_token,
    leadName: row.lead_name ?? null,
    leadCity: row.lead_city ?? null,
    lat: row.lat,
    lng: row.lng,
    areaM2: row.area_m2,
    category: row.category,
    coverageFraction: row.coverage_fraction,
    billBsMonth: row.bill_bs_month,
    consumptionKwhMonth: row.consumption_kwh_month,
    result: row.quote_results?.[0]
      ? {
          kwp: row.quote_results[0].kwp,
          annualKwh: row.quote_results[0].annual_kwh,
          savingsBsYear: row.quote_results[0].savings_bs_year,
          estimatedCostBs: row.quote_results[0].estimated_cost_bs,
          roiYears: row.quote_results[0].roi_years,
          co2AvoidedAnnualKg: row.quote_results[0].co2_avoided_annual_kg,
          vanBs: row.quote_results[0].van_bs,
          tirPct: row.quote_results[0].tir_pct,
        }
      : null,
  }));
}

/**
 * Actualiza el nombre visible del usuario en Supabase Auth.
 * El display_name se guarda en user_metadata.full_name.
 */
export async function updateDisplayName(newName: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({
    data: { full_name: newName },
  });
  if (error) throw error;
}

/**
 * Cambia la contraseña del usuario actualmente logueado.
 * Supabase requiere que el usuario esté autenticado con sesión activa.
 */
export async function updatePassword(newPassword: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
}
