// src/pages/ProfilePage.tsx
import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  User,
  Lock,
  History,
  Save,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sun,
  ChevronRight,
} from 'lucide-react';
import { useSolarStore } from '../store/useSolarStore';
import SimulationHistoryCard from '../components/SimulationHistoryCard';
import { updateDisplayName, updatePassword, fetchMyQuotes } from '../lib/api/profile';
import { QuoteHistory } from '../types';

type Tab = 'historial' | 'cuenta';

const ProfilePage: React.FC = () => {
  const { user } = useSolarStore();
  const [activeTab, setActiveTab] = useState<Tab>('historial');

  // ── Historial ───────────────────────────────────────
  const [quotes, setQuotes] = useState<QuoteHistory[]>([]);
  const [loadingQuotes, setLoadingQuotes] = useState(true);
  const [quotesError, setQuotesError] = useState<string | null>(null);

  useEffect(() => {
    setLoadingQuotes(true);
    fetchMyQuotes()
      .then(setQuotes)
      .catch(() => setQuotesError('No se pudo cargar el historial. Intenta de nuevo.'))
      .finally(() => setLoadingQuotes(false));
  }, []);

  // ── Editar nombre ────────────────────────────────────
  const [name, setName] = useState(user?.name ?? '');
  const [savingName, setSavingName] = useState(false);
  const [nameMsg, setNameMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSaveName = async () => {
    if (!name.trim()) return;
    setSavingName(true);
    setNameMsg(null);
    try {
      await updateDisplayName(name.trim());
      // Actualizar el nombre en el store local
      useSolarStore.setState((s) => ({
        user: s.user ? { ...s.user, name: name.trim() } : null,
      }));
      setNameMsg({ ok: true, text: 'Nombre actualizado correctamente.' });
    } catch (e: any) {
      setNameMsg({ ok: false, text: e?.message ?? 'Error al actualizar el nombre.' });
    } finally {
      setSavingName(false);
    }
  };

  // ── Cambiar contraseña ───────────────────────────────
  const [pwd, setPwd] = useState({ new: '', confirm: '' });
  const [showPwd, setShowPwd] = useState(false);
  const [savingPwd, setSavingPwd] = useState(false);
  const [pwdMsg, setPwdMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSavePwd = async () => {
    setPwdMsg(null);
    if (pwd.new.length < 8) {
      setPwdMsg({ ok: false, text: 'La contraseña debe tener al menos 8 caracteres.' });
      return;
    }
    if (pwd.new !== pwd.confirm) {
      setPwdMsg({ ok: false, text: 'Las contraseñas no coinciden.' });
      return;
    }
    setSavingPwd(true);
    try {
      await updatePassword(pwd.new);
      setPwdMsg({ ok: true, text: 'Contraseña actualizada correctamente.' });
      setPwd({ new: '', confirm: '' });
    } catch (e: any) {
      setPwdMsg({ ok: false, text: e?.message ?? 'Error al actualizar la contraseña.' });
    } finally {
      setSavingPwd(false);
    }
  };

  // ────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-6 md:p-12">
      <div className="max-w-4xl mx-auto">

        {/* Header */}
        <header className="mb-10">
          <div className="flex items-center gap-4 mb-2">
            <div className="w-14 h-14 bg-amber-500 rounded-2xl flex items-center justify-center font-black text-2xl text-slate-900 shadow-lg shadow-amber-500/20">
              {user?.name?.[0]?.toUpperCase() ?? 'U'}
            </div>
            <div>
              <h1 className="text-3xl font-black text-slate-900 dark:text-white tracking-tighter">
                {user?.name ?? 'Mi Perfil'}
              </h1>
              <p className="text-slate-400 text-sm font-medium">{user?.email}</p>
            </div>
          </div>
        </header>

        {/* Tabs */}
        <div className="flex gap-2 mb-8 bg-slate-200/50 dark:bg-slate-900/50 p-1 rounded-2xl w-fit">
          <TabBtn
            active={activeTab === 'historial'}
            onClick={() => setActiveTab('historial')}
            icon={<History className="w-4 h-4" />}
          >
            Mis simulaciones
          </TabBtn>
          <TabBtn
            active={activeTab === 'cuenta'}
            onClick={() => setActiveTab('cuenta')}
            icon={<User className="w-4 h-4" />}
          >
            Mi cuenta
          </TabBtn>
        </div>

        <AnimatePresence mode="wait">
          {/* ── TAB: HISTORIAL ─────────────────────────────── */}
          {activeTab === 'historial' && (
            <motion.div
              key="historial"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
            >
              {loadingQuotes && (
                <div className="flex items-center gap-3 text-slate-400 py-20 justify-center">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span className="font-medium">Cargando tus simulaciones…</span>
                </div>
              )}

              {!loadingQuotes && quotesError && (
                <div className="flex items-center gap-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 rounded-2xl p-5 text-red-600 dark:text-red-400">
                  <AlertCircle className="w-5 h-5 shrink-0" />
                  <span className="text-sm">{quotesError}</span>
                </div>
              )}

              {!loadingQuotes && !quotesError && quotes.length === 0 && (
                <div className="text-center py-24">
                  <div className="w-16 h-16 bg-amber-500/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
                    <Sun className="w-8 h-8 text-amber-500" />
                  </div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white mb-2">
                    Sin simulaciones aún
                  </h3>
                  <p className="text-slate-400 text-sm max-w-xs mx-auto">
                    Cuando guardes o descargues el reporte de una simulación, aparecerá aquí.
                  </p>
                  <a
                    href="/#/analizar"
                    className="inline-flex items-center gap-2 mt-6 bg-amber-500 text-slate-900 font-black px-6 py-3 rounded-full hover:bg-amber-400 transition-colors text-sm"
                  >
                    Analizar mi techo <ChevronRight className="w-4 h-4" />
                  </a>
                </div>
              )}

              {!loadingQuotes && !quotesError && quotes.length > 0 && (
                <div className="space-y-4">
                  <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-6">
                    {quotes.length} simulación{quotes.length !== 1 ? 'es' : ''} guardada{quotes.length !== 1 ? 's' : ''}
                  </p>
                  {quotes.map((q, i) => (
                    <SimulationHistoryCard key={q.id} quote={q} index={i} />
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {/* ── TAB: CUENTA ────────────────────────────────── */}
          {activeTab === 'cuenta' && (
            <motion.div
              key="cuenta"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
              className="space-y-6"
            >
              {/* Card: Editar nombre */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
                <div className="flex items-center gap-3 mb-5">
                  <div className="w-9 h-9 bg-amber-500/10 rounded-xl flex items-center justify-center">
                    <User className="w-4 h-4 text-amber-500" />
                  </div>
                  <h2 className="text-base font-black text-slate-900 dark:text-white">
                    Nombre de usuario
                  </h2>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
                      Nombre visible
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Tu nombre"
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-500 transition-colors"
                    />
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={handleSaveName}
                      disabled={savingName || !name.trim()}
                      className="inline-flex items-center gap-2 bg-amber-500 text-slate-900 font-black text-sm px-5 py-2.5 rounded-xl hover:bg-amber-400 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {savingName ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      Guardar nombre
                    </button>

                    <AnimatePresence>
                      {nameMsg && (
                        <motion.div
                          initial={{ opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0 }}
                          className={`flex items-center gap-1.5 text-xs font-bold ${
                            nameMsg.ok ? 'text-emerald-500' : 'text-red-500'
                          }`}
                        >
                          {nameMsg.ok ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : (
                            <AlertCircle className="w-4 h-4" />
                          )}
                          {nameMsg.text}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>

              {/* Card: Cambiar contraseña */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
                <div className="flex items-center gap-3 mb-5">
                  <div className="w-9 h-9 bg-blue-500/10 rounded-xl flex items-center justify-center">
                    <Lock className="w-4 h-4 text-blue-500" />
                  </div>
                  <h2 className="text-base font-black text-slate-900 dark:text-white">
                    Cambiar contraseña
                  </h2>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
                      Nueva contraseña
                    </label>
                    <div className="relative">
                      <input
                        type={showPwd ? 'text' : 'password'}
                        value={pwd.new}
                        onChange={(e) => setPwd((p) => ({ ...p, new: e.target.value }))}
                        placeholder="Mínimo 8 caracteres"
                        className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 pr-11 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPwd((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                      >
                        {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
                      Confirmar contraseña
                    </label>
                    <input
                      type={showPwd ? 'text' : 'password'}
                      value={pwd.confirm}
                      onChange={(e) => setPwd((p) => ({ ...p, confirm: e.target.value }))}
                      placeholder="Repite la nueva contraseña"
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 transition-colors"
                    />
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={handleSavePwd}
                      disabled={savingPwd || !pwd.new || !pwd.confirm}
                      className="inline-flex items-center gap-2 bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-black text-sm px-5 py-2.5 rounded-xl hover:bg-slate-700 dark:hover:bg-slate-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {savingPwd ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Lock className="w-4 h-4" />
                      )}
                      Cambiar contraseña
                    </button>

                    <AnimatePresence>
                      {pwdMsg && (
                        <motion.div
                          initial={{ opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0 }}
                          className={`flex items-center gap-1.5 text-xs font-bold ${
                            pwdMsg.ok ? 'text-emerald-500' : 'text-red-500'
                          }`}
                        >
                          {pwdMsg.ok ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : (
                            <AlertCircle className="w-4 h-4" />
                          )}
                          {pwdMsg.text}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>

              {/* Info de cuenta (solo lectura) */}
              <div className="bg-slate-100 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-3">
                  Información de cuenta
                </p>
                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Email</span>
                    <span className="font-bold text-slate-900 dark:text-white">{user?.email}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Rol</span>
                    <span className="font-bold text-slate-900 dark:text-white capitalize">
                      {user?.role?.toLowerCase() ?? '—'}
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

/* ── Componente Tab Button ── */
const TabBtn: React.FC<{
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}> = ({ active, onClick, icon, children }) => (
  <button
    onClick={onClick}
    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-black transition-all ${
      active
        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
        : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
    }`}
  >
    {icon}
    {children}
  </button>
);

export default ProfilePage;
