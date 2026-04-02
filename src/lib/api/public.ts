import { supabase } from '../supabaseClient';

export type PublicInstallerRow = {
  installer_id: string;
  company_name: string;
  city: string | null;
  description: string | null;
  verified: boolean;
  rating_avg: number;
  rating_count: number;
  phone: string | null;
  logo_url: string | null;
};

export async function fetchApprovedInstallers(): Promise<PublicInstallerRow[]> {
  const { data, error } = await supabase
    .from('installers')
    .select('installer_id, company_name, city, description, verified, rating_avg, rating_count, phone, logo_url')
    .eq('status', 'approved')
    .order('verified', { ascending: false })
    .order('rating_avg', { ascending: false });

  if (error) throw error;
  return (data ?? []) as PublicInstallerRow[];
}

export async function fetchInstallerServices(installerId: string) {
  const { data, error } = await supabase
    .from('installer_services')
    .select('id, title, description, price_from_bs')
    .eq('installer_id', installerId);

  if (error) throw error;
  return data ?? [];
}

export type CreateQuotePayload = {
  clickLat: number;
  clickLng: number;
  monthlyConsumptionKwh?: number | null;
  monthlyAmountBs?: number | null;
  installerId: string;
  contactName: string;
  contactPhone: string;
};

export async function publicCreateQuoteRequest(payload: CreateQuotePayload) {
  const { data, error } = await supabase.rpc('public_create_quote_request', {
    p_click_lat: payload.clickLat,
    p_click_lng: payload.clickLng,
    p_monthly_consumption_kwh: payload.monthlyConsumptionKwh ?? null,
    p_monthly_amount_bs: payload.monthlyAmountBs ?? null,
    p_installer_id: payload.installerId,
    p_contact_name: payload.contactName,
    p_contact_phone: payload.contactPhone,
  });

  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return row as { quote_request_id: string; public_token: string; conversation_id: string };
}

export async function publicGetFollowup(token: string) {
  const { data, error } = await supabase.rpc('public_get_followup', { p_token: token });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return row as any;
}

export async function publicListMessages(token: string) {
  const { data, error } = await supabase.rpc('public_list_messages', { p_token: token });
  if (error) throw error;
  return (data ?? []) as { id: string; sender: 'guest' | 'installer' | 'admin'; content: string; created_at: string }[];
}

export async function publicSendMessage(token: string, content: string) {
  const { data, error } = await supabase.rpc('public_send_message', { p_token: token, p_content: content });
  if (error) throw error;
  return data as string;
}


export type PublicProduct = {
  id: string;
  installer_id: string;
  name: string;
  brand: string | null;
  category: string;
  price_bs: number;
  currency: string;
  image_url: string | null;
  description?: string | null;
  labels: any; // jsonb
  specs: any;  // jsonb
};

export async function fetchPublicProducts() {
  // Intentamos incluir `description` si tu DB ya tiene la columna.
  let { data, error } = await supabase
    .from('products')
    .select('id, installer_id, name, brand, category, price_bs, currency, image_url, description, labels, specs')
    .eq('is_active', true)
    .order('created_at', { ascending: false });

  // Si tu DB aún no tiene la columna, hacemos fallback sin romper.
  if (error && (error.code === '42703' || /column .*description/i.test(error.message || ''))) {
    ({ data, error } = await supabase
      .from('products')
      .select('id, installer_id, name, brand, category, price_bs, currency, image_url, labels, specs')
      .eq('is_active', true)
      .order('created_at', { ascending: false }));
  }

  if (error) throw error;
  return (data ?? []) as PublicProduct[];
}

