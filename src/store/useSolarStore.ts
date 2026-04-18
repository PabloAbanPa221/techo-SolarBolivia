import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import {
  RoofData,
  SolarResult,
  AnalysisStep,
  Lead,
  Product,
  Installer,
  User,
  UserRole,
  PlatformStats,
  CartItem,
  SuggestedScenario,
  RoofFeedback,
  RoofFeedbackMonthlyMetrics,
  RoofFeedbackMonthlyByModel,
  DatasetExportResult,
  RoofFeedbackReviewStatus,
  RoofFeedbackQualityTier,
  RoofSource,
  TrainingSplit,
  PolygonGeoJSON,
  MarketplaceOrderStatus,
  InstallerMarketplaceRequestRow,
  MarketplaceOrder,
  MarketplaceOrderItem,
} from '../types';

import { fetchApprovedInstallers, fetchPublicProducts } from '../lib/api/public';
import { pvBasic } from '../lib/api/pv';

import {
  listRoofFeedbackAdmin,
  reviewRoofFeedbackAdmin,
  getRoofFeedbackMonthlyMetrics,
  getRoofFeedbackMonthlyByModel,
  exportTrainingDataset,
} from '../lib/api/roof';

import { supabase } from '../lib/supabaseClient';

// -----------------------------------------------------------------------------
// Auth listener (global)
// -----------------------------------------------------------------------------
let authListenerInstalled = false;
let authListenerUnsub: null | (() => void) = null;

const genId = (prefix: string) => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 11)}`;
};

const getMyInstallerId = async (): Promise<string> => {
  const { data: sessionData, error: sessErr } = await supabase.auth.getSession();
  if (sessErr) throw sessErr;

  const uid = sessionData.session?.user?.id;
  if (!uid) throw new Error('No hay sesión.');

  const { data, error } = await supabase
    .from('installers')
    .select('installer_id')
    .eq('auth_user_id', uid)
    .maybeSingle();

  if (error) throw error;
  if (!data?.installer_id) throw new Error('No tienes perfil de instalador.');

  return data.installer_id as string;
};

type QuickCategory = 'residential' | 'commercial' | 'industrial';

interface SolarStore {
  // Auth
  user: User | null;
  isLoggedIn: boolean;
  authReady: boolean;
  roofBase64: string | null;
  setRoofBase64: (img: string | null) => void;
  login: (email: string, role: UserRole) => void;
  loginAdminWithPassword: (email: string, password: string) => Promise<void>;
  loginInstallerWithPassword: (email: string, password: string) => Promise<void>;
  initAuthListener: () => void;
  syncAuthFromSupabase: () => Promise<void>;
  logout: () => Promise<void>;

  // Cart
  cart: CartItem[];
  addToCart: (product: Product) => void;
  updateCartQuantity: (productId: string, delta: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  getCartTotal: () => number;
  processOrder: (customerData: { name: string; phone: string; location: string }) => void;
  submitMarketplaceOrder: (payload: {
    name: string;
    phone: string;
    location: string;
    notes?: string;
  }) => Promise<{ orderId: string; totalItems: number }>;

  installerMarketplaceRequests: InstallerMarketplaceRequestRow[];
  loadMyMarketplaceRequests: () => Promise<void>;
  updateMarketplaceRequestStatus: (orderId: string, status: MarketplaceOrderStatus) => Promise<void>;

  // Platform Analytics
  stats: PlatformStats;
  incrementSimulations: () => void;

  // Navigation & Analysis
  step: AnalysisStep;
  selectedRoof: RoofData | null;
  energyInput: { billBs: number; consumptionKwh: number };
  userCategory: QuickCategory;
  results: SolarResult | null;
  coverageFraction: number;
  recommendedScenarios: SuggestedScenario[];

  lastQuote: null | { id: string; publicToken: string };
  lastLead: null | { name?: string | null; phone?: string | null; city?: string | null };

  // Platform Entities
  installers: Installer[];
  products: Product[];
  myProducts: Product[];

  leads: Lead[];
  
  installerProfile: Partial<Installer>;
  // ML / feedback supervision
  roofFeedbackItems: RoofFeedback[];
  roofFeedbackMonthlyMetrics: RoofFeedbackMonthlyMetrics[];
  roofFeedbackMonthlyByModel: RoofFeedbackMonthlyByModel[];
  datasetExportResult: DatasetExportResult | null;
  isLoadingRoofFeedback: boolean;
  isReviewingRoofFeedback: boolean;
  isExportingTrainingDataset: boolean;
  

  loadInstallersFromDb: () => Promise<void>;
  loadProductsFromDb: () => Promise<void>;
  
  loadRoofFeedbackAdmin: (params?: {
    month?: string;
    review_status?: RoofFeedbackReviewStatus;
    quality_tier?: RoofFeedbackQualityTier;
    source_type?: RoofSource;
    model_version?: string;
    approved_for_training?: boolean;
    limit?: number;
  }) => Promise<void>;

  loadRoofFeedbackMonthlyMetrics: () => Promise<void>;
  loadRoofFeedbackMonthlyByModel: () => Promise<void>;

  reviewRoofFeedbackItem: (
    feedbackId: string,
    payload: {
      review_status: RoofFeedbackReviewStatus;
      quality_tier?: RoofFeedbackQualityTier;
      approved_for_training?: boolean;
      notes_admin?: string | null;
      reviewed_polygon_geojson?: PolygonGeoJSON | null;
      reviewed_mask_path?: string | null;
      training_split?: TrainingSplit;
    }
  ) => Promise<void>;

  exportRoofTrainingDataset: (payload: {
    name: string;
    notes?: string | null;
    include_gold?: boolean;
    include_silver?: boolean;
    include_gold_candidate?: boolean;
    only_approved_for_training?: boolean;
    month?: string;
    model_version?: string;
    source_type?: RoofSource;
    limit?: number;
    val_ratio?: number;
    test_ratio?: number;
  }) => Promise<DatasetExportResult>;

  setStep: (step: AnalysisStep) => void;
  setSelectedRoof: (roof: RoofData | null) => void;
  setSelectedManualRoof: (roof: RoofData) => void;

  setEnergyInput: (patch: Partial<{ billBs: number; consumptionKwh: number }>) => void;
  setCoverageFraction: (fraction: number) => void;
  setUserCategory: (category: QuickCategory) => void;
  calculateResults: () => Promise<void>;
  calculateRecommendedScenarios: () => Promise<void>;

  saveQuote: (lead?: { name?: string; phone?: string; city?: string }) => Promise<{ id: string; publicToken: string }>;
  downloadLastQuotePdf: (lead?: { name?: string; phone?: string; city?: string }) => Promise<void>;
  loadAdminInstallers: () => Promise<{ pending: Installer[]; approved: Installer[] }>;
  loadAdminInstallersFromDb: () => Promise<{ pending: Installer[]; approved: Installer[] }>;
  adminSetInstallerStatus: (installerId: string, status: Installer['status']) => Promise<void>;
  adminDeleteInstaller: (installerId: string) => Promise<void>;
  adminDeleteProduct: (productId: string) => Promise<void>;

  loadMyInstallerProfile: () => Promise<void>;
  loadMyProductsFromDb: () => Promise<void>;
  createMyProduct: (product: Omit<Product, 'id' | 'installerId'>) => Promise<void>;
  updateMyProductDb: (productId: string, patch: Partial<Product>) => Promise<void>;
  deleteMyProductDb: (productId: string) => Promise<void>;

  updateMyInstallerProfileDb: (payload: {
    company_name: string;
    city: string;
    description?: string | null;
    phone?: string | null;
    logo_url?: string | null;
    installed_kwp_price_bs?: number | null;
  }) => Promise<void>;

  deleteMyProduct: (productId: string) => Promise<void>;
  createInstallerApplication: (payload: { companyName: string; city: string; description?: string }) => Promise<void>;

  addInstallerApplicant: (applicant: Partial<Installer>) => void;
  updateInstallerStatus: (id: string, status: Installer['status']) => void;
  deleteInstaller: (id: string) => void;
  updateLeadStatus: (id: string, status: Lead['status']) => void;
  addLead: (lead: Omit<Lead, 'id' | 'timestamp' | 'status'>) => void;

  addProduct: (product: Omit<Product, 'id'>) => void;
  deleteProduct: (id: string) => void;

  updateProfile: (profile: Partial<Installer>) => Promise<void>;
  reset: () => void;
}

export const useSolarStore = create<SolarStore>()(
  persist(
    (set, get) => ({
      // -------------------------
      // Auth State
      // -------------------------
      user: null,
      isLoggedIn: false,
      authReady: false,
      roofBase64: null,
      setRoofBase64: (img) => set({ roofBase64: img }),

      initAuthListener: () => {
        if (authListenerInstalled) return;
        authListenerInstalled = true;

        const { data } = supabase.auth.onAuthStateChange((event) => {
          if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
            get().syncAuthFromSupabase().catch(() => undefined);
            return;
          }

          if (event === 'SIGNED_OUT') {
            set({ isLoggedIn: false, user: null });
          }
        });

        authListenerUnsub = () => {
          try {
            data.subscription?.unsubscribe();
          } catch {
            // ignore
          }
        };
      },

      login: (email, role) =>
        set({
          isLoggedIn: true,
          user: {
            id: genId('u'),
            name: email.split('@')[0] ?? 'usuario',
            email,
            role,
          },
        }),

      loginAdminWithPassword: async (email, password) => {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;

        const uid = data.user?.id;
        if (!uid) {
          await supabase.auth.signOut();
          throw new Error('No se pudo obtener el usuario autenticado.');
        }

        const { data: adminRow, error: adminErr } = await supabase
          .from('admin_users')
          .select('user_id')
          .eq('user_id', uid)
          .maybeSingle();

        if (adminErr) {
          await supabase.auth.signOut();
          throw adminErr;
        }
        if (!adminRow) {
          await supabase.auth.signOut();
          throw new Error('No autorizado: tu cuenta no está registrada como ADMIN.');
        }

        set({
          isLoggedIn: true,
          user: { id: uid, name: email.split('@')[0] ?? 'admin', email, role: UserRole.ADMIN },
        });
      },

      loginInstallerWithPassword: async (email, password) => {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;

        const uid = data.user?.id;
        if (!uid) {
          await supabase.auth.signOut();
          throw new Error('No se pudo obtener el usuario autenticado.');
        }

        const { data: instRow, error: instErr } = await supabase
          .from('installers')
          .select('installer_id, status')
          .eq('auth_user_id', uid)
          .eq('status', 'approved')
          .maybeSingle();

        if (instErr) {
          await supabase.auth.signOut();
          throw instErr;
        }
        if (!instRow) {
          await supabase.auth.signOut();
          throw new Error('No autorizado: tu cuenta no está aprobada como INSTALADOR.');
        }

        set({
          isLoggedIn: true,
          user: { id: uid, name: email.split('@')[0] ?? 'instalador', email, role: UserRole.INSTALLER },
        });
      },

      syncAuthFromSupabase: async () => {
        try {
          const { data, error } = await supabase.auth.getSession();

          if (error) {
            console.warn('supabase.auth.getSession error', error);
            set({ isLoggedIn: false, user: null });
            return;
          }

          const session = data.session;
          if (!session?.user) {
            set({ isLoggedIn: false, user: null });
            return;
          }

          const uid = session.user.id;
          const email = session.user.email ?? '';

          const baseUser: User = {
            id: uid,
            name: email ? email.split('@')[0] : 'usuario',
            email,
            role: UserRole.CUSTOMER,
          };

          set({ isLoggedIn: true, user: baseUser });

          const { data: adminRow, error: adminErr } = await supabase
            .from('admin_users')
            .select('user_id')
            .eq('user_id', uid)
            .maybeSingle();

          if (adminErr) {
            console.warn('admin_users check error (fallback CUSTOMER)', adminErr);
          }

          if (adminRow) {
            set({
              isLoggedIn: true,
              user: { id: uid, name: email ? email.split('@')[0] : 'usuario', email, role: UserRole.ADMIN },
            });
            return;
          }

          const { data: instRow, error: instErr } = await supabase
            .from('installers')
            .select('installer_id, status')
            .eq('auth_user_id', uid)
            .eq('status', 'approved')
            .maybeSingle();

          if (instErr) {
            console.warn('installers check error (fallback CUSTOMER)', instErr);
            return;
          }

          if (instRow) {
            set({
              isLoggedIn: true,
              user: {
                ...baseUser,
                role: UserRole.INSTALLER,
              },
            });
          }
        } finally {
          set({ authReady: true });
        }
      },

      logout: async () => {
        try {
          await supabase.auth.signOut();
        } catch {
          // ignore
        }
        set({ isLoggedIn: false, user: null });
      },

      // -------------------------
      // Cart
      // -------------------------
      cart: [],
      addToCart: (product) =>
        set((state) => {
          const existingItem = state.cart.find((item) => item.id === product.id);
          if (existingItem) {
            return {
              cart: state.cart.map((item) =>
                item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
              ),
            };
          }
          return { cart: [...state.cart, { ...product, quantity: 1 }] };
        }),

      updateCartQuantity: (productId, delta) =>
        set((state) => ({
          cart: state.cart.map((item) => {
            if (item.id === productId) {
              const newQty = Math.max(1, item.quantity + delta);
              return { ...item, quantity: newQty };
            }
            return item;
          }),
        })),

      removeFromCart: (productId) =>
        set((state) => ({ cart: state.cart.filter((item) => item.id !== productId) })),

      clearCart: () => set({ cart: [] }),

      getCartTotal: () =>
        get().cart.reduce((total, item) => total + Number(item.price ?? item.price_bs ?? 0) * item.quantity, 0),

      processOrder: (customerData) => {
        const { cart } = get();
        if (cart.length === 0) return;

        const ordersByInstaller = cart.reduce((acc, item) => {
          const installerId = item.installerId ?? item.installer_id ?? '';
          if (!installerId) return acc;
          if (!acc[installerId]) acc[installerId] = [];
          acc[installerId].push(item);
          return acc;
        }, {} as Record<string, CartItem[]>);

        (Object.entries(ordersByInstaller) as [string, CartItem[]][]).forEach(([installerId, items]) => {
          const lead: Lead = {
            id: genId('ord'),
            installerId,
            customerName: customerData.name,
            customerPhone: customerData.phone,
            deliveryLocation: customerData.location,
            analysisId: 'marketplace_order',
            analysisSummary: `Pedido de ${items.length} productos`,
            timestamp: Date.now(),
            status: 'pending',
            reportAttached: false,
            orderItems: items.map((i) => `${i.quantity}x ${i.name}`),
          };
          set((state) => ({ leads: [lead, ...state.leads] }));
        });

        set({ cart: [] });
      },

      submitMarketplaceOrder: async ({ name, phone, location, notes }) => {
        const { cart, user, clearCart } = get();

        if (!cart || cart.length === 0) {
          throw new Error('El carrito está vacío.');
        }

        const cleanName = String(name || '').trim();
        const cleanPhone = String(phone || '').trim();
        const cleanLocation = String(location || '').trim();
        const cleanNotes = String(notes || '').trim();

        if (!cleanName) throw new Error('Ingresa tu nombre.');
        if (!cleanPhone) throw new Error('Ingresa tu WhatsApp o teléfono.');
        if (!cleanLocation) throw new Error('Ingresa tu ubicación o referencia.');

        const { data: sessionData, error: sessErr } = await supabase.auth.getSession();
        if (sessErr) throw sessErr;

        const uid = sessionData.session?.user?.id ?? null;

        const { data: orderRows, error: orderErr } = await supabase
          .from('marketplace_orders')
          .insert({
            user_id: uid,
            customer_name: cleanName,
            customer_phone: cleanPhone,
            delivery_location: cleanLocation,
            notes: cleanNotes || null,
            status: 'pending',
          })
          .select('id')
          .limit(1);

        if (orderErr) throw orderErr;

        const orderId = (orderRows as any[])?.[0]?.id;
        if (!orderId) throw new Error('No se pudo crear la solicitud.');

        const itemsToInsert = cart.map((item) => {
          const installerId = item.installerId ?? item.installer_id ?? '';
          if (!installerId) {
            throw new Error(`El producto "${item.name}" no tiene instalador asociado.`);
          }

          const unitPrice = Number(item.price_bs ?? item.price ?? 0);

          return {
            order_id: orderId,
            product_id: item.id,
            installer_id: installerId,
            quantity: Number(item.quantity ?? 1),
            unit_price_bs: unitPrice,
            product_name: item.name,
            product_snapshot: {
              id: item.id,
              name: item.name,
              brand: item.brand ?? '',
              category: item.category ?? '',
              image_url: item.image_url ?? item.image ?? null,
              currency: item.currency ?? 'Bs',
              price_bs: unitPrice,
              installer_company_name: (item as any).installer_company_name ?? null,
            },
          };
        });

        const { error: itemsErr } = await supabase
          .from('marketplace_order_items')
          .insert(itemsToInsert as any[]);

        if (itemsErr) throw itemsErr;

        clearCart();

        return {
          orderId,
          totalItems: itemsToInsert.length,
        };
      },

      loadMyMarketplaceRequests: async () => {
        const installerId = await getMyInstallerId();

        const { data, error } = await supabase
          .from('marketplace_order_items')
          .select(`
            id,
            order_id,
            product_id,
            installer_id,
            quantity,
            unit_price_bs,
            product_name,
            product_snapshot,
            marketplace_orders!inner (
              id,
              created_at,
              status,
              customer_name,
              customer_phone,
              delivery_location,
              notes
            )
          `)
          .eq('installer_id', installerId)
          .order('created_at', { foreignTable: 'marketplace_orders', ascending: false });

        if (error) throw error;

        const rows: InstallerMarketplaceRequestRow[] = (data ?? []).map((r: any) => ({
          order_id: r.order_id,
          created_at: r.marketplace_orders?.created_at,
          status: r.marketplace_orders?.status,
          customer_name: r.marketplace_orders?.customer_name,
          customer_phone: r.marketplace_orders?.customer_phone,
          delivery_location: r.marketplace_orders?.delivery_location ?? null,
          notes: r.marketplace_orders?.notes ?? null,

          item_id: r.id,
          product_id: r.product_id,
          product_name: r.product_name,
          quantity: Number(r.quantity ?? 1),
          unit_price_bs: Number(r.unit_price_bs ?? 0),
          installer_id: r.installer_id,
          product_snapshot: r.product_snapshot ?? {},
        }));

        set({ installerMarketplaceRequests: rows });
      },

      updateMarketplaceRequestStatus: async (orderId, status) => {
        const { error } = await supabase
          .from('marketplace_orders')
          .update({ status })
          .eq('id', orderId);

        if (error) throw error;

        await get().loadMyMarketplaceRequests();
      },

      // -------------------------
      // Stats
      // -------------------------
      stats: {
        totalSimulations: 1248,
        totalLeads: 452,
        totalSavingsCalculated: 850000,
        activeUsers: 342,
      },

      incrementSimulations: () =>
        set((state) => ({
          stats: { ...state.stats, totalSimulations: state.stats.totalSimulations + 1 },
        })),

      // -------------------------
      // Analysis
      // -------------------------
      step: 1 as AnalysisStep,
      selectedRoof: null,
      energyInput: { billBs: 0, consumptionKwh: 0 },
      userCategory: 'residential',
      results: null,
      coverageFraction: 1.0,
      recommendedScenarios: [],
      lastQuote: null,
      lastLead: null,

      installerProfile: {
        name: 'SolarTech Bolivia S.R.L.',
        city: 'Santa Cruz, Bolivia',
        location: 'Santa Cruz, Bolivia',
        description: 'Expertos en soluciones fotovoltaicas residenciales e industriales.',
        verified: true,
        services: ['On-grid', 'Baterías', 'Mantenimiento'],
        phone: '',
        image: '',
        logo_url: '',
        installed_kwp_price_bs: null,
      } as any,

      roofFeedbackItems: [],
      roofFeedbackMonthlyMetrics: [],
      roofFeedbackMonthlyByModel: [],
      datasetExportResult: null,
      isLoadingRoofFeedback: false,
      isReviewingRoofFeedback: false,
      isExportingTrainingDataset: false,

      installers: [],
      products: [],
      myProducts: [],
      installerMarketplaceRequests: [],

      leads: [
        {
          id: 'l1',
          installerId: '1',
          customerName: 'Juan Perez',
          customerPhone: '77889900',
          analysisId: 'analysis_456',
          analysisSummary: '35m² - 5.4 kWp',
          timestamp: Date.now() - 3600000,
          status: 'pending',
          reportAttached: true,
        },
      ],

      // -------------------------
      // Loaders
      // -------------------------
      loadInstallersFromDb: async () => {
        try {
          const rows = await fetchApprovedInstallers();
          const installers = rows.map((r) => ({
            id: r.installer_id,
            name: r.company_name,
            location: r.city ?? 'Bolivia',
            description: r.description ?? '',
            verified: !!r.verified,
            rating: Number(r.rating_avg ?? 0),
            reviewsCount: r.rating_count ?? 0,
            phone: (r as any).phone ?? null,
            priceFrom: 0,
            currency: 'Bs',
            image: (r as any).logo_url ?? '',
            services: [],
            status: 'approved',
          })) as Installer[];

          set({ installers });
        } catch (e) {
          console.error('loadInstallersFromDb error', e);
          set({ installers: [] });
        }
      },

      loadProductsFromDb: async () => {
        try {
          const rows = await fetchPublicProducts();
          const products = rows.map((r) => ({
            id: r.id,
            installerId: r.installer_id,
            installer_id: r.installer_id,
            name: r.name,
            brand: r.brand ?? '',
            category: r.category,
            price: Number(r.price_bs ?? 0),
            price_bs: Number(r.price_bs ?? 0),
            currency: r.currency ?? 'Bs',
            image: r.image_url ?? '',
            image_url: r.image_url ?? null,
            description: (r as any).description ?? null,
            labels: Array.isArray(r.labels) ? r.labels : [],
            specs: (r as any).specs ?? null,
            installer_company_name: (r as any).installers?.company_name ?? undefined,
            installer_logo_url: (r as any).installers?.logo_url ?? undefined,
          })) as Product[];
          set({ products });
        } catch (e) {
          console.error('loadProductsFromDb error', e);
          set({ products: [] });
        }
      },

      // -------------------------
      // ML / Feedback supervision
      // -------------------------
      loadRoofFeedbackAdmin: async (params) => {
        try {
          set({ isLoadingRoofFeedback: true });

          const out = await listRoofFeedbackAdmin({
            month: params?.month,
            review_status: params?.review_status,
            quality_tier: params?.quality_tier,
            source_type: params?.source_type,
            model_version: params?.model_version,
            approved_for_training: params?.approved_for_training,
            limit: params?.limit ?? 100,
          });

          set({
            roofFeedbackItems: out.items ?? [],
          });
        } catch (err) {
          console.warn('loadRoofFeedbackAdmin error', err);
          set({ roofFeedbackItems: [] });
          throw err;
        } finally {
          set({ isLoadingRoofFeedback: false });
        }
      },

      loadRoofFeedbackMonthlyMetrics: async () => {
        try {
          const out = await getRoofFeedbackMonthlyMetrics();
          set({
            roofFeedbackMonthlyMetrics: out.rows ?? [],
          });
        } catch (err) {
          console.warn('loadRoofFeedbackMonthlyMetrics error', err);
          set({ roofFeedbackMonthlyMetrics: [] });
          throw err;
        }
      },

      loadRoofFeedbackMonthlyByModel: async () => {
        try {
          const out = await getRoofFeedbackMonthlyByModel();
          set({
            roofFeedbackMonthlyByModel: out.rows ?? [],
          });
        } catch (err) {
          console.warn('loadRoofFeedbackMonthlyByModel error', err);
          set({ roofFeedbackMonthlyByModel: [] });
          throw err;
        }
      },

      reviewRoofFeedbackItem: async (feedbackId, payload) => {
        try {
          set({ isReviewingRoofFeedback: true });

          await reviewRoofFeedbackAdmin(feedbackId, payload);
          await get().loadRoofFeedbackAdmin({ limit: 100 });

          set((state) => ({
            roofFeedbackItems: state.roofFeedbackItems.map((item) =>
              item.id === feedbackId
                ? {
                    ...item,
                    review_status: payload.review_status,
                    quality_tier: payload.quality_tier ?? item.quality_tier,
                    approved_for_training:
                      payload.approved_for_training ?? item.approved_for_training,
                    notes_admin:
                      payload.notes_admin !== undefined
                        ? payload.notes_admin ?? undefined
                        : item.notes_admin,
                    reviewed_polygon_geojson:
                      payload.reviewed_polygon_geojson !== undefined
                        ? payload.reviewed_polygon_geojson ?? undefined
                        : item.reviewed_polygon_geojson,
                    reviewed_mask_path:
                      payload.reviewed_mask_path !== undefined
                        ? payload.reviewed_mask_path ?? undefined
                        : item.reviewed_mask_path,
                    training_split:
                      payload.training_split !== undefined
                        ? payload.training_split
                        : item.training_split,
                    reviewed_at: new Date().toISOString(),
                  }
                : item
            ),
          }));
        } catch (err) {
          console.warn('reviewRoofFeedbackItem error', err);
          throw err;
        } finally {
          set({ isReviewingRoofFeedback: false });
        }
      },

      exportRoofTrainingDataset: async (payload) => {
        try {
          set({ isExportingTrainingDataset: true });

          const out = await exportTrainingDataset({
            name: payload.name,
            notes: payload.notes ?? null,
            include_gold: payload.include_gold ?? true,
            include_silver: payload.include_silver ?? false,
            include_gold_candidate: payload.include_gold_candidate ?? true,
            only_approved_for_training: payload.only_approved_for_training ?? true,
            month: payload.month,
            model_version: payload.model_version,
            source_type: payload.source_type,
            limit: payload.limit ?? 500,
            val_ratio: payload.val_ratio ?? 0.15,
            test_ratio: payload.test_ratio ?? 0.1,
          });

          set({
            datasetExportResult: out,
          });

          return out;
        } catch (err) {
          console.warn('exportRoofTrainingDataset error', err);
          throw err;
        } finally {
          set({ isExportingTrainingDataset: false });
        }
      },

      // -------------------------
      // Admin DB Actions
      // -------------------------
      loadAdminInstallers: async () => {
        const { data: sessionData } = await supabase.auth.getSession();
        const uid = sessionData.session?.user?.id;
        if (!uid) throw new Error('No hay sesión. Inicia sesión como admin.');

        const mapRow = (r: any): Installer => ({
          id: r.installer_id,
          name: r.company_name,
          location: r.city ?? 'Bolivia',
          description: r.description ?? '',
          verified: !!r.verified,
          rating: Number(r.rating_avg ?? 0),
          reviewsCount: r.rating_count ?? 0,
          priceFrom: 0,
          currency: 'Bs',
          image: '',
          services: [],
          status: (r.status ?? 'pending') as Installer['status'],
        });

        const { data: pend, error: e1 } = await supabase
          .from('installers')
          .select('installer_id, company_name, city, description, status, verified, rating_avg, rating_count')
          .eq('status', 'pending')
          .order('created_at', { ascending: false });
        if (e1) throw e1;

        const { data: appr, error: e2 } = await supabase
          .from('installers')
          .select('installer_id, company_name, city, description, status, verified, rating_avg, rating_count')
          .eq('status', 'approved')
          .order('created_at', { ascending: false });
        if (e2) throw e2;

        return {
          pending: (pend ?? []).map(mapRow),
          approved: (appr ?? []).map(mapRow),
        };
      },

      loadAdminInstallersFromDb: async () => {
        const { data: sessionData } = await supabase.auth.getSession();
        const uid = sessionData.session?.user?.id;
        if (!uid) throw new Error('No hay sesión.');

        const { data: pend, error: e1 } = await supabase
          .from('installers')
          .select('installer_id, company_name, city, description, status, verified, rating_avg, rating_count, created_at')
          .eq('status', 'pending')
          .order('created_at', { ascending: false });
        if (e1) throw e1;

        const { data: appr, error: e2 } = await supabase
          .from('installers')
          .select('installer_id, company_name, city, description, status, verified, rating_avg, rating_count, created_at')
          .eq('status', 'approved')
          .order('created_at', { ascending: false });
        if (e2) throw e2;

        const mapRow = (r: any): Installer => ({
          id: r.installer_id,
          name: r.company_name,
          location: r.city ?? 'Bolivia',
          description: r.description ?? '',
          verified: !!r.verified,
          rating: Number(r.rating_avg ?? 0),
          reviewsCount: r.rating_count ?? 0,
          priceFrom: 0,
          currency: 'Bs',
          image: '',
          services: [],
          status: r.status,
        });

        const all = [...(pend ?? []).map(mapRow), ...(appr ?? []).map(mapRow)];
        set({ installers: all });

        return {
          pending: (pend ?? []).map(mapRow),
          approved: (appr ?? []).map(mapRow),
        };
      },

      adminSetInstallerStatus: async (installerId, status) => {
        const { error } = await supabase.from('installers').update({ status }).eq('installer_id', installerId);
        if (error) throw error;
        await get().loadInstallersFromDb();
      },

      adminDeleteInstaller: async (installerId) => {
        const { error } = await supabase.from('installers').delete().eq('installer_id', installerId);
        if (error) throw error;
        await get().loadInstallersFromDb();
      },

      adminDeleteProduct: async (productId) => {
        const { error } = await supabase.from('products').delete().eq('id', productId);
        if (error) throw error;
        await get().loadProductsFromDb();
      },

      // -------------------------
      // Installer DB Actions
      // -------------------------
      loadMyInstallerProfile: async () => {
        const { data: sessionData } = await supabase.auth.getSession();
        const uid = sessionData.session?.user?.id;
        if (!uid) throw new Error('No hay sesión.');

        const { data, error } = await supabase
          .from('installers')
          .select(
            'installer_id, company_name, representative_name, city, description, status, verified, rating_avg, rating_count, phone, logo_url, installed_kwp_price_bs'
          )
          .eq('auth_user_id', uid)
          .maybeSingle();

        if (error) throw error;
        if (!data) throw new Error('Tu cuenta no tiene perfil de instalador.');

        set({
          installerProfile: {
            id: data.installer_id,
            name: data.company_name,
            representative_name: data.representative_name ?? '',
            city: data.city ?? 'Bolivia',
            location: data.city ?? 'Bolivia',
            description: data.description ?? '',
            verified: !!data.verified,
            status: data.status as any,
            phone: data.phone ?? '',
            image: data.logo_url ?? '',
            logo_url: data.logo_url ?? '',
            installed_kwp_price_bs: data.installed_kwp_price_bs ?? null,
          } as any,
        });
      },

      loadMyProductsFromDb: async () => {
        const installerId = await getMyInstallerId();

        let data: any[] | null = null;
        let error: any = null;

        {
          const resp = await supabase
            .from('products')
            .select('id, installer_id, name, brand, category, price_bs, currency, image_url, description, labels, specs')
            .eq('installer_id', installerId)
            .order('created_at', { ascending: false });

          data = resp.data as any[] | null;
          error = resp.error;
        }

        if (error && (error.code === '42703' || /column .*description/i.test(error.message || ''))) {
          const resp2 = await supabase
            .from('products')
            .select('id, installer_id, name, brand, category, price_bs, currency, image_url, labels, specs')
            .eq('installer_id', installerId)
            .order('created_at', { ascending: false });

          data = resp2.data as any[] | null;
          error = resp2.error;
        }

        if (error) throw error;

        const products = (data ?? []).map((r: any) => ({
          id: r.id,
          installerId: r.installer_id,
          installer_id: r.installer_id,
          name: r.name,
          brand: r.brand ?? '',
          category: r.category,
          price: Number(r.price_bs ?? 0),
          price_bs: Number(r.price_bs ?? 0),
          currency: r.currency ?? 'Bs',
          image: r.image_url ?? '',
          image_url: r.image_url ?? null,
          description: r.description ?? null,
          labels: Array.isArray(r.labels) ? r.labels : [],
          specs: r.specs ?? null,
        })) as Product[];

        set({ myProducts: products });
      },

      createMyProduct: async (product) => {
        const { data: sessionData, error: sessErr } = await supabase.auth.getSession();
        if (sessErr) throw sessErr;
        const uid = sessionData.session?.user?.id;
        if (!uid) throw new Error('Sin sesión');

        const { data: instRow, error: instErr } = await supabase
          .from('installers')
          .select('installer_id,status')
          .eq('auth_user_id', uid)
          .maybeSingle();

        if (instErr) throw instErr;
        if (!instRow || (instRow as any).status !== 'approved') {
          throw new Error('Tu cuenta aún no está aprobada para publicar productos.');
        }

        const installerId = (instRow as any).installer_id as string;

        const tryRpc = await supabase.rpc('create_product', {
          p_name: product.name,
          p_brand: product.brand ?? null,
          p_category: product.category,
          p_price_bs: (product as any).price_bs ?? (product as any).price,
          p_currency: product.currency ?? 'Bs',
          p_image_url: (product as any).image_url ?? (product as any).image ?? null,
          p_labels: product.labels ?? [],
          p_specs: product.specs ?? [],
          p_is_active: true,
        });

        if (tryRpc.error) {
          const msg = tryRpc.error.message ?? '';

          const rpcMissing =
            msg.includes('function') && msg.includes('create_product') && (msg.includes('does not exist') || msg.includes('not found'));

          if (!rpcMissing) {
            if (msg.includes('not_approved_installer')) {
              throw new Error('Tu cuenta aún no está aprobada para publicar productos.');
            }
            throw tryRpc.error;
          }

          const { error: insErr } = await supabase.from('products').insert({
            installer_id: installerId,
            name: product.name,
            brand: product.brand ?? null,
            category: product.category,
            price_bs: (product as any).price_bs ?? (product as any).price,
            currency: product.currency ?? 'Bs',
            image_url: (product as any).image_url ?? (product as any).image ?? null,
            description: (product as any).description ?? null,
            labels: product.labels ?? [],
            specs: product.specs ?? [],
            is_active: true,
          });

          if (insErr) throw insErr;
        }

        await get().loadMyProductsFromDb();
        await get().loadProductsFromDb();
      },

      updateMyProductDb: async (productId: string, patch: any) => {
        try {
          const normalizedPatch: any = { ...patch };
          if (normalizedPatch.price_bs == null && normalizedPatch.price != null) normalizedPatch.price_bs = normalizedPatch.price;
          if (normalizedPatch.image_url == null && normalizedPatch.image != null) normalizedPatch.image_url = normalizedPatch.image;
          if (normalizedPatch.labels == null) normalizedPatch.labels = [];
          delete normalizedPatch.status;
          delete normalizedPatch.is_active;

          const { data, error } = await supabase
            .from('products')
            .update(normalizedPatch)
            .eq('id', productId)
            .select('id, installer_id, name, brand, category, price_bs, currency, image_url, labels, specs, is_active, created_at')
            .maybeSingle();

          if (error) throw error;

          if (data) {
            set((state) => ({
              myProducts: (state.myProducts ?? []).map((p) => (p.id === productId ? ({ ...p, ...(data as any) } as any) : p)),
            }));
          }

          await get().loadProductsFromDb();
        } catch (err) {
          console.warn('updateMyProductDb error', err);
          throw err;
        }
      },

      deleteMyProductDb: async (productId: string) => {
        try {
          const { error } = await supabase.from('products').delete().eq('id', productId);
          if (error) throw error;

          set((state) => ({
            myProducts: (state.myProducts ?? []).filter((p) => p.id !== productId),
          }));

          await get().loadProductsFromDb();
        } catch (err) {
          console.warn('deleteMyProductDb error', err);
          throw err;
        }
      },

      deleteMyProduct: async (productId: string) => {
        await get().deleteMyProductDb(productId);
      },

      updateMyInstallerProfileDb: async (payload: {
        company_name: string;
        city: string;
        description?: string | null;
        phone?: string | null;
        logo_url?: string | null;
        installed_kwp_price_bs?: number | null;
      }) => {
        try {
          const { error: rpcErr } = await supabase.rpc('update_my_installer_profile', {
            p_company_name: payload.company_name,
            p_city: payload.city,
            p_description: payload.description ?? null,
            p_phone: payload.phone ?? null,
            p_logo_url: payload.logo_url ?? null,
            p_installed_kwp_price_bs: payload.installed_kwp_price_bs ?? null,
          });

          if (rpcErr) {
            console.warn('update_my_installer_profile rpc not available, fallback update', rpcErr);

            const { data: sess } = await supabase.auth.getSession();
            const uid = sess.session?.user?.id;
            if (!uid) throw rpcErr;

            const { error: upErr } = await supabase
              .from('installers')
              .update({
                company_name: payload.company_name,
                city: payload.city,
                description: payload.description ?? null,
                phone: payload.phone ?? null,
                logo_url: payload.logo_url ?? null,
                installed_kwp_price_bs: payload.installed_kwp_price_bs ?? null,
              } as any)
              .eq('auth_user_id', uid);

            if (upErr) throw upErr;
          }

          await get().loadMyInstallerProfile();
          await get().loadInstallersFromDb();
        } catch (err) {
          console.warn('updateMyInstallerProfileDb error', err);
          throw err;
        }
      },

      createInstallerApplication: async (payload) => {
        const { data: sessionData } = await supabase.auth.getSession();
        const uid = sessionData.session?.user?.id;
        if (!uid) throw new Error('Debes iniciar sesión para postular como instalador.');

        const { error } = await supabase.from('installers').insert({
          auth_user_id: uid,
          company_name: payload.companyName,
          city: payload.city,
          description: payload.description ?? null,
          status: 'pending',
          verified: false,
          rating_avg: 0,
          rating_count: 0,
        });
        if (error) throw error;
      },

      // -------------------------
      // Actions
      // -------------------------
      setStep: (step) => set({ step }),

      setSelectedRoof: (roof) =>
        set({
          selectedRoof: roof
            ? {
                ...roof,
                source: roof.source ?? 'model',
                fallbackNote: roof.fallbackNote ?? null,
              }
            : null,
          step: (roof ? 2 : 1) as AnalysisStep,
        }),

      setSelectedManualRoof: (roof) =>
        set({
          selectedRoof: {
            ...roof,
            source: 'manual',
            fallbackNote: null,
          },
          step: 2 as AnalysisStep,
        }),

      setEnergyInput: (patch) =>
        set((state) => ({
          energyInput: {
            ...state.energyInput,
            ...patch,
          },
        })),

      setCoverageFraction: (fraction) => {
        const f = Math.max(0.3, Math.min(1.0, Number(fraction || 0)));
        set({ coverageFraction: f });
        if (get().results) void get().calculateResults();
      },

      setUserCategory: (category) => {
        set({ userCategory: category });
        if (get().results) void get().calculateResults();
      },

      calculateRecommendedScenarios: async () => {
        const { selectedRoof, energyInput, userCategory } = get();

        if (!selectedRoof || !energyInput?.billBs || !energyInput?.consumptionKwh) {
          set({ recommendedScenarios: [] });
          return;
        }

        const candidates = [
          { label: 'Mejor retorno', coverage: 0.7, recommendationType: 'best_roi' as const },
          { label: 'Equilibrado', coverage: 0.85, recommendationType: 'balanced' as const },
          { label: 'Máxima cobertura', coverage: 1.0, recommendationType: 'max_coverage' as const },
        ];

        const scenarios = await Promise.all(
          candidates.map(async (candidate) => {
            try {
              const out = await pvBasic({
                area_m2: selectedRoof.area,
                bill_bs_month: energyInput.billBs,
                consumption_kwh_month: energyInput.consumptionKwh,
                lat: selectedRoof.lat,
                lng: selectedRoof.lng,
                category: userCategory,
                coverage_fraction: candidate.coverage,
              });

              const requested = candidate.coverage;
              const applied = Number(out.recommended_coverage_fraction ?? requested);
              const feasible = Math.abs(applied - requested) < 0.02 || requested === 1.0;

              return {
                label: candidate.label,
                coverageFraction: requested,
                kwp: Number(out.kwp ?? 0),
                annualKwh: Number(out.annual_kwh ?? 0),
                estimatedCostBs: Number(out.estimated_cost_bs ?? 0),
                roiYears: out.roi_years == null ? null : Number(out.roi_years),
                savingsBsYear: Number(out.savings_bs_year ?? 0),
                recommendationType: candidate.recommendationType,
                feasible,
                note: out.guidance_note ?? undefined,
              };
            } catch {
              return {
                label: candidate.label,
                coverageFraction: candidate.coverage,
                kwp: 0,
                annualKwh: 0,
                estimatedCostBs: 0,
                roiYears: null,
                savingsBsYear: 0,
                recommendationType: candidate.recommendationType,
                feasible: false,
                note: 'No se pudo calcular este escenario',
              };
            }
          })
        );

        set({ recommendedScenarios: scenarios });
      },

      calculateResults: async () => {
        const {
          selectedRoof,
          energyInput,
          incrementSimulations,
          coverageFraction,
          userCategory,
        } = get();

        if (!selectedRoof) return;
        if (!energyInput?.billBs || !energyInput?.consumptionKwh) return;

        incrementSimulations();

        const out = await pvBasic({
          area_m2: selectedRoof.area,
          bill_bs_month: energyInput.billBs,
          consumption_kwh_month: energyInput.consumptionKwh,
          lat: selectedRoof.lat,
          lng: selectedRoof.lng,
          coverage_fraction: coverageFraction,
          category: userCategory,
        });

        const kwp = Number(out.kwp ?? 0);
        const annualKwh = Math.round(Number(out.annual_kwh ?? 0));
        const savingsBs = Math.round(Number(out.savings_bs_year ?? 0));
        const estimatedCost = Math.round(Number(out.estimated_cost_bs ?? 0));
        const roiYears = out.roi_years == null ? 0 : Number(out.roi_years);

        set({
          results: {
            kwp,
            annualKwh,
            savingsBs,
            roiYears,
            estimatedCost,

            co2Saved: Number((annualKwh * 0.00054).toFixed(2)),

            tariffBsKwh: out.tariff_bs_kwh ?? undefined,
            tariffValid: out.tariff_valid ?? undefined,
            tariffNote: out.tariff_note ?? null,
            vanBs: out.van_bs ?? undefined,
            tirPct: out.tir_pct ?? null,
            lcoeBsKwh: out.lcoe_bs_kwh ?? undefined,
            hspAnnualUsed: out.hsp_annual_used ?? undefined,

            equivalentYearsOfCurrentBill: out.equivalent_years_of_current_bill ?? undefined,
            currentBillAnnualBs: out.current_bill_annual_bs ?? undefined,
            gridCost25yBs: out.grid_cost_25y_bs ?? undefined,
            solarCost25yBs: out.solar_cost_25y_bs ?? undefined,
            netSavings25yBs: out.net_savings_25y_bs ?? undefined,

            maxKwpByRoof: out.max_kwp_by_roof ?? undefined,
            kwpNeededFor100pct: out.kwp_needed_for_100pct ?? undefined,
            maxCoverageFractionByRoof: out.max_coverage_fraction_by_roof ?? undefined,
            recommendedCoverageFraction: out.recommended_coverage_fraction ?? undefined,
            guidanceNote: out.guidance_note ?? undefined,

            roofLimitReached: out.roof_limit_reached ?? undefined,
            requiredAreaM2: out.required_area_m2 ?? undefined,
            usableAreaM2: out.usable_area_m2 ?? undefined,

            co2AvoidedAnnualKg: out.co2_avoided_annual_kg ?? undefined,
            co2Avoided25yKg: out.co2_avoided_25y_kg ?? undefined,
            carbonFootprintInitialKg: out.carbon_footprint_initial_kg ?? undefined,
            netCo2Benefit25yKg: out.net_co2_benefit_25y_kg ?? undefined,
            treesEquivalent: out.trees_equivalent ?? undefined,
            gasolineEquivalentLiters: out.gasoline_equivalent_liters ?? undefined,
          },
          step: 3 as AnalysisStep,
        });

        await get().calculateRecommendedScenarios();
      },

      saveQuote: async (lead) => {
        const { selectedRoof, results, energyInput, coverageFraction, userCategory } = get();
        if (!selectedRoof || !results) throw new Error('No hay análisis para guardar.');

        const hasLead = !!(lead?.name || lead?.phone || lead?.city);
        if (get().lastQuote && !hasLead) return get().lastQuote!;
        if (get().lastQuote && hasLead) {
          const prev = get().lastLead;
          const same =
            (prev?.name ?? null) === (lead?.name ?? null) &&
            (prev?.phone ?? null) === (lead?.phone ?? null) &&
            (prev?.city ?? null) === (lead?.city ?? null);
          if (same) return get().lastQuote!;
          set({ lastQuote: null, lastLead: null });
        }

        const { data: sess } = await supabase.auth.getSession();
        const uid = sess.session?.user?.id ?? null;

        const publicToken = (globalThis.crypto && 'randomUUID' in globalThis.crypto)
          ? (globalThis.crypto as any).randomUUID()
          : `${Date.now()}_${Math.random().toString(36).slice(2)}`;

        if (uid) {
          const fallbackName = lead?.name ?? get().user?.name ?? sess.session?.user?.email?.split('@')?.[0] ?? null;
          const quoteInsert = {
            user_id: uid,
            public_token: publicToken,
            lead_name: fallbackName,
            lead_phone: lead?.phone ?? null,
            lead_city: lead?.city ?? null,
            lat: selectedRoof.lat,
            lng: selectedRoof.lng,
            roof_id: selectedRoof.id,
            roof_geojson: null,
            area_m2: selectedRoof.area,
            energy_value: energyInput.consumptionKwh,
            energy_type: 'kwh',
            bill_bs_month: energyInput.billBs,
            consumption_kwh_month: energyInput.consumptionKwh,
            coverage_fraction: coverageFraction,
            tier: 'standard',
            category: userCategory,
            hsp_annual_used: (results as any).hspAnnualUsed ?? null,
          };

          const { data: qRows, error: qErr } = await supabase
            .from('quotes')
            .insert(quoteInsert)
            .select('id, public_token')
            .limit(1);
          if (qErr) throw qErr;
          const q = (qRows as any[])?.[0];
          if (!q?.id) throw new Error('No se pudo guardar la cotización.');

          const resInsert = {
            quote_id: q.id,
            kwp: results.kwp,
            annual_kwh: (results as any).annualKwh ?? 0,
            savings_bs_year: (results as any).savingsBs ?? 0,
            estimated_cost_bs: (results as any).estimatedCost ?? 0,
            roi_years: (results as any).roiYears ?? null,
            tariff_bs_kwh: (results as any).tariffBsKwh ?? null,
            tariff_valid: (results as any).tariffValid ?? null,
            tariff_note: (results as any).tariffNote ?? null,
            van_bs: (results as any).vanBs ?? null,
            tir_pct: (results as any).tirPct ?? null,
            lcoe_bs_kwh: (results as any).lcoeBsKwh ?? null,
            co2_avoided_annual_kg: (results as any).co2AvoidedAnnualKg ?? null,
            co2_avoided_25y_kg: (results as any).co2Avoided25yKg ?? null,
            carbon_footprint_initial_kg: (results as any).carbonFootprintInitialKg ?? null,
            net_co2_benefit_25y_kg: (results as any).netCo2Benefit25yKg ?? null,
            trees_equivalent: (results as any).treesEquivalent ?? null,
            gasoline_equivalent_liters: (results as any).gasolineEquivalentLiters ?? null,
            hsp_annual_used: (results as any).hspAnnualUsed ?? null,
            equivalent_years_of_current_bill: (results as any).equivalentYearsOfCurrentBill ?? null,
            current_bill_annual_bs: (results as any).currentBillAnnualBs ?? null,
            grid_cost_25y_bs: (results as any).gridCost25yBs ?? null,
            solar_cost_25y_bs: (results as any).solarCost25yBs ?? null,
            net_savings_25y_bs: (results as any).netSavings25yBs ?? null,
          };
          const { error: rErr } = await supabase.from('quote_results').insert(resInsert);
          if (rErr) throw rErr;

          const saved = { id: q.id as string, publicToken: q.public_token as string };
          set({
            lastQuote: saved,
            lastLead: { name: fallbackName, phone: lead?.phone ?? null, city: lead?.city ?? null },
          });
          return saved;
        }

        const apiUrl = import.meta.env.VITE_ROOF_API_URL as string;
        if (!apiUrl) throw new Error('Falta VITE_ROOF_API_URL');

        const makeRoofSketchBase64 = (poly: Array<[number, number]> | any): string | null => {
          try {
            const pts = (poly ?? [])
              .map((p: any) => {
                if (Array.isArray(p) && p.length >= 2) return { x: p[1], y: p[0] };
                if (p && typeof p === 'object') return { x: p.lng ?? p[1], y: p.lat ?? p[0] };
                return null;
              })
              .filter(Boolean) as Array<{ x: number; y: number }>;
            if (pts.length < 3) return null;

            const W = 512, H = 512, pad = 40;
            const xs = pts.map((p) => p.x);
            const ys = pts.map((p) => p.y);
            const minX = Math.min(...xs), maxX = Math.max(...xs);
            const minY = Math.min(...ys), maxY = Math.max(...ys);
            const spanX = Math.max(1e-9, maxX - minX);
            const spanY = Math.max(1e-9, maxY - minY);
            const s = Math.min((W - 2 * pad) / spanX, (H - 2 * pad) / spanY);

            const canvas = document.createElement('canvas');
            canvas.width = W;
            canvas.height = H;
            const ctx = canvas.getContext('2d');
            if (!ctx) return null;

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, W, H);

            ctx.strokeStyle = '#eef2f7';
            ctx.lineWidth = 1;
            for (let i = 0; i <= 8; i++) {
              const gx = (i * W) / 8;
              const gy = (i * H) / 8;
              ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
              ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
            }

            const toPx = (p: { x: number; y: number }) => {
              const x = pad + (p.x - minX) * s;
              const y = H - (pad + (p.y - minY) * s);
              return { x, y };
            };

            const p0 = toPx(pts[0]);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            for (let i = 1; i < pts.length; i++) {
              const pi = toPx(pts[i]);
              ctx.lineTo(pi.x, pi.y);
            }
            ctx.closePath();
            ctx.fillStyle = 'rgba(245, 158, 11, 0.18)';
            ctx.fill();
            ctx.strokeStyle = '#F59E0B';
            ctx.lineWidth = 6;
            ctx.lineJoin = 'round';
            ctx.stroke();

            ctx.fillStyle = '#0F172A';
            ctx.font = 'bold 20px system-ui, -apple-system, Segoe UI, Roboto';
            ctx.fillText('Techo detectado', 20, 36);

            return canvas.toDataURL('image/png');
          } catch {
            return null;
          }
        };

        const roofSketch =
          get().roofBase64 ??
          (selectedRoof?.polygon ? makeRoofSketchBase64(selectedRoof.polygon as any) : null);

        const payload = {
          lat: selectedRoof.lat,
          lng: selectedRoof.lng,
          roof_id: selectedRoof.id,
          roof_geojson: null,
          roof_sketch_base64: roofSketch,
          area_m2: selectedRoof.area,
          energy_value: energyInput.consumptionKwh,
          energy_type: 'kwh',
          bill_bs_month: energyInput.billBs,
          consumption_kwh_month: energyInput.consumptionKwh,
          coverage_fraction: coverageFraction,
          tier: 'standard',
          category: userCategory,
          lead_name: lead?.name ?? null,
          lead_phone: lead?.phone ?? null,
          lead_city: lead?.city ?? null,
          kwp: (results as any).kwp,
          annual_kwh: (results as any).annualKwh ?? 0,
          savings_bs_year: (results as any).savingsBs ?? 0,
          estimated_cost_bs: (results as any).estimatedCost ?? 0,
          roi_years: (results as any).roiYears ?? 0,
          hsp_annual_used: (results as any).hspAnnualUsed ?? null,
          tariff_bs_kwh: (results as any).tariffBsKwh ?? 0,
          tariff_valid: (results as any).tariffValid ?? true,
          tariff_note: (results as any).tariffNote ?? null,
          van_bs: (results as any).vanBs ?? 0,
          tir_pct: (results as any).tirPct ?? null,
          lcoe_bs_kwh: (results as any).lcoeBsKwh ?? 0,
          equivalent_years_of_current_bill: (results as any).equivalentYearsOfCurrentBill ?? null,
          current_bill_annual_bs: (results as any).currentBillAnnualBs ?? null,
          grid_cost_25y_bs: (results as any).gridCost25yBs ?? null,
          solar_cost_25y_bs: (results as any).solarCost25yBs ?? null,
          net_savings_25y_bs: (results as any).netSavings25yBs ?? null,
          co2_avoided_annual_kg: (results as any).co2AvoidedAnnualKg ?? null,
          co2_avoided_25y_kg: (results as any).co2Avoided25yKg ?? null,
          carbon_footprint_initial_kg: (results as any).carbonFootprintInitialKg ?? null,
          net_co2_benefit_25y_kg: (results as any).netCo2Benefit25yKg ?? null,
          trees_equivalent: (results as any).treesEquivalent ?? null,
          gasoline_equivalent_liters: (results as any).gasolineEquivalentLiters ?? null,
        };

        const res = await fetch(`${apiUrl}/quotes/guest`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const txt = await res.text().catch(() => '');
          throw new Error(`Error guardando cotización: ${res.status} ${txt}`);
        }
        const saved = await res.json();
        const out = { id: saved.id as string, publicToken: saved.public_token as string };
        set({
          lastQuote: out,
          lastLead: { name: lead?.name ?? null, phone: lead?.phone ?? null, city: lead?.city ?? null },
        });
        return out;
      },

      downloadLastQuotePdf: async (lead) => {
        const apiUrl = import.meta.env.VITE_ROOF_API_URL as string;
        if (!apiUrl) throw new Error('Falta VITE_ROOF_API_URL');

        const q = get().lastQuote ?? (await get().saveQuote(lead));

        // Enviar la imagen del techo directamente en el body del POST
        // para garantizar que aparezca en el PDF sin depender de Storage
        const roofBase64 = get().roofBase64 ?? null;

        const url = `${apiUrl}/quotes/${encodeURIComponent(q.id)}/pdf?token=${encodeURIComponent(q.publicToken)}`;

        const r = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roof_image_base64: roofBase64 }),
        });
        if (!r.ok) {
          const txt = await r.text().catch(() => '');
          throw new Error(`No se pudo descargar PDF: ${r.status} ${txt}`);
        }
        const blob = await r.blob();
        const a = document.createElement('a');
        const objUrl = URL.createObjectURL(blob);
        a.href = objUrl;
        a.download = `cotizacion_${q.id}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(objUrl);
      },

      // -------------------------
      // Legacy/local
      // -------------------------
      addInstallerApplicant: (applicant) =>
        set((state) => ({
          installers: [
            ...state.installers,
            {
              ...applicant,
              id: genId('app'),
              status: 'pending',
              verified: false,
              rating: 0,
              reviewsCount: 0,
              priceFrom: 0,
              currency: 'Bs',
              image: applicant.image || 'https://images.unsplash.com/photo-1581094794329-c8112a89af12?w=400&q=80',
              services: applicant.services || ['Consultoría'],
            } as Installer,
          ],
        })),

      updateInstallerStatus: (id, status) =>
        set((state) => ({
          installers: state.installers.map((inst) =>
            inst.id === id ? { ...inst, status, verified: status === 'approved' } : inst
          ),
        })),

      deleteInstaller: (id) =>
        set((state) => ({
          installers: state.installers.filter((inst) => inst.id !== id),
        })),

      addLead: (leadData) => {
        const newLead: Lead = {
          ...leadData,
          id: genId('lead'),
          timestamp: Date.now(),
          status: 'pending',
        };
        set((state) => ({ leads: [newLead, ...state.leads] }));
      },

      updateLeadStatus: (id, status) =>
        set((state) => ({
          leads: state.leads.map((l) => (l.id === id ? { ...l, status } : l)),
        })),

      addProduct: (productData) =>
        set((state) => ({
          products: [...state.products, { ...productData, id: genId('p') } as Product],
        })),

      deleteProduct: (id) =>
        set((state) => ({
          products: state.products.filter((p) => p.id !== id),
        })),

      updateProfile: async (updates) => {
        const payload = {
          p_company_name: updates.name ?? null,
          p_representative_name: (updates as any).representative_name ?? null,
          p_city: updates.location ?? null,
          p_description: updates.description ?? null,
        };

        const { error } = await supabase.rpc('update_installer_profile', payload);
        if (error) throw error;

        await get().loadMyInstallerProfile();
      },

      reset: () =>
        set({
          step: 1 as AnalysisStep,
          selectedRoof: null,
          results: null,
          energyInput: { billBs: 0, consumptionKwh: 0 },
          coverageFraction: 1.0,
          recommendedScenarios: [],
          userCategory: 'residential',
          lastQuote: null,
          lastLead: null,
        }),
    }),
    {
      name: 'solar-storage-bolivia-v3',
      partialize: (state) => ({
      stats: state.stats,
      cart: state.cart,
      user: state.user,
      isLoggedIn: state.isLoggedIn,
      step: state.step,
      selectedRoof: state.selectedRoof,
      energyInput: state.energyInput,
      results: state.results,
      coverageFraction: state.coverageFraction,
      recommendedScenarios: state.recommendedScenarios,
      userCategory: state.userCategory,
      lastQuote: state.lastQuote,
      lastLead: state.lastLead,
    }),
    }
  )
);