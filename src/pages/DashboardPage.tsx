
import React, { useEffect, useMemo, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  LayoutDashboard, Users, FileText, TrendingUp, Bell, Plus, Package, 
  MoreVertical, Search, Zap, CheckCircle2, Trash2, Edit2, Phone, 
  FileCheck, Calendar, ChevronRight, X, Image as ImageIcon,
  Save, AlertCircle, Send, Upload, Camera
} from 'lucide-react';
import { useSolarStore } from '../store/useSolarStore';
import { Lead, Product } from '../types';
import { supabase } from "../lib/supabaseClient";

const DashboardPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'overview' | 'products' | 'leads'>('overview');
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [respondingLead, setRespondingLead] = useState<Lead | null>(null);

  const {
    user,
    leads,
    products,
    installerProfile,
    updateLeadStatus,
    loadMyProductsFromDb,
    // ✅ FIX: en el store el método se llama `loadMyInstallerProfile` (no *FromDb)
    loadMyInstallerProfile
  } = useSolarStore();

  /**
   * ✅ Al entrar al panel del instalador:
   * - Trae perfil del instalador (desde public.installers)
   * - Trae productos del instalador (desde public.products)
   */
  useEffect(() => {
    if (!user) return;
    // ✅ Evita pantalla en blanco si alguna función no existe (hotfix defensivo)
    if (typeof loadMyInstallerProfile === 'function') {
      loadMyInstallerProfile().catch(() => undefined);
    }
    if (typeof loadMyProductsFromDb === 'function') {
      loadMyProductsFromDb().catch(() => undefined);
    }
  }, [user, loadMyInstallerProfile, loadMyProductsFromDb]);
  const pendingLeads = leads.filter(l => l.status === 'pending');

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-6 md:p-12 relative">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-12">
          <div>
            <h1 className="text-4xl font-black text-slate-900 dark:text-white tracking-tighter">Panel de Gestión</h1>
            <p className="text-slate-500 font-medium">
              {installerProfile.name}
              {installerProfile.status === 'approved' ? (
                <span className="text-amber-500"> · Socio Verificado</span>
              ) : (
                <span className="text-slate-400"> · En revisión</span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-4">
            <button className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-400 relative hover:scale-105 transition-transform">
              <Bell className="w-5 h-5" />
              {pendingLeads.length > 0 && (
                <div className="absolute top-3 right-3 w-5 h-5 bg-amber-500 text-slate-900 rounded-full border-2 border-white dark:border-slate-900 flex items-center justify-center text-[10px] font-black">
                  {pendingLeads.length}
                </div>
              )}
            </button>
            <button 
              onClick={() => setIsProfileModalOpen(true)}
              className="flex items-center gap-3 bg-white dark:bg-slate-900 p-2 pr-4 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-amber-500 transition-colors"
            >
              <div className="w-10 h-10 bg-amber-500 rounded-xl flex items-center justify-center font-black text-slate-900 uppercase">
                {installerProfile.name?.[0]}
              </div>
              <div className="hidden md:block text-left">
                <div className="text-xs font-black text-slate-900 dark:text-white">{installerProfile.name?.split(' ')[0]}</div>
                <div className="text-[10px] text-slate-500 uppercase font-bold tracking-widest">Ajustes Perfil</div>
              </div>
            </button>
          </div>
        </header>

        {/* Navigation Tabs */}
        <div className="flex gap-2 mb-8 bg-slate-200/50 dark:bg-slate-900/50 p-1 rounded-2xl w-fit">
          <TabButton active={activeTab === 'overview'} onClick={() => setActiveTab('overview')} label="Resumen" icon={<LayoutDashboard className="w-4 h-4" />} />
          <TabButton active={activeTab === 'products'} onClick={() => setActiveTab('products')} label="Inventario" icon={<Package className="w-4 h-4" />} />
          <TabButton active={activeTab === 'leads'} onClick={() => setActiveTab('leads')} label="Leads" icon={<Users className="w-4 h-4" />} />
        </div>

        <AnimatePresence mode="wait">
          {activeTab === 'overview' && (
            <motion.div key="overview" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <MetricCard label="Leads Activos" value={leads.length} sub={`+${pendingLeads.length} nuevos`} icon={<Users className="text-blue-500" />} />
                <MetricCard label="Productos" value={products.length} sub="En Marketplace" icon={<Package className="text-amber-500" />} />
                <MetricCard label="Conversión" value="22.4%" sub="Top 5% región" icon={<TrendingUp className="text-emerald-500" />} />
                <MetricCard label="CO2 Evitado" value="14.2 T" sub="Impacto total" icon={<Zap className="text-purple-500" />} />
              </div>
              <div className="grid md:grid-cols-2 gap-8">
                <RecentLeadsList leads={leads.slice(0, 3)} onRespond={setRespondingLead} />
                <ProfileStatusCard onComplete={() => setIsProfileModalOpen(true)} />
              </div>
            </motion.div>
          )}

          {activeTab === 'products' && (
            <motion.div key="products" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <ProductManager
                onAdd={() => { setEditingProduct(null); setIsProductModalOpen(true); }}
                onEdit={(p) => { setEditingProduct(p); setIsProductModalOpen(true); }}
              />
            </motion.div>
          )}

          {activeTab === 'leads' && (
            <motion.div key="leads-full" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <LeadsManager leads={leads} onRespond={setRespondingLead} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* MODALS */}
      <AnimatePresence>
        {isProductModalOpen && (
          <ProductModal
                  product={editingProduct}
                  onClose={() => { setIsProductModalOpen(false); setEditingProduct(null); }}
                />
        )}
        {isProfileModalOpen && (
          <ProfileModal onClose={() => setIsProfileModalOpen(false)} />
        )}
        {respondingLead && (
          <RespondLeadModal 
            lead={respondingLead} 
            onClose={() => setRespondingLead(null)} 
            onConfirm={(id) => {
              updateLeadStatus(id, 'contacted');
              setRespondingLead(null);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

// --- Subcomponents & Modals ---

const TabButton = ({ active, onClick, label, icon }: any) => (
  <button 
    onClick={onClick}
    className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${active ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
  >
    {icon} {label}
  </button>
);

const MetricCard = ({ label, value, sub, icon }: any) => (
  <div className="bg-white dark:bg-slate-900 p-8 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-sm">
    <div className="flex items-center gap-3 mb-6">
      <div className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl">{icon}</div>
      <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">{label}</span>
    </div>
    <div className="text-4xl font-black text-slate-900 dark:text-white mb-1 tracking-tighter">{value}</div>
    <div className="text-xs font-bold text-slate-500">{sub}</div>
  </div>
);

const ProductManager = ({
  onAdd,
  onEdit,
}: {
  onAdd: () => void;
  onEdit: (p: Product) => void;
}) => {
  const { myProducts, deleteMyProductDb } = useSolarStore();

  return (
    <div className="bg-white dark:bg-slate-900 rounded-[3rem] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
      <div className="p-8 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black tracking-tight">Inventario Marketplace</h2>
          <p className="text-slate-500 text-sm font-medium">Equipos visibles para tus clientes</p>
        </div>
        <button
          onClick={onAdd}
          className="bg-amber-500 text-slate-900 px-6 py-3 rounded-2xl font-black text-sm flex items-center gap-2 hover:scale-105 transition-transform shadow-lg shadow-amber-500/20"
        >
          <Plus className="w-4 h-4" /> Nuevo Producto
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/50 text-[10px] font-black uppercase tracking-widest text-slate-400">
              <th className="px-8 py-4">Producto</th>
              <th className="px-8 py-4">Categoría</th>
              <th className="px-8 py-4">Precio (Bs)</th>
              <th className="px-8 py-4">Estado</th>
              <th className="px-8 py-4"></th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {(myProducts ?? []).map((p) => (
              <tr
                key={p.id}
                className="group hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors"
              >
                <td className="px-8 py-6 flex items-center gap-3">
                  <div className="w-10 h-10 bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center justify-center text-slate-400 overflow-hidden">
                    {p.image ? (
                      <img src={p.image} alt={p.name} className="w-full h-full object-cover" />
                    ) : (
                      <Package className="w-5 h-5" />
                    )}
                  </div>
                  <span className="font-bold text-slate-900 dark:text-white">{p.name}</span>
                </td>

                <td className="px-8 py-6 text-sm text-slate-500 font-medium uppercase">{p.category}</td>
                <td className="px-8 py-6 font-black">{p.price.toLocaleString()} Bs</td>
                <td className="px-8 py-6">
                  <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-700">
                    Activo
                  </span>
                </td>

                <td className="px-8 py-6 text-right flex items-center justify-end gap-1">
                  <button
                    onClick={() => onEdit(p)}
                    className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                    title="Editar"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>

                  {/* ✅ El instalador solo puede eliminar SUS productos (RLS) */}
                  <button
                    onClick={async () => {
                      const ok = window.confirm(`¿Eliminar "${p.name}"?`);
                      if (!ok) return;
                      await deleteMyProductDb(p.id);
                    }}
                    className="p-2 text-slate-400 hover:text-red-500 transition-colors"
                    title="Eliminar"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}

            {(myProducts ?? []).length === 0 && (
              <tr>
                <td className="px-8 py-10 text-slate-500 font-bold" colSpan={5}>
                  Aún no tienes productos. Crea tu primer producto.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const LeadsManager = ({ leads, onRespond }: { leads: Lead[], onRespond: (l: Lead) => void }) => (
  <div className="bg-white dark:bg-slate-900 rounded-[3rem] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
    <div className="p-8 border-b border-slate-100 dark:border-slate-800">
      <h2 className="text-2xl font-black tracking-tight">Todos los Leads</h2>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {leads.map((l) => (
            <tr key={l.id} className="group hover:bg-slate-50/50">
              <td className="px-8 py-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-amber-500/10 text-amber-600 rounded-xl flex items-center justify-center font-black">{l.customerName[0]}</div>
                  <div>
                    <div className="font-bold">{l.customerName}</div>
                    <div className="text-[10px] text-slate-400 uppercase">{l.customerPhone}</div>
                  </div>
                </div>
              </td>
              <td className="px-8 py-6 text-sm text-slate-500 font-medium">{l.analysisSummary}</td>
              <td className="px-8 py-6">
                <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${l.status === 'pending' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
                  {l.status === 'pending' ? 'Pendiente' : 'Contactado'}
                </span>
              </td>
              <td className="px-8 py-6 text-right">
                {l.status === 'pending' && (
                  <button onClick={() => onRespond(l)} className="bg-slate-900 dark:bg-white text-white dark:text-slate-950 px-5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-transform">Responder</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

const RecentLeadsList = ({ leads, onRespond }: { leads: Lead[], onRespond: (l: Lead) => void }) => (
  <div className="bg-white dark:bg-slate-900 p-8 rounded-[3rem] border border-slate-200 dark:border-slate-800 shadow-sm">
    <h3 className="text-xl font-black mb-8 tracking-tight">Leads Pendientes</h3>
    <div className="space-y-4">
      {leads.filter(l => l.status === 'pending').map(l => (
        <div key={l.id} className="flex items-center justify-between p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-transparent hover:border-amber-500/30 transition-all cursor-pointer group">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-white dark:bg-slate-800 rounded-xl flex items-center justify-center font-bold text-slate-400 border border-slate-100 group-hover:scale-110 transition-transform">{l.customerName[0]}</div>
            <div>
              <div className="text-sm font-black text-slate-900 dark:text-white">{l.customerName}</div>
              <div className="text-[10px] text-slate-500 font-bold uppercase">{l.analysisSummary}</div>
            </div>
          </div>
          <button onClick={() => onRespond(l)} className="bg-amber-500 text-slate-900 px-4 py-1.5 rounded-xl text-[10px] font-black hover:scale-105 transition-transform">Atender</button>
        </div>
      ))}
    </div>
  </div>
);

const ProfileStatusCard = ({ onComplete }: { onComplete: () => void }) => (
  <div className="bg-slate-900 text-white p-10 rounded-[3rem] relative overflow-hidden flex flex-col justify-between">
    <div className="relative z-10">
      <CheckCircle2 className="w-10 h-10 text-amber-500 mb-6" />
      <h3 className="text-3xl font-black mb-4 tracking-tight leading-tight">Completa tu visibilidad</h3>
      <p className="text-slate-400 font-medium text-sm mb-8">Actualiza tu descripción y servicios para aparecer en los resultados premium.</p>
      <button onClick={onComplete} className="bg-white text-slate-900 px-8 py-4 rounded-2xl font-black text-sm hover:scale-105 transition-transform">Configurar Perfil</button>
    </div>
    <div className="absolute -right-10 -bottom-10 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl" />
  </div>
);

// --- Modals implementation ---

const ProductModal = ({
  onClose,
  product,
  installerId,
}: {
  onClose: () => void;
  product?: Product | null;
  installerId: string;
}) => {
  /**
   * UX PRO (más simple para instaladores)
   * -----------------------------------
   * - Etiquetas: selector por "chips" con opciones estándar (consistentes para todos).
   * - Categoría: dropdown con opciones comunes (evita errores de tipeo).
   * - Descripción: textarea (para que el cliente tenga contexto real).
   * - Specs: se mantiene como JSON opcional (modo "avanzado").
   */

  // Opciones recomendadas (puedes ajustar en 1 lugar)
  const CATEGORY_OPTIONS = [
    "Paneles",
    "Inversores",
    "Baterías",
    "Estructuras",
    "Protecciones",
    "Cableado",
    "Controladores",
    "Kits",
    "Servicios",
    "Accesorios",
    "Otros",
  ] as const;

  const LABEL_OPTIONS = [
    "Alta eficiencia",
    "Monocristalino",
    "Policristalino",
    "Híbrido",
    "On-grid",
    "Off-grid",
    "Litio",
    "Gel/AGM",
    "Incluye garantía",
    "Instalación incluida",
    "Con envío",
    "Promo",
  ] as const;

  const [name, setName] = useState(product?.name ?? "");
  const [brand, setBrand] = useState(product?.brand ?? "");
  const [category, setCategory] = useState(product?.category ?? CATEGORY_OPTIONS[0]);
  const [price, setPrice] = useState<string>(String(product?.price_bs ?? ""));
  const [imageUrl, setImageUrl] = useState(product?.image_url ?? "");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const imagePreviewUrl = useMemo(() => {
    if (imageFile) return URL.createObjectURL(imageFile);
    const u = (imageUrl || '').trim();
    return u ? u : '';
  }, [imageFile, imageUrl]);

  useEffect(() => {
    if (!imageFile) return;
    const url = URL.createObjectURL(imageFile);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);
  const [description, setDescription] = useState((product as any)?.description ?? "");

  const [labelsSelected, setLabelsSelected] = useState<string[]>(
    Array.isArray(product?.labels) ? ((product!.labels as any) ?? []) : []
  );
  const [customLabel, setCustomLabel] = useState("");
  const [saving, setSaving] = useState(false);
  // ✅ Feedback visual tipo Strava al guardar
  const [showSaved, setShowSaved] = useState(false);
  const [err, setErr] = useState<string>("");

  useEffect(() => {
    // cuando abres modal para editar otro producto
    setName(product?.name ?? "");
    setBrand(product?.brand ?? "");
    setCategory(product?.category ?? CATEGORY_OPTIONS[0]);
    setPrice(String(product?.price_bs ?? ""));
    setImageUrl(product?.image_url ?? "");
    setDescription((product as any)?.description ?? "");
    setLabelsSelected(Array.isArray(product?.labels) ? ((product!.labels as any) ?? []) : []);
    setCustomLabel("");
    setErr("");
    setShowSaved(false);
  }, [product]);

  const toggleLabel = (label: string) => {
    setLabelsSelected((prev) => (prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]));
  };

  const addCustomLabel = () => {
    const v = customLabel.trim();
    if (!v) return;
    // evita duplicados (case-insensitive)
    const exists = labelsSelected.some((x) => x.toLowerCase() === v.toLowerCase());
    if (!exists) setLabelsSelected((prev) => [...prev, v]);
    setCustomLabel("");
  };

  const handleSave = async () => {
    try {
      setErr("");
      setSaving(true);

    const uploadProductImageIfNeeded = async (): Promise<string | null> => {
      // 1) Si no eligió archivo, dejamos lo que ya haya (o null)
      if (!imageFile) {
        const u = (imageUrl || "").trim();
        return u ? u : null;
      }

      // 2) Validaciones simples (front)
      const maxMb = 6;
      if (imageFile.size > maxMb * 1024 * 1024) {
        throw new Error(`La imagen supera ${maxMb}MB. Reduce el tamaño e intenta de nuevo.`);
      }

      const { data: sessionData, error: sessErr } = await supabase.auth.getSession();
      if (sessErr) throw sessErr;
      const uid = sessionData.session?.user?.id;
      if (!uid) throw new Error("Sin sesión. Vuelve a iniciar sesión.");

      const safe = imageFile.name.replace(/[^\w.\-]+/g, "_");
      const path = `${uid}/products/${Date.now()}_${safe}`;

      const { error: upErr } = await supabase.storage.from("product-images").upload(path, imageFile, {
        upsert: false,
        contentType: imageFile.type || "application/octet-stream",
      });

      if (upErr) {
        // Esto suele pasar por: bucket inexistente, RLS/policies, tamaño, nombre, etc.
        throw upErr;
      }

      const { data } = supabase.storage.from("product-images").getPublicUrl(path);
      const publicUrl = data?.publicUrl || "";
      if (!publicUrl) throw new Error("No se pudo obtener la URL pública de la imagen.");

      return publicUrl;
    };

    // Subimos imagen (si aplica) antes de guardar el producto
    const finalImageUrl = await uploadProductImageIfNeeded();

      if (!name.trim()) throw new Error("El nombre del producto es obligatorio.");
      if (!brand.trim()) throw new Error("La marca es obligatoria.");
      if (!category.trim()) throw new Error("La categoría es obligatoria.");

      const priceNum = Number(price);
      if (!Number.isFinite(priceNum) || priceNum <= 0) throw new Error("El precio debe ser un número mayor a 0.");

      const payload: any = {
        installer_id: installerId,
        name: name.trim(),
        brand: brand.trim(),
        category: category.trim(),
        price_bs: priceNum,
        currency: "BOB",
        image_url: finalImageUrl,
        description: description?.trim() ? description.trim() : null, // (si tu DB no tiene columna, el store hace fallback)
        labels: labelsSelected,
        // `specs` (JSON avanzado) fue eliminado para mantener el formulario simple.
        is_active: true,
      };

      if (product?.id) {
        await useSolarStore.getState().updateMyProductDb(product.id, payload);
      } else {
        await useSolarStore.getState().createMyProduct(payload);
      }

      // ✅ Refrescar lista en el dashboard + animación de éxito
      try { onSaved?.(); } catch {}
      setShowSaved(true);
      // Deja ver la animación un momento (estilo Strava) y luego cierra
      setTimeout(() => onClose(), 950);
    } catch (e: any) {
      setErr(e?.message ?? "No se pudo guardar el producto.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[5000] bg-black/40 flex items-center justify-center px-4">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-white/10">
          <div>
            <div className="text-xl font-black">{product ? "Editar producto" : "Nuevo producto"}</div>
            <div className="text-xs text-slate-500 font-bold">Completa lo básico. (Specs es opcional)</div>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-900 dark:hover:text-white font-black">
            ✕
          </button>
        </div>

        <div className="relative p-6 space-y-6">
          {err && <div className="p-3 rounded-xl bg-red-500/10 text-red-600 font-bold">{err}</div>}

          {/* ✅ Éxito (Strava-like) */}
          <AnimatePresence>
            {showSaved && (
              <motion.div
                key="saved"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 z-20 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm flex items-center justify-center"
              >
                <motion.div
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 260, damping: 18 }}
                  className="text-center"
                >
                  <motion.div
                    initial={{ rotate: -10 }}
                    animate={{ rotate: 0 }}
                    className="w-20 h-20 rounded-3xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto mb-4"
                  >
                    <span className="text-4xl font-black">✓</span>
                  </motion.div>
                  <div className="text-xl font-black">¡Producto guardado!</div>
                  <div className="text-sm font-bold text-slate-500">Ya está disponible para tus clientes.</div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Básico */}
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <div className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2 ml-1">Nombre</div>
              <input
                className="w-full p-4 rounded-xl border border-slate-200 dark:border-white/10 font-bold bg-white dark:bg-slate-950/40"
                placeholder="Ej: Panel solar 550W"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div>
              <div className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2 ml-1">Marca</div>
              <input
                className="w-full p-4 rounded-xl border border-slate-200 dark:border-white/10 font-bold bg-white dark:bg-slate-950/40"
                placeholder="Ej: JA Solar / Victron / Growatt"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
              />
            </div>

            <div>
              <div className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2 ml-1">Categoría</div>
              <select
                className="w-full p-4 rounded-xl border border-slate-200 dark:border-white/10 font-bold bg-white dark:bg-slate-950/40"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2 ml-1">Precio (Bs)</div>
              <input
                type="number"
                className="w-full p-4 rounded-xl border border-slate-200 dark:border-white/10 font-bold bg-white dark:bg-slate-950/40"
                placeholder="Ej: 3200"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </div>
{/* Imagen (subida al bucket product-images) */}
            <div className="md:col-span-2">
              <div className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2 ml-1">Imagen del producto</div>

              <div className="flex flex-col md:flex-row gap-4">
                <div className="flex-1">
                  <label
                    className="w-full h-12 px-4 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-950/40 font-bold flex items-center gap-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900/40"
                    title="Sube una imagen (JPG/PNG/WebP)"
                  >
                    <Upload className="w-4 h-4" />
                    <span>{imageFile ? imageFile.name : "Seleccionar imagen"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.currentTarget.files?.[0] || null;
                        setImageFile(f);
                      }}
                    />
                  </label>

                  <div className="mt-2 text-[11px] text-slate-500 font-bold">
                    Se sube a Storage (bucket <span className="font-black">product-images</span>) al crear/editar.
                  </div>

                  {(imageFile || (imageUrl || "").trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        setImageFile(null);
                        setImageUrl("");
                      }}
                      className="mt-3 inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 font-black hover:bg-slate-50 dark:hover:bg-slate-900/40"
                    >
                      Quitar imagen
                    </button>
                  )}
                </div>

                <div className="w-full md:w-56">
                  <div className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1 mb-2">Vista previa</div>
                  {imagePreviewUrl ? (
                    <img
                      src={imagePreviewUrl}
                      alt="preview"
                      className="w-full h-40 object-cover rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-100"
                    />
                  ) : (
                    <div className="w-full h-40 rounded-2xl border border-dashed border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-slate-950/30 flex items-center justify-center text-slate-400 font-black">
                      Sin imagen
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="md:col-span-2">
              <div className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2 ml-1">Descripción (para el cliente)</div>
              <textarea
                className="w-full p-4 rounded-xl border border-slate-200 dark:border-white/10 font-bold bg-white dark:bg-slate-950/40 min-h-[110px]"
                placeholder="Ej: Incluye garantía 12 meses. Recomendado para sistemas on-grid. Entrega en Tarija/Santa Cruz..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>

          {/* Etiquetas */}
          <div>
            <div className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2 ml-1">Etiquetas (selecciona)</div>

            <div className="flex flex-wrap gap-2">
              {LABEL_OPTIONS.map((l) => {
                const active = labelsSelected.includes(l);
                return (
                  <button
                    key={l}
                    type="button"
                    onClick={() => toggleLabel(l)}
                    className={`px-3 py-2 rounded-full text-xs font-black border ${
                      active
                        ? "bg-amber-500 text-slate-950 border-amber-500"
                        : "bg-white dark:bg-slate-950/40 text-slate-600 dark:text-slate-200 border-slate-200 dark:border-white/10"
                    }`}
                  >
                    {l}
                  </button>
                );
              })}
            </div>

            {/* etiqueta personalizada */}
            <div className="mt-4 flex gap-2">
              <input
                className="flex-1 p-3 rounded-xl border border-slate-200 dark:border-white/10 font-bold bg-white dark:bg-slate-950/40"
                placeholder="Etiqueta personalizada (opcional)"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomLabel();
                  }
                }}
              />
              <button type="button" onClick={addCustomLabel} className="px-4 rounded-xl bg-slate-900 text-white font-black">
                Agregar
              </button>
            </div>

            {labelsSelected.length > 0 && (
              <div className="mt-3 text-xs text-slate-500 font-bold">
                Seleccionadas: <span className="text-slate-700 dark:text-slate-200">{labelsSelected.join(", ")}</span>
              </div>
            )}
          </div>

          {/* Avanzado (Specs) */}

          <button
            disabled={saving}
            onClick={handleSave}
            className="w-full bg-amber-500 text-slate-950 py-4 rounded-xl font-black disabled:opacity-50"
          >
            {saving ? "Guardando..." : product ? "Guardar cambios" : "Crear producto"}
          </button>
        </div>
      </div>
    </div>
  );
};


const ProfileModal = ({ onClose }: { onClose: () => void }) => {
  const { installerProfile, updateMyInstallerProfileDb } = useSolarStore();
  const [form, setForm] = useState(() => ({
    company_name: installerProfile?.name ?? "",
    city: (installerProfile as any)?.city ?? installerProfile?.location ?? "",
    description: installerProfile?.description ?? "",
    phone: (installerProfile as any)?.phone ?? "",
    logo_url: installerProfile?.image ?? "",
  }));
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string>("");

  const uploadLogoIfNeeded = async (): Promise<string | null> => {
    // Si no eligió archivo, usamos el URL existente (si hay)
    if (!logoFile) return form.logo_url?.trim() ? form.logo_url.trim() : null;

    // 1) Sesión REAL
    const { data: sess, error: sessErr } = await supabase.auth.getSession();
    if (sessErr) throw sessErr;
    const uid = sess.session?.user?.id;
    if (!uid) throw new Error('Sesión inválida. Vuelve a iniciar sesión.');

    // 2) Validaciones mínimas (anti-abuso)
    if (!logoFile.type?.startsWith('image/')) {
      throw new Error('El logo debe ser una imagen (PNG/JPG/WebP).');
    }
    const maxMb = 3;
    if (logoFile.size > maxMb * 1024 * 1024) {
      throw new Error(`El logo supera ${maxMb}MB. Reduce el tamaño e intenta de nuevo.`);
    }

    // 3) Path seguro (solo caracteres permitidos)
    const safeName = (logoFile.name || 'logo')
      .replace(/[^\w.\-]+/g, '_')
      .slice(0, 120); // evita nombres gigantes
    const path = `${uid}/logo_${Date.now()}_${safeName}`;

    // 4) Upload (requiere bucket + policy en storage.objects)
    const { error: upErr } = await supabase.storage.from('installer-logos').upload(path, logoFile, {
      upsert: true,
      contentType: logoFile.type || 'application/octet-stream',
    });

    if (upErr) {
      // IMPORTANTÍSIMO: Supabase Storage puede devolver 400 cuando falta policy en storage.objects.
      // Mostramos el mensaje real para que sepas si es bucket/policy.
      console.error('logo upload error', upErr);
      throw new Error(upErr.message || 'No se pudo subir el logo. Revisa bucket/policies.');
    }

    // 5) URL pública (si el bucket es público). Si es privado, esto puede no servir.
    const { data } = supabase.storage.from('installer-logos').getPublicUrl(path);
    return data?.publicUrl ?? null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setErr('');
      setSaving(true);

      // Subida de logo NO debe bloquear la actualización del perfil.
      // Si falla por policies (RLS en storage.objects), actualizamos igual el resto.
      let logoUrl: string | null = form.logo_url?.trim() ? form.logo_url.trim() : null;
      try {
        logoUrl = await uploadLogoIfNeeded();
      } catch (uploadErr: any) {
        console.warn('Logo upload failed (continuing without updating logo):', uploadErr);
        setErr(
          uploadErr?.message ||
            'No se pudo subir el logo (probable policy de Storage). Se guardó el perfil sin cambiar el logo.'
        );
      }

      await updateMyInstallerProfileDb({
        company_name: form.company_name,
        city: form.city,
        description: form.description || null,
        phone: form.phone || null,
        logo_url: logoUrl,
      });

      onClose();
    } catch (e: any) {
      setErr(e?.message ?? 'No se pudo guardar el perfil.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center p-6">
      <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={onClose} />
      <motion.form
        onSubmit={handleSubmit}
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="relative bg-white dark:bg-slate-900 w-full max-w-lg p-10 rounded-[3rem] border border-slate-200 shadow-2xl space-y-6"
      >
        <h3 className="text-2xl font-black tracking-tighter">Editar Perfil Empresa</h3>

        {err && (
          <div className="p-4 rounded-2xl bg-red-500/10 text-red-600 font-bold text-sm">{err}</div>
        )}

        <div className="space-y-4">
          <Input
            label="Nombre de la Empresa"
            value={form.company_name}
            onChange={(v) => setForm({ ...form, company_name: v })}
          />

          <Input
            label="Ciudad"
            value={form.city}
            onChange={(v) => setForm({ ...form, city: v })}
          />

          <Input
            label="Teléfono de contacto"
            value={form.phone}
            onChange={(v) => setForm({ ...form, phone: v })}
            placeholder="Ej: +591 7xxxxxxx"
          />

          <div className="space-y-1.5">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-2">Logo / Foto empresa</label>
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center">
                {form.logo_url ? (
                  <img src={form.logo_url} alt="logo" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-slate-400 font-black">LOGO</span>
                )}
              </div>
              <label className="px-4 py-2 rounded-xl font-black bg-amber-500 text-slate-950 cursor-pointer">
                Subir
                <input
                  type="file"
                  className="hidden"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.currentTarget.files?.[0];
                    if (!f) return;
                    setLogoFile(f);
                    const url = URL.createObjectURL(f);
                    setForm((prev) => ({ ...prev, logo_url: url }));
                  }}
                />
              </label>
            </div>
            <div className="text-xs text-slate-500 font-bold">* Para que funcione, crea un bucket público llamado <span className="font-black">installer-logos</span> en Supabase Storage.</div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-2">Descripción</label>
            <textarea
              className="w-full p-4 bg-slate-50 dark:bg-slate-800 rounded-2xl font-medium text-sm outline-none border-none h-32"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full bg-slate-900 dark:bg-white text-white dark:text-slate-950 py-5 rounded-2xl font-black text-lg flex items-center justify-center gap-2 hover:scale-[1.02] transition-all disabled:opacity-50"
        >
          <Save className="w-5 h-5" /> {saving ? 'Guardando...' : 'Guardar Cambios'}
        </button>
      </motion.form>
    </div>
  );
};


const RespondLeadModal = ({ lead, onClose, onConfirm }: { lead: Lead, onClose: () => void, onConfirm: (id: string) => void }) => {
  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center p-6">
      <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={onClose} />
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        className="relative bg-white dark:bg-slate-900 w-full max-w-xl p-10 rounded-[3rem] border border-slate-200 shadow-2xl space-y-8"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-2xl font-black tracking-tighter">Responder Solicitud</h3>
          <button onClick={onClose} className="p-2 bg-slate-100 dark:bg-slate-800 rounded-full hover:bg-slate-200 transition-colors"><X className="w-5 h-5" /></button>
        </div>

        <div className="bg-slate-50 dark:bg-slate-950 p-6 rounded-3xl space-y-4 border border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-amber-500 rounded-2xl flex items-center justify-center font-black text-slate-900 text-xl">{lead.customerName[0]}</div>
            <div>
              <div className="font-black text-lg">{lead.customerName}</div>
              <div className="text-sm font-bold text-slate-500">{lead.customerPhone}</div>
            </div>
          </div>
          <div className="flex items-center gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs font-black uppercase text-amber-500">
              <Zap className="w-3.5 h-3.5 fill-current" /> {lead.analysisSummary}
            </div>
            {lead.reportAttached && (
              <div className="flex items-center gap-2 text-xs font-black uppercase text-emerald-500">
                <FileCheck className="w-3.5 h-3.5" /> Informe PDF Adjunto
              </div>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-2">Mensaje de Respuesta</label>
          <textarea 
            placeholder="Hola Juan, hemos revisado tu análisis solar. Estamos listos para coordinar una visita técnica..."
            className="w-full p-6 bg-slate-50 dark:bg-slate-800 rounded-[2rem] font-medium text-sm outline-none border-none h-40 focus:ring-2 ring-amber-500/20 transition-all"
          />
        </div>

        <div className="flex gap-4">
          <button onClick={onClose} className="flex-1 py-5 rounded-2xl font-black text-slate-500 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 transition-all">Cancelar</button>
          <button 
            onClick={() => onConfirm(lead.id)}
            className="flex-[2] bg-slate-900 dark:bg-white text-white dark:text-slate-950 py-5 rounded-2xl font-black text-lg flex items-center justify-center gap-2 shadow-xl hover:scale-[1.02] transition-all"
          >
            <Send className="w-5 h-5" /> Enviar Respuesta
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const Input = ({ label, value, onChange, placeholder, type = "text" }: { label: string, value: string, onChange: (v: string) => void, placeholder?: string, type?: string }) => (
  <div className="space-y-1.5">
    <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-2">{label}</label>
    <input 
      type={type}
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full p-5 bg-slate-50 dark:bg-slate-800 rounded-2xl font-bold text-sm outline-none border-none focus:ring-2 ring-amber-500/20 transition-all"
    />
  </div>
);

export default DashboardPage;
