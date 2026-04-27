import { useNavigate } from 'react-router-dom';
import React, { useEffect, useMemo, useState } from 'react';
import { Filter, Search, Package, Users, Zap, LayoutGrid, Battery, Sun } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Installer, UserRole } from '../types';
import { InstallerCard } from '../components/Marketplace/InstallerCard';
import { ProductCard } from '../components/Marketplace/ProductCard';
import { InstallerDetailModal } from '../components/Marketplace/InstallerDetailModal';
import { useSolarStore } from '../store/useSolarStore';

/**
 * MarketplacePage
 * --------------
 * Esta página consume datos “públicos” desde Supabase a través de Zustand.
 *
 * Flujo de datos:
 *   Supabase (installers/products) -> lib/api/public.ts -> useSolarStore (load...FromDb)
 *   -> MarketplacePage lee installers/products desde store y renderiza.
 *
 * Reglas clave (para evitar volver a mostrar demos):
 * - NO hay mocks aquí.
 * - Si Supabase está vacío, mostramos Empty State.
 * - installers/products NO deberían persistirse en localStorage (ya lo corregiste en useSolarStore).
 */

const MarketplacePage: React.FC = () => {
  
  const navigate = useNavigate();
// ----------------------------
  // UI State (solo de esta vista)
  // ----------------------------
  const [activeTab, setActiveTab] = useState<'installers' | 'products'>('installers');
  const [productCategory, setProductCategory] = useState<string>('all');
  const [selectedInstaller, setSelectedInstaller] = useState<Installer | null>(null);
  const [query, setQuery] = useState('');

  // Normaliza strings para comparar categorías con/ sin tildes.
  // Ej: "Baterías" vs "baterias".
  const norm = (v: string) =>
    (v || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .trim();

  // ----------------------------
  // Global State (Zustand)
  // ----------------------------
  const installers = useSolarStore((s) => s.installers);
  const products = useSolarStore((s) => s.products);
  const isLoggedIn = useSolarStore((s) => s.isLoggedIn);
  const user = useSolarStore((s) => s.user);

  // Loaders (si existen en el store)
  const loadInstallersFromDb = useSolarStore((s) => (s as any).loadInstallersFromDb);
  const loadProductsFromDb = useSolarStore((s) => (s as any).loadProductsFromDb);

  /**
   * Carga inicial de datos desde Supabase.
   * - Puedes mover esto a App.tsx si quieres “pre-cargar” todo al inicio.
   * - Lo dejamos aquí para que esta página sea autosuficiente.
   */
  useEffect(() => {
    if (typeof loadInstallersFromDb === 'function') loadInstallersFromDb().catch(() => {});
    if (typeof loadProductsFromDb === 'function') loadProductsFromDb().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  
  /**
   * CTA PRO: Postulación de instalador
   * - Invitado -> obliga a crear cuenta (login con mode=signup)
   * - Cliente logueado -> va directo a /apply-installer
   * - Instalador/Admin -> los mandamos a su panel
   */
  const goApplyInstaller = () => {
    if (!isLoggedIn) {
      navigate('/login?next=/apply-installer&mode=signup');
      return;
    }

    if (user?.role === UserRole.ADMIN) navigate('/admin');
    else if (user?.role === UserRole.INSTALLER) navigate('/dashboard');
    else navigate('/apply-installer');
  };

// ----------------------------
  // Derived data (filters)
  // ----------------------------

  /**
   * Filtra instaladores por query (nombre/ciudad/desc)
   * Nota: usamos tolerancia por si el tipo Installer cambia (company_name vs name, city vs location).
   */
  const filteredInstallers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return installers;

    return installers.filter((inst: any) => {
      const name = (inst?.name ?? inst?.company_name ?? '').toLowerCase();
      const city = (inst?.location ?? inst?.city ?? '').toLowerCase();
      const desc = (inst?.description ?? '').toLowerCase();
      return name.includes(q) || city.includes(q) || desc.includes(q);
    });
  }, [installers, query]);

  /**
   * Filtra productos por categoría y query.
   * Los productos vienen del store (Supabase), no mocks.
   */
  const filteredProducts = useMemo(() => {
    const base =
      productCategory === 'all'
        ? products
        : products.filter((p: any) => norm(p.category ?? '') === norm(productCategory));

    const q = query.trim().toLowerCase();
    if (!q) return base;

    return base.filter((p: any) => {
      const name = (p?.name ?? '').toLowerCase();
      const brand = (p?.brand ?? '').toLowerCase();
      const cat = (p?.category ?? '').toLowerCase();
      return name.includes(q) || brand.includes(q) || cat.includes(q);
    });
  }, [products, productCategory, query]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 px-6 py-20">
      <div className="max-w-7xl mx-auto">
        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-10 mb-16">
          <div>
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              className="inline-flex items-center gap-2 px-3 py-1 bg-amber-500/10 text-amber-600 rounded-full text-[10px] font-black uppercase tracking-widest mb-4"
            >
              <Zap className="w-3 h-3 fill-current" />
              Suministros y Servicios Verificados
            </motion.div>

            <h1 className="text-4xl md:text-6xl font-black text-slate-900 dark:text-white tracking-tighter mb-4">
              Marketplace Solar
            </h1>

            <p className="text-slate-500 font-medium text-lg max-w-2xl">
              Equipamiento de grado industrial y expertos certificados. Todo lo que necesitas para tu independencia energética en Bolivia.
            </p>
          </div>

          {/* Tab Switcher */}
          <div className="flex bg-slate-200/50 dark:bg-slate-900/50 p-1.5 rounded-[2rem] border border-slate-200 dark:border-slate-800">
            <button
              onClick={() => setActiveTab('installers')}
              className={`flex items-center gap-2 px-8 py-3.5 rounded-[1.5rem] text-sm font-black transition-all ${
                activeTab === 'installers'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xl'
                  : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              <Users className="w-4 h-4" /> Empresas
            </button>

            <button
              onClick={() => setActiveTab('products')}
              className={`flex items-center gap-2 px-8 py-3.5 rounded-[1.5rem] text-sm font-black transition-all ${
                activeTab === 'products'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xl'
                  : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              <Package className="w-4 h-4" /> Productos
            </button>
          </div>
          <div className="flex items-center gap-3">
            {activeTab === 'installers' && (
              <button
                type="button"
                onClick={goApplyInstaller}
                className="px-6 py-3 rounded-[2rem] bg-amber-500 text-slate-900 font-black text-sm shadow-lg hover:bg-amber-400 transition"
              >
                ¿Eres instalador? Postula
              </button>
            )}
          </div>
        </div>

        {/* Search and Filters Bar */}
        <div className="flex flex-col md:flex-row gap-4 mb-12">
          <div className="flex-1 relative group">
            <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5 group-focus-within:text-amber-500 transition-colors" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              type="text"
              placeholder={`Buscar ${activeTab === 'installers' ? 'empresas o ciudades' : 'productos o marcas'}...`}
              className="w-full bg-white dark:bg-slate-900 p-6 pl-16 rounded-[2rem] border border-slate-200 dark:border-slate-800 outline-none focus:ring-4 ring-amber-500/10 font-bold transition-all"
            />
          </div>

          {/* En fase 2: aquí conectamos filtros reales por ciudad, rating, precio, etc. */}
          <button
            type="button"
            className="flex items-center justify-center gap-2 px-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[2rem] font-black text-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Filter className="w-4 h-4" /> Filtros Avanzados
          </button>
        </div>

        {/* Category Filter for Products */}
        {activeTab === 'products' && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-wrap gap-3 mb-12">
            <CategoryTab label="Todos" active={productCategory === 'all'} onClick={() => setProductCategory('all')} icon={<LayoutGrid className="w-4 h-4" />} />
            <CategoryTab label="Paneles" active={productCategory === 'panels'} onClick={() => setProductCategory('panels')} icon={<Sun className="w-4 h-4" />} />
            <CategoryTab label="Inversores" active={productCategory === 'inverters'} onClick={() => setProductCategory('inverters')} icon={<Zap className="w-4 h-4" />} />
            <CategoryTab label="Baterías" active={productCategory === 'storage'} onClick={() => setProductCategory('storage')} icon={<Battery className="w-4 h-4" />} />
            <CategoryTab label="Kits" active={productCategory === 'kits'} onClick={() => setProductCategory('kits')} icon={<Package className="w-4 h-4" />} />
          </motion.div>
        )}

        {/* Content Grid */}
        <AnimatePresence mode="wait">
          {activeTab === 'installers' ? (
            <motion.div
              key="installers-grid"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="grid md:grid-cols-2 lg:grid-cols-3 gap-10"
            >
              {/* Empty State para instaladores */}
              {filteredInstallers.length === 0 ? (
                <div className="md:col-span-2 lg:col-span-3">
                  <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/40 p-6 md:p-10">
                    <div className="text-slate-900 dark:text-white text-xl font-black tracking-tight mb-2">
                      Aún no hay instaladores disponibles
                    </div>
                    <div className="text-slate-500 font-medium max-w-2xl">
                      No encontramos empresas aprobadas en este momento. Puedes intentar más tarde o invitar a una empresa a postular.
                    </div>
                    <div className="mt-6">
                      <button onClick={goApplyInstaller} className="px-6 py-3 rounded-2xl bg-amber-500 text-slate-900 font-black hover:bg-amber-400 transition">
                        Postula aquí
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                filteredInstallers.map((inst: any) => (
                  <InstallerCard key={inst.id ?? inst.installer_id} installer={inst} onClick={() => setSelectedInstaller(inst)} />
                ))
              )}
            </motion.div>
          ) : (
            <motion.div
              key="products-grid"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="grid md:grid-cols-2 lg:grid-cols-4 gap-8"
            >
              {/* Empty State para productos */}
              {filteredProducts.length === 0 ? (
                <div className="md:col-span-2 lg:col-span-4">
                  <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/40 p-6 md:p-10">
                    <div className="text-slate-900 dark:text-white text-xl font-black tracking-tight mb-2">
                      Aún no hay productos publicados
                    </div>
                    <div className="text-slate-500 font-medium max-w-2xl">
                      Cuando los instaladores aprobados publiquen productos en Supabase, aparecerán aquí automáticamente.
                    </div>
                  </div>
                </div>
              ) : (
                filteredProducts.map((prod: any) => <ProductCard key={prod.id} product={prod} />)
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Installer Detail Modal */}
      <AnimatePresence>
        {selectedInstaller && (
          <InstallerDetailModal installer={selectedInstaller} onClose={() => setSelectedInstaller(null)} />
        )}
      </AnimatePresence>
    </div>
  );
};

const CategoryTab = ({
  label,
  active,
  onClick,
  icon
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
}) => (
  <button
    onClick={onClick}
    className={`flex items-center gap-2.5 px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest transition-all ${
      active
        ? 'bg-amber-500 text-slate-900 shadow-lg shadow-amber-500/20 scale-[1.02]'
        : 'bg-white dark:bg-slate-900 text-slate-500 border border-slate-200 dark:border-slate-800 hover:border-amber-500/50'
    }`}
  >
    {icon} {label}
  </button>
);

export default MarketplacePage;
