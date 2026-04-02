export enum UserRole {
  GUEST = 'GUEST',
  CUSTOMER = 'CUSTOMER',
  INSTALLER = 'INSTALLER',
  ADMIN = 'ADMIN'
}

export enum AppState {
  IDLE = 'IDLE',
  LOADING = 'LOADING',
  SUCCESS = 'SUCCESS',
  ERROR = 'ERROR'
}

export type AnalysisStep = 1 | 2 | 3 | 4 | 5;


export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar?: string;
}

export interface RoofData {
  id: string;
  area: number;
  lat: number;
  lng: number;
  polygon: [number, number][];
  source?: 'model' | 'fallback';
  fallbackNote?: string | null;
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
  co2Saved: number;
  estimatedCost: number;

  equivalentYearsOfCurrentBill?: number;
  currentBillAnnualBs?: number;
  gridCost25yBs?: number;
  solarCost25yBs?: number;
  netSavings25yBs?: number;

  tariffBsKwh?: number;
  tariffValid?: boolean;
  tariffNote?: string | null;
  vanBs?: number;
  tirPct?: number | null;
  lcoeBsKwh?: number;
  hspAnnualUsed?: number;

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
  /**
   * Estado en DB (public.installers.status)
   * - pending: postuló (aún no visible)
   * - approved: aprobado por admin (visible)
   * - rejected: rechazado por admin
   */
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
  /** DB primary key (public.products.id) */
  id: string;

  /**
   * Compatibilidad:
   * - En UI antigua se usaba installerId / price / image
   * - En DB usamos installer_id / price_bs / image_url
   */
  installerId?: string;
  installer_id?: string;

  name: string;
  brand: string;

  /** Categoría libre (se sugiere dropdown en el dashboard) */
  category: string;

  /** Precio (compat) */
  price?: number;
  price_bs?: number;

  currency: string;

  /** Imagen (compat) */
  image?: string;
  image_url?: string | null;

  /** Descripción para clientes (opcional) */
  description?: string | null;

  /** Etiquetas (chips) */
  labels: string[];

  /** Specs: puede venir como JSON libre desde DB */
  specs: any;

  /** flags DB */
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