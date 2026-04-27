import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '../lib/supabaseClient';
import FeedbackTrainingPanel from '../components/Admin/FeedbackTrainingPanel';

import {
  BarChart3,
  Users,
  Building2,
  ShieldCheck,
  Search,
  CheckCircle2,
  XCircle,
  Trash2,
  Globe,
  Zap,
  Activity,
  Mail,
  Phone,
  Package,
  FileText,
  CheckSquare,
  XSquare,
  RefreshCcw,
  Eye,
  Download,
  X,
  ChevronDown,
} from 'lucide-react';

import { useSolarStore } from '../store/useSolarStore';
import { Installer, Product, UserRole } from '../types';
import {
  fetchAdminStats,
  fetchPvPricing,
  updatePvPricingRow,
  fetchDetectionConfig,
  updateDetectionConfig,
  PvPricingRow,
  DetectionConfigResponse
} from '../lib/api/admin';

type TabKey =
  | 'stats'
  | 'applicants'
  | 'installers'
  | 'products'
  | 'documents'
  | 'pricing'
  | 'roofFallback'
  | 'trainingFeedback';

type RealStats = {
  totalSimulations: number;
  totalLeads: number;
  totalSavingsCalculated: number;
  activeUsers: number;
  quotes_today: number;
  quotes_7d: number;
  weekly_quotes?: number[];
};

type InstallerDocumentRow = {
  id: string;
  uploader_uid: string;
  installer_id: string | null;
  doc_type: string;
  file_path: string;
  status: 'pending' | 'approved' | 'rejected';
  notes: string | null;
  created_at: string;
};

// ── Visor de documento con URL firmada ────────────────────────────────────────
const DocViewerModal: React.FC<{
  filePath: string;
  docType: string;
  onClose: () => void;
}> = ({ filePath, docType, onClose }) => {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const isPdf = filePath.toLowerCase().endsWith('.pdf');

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const { data, error: signErr } = await supabase.storage
          .from('installer-docs')
          .createSignedUrl(filePath, 60 * 60); // 1 hora
        if (signErr) throw signErr;
        setUrl(data.signedUrl);
      } catch (e: any) {
        setError(e?.message ?? 'No se pudo generar el enlace del documento.');
      } finally {
        setLoading(false);
      }
    })();
  }, [filePath]);

  return (
    <div className="fixed inset-0 z-[9000] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="relative w-full max-w-4xl max-h-[90vh] bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div>
            <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">Documento</div>
            <div className="font-black text-slate-900 dark:text-white uppercase">{docType}</div>
            <div className="text-xs text-slate-400 font-mono mt-0.5 break-all">{filePath}</div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {url && (
              <a
                href={url}
                download
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 text-slate-900 font-black text-xs hover:bg-amber-400 transition-colors"
              >
                <Download className="w-3.5 h-3.5" /> Descargar
              </a>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-4 min-h-0">
          {loading && (
            <div className="flex items-center justify-center h-64 text-slate-400 font-medium">
              Cargando documento…
            </div>
          )}
          {error && (
            <div className="flex items-center justify-center h-64">
              <div className="text-center space-y-2">
                <div className="text-red-500 font-bold">{error}</div>
                <div className="text-xs text-slate-400">
                  Verifica que el bucket <strong>installer-docs</strong> existe y tiene las policies correctas para el admin.
                </div>
              </div>
            </div>
          )}
          {!loading && !error && url && (
            isPdf ? (
              <iframe
                src={url}
                className="w-full h-[65vh] rounded-xl border border-slate-200 dark:border-slate-800"
                title={`doc-${docType}`}
              />
            ) : (
              <img
                src={url}
                alt={docType}
                className="max-w-full max-h-[65vh] mx-auto rounded-xl object-contain"
              />
            )
          )}
        </div>
      </motion.div>
    </div>
  );
};

// ── Componente principal ───────────────────────────────────────────────────────
const AdminDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabKey>('stats');
  const [installerSearch, setInstallerSearch] = useState('');
  // estado del menú móvil (dropdown de tabs)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [realStats, setRealStats] = useState<RealStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsErr, setStatsErr] = useState<string | null>(null);

  const [pricingRows, setPricingRows] = useState<PvPricingRow[]>([]);
  const [pricingLoading, setPricingLoading] = useState(false);
  const [pricingErr, setPricingErr] = useState<string | null>(null);
  const [savingRowId, setSavingRowId] = useState<number | null>(null);

  const [selectedDocsUid, setSelectedDocsUid] = useState<string | null>(null);
  const [installerDocs, setInstallerDocs] = useState<InstallerDocumentRow[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [docsError, setDocsError] = useState<string | null>(null);
  const [docNotes, setDocNotes] = useState<Record<string, string>>({});
  // doc seleccionado para el visor
  const [viewingDoc, setViewingDoc] = useState<InstallerDocumentRow | null>(null);

  const [adminInstallers, setAdminInstallers] = useState<Installer[]>([]);
  const [loadingInstallers, setLoadingInstallers] = useState(false);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [errInstallers, setErrInstallers] = useState<string | null>(null);
  const [errProducts, setErrProducts] = useState<string | null>(null);

  const [roofFallbackConfig, setRoofFallbackConfig] = useState<DetectionConfigResponse>({
    use_open_buildings_fallback: false,
    open_buildings_min_confidence: 0.65,
  });
  const [roofFallbackLoading, setRoofFallbackLoading] = useState(false);
  const [roofFallbackSaving, setRoofFallbackSaving] = useState(false);
  const [roofFallbackErr, setRoofFallbackErr] = useState<string | null>(null);

  const {
    products,
    user,
    loadAdminInstallers,
    loadProductsFromDb,
    adminSetInstallerStatus,
    adminDeleteInstaller,
    adminDeleteProduct
  } = useSolarStore();

  const isAdmin = user?.role === UserRole.ADMIN;

  const loadRealStats = async () => {
    setStatsLoading(true);
    setStatsErr(null);
    try {
      const s = await fetchAdminStats();
      setRealStats(s);
    } catch (e: any) {
      console.error(e);
      setStatsErr(e?.message ?? 'No se pudo cargar analíticas.');
      setRealStats(null);
    } finally {
      setStatsLoading(false);
    }
  };

  const loadPricing = async () => {
    setPricingLoading(true);
    setPricingErr(null);
    try {
      const rows = await fetchPvPricing();
      setPricingRows(rows);
    } catch (e: any) {
      console.error(e);
      setPricingErr(e?.message ?? 'No se pudo cargar pv_pricing.');
      setPricingRows([]);
    } finally {
      setPricingLoading(false);
    }
  };

  const loadRoofFallbackConfig = async () => {
    setRoofFallbackLoading(true);
    setRoofFallbackErr(null);
    try {
      const cfg = await fetchDetectionConfig();
      setRoofFallbackConfig(cfg);
    } catch (e: any) {
      console.error(e);
      setRoofFallbackErr(e?.message ?? 'No se pudo cargar la configuración de detección.');
    } finally {
      setRoofFallbackLoading(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;

    loadRealStats().catch(() => undefined);
    loadPricing().catch(() => undefined);
    loadRoofFallbackConfig().catch(() => undefined);

    setLoadingInstallers(true);
    setErrInstallers(null);
    loadAdminInstallers()
      .then(({ pending, approved }) => {
        setAdminInstallers([...(pending ?? []), ...(approved ?? [])]);
      })
      .catch((e: any) => {
        console.error('loadAdminInstallers error', e);
        setAdminInstallers([]);
        setErrInstallers(e?.message ?? 'Error cargando instaladores (admin).');
      })
      .finally(() => setLoadingInstallers(false));

    setLoadingProducts(true);
    setErrProducts(null);
    loadProductsFromDb()
      .catch((e: any) => {
        console.error('loadProductsFromDb error', e);
        setErrProducts(e?.message ?? 'Error cargando productos.');
      })
      .finally(() => setLoadingProducts(false));
  }, [isAdmin, loadAdminInstallers, loadProductsFromDb]);

  const loadDocs = async () => {
    setDocsLoading(true);
    setDocsError(null);
    try {
      let q = supabase
        .from('installer_documents')
        .select('id,uploader_uid,installer_id,doc_type,file_path,status,notes,created_at');

      if (selectedDocsUid) {
        q = q.eq('uploader_uid', selectedDocsUid);
      }

      const { data, error } = await q.order('created_at', { ascending: false });

      if (error) throw error;
      setInstallerDocs((data ?? []) as InstallerDocumentRow[]);
    } catch (e: any) {
      console.error('loadDocs error', e);
      setInstallerDocs([]);
      setDocsError(e?.message ?? 'Error cargando documentos.');
    } finally {
      setDocsLoading(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    if (activeTab !== 'documents') return;
    loadDocs().catch(() => undefined);
  }, [activeTab, isAdmin, selectedDocsUid]);

  const handleSavePricingRow = async (row: PvPricingRow) => {
    setSavingRowId(row.id);
    setPricingErr(null);
    try {
      await updatePvPricingRow(row.id, {
        unit_cost_bs_per_kwp: Number(row.unit_cost_bs_per_kwp),
        tier_multiplier: row.tier_multiplier ?? null,
      });
      await loadPricing();
    } catch (e: any) {
      console.error(e);
      setPricingErr(e?.message ?? 'No se pudo guardar el precio.');
    } finally {
      setSavingRowId(null);
    }
  };

  const normalizeConfidence = (value: number) => {
    if (!Number.isFinite(value)) return 0.65;
    return Math.max(0.3, Math.min(0.95, Number(value.toFixed(2))));
  };

  const handleSaveRoofFallbackConfig = async () => {
    setRoofFallbackSaving(true);
    setRoofFallbackErr(null);
    try {
      const saved = await updateDetectionConfig({
        use_open_buildings_fallback: Boolean(roofFallbackConfig.use_open_buildings_fallback),
        open_buildings_min_confidence: normalizeConfidence(
          Number(roofFallbackConfig.open_buildings_min_confidence)
        ),
      });
      setRoofFallbackConfig({
        use_open_buildings_fallback: Boolean(saved.use_open_buildings_fallback),
        open_buildings_min_confidence: normalizeConfidence(
          Number(saved.open_buildings_min_confidence)
        ),
      });
    } catch (e: any) {
      console.error(e);
      setRoofFallbackErr(e?.message ?? 'No se pudo guardar la configuración de detección.');
    } finally {
      setRoofFallbackSaving(false);
    }
  };

  const setRow = (id: number, patch: Partial<PvPricingRow>) => {
    setPricingRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const applicants = useMemo(
    () => adminInstallers.filter((i) => i.status === 'pending'),
    [adminInstallers]
  );

  const activeInstallers = useMemo(() => {
    const base = adminInstallers.filter((i) => i.status === 'approved');
    const q = installerSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter((i) => {
      const name = (i.name ?? '').toLowerCase();
      const email = (i.email ?? '').toLowerCase();
      const location = (i.location ?? '').toLowerCase();
      return name.includes(q) || email.includes(q) || location.includes(q);
    });
  }, [adminInstallers, installerSearch]);

  const handleApprove = async (installerId: string) => {
    try {
      await adminSetInstallerStatus(installerId, 'approved');
      const { pending, approved } = await loadAdminInstallers();
      setAdminInstallers([...(pending ?? []), ...(approved ?? [])]);
    } catch (e: any) {
      console.error(e);
      alert(e?.message ?? 'No se pudo aprobar el instalador.');
    }
  };

  const handleReject = async (installerId: string) => {
    try {
      await adminSetInstallerStatus(installerId, 'rejected');
      const { pending, approved } = await loadAdminInstallers();
      setAdminInstallers([...(pending ?? []), ...(approved ?? [])]);
    } catch (e: any) {
      console.error(e);
      alert(e?.message ?? 'No se pudo rechazar el instalador.');
    }
  };

  const handleDeleteInstaller = async (installerId: string) => {
    if (!confirm('¿Eliminar este instalador?')) return;
    try {
      await adminDeleteInstaller(installerId);
      const { pending, approved } = await loadAdminInstallers();
      setAdminInstallers([...(pending ?? []), ...(approved ?? [])]);
    } catch (e: any) {
      console.error(e);
      alert(e?.message ?? 'No se pudo eliminar el instalador.');
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!confirm('¿Eliminar este producto? (acción admin)')) return;
    try {
      await adminDeleteProduct(productId);
      await loadProductsFromDb();
    } catch (e: any) {
      console.error(e);
      alert(e?.message ?? 'No se pudo eliminar el producto.');
    }
  };

  const setDocStatus = async (docId: string, status: 'approved' | 'rejected') => {
    try {
      const notes = (docNotes[docId] ?? '').trim() || null;
      const { error } = await supabase
        .from('installer_documents')
        .update({ status, notes })
        .eq('id', docId);
      if (error) throw error;
      await loadDocs();
    } catch (e: any) {
      console.error(e);
      alert(e?.message ?? 'No se pudo actualizar el documento.');
    }
  };

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-6 md:p-12">
        <div className="max-w-4xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[2.5rem] p-5 md:p-10 shadow-sm">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-rose-500/10 text-rose-600 rounded-full text-[10px] font-black uppercase tracking-widest mb-4">
            <ShieldCheck className="w-3 h-3" /> Acceso restringido
          </div>
          <h1 className="text-3xl font-black tracking-tight text-slate-900 dark:text-white mb-2">
            No tienes permisos para ver este panel
          </h1>
          <p className="text-slate-500 font-medium">
            Esta sección está reservada para administradores.
          </p>
        </div>
      </div>
    );
  }

  // Lista de tabs para navegación móvil y desktop
  const TABS: { key: TabKey; icon: React.ReactNode; label: string }[] = [
    { key: 'stats', icon: <BarChart3 className="w-4 h-4" />, label: 'Analíticas' },
    { key: 'applicants', icon: <Users className="w-4 h-4" />, label: `Postulantes (${applicants.length})` },
    { key: 'installers', icon: <Building2 className="w-4 h-4" />, label: `Instaladores (${activeInstallers.length})` },
    { key: 'products', icon: <Package className="w-4 h-4" />, label: `Productos (${products.length})` },
    { key: 'documents', icon: <FileText className="w-4 h-4" />, label: 'Documentos' },
    { key: 'pricing', icon: <BarChart3 className="w-4 h-4" />, label: 'Precios' },
    { key: 'roofFallback', icon: <Globe className="w-4 h-4" />, label: 'Fallback techos' },
    { key: 'trainingFeedback', icon: <Zap className="w-4 h-4" />, label: 'Aprendizaje' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-6 lg:p-12">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <header className="mb-8 md:mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-purple-500/10 text-purple-600 rounded-full text-[10px] font-black uppercase tracking-widest mb-4">
            <ShieldCheck className="w-3 h-3" /> Acceso Nivel Maestro
          </div>
          <h1 className="text-3xl md:text-5xl font-black text-slate-900 dark:text-white tracking-tighter">Panel Maestro</h1>
          <p className="text-slate-500 font-medium">Control global de TechoSolar Bolivia</p>
        </header>

        {/* ── Navegación móvil: dropdown ── */}
        <div className="md:hidden mb-6 relative">
          <button
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="w-full flex items-center justify-between px-5 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl font-black text-slate-900 dark:text-white"
          >
            <span className="flex items-center gap-2 text-sm">
              {TABS.find((t) => t.key === activeTab)?.icon}
              {TABS.find((t) => t.key === activeTab)?.label}
            </span>
            <ChevronDown className={`w-4 h-4 transition-transform ${mobileMenuOpen ? 'rotate-180' : ''}`} />
          </button>
          <AnimatePresence>
            {mobileMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 overflow-hidden"
              >
                {TABS.map((t) => (
                  <button
                    key={t.key}
                    onClick={() => { setActiveTab(t.key); setMobileMenuOpen(false); }}
                    className={`w-full flex items-center gap-3 px-5 py-3 text-sm font-bold text-left transition-colors ${
                      activeTab === t.key
                        ? 'bg-amber-500/10 text-amber-600'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t.icon} {t.label}
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ── Navegación desktop ── */}
        <div className="hidden md:flex flex-wrap bg-slate-200/50 dark:bg-slate-900/50 p-1 rounded-2xl border border-slate-200 dark:border-slate-800 mb-10 gap-1">
          {TABS.map((t) => (
            <TabButton
              key={t.key}
              active={activeTab === t.key}
              onClick={() => setActiveTab(t.key)}
              icon={t.icon}
              label={t.label}
            />
          ))}
        </div>

        <AnimatePresence mode="wait">
          {/* ── STATS ── */}
          {activeTab === 'stats' && (
            <motion.div
              key="stats"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-10"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl md:text-2xl font-black tracking-tight">Analíticas reales</h2>
                  <p className="text-slate-500 font-medium text-sm">
                    Estas métricas salen directamente de <span className="font-bold">quotes</span> y <span className="font-bold">quote_results</span>.
                  </p>
                </div>
                <button
                  onClick={() => loadRealStats()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm font-bold"
                >
                  <RefreshCcw className="w-4 h-4" />
                  Actualizar
                </button>
              </div>

              {statsErr && (
                <div className="p-4 rounded-2xl border border-rose-200 bg-rose-50 text-rose-700 font-semibold text-sm">
                  {statsErr}
                </div>
              )}

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
                <StatCard
                  label="Cotizaciones (total)"
                  value={realStats?.totalSimulations ?? (statsLoading ? '...' : 0)}
                  change={`Hoy: ${realStats?.quotes_today ?? 0}`}
                  icon={<Zap className="text-amber-500" />}
                />
                <StatCard
                  label="Leads (con contacto)"
                  value={realStats?.totalLeads ?? (statsLoading ? '...' : 0)}
                  change={`7 días: ${realStats?.quotes_7d ?? 0}`}
                  icon={<Activity className="text-blue-500" />}
                />
                <StatCard
                  label="Ahorro anual acumulado"
                  value={`Bs ${(Number(realStats?.totalSavingsCalculated ?? 0) / 1000).toFixed(1)}k`}
                  change="Suma de quote_results"
                  icon={<Globe className="text-emerald-500" />}
                />
                <StatCard
                  label="Actividad 7 días"
                  value={realStats?.activeUsers ?? (statsLoading ? '...' : 0)}
                  change="Cotizaciones recientes"
                  icon={<Users className="text-purple-500" />}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="bg-white dark:bg-slate-900 p-6 md:p-10 rounded-[2rem] md:rounded-[3rem] border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden relative">
                  <h3 className="text-xl md:text-2xl font-black tracking-tight mb-6 md:mb-8">Tendencia de Simulaciones</h3>
                  <div className="h-48 md:h-64 flex items-end justify-between gap-2 md:gap-4">
                    {(() => {
                      const arr = (realStats?.weekly_quotes ?? new Array(12).fill(0)).slice(0, 12);
                      const max = Math.max(1, ...arr);
                      return arr.map((v, i) => {
                        const h = Math.round((v / max) * 100);
                        return (
                          <motion.div
                            key={i}
                            initial={{ height: 0 }}
                            animate={{ height: `${h}%` }}
                            className="flex-1 bg-amber-500/20 hover:bg-amber-500 rounded-t-lg transition-colors cursor-pointer min-h-[4px]"
                            title={`${v} cotizaciones`}
                          />
                        );
                      });
                    })()}
                  </div>
                  <div className="mt-4 md:mt-6 flex justify-between text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    <span>Sem 1</span>
                    <span>Sem 3</span>
                    <span>Sem 6</span>
                    <span>Sem 9</span>
                    <span>Sem 12</span>
                  </div>
                </div>

                <div className="bg-slate-900 text-white p-6 md:p-10 rounded-[2rem] md:rounded-[3rem] relative overflow-hidden">
                  <div className="relative z-10">
                    <h3 className="text-2xl md:text-3xl font-black mb-4 tracking-tight leading-tight">Estado de la Red</h3>
                    <div className="space-y-6 mt-6 md:mt-8">
                      <StatusLine label="Santa Cruz" value="45%" color="bg-amber-500" />
                      <StatusLine label="La Paz" value="32%" color="bg-blue-500" />
                      <StatusLine label="Cochabamba" value="23%" color="bg-emerald-500" />
                    </div>
                  </div>
                  <div className="absolute top-0 right-0 p-6 md:p-10 opacity-10">
                    <Activity className="w-24 h-24 md:w-40 md:h-40" />
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* ── PRICING ── */}
          {activeTab === 'pricing' && (
            <motion.div
              key="pricing"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-8"
            >
              <div className="bg-white dark:bg-slate-900 rounded-[2rem] md:rounded-[3rem] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
                <div className="p-6 md:p-8 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xl md:text-2xl font-black tracking-tight">Precio promedio por kWp instalado</h2>
                    <p className="text-slate-500 font-medium text-sm">
                      Estos valores alimentan el cálculo de inversión (Bs/kWp). Cambia aquí y las nuevas cotizaciones usarán el precio actualizado.
                    </p>
                  </div>
                  <button
                    onClick={() => loadPricing()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white font-bold"
                  >
                    <RefreshCcw className="w-4 h-4" />
                    Recargar
                  </button>
                </div>

                <div className="mx-4 md:mx-6 mt-6 p-4 md:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                  <div className="text-slate-900 dark:text-white font-black">Cómo usar esta tabla</div>
                  <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-3 text-sm text-slate-600 dark:text-slate-300">
                    <div><span className="font-bold">Costo (Bs/kWp)</span>: precio promedio por <span className="font-bold">1 kWp</span> instalado.</div>
                    <div><span className="font-bold">Multiplicador</span>: ajuste opcional por paquete.</div>
                    <div><span className="font-bold">Tier</span>: paquete <span className="font-bold">entry / standard / premium</span>.</div>
                    <div><span className="font-bold">Banda</span>: rango de tamaño del sistema.</div>
                  </div>
                </div>

                {pricingErr && (
                  <div className="m-4 md:m-6 p-4 rounded-2xl border border-rose-200 bg-rose-50 text-rose-700 font-semibold text-sm">
                    {pricingErr}
                  </div>
                )}

                <div className="p-4 md:p-8">
                  {pricingLoading ? (
                    <div className="text-sm font-bold text-slate-500">Cargando precios...</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm min-w-[500px]">
                        <thead>
                          <tr className="text-left text-slate-500">
                            <th className="py-3 pr-4">Tier</th>
                            <th className="py-3 pr-4">Banda</th>
                            <th className="py-3 pr-4">Costo (Bs/kWp)</th>
                            <th className="py-3 pr-4">Multiplicador</th>
                            <th className="py-3">Acción</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pricingRows.map((r) => (
                            <tr key={r.id} className="border-t border-slate-100 dark:border-slate-800">
                              <td className="py-3 pr-4 font-extrabold capitalize">{r.tier}</td>
                              <td className="py-3 pr-4 font-bold">{r.size_band}</td>
                              <td className="py-3 pr-4">
                                <input
                                  type="number"
                                  value={Number(r.unit_cost_bs_per_kwp)}
                                  onChange={(e) => setRow(r.id, { unit_cost_bs_per_kwp: Number(e.target.value) })}
                                  className="w-36 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                                />
                              </td>
                              <td className="py-3 pr-4">
                                <input
                                  type="number"
                                  value={r.tier_multiplier ?? ''}
                                  onChange={(e) => setRow(r.id, { tier_multiplier: e.target.value === '' ? null : Number(e.target.value) })}
                                  className="w-28 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                                  placeholder="(opcional)"
                                />
                              </td>
                              <td className="py-3">
                                <button
                                  disabled={savingRowId === r.id}
                                  onClick={() => handleSavePricingRow(r)}
                                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-extrabold disabled:opacity-60"
                                >
                                  {savingRowId === r.id ? 'Guardando…' : 'Guardar'}
                                </button>
                              </td>
                            </tr>
                          ))}
                          {pricingRows.length === 0 && (
                            <tr>
                              <td colSpan={5} className="py-6 text-slate-500 font-semibold">
                                No hay filas en pv_pricing. Ejecuta el SQL correspondiente y recarga este panel.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="mt-6 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-600 dark:text-slate-300">
                    <div className="font-black mb-1">Interpretación de bandas</div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div><span className="font-bold">lt10</span>: &lt; 10 kWp</div>
                      <div><span className="font-bold">lt50</span>: 10–50 kWp</div>
                      <div><span className="font-bold">lt500</span>: 50–500 kWp</div>
                      <div><span className="font-bold">gte500</span>: &ge; 500 kWp</div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* ── ROOF FALLBACK ── */}
          {activeTab === 'roofFallback' && (
            <motion.div
              key="roofFallback"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-8"
            >
              <div className="bg-white dark:bg-slate-900 rounded-[2rem] md:rounded-[3rem] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
                <div className="p-6 md:p-8 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xl md:text-2xl font-black tracking-tight">Apoyo externo para detección de techos</h2>
                    <p className="text-slate-500 font-medium text-sm">
                      Permite que el sistema intente apoyo adicional cuando la detección principal tenga baja confianza o no encuentre un techo válido.
                    </p>
                  </div>
                  <button
                    onClick={() => void loadRoofFallbackConfig()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white font-bold"
                  >
                    <RefreshCcw className="w-4 h-4" />
                    Recargar
                  </button>
                </div>

                <div className="p-6 md:p-8 space-y-8">
                  {roofFallbackErr && (
                    <div className="p-4 rounded-2xl border border-rose-200 bg-rose-50 text-rose-700 font-semibold text-sm">
                      {roofFallbackErr}
                    </div>
                  )}

                  {roofFallbackLoading ? (
                    <div className="text-sm font-bold text-slate-500">Cargando configuración...</div>
                  ) : (
                    <>
                      <div className="p-5 md:p-6 rounded-[1.5rem] md:rounded-[2rem] border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                        <div className="flex items-center justify-between gap-4 md:gap-6">
                          <div>
                            <div className="text-base font-black text-slate-900 dark:text-white">
                              Activar apoyo externo
                            </div>
                            <div className="text-sm text-slate-500 font-medium mt-1">
                              Si está activado, cuando el modelo principal falle o tenga baja confianza podrá intentar una capa de apoyo adicional.
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setRoofFallbackConfig((prev) => ({
                                ...prev,
                                use_open_buildings_fallback: !prev.use_open_buildings_fallback,
                              }))
                            }
                            className={`relative w-16 h-9 rounded-full transition-all shrink-0 ${
                              roofFallbackConfig.use_open_buildings_fallback
                                ? 'bg-emerald-500'
                                : 'bg-slate-300 dark:bg-slate-700'
                            }`}
                          >
                            <span
                              className={`absolute top-1 left-1 w-7 h-7 rounded-full bg-white shadow transition-transform ${
                                roofFallbackConfig.use_open_buildings_fallback ? 'translate-x-7' : ''
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      <div className="p-5 md:p-6 rounded-[1.5rem] md:rounded-[2rem] border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                        <div className="text-base font-black text-slate-900 dark:text-white mb-2">
                          Umbral de confianza para activar el apoyo
                        </div>
                        <div className="text-sm text-slate-500 font-medium mb-4">
                          Si la confianza del modelo principal baja de este valor, el sistema podrá intentar el fallback.
                        </div>
                        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                          <input
                            type="number"
                            min={0.3}
                            max={0.95}
                            step={0.01}
                            value={roofFallbackConfig.open_buildings_min_confidence ?? 0.65}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const parsed = raw === '' ? 0.65 : Number(raw);
                              setRoofFallbackConfig((prev) => ({
                                ...prev,
                                open_buildings_min_confidence: normalizeConfidence(parsed),
                              }));
                            }}
                            className="w-36 md:w-40 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-black"
                          />
                          <input
                            type="range"
                            min={0.3}
                            max={0.95}
                            step={0.01}
                            value={roofFallbackConfig.open_buildings_min_confidence ?? 0.65}
                            onChange={(e) =>
                              setRoofFallbackConfig((prev) => ({
                                ...prev,
                                open_buildings_min_confidence: normalizeConfidence(Number(e.target.value)),
                              }))
                            }
                            className="flex-1 w-full"
                          />
                        </div>
                        <div className="mt-4 text-xs text-slate-500 font-medium leading-relaxed">
                          Recomendación práctica: usar <span className="font-black">0.65</span>.
                          Si lo subes demasiado, el fallback se intentará más veces.
                          Si lo bajas demasiado, el sistema confiará más en el modelo principal.
                        </div>
                      </div>

                      <div className="p-5 md:p-6 rounded-[1.5rem] md:rounded-[2rem] border border-amber-200 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-900/40">
                        <div className="text-sm font-black text-amber-700 dark:text-amber-400 mb-2">Importante</div>
                        <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                          Este apoyo externo puede ayudar a mejorar cobertura en algunos casos, pero también puede introducir polígonos que no siempre correspondan exactamente a un techo real.
                          Por eso debe verse como una ayuda opcional del administrador, no como la detección principal del sistema.
                        </div>
                      </div>

                      <div className="flex justify-end">
                        <button
                          onClick={handleSaveRoofFallbackConfig}
                          disabled={roofFallbackSaving}
                          className="px-6 py-3 rounded-2xl bg-emerald-600 text-white font-black disabled:opacity-60"
                        >
                          {roofFallbackSaving ? 'Guardando…' : 'Guardar configuración'}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {/* ── TRAINING FEEDBACK ── */}
          {activeTab === 'trainingFeedback' && (
            <motion.div
              key="trainingFeedback"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <FeedbackTrainingPanel />
            </motion.div>
          )}

          {/* ── APPLICANTS ── */}
          {activeTab === 'applicants' && (
            <motion.div
              key="applicants"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <div className="bg-white dark:bg-slate-900 rounded-[2rem] md:rounded-[3rem] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
                <div className="p-6 md:p-8 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="text-xl md:text-2xl font-black tracking-tight">Cola de Postulantes</h2>
                  <p className="text-slate-500 font-medium text-sm">Empresas esperando validación para el marketplace.</p>
                </div>

                {loadingInstallers && <div className="p-5 md:p-10 text-sm font-bold text-slate-500">Cargando postulantes...</div>}
                {!loadingInstallers && errInstallers && <div className="p-5 md:p-10 text-sm font-bold text-red-600">{errInstallers}</div>}

                {!loadingInstallers && !errInstallers && applicants.length === 0 ? (
                  <div className="p-16 md:p-20 text-center space-y-4">
                    <div className="w-20 h-20 bg-slate-50 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto">
                      <CheckCircle2 className="w-10 h-10 text-slate-300" />
                    </div>
                    <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">No hay solicitudes pendientes</p>
                  </div>
                ) : null}

                {!loadingInstallers && !errInstallers && applicants.length > 0 ? (
                  <>
                    {/* Vista tabla — desktop */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800/50 text-[10px] font-black uppercase tracking-widest text-slate-400">
                            <th className="px-8 py-4">Empresa</th>
                            <th className="px-8 py-4">Contacto</th>
                            <th className="px-8 py-4">Ubicación</th>
                            <th className="px-8 py-4 text-right">Acciones</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {applicants.map((app) => (
                            <tr key={app.id} className="group hover:bg-slate-50/50 transition-colors">
                              <td className="px-8 py-6">
                                <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center justify-center font-black text-slate-400">
                                    {(app.name?.[0] ?? '?').toUpperCase()}
                                  </div>
                                  <span className="font-bold text-slate-900 dark:text-white">{app.name}</span>
                                </div>
                              </td>
                              <td className="px-8 py-6">
                                <div className="text-xs font-medium text-slate-500 space-y-1">
                                  <div className="flex items-center gap-1"><Mail className="w-3 h-3" /> {app.email ?? '-'}</div>
                                  <div className="flex items-center gap-1"><Phone className="w-3 h-3" /> {app.phone ?? '-'}</div>
                                </div>
                              </td>
                              <td className="px-8 py-6 text-sm text-slate-500 font-medium">{app.location}</td>
                              <td className="px-8 py-6 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    onClick={() => handleReject(app.id)}
                                    className="p-3 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-xl transition-all"
                                    title="Rechazar"
                                  >
                                    <XCircle className="w-5 h-5" />
                                  </button>
                                  <button
                                    onClick={async () => {
                                      try {
                                        const { data, error } = await supabase
                                          .from('installers')
                                          .select('auth_user_id')
                                          .eq('installer_id', app.id)
                                          .maybeSingle();
                                        if (error) throw error;
                                        setSelectedDocsUid((data as any)?.auth_user_id ?? null);
                                        setActiveTab('documents');
                                      } catch (e: any) {
                                        console.error('open applicant docs error', e);
                                        setSelectedDocsUid(null);
                                        setActiveTab('documents');
                                      }
                                    }}
                                    className="p-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                                    title="Ver documentos del postulante"
                                  >
                                    <FileText className="w-4 h-4 text-slate-700 dark:text-slate-200" />
                                  </button>
                                  <button
                                    onClick={() => handleApprove(app.id)}
                                    className="bg-emerald-500 text-white px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest hover:scale-105 transition-transform shadow-lg shadow-emerald-500/20"
                                  >
                                    Aprobar
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Vista cards — móvil */}
                    <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                      {applicants.map((app) => (
                        <div key={app.id} className="p-5 space-y-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center justify-center font-black text-slate-400 shrink-0">
                              {(app.name?.[0] ?? '?').toUpperCase()}
                            </div>
                            <div>
                              <div className="font-bold text-slate-900 dark:text-white">{app.name}</div>
                              <div className="text-xs text-slate-500">{app.location}</div>
                            </div>
                          </div>
                          <div className="text-xs text-slate-500 space-y-1">
                            {app.email && <div className="flex items-center gap-1"><Mail className="w-3 h-3" />{app.email}</div>}
                            {app.phone && <div className="flex items-center gap-1"><Phone className="w-3 h-3" />{app.phone}</div>}
                          </div>
                          <div className="flex gap-2 justify-end">
                            <button onClick={() => handleReject(app.id)} className="p-2.5 text-red-500 hover:bg-red-50 rounded-xl transition-all">
                              <XCircle className="w-5 h-5" />
                            </button>
                            <button
                              onClick={async () => {
                                try {
                                  const { data } = await supabase.from('installers').select('auth_user_id').eq('installer_id', app.id).maybeSingle();
                                  setSelectedDocsUid((data as any)?.auth_user_id ?? null);
                                } catch { setSelectedDocsUid(null); }
                                setActiveTab('documents');
                              }}
                              className="p-2.5 rounded-xl border border-slate-200 dark:border-white/10"
                            >
                              <FileText className="w-4 h-4 text-slate-700 dark:text-slate-200" />
                            </button>
                            <button onClick={() => handleApprove(app.id)} className="bg-emerald-500 text-white px-4 py-2 rounded-xl text-xs font-black uppercase">
                              Aprobar
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                ) : null}
              </div>
            </motion.div>
          )}

          {/* ── INSTALLERS ── */}
          {activeTab === 'installers' && (
            <motion.div
              key="installers"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <div className="bg-white dark:bg-slate-900 rounded-[2rem] md:rounded-[3rem] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
                <div className="p-6 md:p-8 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xl md:text-2xl font-black tracking-tight">Directorio de Instaladores</h2>
                    <p className="text-slate-500 font-medium text-sm">Empresas activas en el marketplace.</p>
                  </div>
                  <div className="relative">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Buscar socio..."
                      value={installerSearch}
                      onChange={(e) => setInstallerSearch(e.target.value)}
                      className="w-full md:w-auto pl-11 pr-6 py-3 bg-slate-100 dark:bg-slate-800 rounded-xl outline-none focus:ring-2 ring-amber-500/20 text-sm font-bold"
                    />
                  </div>
                </div>

                {loadingInstallers && <div className="p-5 md:p-10 text-sm font-bold text-slate-500">Cargando instaladores...</div>}
                {!loadingInstallers && errInstallers && <div className="p-5 md:p-10 text-sm font-bold text-red-600">{errInstallers}</div>}

                {!loadingInstallers && !errInstallers ? (
                  <>
                    {/* Desktop */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800/50 text-[10px] font-black uppercase tracking-widest text-slate-400">
                            <th className="px-8 py-4">Empresa</th>
                            <th className="px-8 py-4">Reputación</th>
                            <th className="px-8 py-4">Estado</th>
                            <th className="px-8 py-4 text-right">Gestión</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {activeInstallers.map((inst) => (
                            <tr key={inst.id} className="group hover:bg-slate-50/50 transition-colors">
                              <td className="px-8 py-6">
                                <div className="flex items-center gap-4">
                                  {inst.image ? (
                                    <img src={inst.image} alt={inst.name} className="w-10 h-10 rounded-xl object-cover" />
                                  ) : (
                                    <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800" />
                                  )}
                                  <span className="font-black text-slate-900 dark:text-white">{inst.name}</span>
                                </div>
                              </td>
                              <td className="px-8 py-6">
                                <div className="flex items-center gap-1 text-amber-500 font-black text-sm">
                                  <Activity className="w-3.5 h-3.5" /> {Number(inst.rating ?? 0).toFixed(1)} / 5.0
                                </div>
                              </td>
                              <td className="px-8 py-6">
                                <span className="px-3 py-1 bg-emerald-100 text-emerald-700 text-[9px] font-black uppercase rounded-full">Activo</span>
                              </td>
                              <td className="px-8 py-6 text-right">
                                <button
                                  onClick={() => handleDeleteInstaller(inst.id)}
                                  className="p-2 text-slate-400 hover:text-red-500 transition-colors"
                                  title="Eliminar instalador"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                          {activeInstallers.length === 0 && (
                            <tr>
                              <td colSpan={4} className="px-8 py-10 text-sm font-bold text-slate-400">No hay instaladores aprobados.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Móvil */}
                    <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                      {activeInstallers.map((inst) => (
                        <div key={inst.id} className="p-5 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            {inst.image
                              ? <img src={inst.image} alt={inst.name} className="w-10 h-10 rounded-xl object-cover shrink-0" />
                              : <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0" />}
                            <div className="min-w-0">
                              <div className="font-black text-slate-900 dark:text-white truncate">{inst.name}</div>
                              <div className="text-xs text-amber-500 font-bold flex items-center gap-1">
                                <Activity className="w-3 h-3" />{Number(inst.rating ?? 0).toFixed(1)}
                              </div>
                            </div>
                          </div>
                          <button onClick={() => handleDeleteInstaller(inst.id)} className="p-2 text-slate-400 hover:text-red-500 shrink-0">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                      {activeInstallers.length === 0 && (
                        <div className="p-5 md:p-10 text-sm font-bold text-slate-400">No hay instaladores aprobados.</div>
                      )}
                    </div>
                  </>
                ) : null}
              </div>
            </motion.div>
          )}

          {/* ── PRODUCTS ── */}
          {activeTab === 'products' && (
            <motion.div
              key="products"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <div className="bg-white dark:bg-slate-900 rounded-[2rem] md:rounded-[3rem] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
                <div className="p-6 md:p-8 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="text-xl md:text-2xl font-black tracking-tight">Productos</h2>
                  <p className="text-slate-500 font-medium text-sm">Gestión global (admin puede eliminar cualquier producto).</p>
                  {loadingProducts && <div className="mt-4 text-sm font-bold text-slate-500">Cargando productos...</div>}
                  {!loadingProducts && errProducts && <div className="mt-4 text-sm font-bold text-red-600">{errProducts}</div>}
                </div>

                {/* Desktop */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/50 text-[10px] font-black uppercase tracking-widest text-slate-400">
                        <th className="px-8 py-4">Producto</th>
                        <th className="px-8 py-4">Marca</th>
                        <th className="px-8 py-4">Precio</th>
                        <th className="px-8 py-4">Etiquetas</th>
                        <th className="px-8 py-4 text-right">Gestión</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {products.map((p: Product) => (
                        <tr key={p.id} className="group hover:bg-slate-50/50 transition-colors">
                          <td className="px-8 py-6">
                            <div className="font-black text-slate-900 dark:text-white">{p.name}</div>
                            <div className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">{p.category}</div>
                          </td>
                          <td className="px-8 py-6 font-bold text-slate-600 dark:text-slate-300">{p.brand}</td>
                          <td className="px-8 py-6 font-black text-slate-900 dark:text-white">
                            {p.currency} {Number(p.price_bs ?? p.price ?? 0).toLocaleString()}
                          </td>
                          <td className="px-8 py-6">
                            <div className="flex flex-wrap gap-2">
                              {(p.labels ?? []).slice(0, 4).map((t: string) => (
                                <span key={t} className="px-3 py-1 rounded-full bg-amber-500/10 text-amber-600 text-[9px] font-black uppercase tracking-widest">
                                  {t}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="px-8 py-6 text-right">
                            <button onClick={() => handleDeleteProduct(p.id)} className="p-2 text-slate-400 hover:text-red-500 transition-colors" title="Eliminar producto">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                      {products.length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-8 py-10 text-sm font-bold text-slate-400">No hay productos para mostrar.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Móvil */}
                <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {products.map((p: Product) => (
                    <div key={p.id} className="p-5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-black text-slate-900 dark:text-white truncate">{p.name}</div>
                        <div className="text-[10px] text-slate-400 font-bold uppercase">{p.category} · {p.brand}</div>
                        <div className="text-sm font-black mt-0.5">{p.currency} {Number(p.price_bs ?? p.price ?? 0).toLocaleString()}</div>
                      </div>
                      <button onClick={() => handleDeleteProduct(p.id)} className="p-2 text-slate-400 hover:text-red-500 shrink-0">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  {products.length === 0 && <div className="p-5 md:p-10 text-sm font-bold text-slate-400">No hay productos.</div>}
                </div>
              </div>
            </motion.div>
          )}

          {/* ── DOCUMENTS ── */}
          {activeTab === 'documents' && (
            <motion.div
              key="documents"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <div className="bg-white dark:bg-slate-900 rounded-[2rem] md:rounded-[3rem] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
                <div className="p-6 md:p-8 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <h2 className="text-xl md:text-2xl font-black tracking-tight">Documentos (KYC)</h2>
                    <p className="text-slate-500 font-medium text-sm">
                      Revisa, previsualiza y aprueba/rechaza documentos subidos por instaladores.
                    </p>
                    {selectedDocsUid && (
                      <div className="mt-2 text-xs font-bold text-amber-600">
                        Filtrando por postulante: {selectedDocsUid.slice(0, 8)}...
                      </div>
                    )}
                    {docsLoading && <div className="mt-4 text-sm font-bold text-slate-500">Cargando documentos...</div>}
                    {!docsLoading && docsError && (
                      <div className="mt-4 text-sm font-bold text-red-600">
                        {docsError}
                        <div className="text-xs font-medium opacity-80 mt-1">
                          Verifica que el bucket <strong>installer-docs</strong> existe y que las RLS policies permiten al admin leer los archivos.
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {selectedDocsUid && (
                      <button
                        onClick={() => setSelectedDocsUid(null)}
                        className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-bold"
                      >
                        Quitar filtro
                      </button>
                    )}
                    <button
                      onClick={() => loadDocs()}
                      className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-amber-500 hover:text-slate-950 transition-all"
                      title="Refrescar"
                    >
                      <RefreshCcw className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Desktop: tabla */}
                {!docsLoading && !docsError && (
                  <>
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800/50 text-[10px] font-black uppercase tracking-widest text-slate-400">
                            <th className="px-8 py-4">Fecha</th>
                            <th className="px-8 py-4">UID / Ruta</th>
                            <th className="px-8 py-4">Tipo</th>
                            <th className="px-8 py-4">Estado</th>
                            <th className="px-8 py-4">Notas</th>
                            <th className="px-8 py-4 text-right">Acciones</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {installerDocs.map((d) => (
                            <tr key={d.id} className="group hover:bg-slate-50/50 transition-colors">
                              <td className="px-8 py-6 text-sm font-bold text-slate-600 dark:text-slate-300">
                                {new Date(d.created_at).toLocaleString()}
                              </td>
                              <td className="px-8 py-6">
                                <div className="font-black text-slate-900 dark:text-white text-xs">{String(d.uploader_uid).slice(0, 8)}...</div>
                                <div className="text-[10px] text-slate-400 font-bold max-w-[200px] truncate">{d.file_path}</div>
                              </td>
                              <td className="px-8 py-6 font-black text-slate-900 dark:text-white uppercase text-xs">{d.doc_type}</td>
                              <td className="px-8 py-6">
                                <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${
                                  d.status === 'approved'
                                    ? 'bg-emerald-500/10 text-emerald-600'
                                    : d.status === 'rejected'
                                    ? 'bg-red-500/10 text-red-600'
                                    : 'bg-amber-500/10 text-amber-600'
                                }`}>
                                  {d.status === 'approved' ? 'Aprobado' : d.status === 'rejected' ? 'Rechazado' : 'Pendiente'}
                                </span>
                              </td>
                              <td className="px-8 py-6">
                                <input
                                  className="w-full min-w-0 w-full sm:min-w-[200px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-white/10 text-sm font-bold"
                                  placeholder="Notas (opcional)"
                                  value={docNotes[d.id] ?? d.notes ?? ''}
                                  onChange={(e) => setDocNotes((prev) => ({ ...prev, [d.id]: e.target.value }))}
                                />
                              </td>
                              <td className="px-8 py-6 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  {/* NUEVO: botón Ver con URL firmada */}
                                  <button
                                    onClick={() => setViewingDoc(d)}
                                    className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-amber-500/10 text-slate-700 dark:text-slate-200 transition-all"
                                    title="Ver documento"
                                  >
                                    <Eye className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => setDocStatus(d.id, 'approved')}
                                    className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500 hover:text-white transition-all"
                                    title="Aprobar"
                                  >
                                    <CheckSquare className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => setDocStatus(d.id, 'rejected')}
                                    className="p-2 rounded-xl bg-red-500/10 text-red-600 hover:bg-red-600 hover:text-white transition-all"
                                    title="Rechazar"
                                  >
                                    <XSquare className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                          {installerDocs.length === 0 && (
                            <tr>
                              <td colSpan={6} className="px-8 py-10 text-sm font-bold text-slate-400">No hay documentos para mostrar.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Móvil: cards */}
                    <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                      {installerDocs.map((d) => (
                        <div key={d.id} className="p-5 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-black uppercase text-sm text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                                {d.doc_type}
                                <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                                  d.status === 'approved' ? 'bg-emerald-500/10 text-emerald-600'
                                  : d.status === 'rejected' ? 'bg-red-500/10 text-red-600'
                                  : 'bg-amber-500/10 text-amber-600'
                                }`}>
                                  {d.status === 'approved' ? 'Aprobado' : d.status === 'rejected' ? 'Rechazado' : 'Pendiente'}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono mt-1 break-all">{d.file_path}</div>
                              <div className="text-xs text-slate-500 mt-1">{new Date(d.created_at).toLocaleString('es-BO')}</div>
                            </div>
                          </div>
                          <input
                            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-white/10 text-sm font-bold"
                            placeholder="Notas (opcional)"
                            value={docNotes[d.id] ?? d.notes ?? ''}
                            onChange={(e) => setDocNotes((prev) => ({ ...prev, [d.id]: e.target.value }))}
                          />
                          <div className="flex gap-2 justify-end">
                            <button onClick={() => setViewingDoc(d)} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-black">
                              <Eye className="w-3.5 h-3.5" /> Ver
                            </button>
                            <button onClick={() => setDocStatus(d.id, 'approved')} className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500 hover:text-white transition-all">
                              <CheckSquare className="w-4 h-4" />
                            </button>
                            <button onClick={() => setDocStatus(d.id, 'rejected')} className="p-2.5 rounded-xl bg-red-500/10 text-red-600 hover:bg-red-600 hover:text-white transition-all">
                              <XSquare className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                      {installerDocs.length === 0 && (
                        <div className="p-5 md:p-10 text-sm font-bold text-slate-400 text-center">No hay documentos para mostrar.</div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Modal de visor de documentos con URL firmada */}
      <AnimatePresence>
        {viewingDoc && (
          <DocViewerModal
            filePath={viewingDoc.file_path}
            docType={viewingDoc.doc_type}
            onClose={() => setViewingDoc(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

// ── Sub-componentes ────────────────────────────────────────────────────────────
const TabButton = ({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) => (
  <button
    onClick={onClick}
    className={`flex items-center gap-2 px-4 md:px-6 py-2.5 md:py-3 rounded-xl text-sm font-black transition-all ${
      active
        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
        : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
    }`}
  >
    {icon} {label}
  </button>
);

const StatCard = ({
  label,
  value,
  change,
  icon,
}: {
  label: string;
  value: React.ReactNode;
  change: string;
  icon: React.ReactNode;
}) => (
  <div className="bg-white dark:bg-slate-900 p-5 md:p-8 rounded-[2rem] md:rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-sm relative group overflow-hidden">
    <div className="absolute top-0 right-0 p-6 md:p-8 opacity-5 group-hover:scale-125 transition-transform">{icon}</div>
    <div className="flex items-center gap-2 md:gap-3 mb-4 md:mb-6">
      <div className="p-2 md:p-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl">{icon}</div>
      <span className="text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest leading-tight">{label}</span>
    </div>
    <div className="text-2xl md:text-4xl font-black text-slate-900 dark:text-white mb-1 md:mb-2 tracking-tighter">{value}</div>
    <div className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest">{change}</div>
  </div>
);

const StatusLine = ({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) => (
  <div className="space-y-2">
    <div className="flex justify-between text-[10px] font-black uppercase tracking-widest text-slate-400">
      <span>{label}</span>
      <span className="text-white">{value}</span>
    </div>
    <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
      <motion.div initial={{ width: 0 }} animate={{ width: value }} className={`h-full ${color}`} />
    </div>
  </div>
);

export default AdminDashboard;
