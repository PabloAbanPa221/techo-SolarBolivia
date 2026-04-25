export enum UserRole {
  GUEST = 'GUEST',
  CUSTOMER = 'CUSTOMER',
  INSTALLER = 'INSTALLER',
  ADMIN = 'ADMIN',
}

export enum AppState {
  IDLE = 'IDLE',
  LOADING = 'LOADING',
  SUCCESS = 'SUCCESS',
  ERROR = 'ERROR',
}

export type AnalysisStep = 1 | 2 | 3 | 4 | 5;

export type RoofSource = 'model' | 'fallback' | 'manual';

export type RoofFeedbackValue = 'correct' | 'partial' | 'incorrect';

export type RoofFeedbackReviewStatus = 'pending' | 'approved' | 'rejected';

export type RoofFeedbackQualityTier =
  | 'bronze'
  | 'silver'
  | 'gold_candidate'
  | 'gold';

export type TrainingSplit = 'train' | 'val' | 'test';

export type RecommendationType = 'best_roi' | 'balanced' | 'max_coverage';

export interface PolygonGeoJSON {
  type: 'Polygon';
  coordinates: number[][][];
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar?: string;
}

export interface RoofFeedback {
  id: string;

  created_at: string;
  updated_at?: string;

  model_version: string;
  feedback: RoofFeedbackValue;

  review_status: RoofFeedbackReviewStatus;
  quality_tier: RoofFeedbackQualityTier;
  approved_for_training: boolean;

  source_type?: RoofSource | null;

  lat: number;
  lng: number;
  click_lat: number;
  click_lng: number;

  ui_zoom?: number;
  infer_zoom?: number;

  area_m2: number;
  confidence: number;

  roof_id?: string;

  polygon_geojson: PolygonGeoJSON | null;
  reviewed_polygon_geojson?: PolygonGeoJSON | null;
  manual_polygon_geojson?: PolygonGeoJSON | null;

  bbox?: any;

  chip_id?: string | null;
  chip_path?: string | null;
  mask_path?: string | null;
  reviewed_mask_path?: string | null;

  click_inside_polygon?: boolean;
  geom_score?: number;
  auto_passed?: boolean;

  city?: string;
  department?: string;

  reviewed_by?: string;
  reviewed_at?: string;

  export_batch_id?: string;
  exported_at?: string;

  training_split?: TrainingSplit;

  notes?: string;
  notes_admin?: string;

  chip_width?: number;
  chip_height?: number;
}

export interface SuggestedScenario {
  label: string;
  coverageFraction: number;
  kwp: number;
  annualKwh: number;
  estimatedCostBs: number;
  roiYears: number | null;
  savingsBsYear: number;
  recommendationType: RecommendationType;
  feasible: boolean;
  note?: string;
}

export interface RoofAnalysis extends RoofData {
  potentialKwp: number;
  annualKwh: number;
  savingsUsd: number;
  roiYears: number;
}

export interface SolarResult {
  kwp: number;
  annualKwh: number;
  savingsBs: number;
  roiYears: number;
  estimatedCost: number;
  co2Saved?: number;

  tariffBsKwh?: number;
  tariffValid?: boolean;
  tariffNote?: string | null;
  vanBs?: number;
  tirPct?: number | null;
  lcoeBsKwh?: number;
  hspAnnualUsed?: number;

  equivalentYearsOfCurrentBill?: number;
  currentBillAnnualBs?: number;
  gridCost25yBs?: number;
  solarCost25yBs?: number;
  netSavings25yBs?: number;

  maxKwpByRoof?: number;
  kwpNeededFor100pct?: number;
  maxCoverageFractionByRoof?: number;
  recommendedCoverageFraction?: number;
  guidanceNote?: string;

  roofLimitReached?: boolean;
  requiredAreaM2?: number;
  usableAreaM2?: number;

  co2AvoidedAnnualKg?: number;
  co2Avoided25yKg?: number;
  carbonFootprintInitialKg?: number;
  netCo2Benefit25yKg?: number;
  treesEquivalent?: number;
  gasolineEquivalentLiters?: number;
}

export interface Installer {
  id: string;
  name: string;
  verified: boolean;
  rating: number;
  priceFrom: number;
  currency: string;
  location: string;
  image: string;
  description?: string;
  services: string[];
  reviewsCount: number;
  phone?: string;
  email?: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface Lead {
  id: string;
  installerId: string;
  customerName: string;
  customerPhone: string;
  deliveryLocation?: string;
  analysisId: string;
  analysisSummary: string;
  timestamp: number;
  status: 'pending' | 'contacted' | 'rejected';
  reportAttached: boolean;
  orderItems?: string[];
}

export interface Product {
  id: string;
  installerId?: string;
  installer_id?: string;
  name: string;
  brand: string;
  category: string;
  price?: number;
  price_bs?: number;
  currency: string;
  image?: string;
  image_url?: string | null;
  description?: string | null;
  labels: string[];
  specs: unknown;
  is_active?: boolean;
}

export interface CartItem extends Product {
  quantity: number;
}

export interface PlatformStats {
  totalSimulations: number;
  totalLeads: number;
  totalSavingsCalculated: number;
  activeUsers: number;
}

export type MarketplaceOrderStatus =
  | 'pending'
  | 'reviewed'
  | 'contacted'
  | 'closed'
  | 'cancelled';

export interface MarketplaceOrder {
  id: string;
  created_at: string;
  user_id?: string | null;
  customer_name: string;
  customer_phone: string;
  delivery_location?: string | null;
  notes?: string | null;
  status: MarketplaceOrderStatus;
}

export interface MarketplaceOrderItem {
  id: string;
  order_id: string;
  product_id: string;
  installer_id: string;
  quantity: number;
  unit_price_bs: number;
  product_name: string;
  product_snapshot: unknown;
}

export interface InstallerMarketplaceRequestRow {
  order_id: string;
  created_at: string;
  status: MarketplaceOrderStatus;
  customer_name: string;
  customer_phone: string;
  delivery_location?: string | null;
  notes?: string | null;

  item_id: string;
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price_bs: number;
  installer_id: string;
  product_snapshot: unknown;
}

export interface RoofFeedbackMonthlyMetrics {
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
}

export interface RoofFeedbackMonthlyByModel {
  month_bucket: string;
  model_version: string;

  total_samples: number;
  total_correct: number;
  total_partial: number;
  total_incorrect: number;

  total_manual: number;
  total_fallback: number;
  total_model: number;
}

export interface DatasetExportResult {
  batch_id: string;
  name: string;
  total_items: number;
  export_dir: string;
}

export interface RoofData {
  id: string;
  lat: number;
  lng: number;
  area: number;
  confidence?: number;
  source?: RoofSource;
  fallbackNote?: string | null;
  polygon?: Array<[number, number]>; // [lat, lng]
  polygonGeoJSON?: PolygonGeoJSON | null;
  chipId?: string | null;
}

export interface RoofFeedbackPreview {
  id: string;
  chip_url?: string | null;
  auto_mask_url?: string | null;
  manual_mask_url?: string | null;
  reviewed_mask_url?: string | null;

  polygon_geojson?: PolygonGeoJSON | null;
  manual_polygon_geojson?: PolygonGeoJSON | null;
  reviewed_polygon_geojson?: PolygonGeoJSON | null;

  chip_id?: string | null;
  chip_path?: string | null;
  source_type?: RoofSource | string | null;
  model_version?: string | null;
  area_m2?: number | null;
  confidence?: number | null;
}

export interface VerifiedRoofFootprint {
  id: string;
  feedback_id?: string | null;
  lat?: number | null;
  lng?: number | null;
  area_m2?: number | null;
  confidence?: number | null;
  geom: PolygonGeoJSON;
  source_origin?: string | null;
  model_version?: string | null;
  approved_at?: string | null;
  city?: string | null;
  notes?: string | null;
}

// ─── Historial de simulaciones del usuario ───────────────────────────────────

export interface QuoteHistoryResult {
  kwp: number;
  annualKwh: number;
  savingsBsYear: number;
  estimatedCostBs: number;
  roiYears: number | null;
  co2AvoidedAnnualKg: number | null;
  vanBs: number | null;
  tirPct: number | null;
}

export interface QuoteHistory {
  id: string;
  createdAt: string;
  publicToken: string;
  leadName: string | null;
  leadCity: string | null;
  lat: number;
  lng: number;
  areaM2: number;
  category: string;
  coverageFraction: number;
  billBsMonth: number | null;
  consumptionKwhMonth: number | null;
  result: QuoteHistoryResult | null;
}
