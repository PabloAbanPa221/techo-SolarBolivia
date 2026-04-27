import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield,
  Key,
  Mail,
  ArrowRight,
  ArrowLeft,
  Building2,
  Phone,
  CheckCircle2,
  Globe
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { useSolarStore } from '../store/useSolarStore';
import { UserRole } from '../types';

const normalizeEmail = (e: string) => (e ?? '').trim().toLowerCase();
type View = 'login' | 'apply' | 'success' | 'check_email';

const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next');
  const mode = params.get('mode');
  const forceSignup = mode === 'signup';
  const { syncAuthFromSupabase } = useSolarStore();

  const [view, setView] = useState<View>('login');
  const [form, setForm] = useState({ email: '', password: '' });

  const [applyForm, setApplyForm] = useState({
    name: '',
    phone: '',
    email: '',
    location: ''
  });

  const [authError, setAuthError] = useState('');
  const [applyError, setApplyError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isApplying, setIsApplying] = useState(false);

  const redirectByRole = () => {
    const role = useSolarStore.getState().user?.role;

    // ✅ Si vinimos con "next" (ej. /apply-installer), solo redirigimos ahí
    // cuando el usuario es CLIENTE. Si es ADMIN/INSTALLER respetamos su dashboard.
    if (next && role === UserRole.CUSTOMER) {
      navigate(next, { replace: true });
      return;
    }

    if (role === UserRole.ADMIN) navigate('/admin', { replace: true });
    else if (role === UserRole.INSTALLER) navigate('/dashboard', { replace: true });
    else navigate('/marketplace', { replace: true });
  };

  /* ===================== LOGIN ===================== */
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setIsSubmitting(true);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: normalizeEmail(form.email),
        password: form.password
      });
      if (error) throw error;

      await syncAuthFromSupabase();
      redirectByRole();
    } catch {
      setAuthError('Acceso denegado: usuario o contraseña incorrectos.');
      supabase.auth.signOut().catch(() => undefined);
    } finally {
      setIsSubmitting(false);
    }
  };

  /* ===================== CREATE ACCOUNT ===================== */
  const handleCreateAccount = async () => {
    setAuthError('');
    setIsSubmitting(true);

    try {
      const email = normalizeEmail(form.email);
      const password = form.password;

      if (!email.includes('@') || password.length < 6) throw new Error('bad');

      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw error;

      // Email confirmation enabled
      if (data?.user && !data.session) {
        setView('check_email');
        return;
      }

      await syncAuthFromSupabase();
      redirectByRole();
    } catch {
      setAuthError('No se pudo crear la cuenta. Verifica email y contraseña.');
    } finally {
      setIsSubmitting(false);
    }
  };

  /* ===================== APPLY INSTALLER (REAL) ===================== */
  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplyError('');
    setIsApplying(true);

    try {
      // 1) Debe estar logueado
      const { data: sessionData, error: sessErr } = await supabase.auth.getSession();
      if (sessErr) throw sessErr;

      const uid = sessionData.session?.user?.id;
      if (!uid) {
        setApplyError('Debes iniciar sesión antes de enviar la postulación.');
        // te mando a login con la vista apply lista
        setView('login');
        return;
      }

      // 2) Validación mínima UI
      if (!applyForm.name.trim() || !applyForm.location.trim()) {
        setApplyError('Completa al menos Empresa y Ubicación.');
        return;
      }

      // 3) Evitar duplicados: si ya existe fila del usuario, no insertar otra
      const { data: existing, error: exErr } = await supabase
        .from('installers')
        .select('installer_id,status')
        .eq('auth_user_id', uid)
        .maybeSingle();

      if (exErr) throw exErr;

      if (existing) {
        setApplyError(
          existing.status === 'approved'
            ? 'Tu cuenta ya está aprobada como instalador.'
            : 'Ya tienes una postulación registrada. Está en revisión.'
        );
        return;
      }

      // 4) Insert REAL
      const { error: insErr } = await supabase.from('installers').insert({
        auth_user_id: uid,
        company_name: applyForm.name,
        city: applyForm.location,
        description: null,
        status: 'pending',
        verified: false
      });

      if (insErr) throw insErr;

      setView('success');
    } catch (err: any) {
      // Si RLS bloquea, normalmente cae aquí
      setApplyError('No se pudo enviar la postulación. Verifica tu sesión e intenta de nuevo.');
      // Puedes descomentar para debug:
      // console.error('apply error', err);
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-64px)] flex items-center justify-center px-6 py-12 relative overflow-hidden bg-slate-50 dark:bg-slate-950">
      <AnimatePresence mode="wait">

        {/* ===================== LOGIN ===================== */}
        {view === 'login' && (
          <motion.div
            key="login"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="w-full max-w-md bg-white dark:bg-slate-900/80 backdrop-blur-xl p-6 md:p-10 rounded-[2rem] md:rounded-[4rem] border border-slate-200 dark:border-white/5 shadow-2xl"
          >
            <div className="text-center mb-8">
              <div className="w-16 h-16 bg-amber-500/10 rounded-3xl flex items-center justify-center mx-auto mb-6">
                <Shield className="text-amber-500 w-8 h-8" />
              </div>
              <h1 className="text-4xl font-black text-slate-900 dark:text-white tracking-tighter">Acceso</h1>
            </div>

            <form onSubmit={handleLogin} className="space-y-6">
              {forceSignup && (
                <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 p-4 text-amber-700 dark:text-amber-300">
                  <div className="text-[10px] font-black uppercase tracking-widest">Postulación de instalador</div>
                  <div className="text-sm font-bold">Para postular debes crear una cuenta e iniciar sesión.</div>
                </div>
              )}
              <InputGroup
                label="Email"
                icon={<Mail className="w-5 h-5" />}
                placeholder="ejemplo@email.bo"
                value={form.email}
                onChange={(v) => setForm({ ...form, email: v })}
              />
              <InputGroup
                label="Contraseña"
                icon={<Key className="w-5 h-5" />}
                placeholder="••••••••"
                type="password"
                value={form.password}
                onChange={(v) => setForm({ ...form, password: v })}
              />

              {!!authError && (
                <div className="rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-red-600 dark:text-red-400">
                  <div className="text-[10px] font-black uppercase tracking-widest">Acceso denegado</div>
                  <div className="text-sm font-bold">{authError}</div>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-slate-900 dark:bg-white text-white dark:text-slate-950 py-5 rounded-2xl font-black text-lg shadow-xl flex items-center justify-center gap-3 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-50"
              >
                {isSubmitting ? 'Verificando...' : 'Continuar'}
                <ArrowRight className="w-5 h-5" />
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleCreateAccount}
                className="w-full bg-amber-500 text-slate-950 py-4 rounded-2xl font-black text-sm shadow-lg flex items-center justify-center gap-3 hover:scale-[1.01] active:scale-95 transition-all disabled:opacity-50"
              >
                Crear cuenta
              </button>
              {!forceSignup && (


              <button
                type="button"
                onClick={() => navigate('/marketplace')}
                className="w-full bg-transparent border border-slate-200 dark:border-white/10 py-4 rounded-2xl font-black text-sm text-slate-600 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-all"
              >
                Continuar como invitado
              </button>
              )}
            </form>

            <div className="mt-10 pt-8 border-t border-slate-100 dark:border-white/5 text-center">
              <p className="text-xs text-slate-500 font-bold uppercase tracking-widest">
                ¿Quieres ser socio?{' '}
                <button
                  type="button"
                  onClick={() => {
                    // ✅ Siempre usamos la ruta dedicada (con docs).
                    // Si no estás logueado, ApplyInstallerPage te redirige a /login?next=...
                    navigate('/apply-installer');
                  }}
                  className="text-amber-500 font-black"
                >
                  Postula aquí
                </button>
              </p>
            </div>
          </motion.div>
        )}

        {/* ===================== APPLY ===================== */}
        {view === 'apply' && (
          <motion.div
            key="apply"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            className="w-full max-w-2xl bg-white dark:bg-slate-900 p-6 md:p-10 lg:p-14 rounded-[2rem] md:rounded-[3.5rem] border border-slate-200 dark:border-white/5 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setView('login')}
              className="mb-8 flex items-center gap-2 text-slate-400 hover:text-amber-500 font-black text-xs uppercase tracking-widest transition-colors"
            >
              <ArrowLeft className="w-4 h-4" /> Volver
            </button>

            <div className="mb-10">
              <h2 className="text-4xl font-black text-slate-900 dark:text-white tracking-tighter mb-3">
                Postulación de Socio
              </h2>
              <p className="text-slate-500 font-medium">
                Para enviar la postulación debes tener una cuenta iniciada.
              </p>
            </div>

            {!!applyError && (
              <div className="mb-6 rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-red-600 dark:text-red-400">
                <div className="text-[10px] font-black uppercase tracking-widest">Aviso</div>
                <div className="text-sm font-bold">{applyError}</div>
              </div>
            )}

            <form onSubmit={handleApplySubmit} className="space-y-6">
              <div className="grid md:grid-cols-2 gap-6">
                <InputGroup
                  label="Empresa"
                  icon={<Building2 className="w-5 h-5" />}
                  placeholder="SolarTech Bolivia"
                  value={applyForm.name}
                  onChange={(v) => setApplyForm({ ...applyForm, name: v })}
                />
                <InputGroup
                  label="WhatsApp"
                  icon={<Phone className="w-5 h-5" />}
                  placeholder="+591 7XXXXXXX"
                  value={applyForm.phone}
                  onChange={(v) => setApplyForm({ ...applyForm, phone: v })}
                />
                <InputGroup
                  label="Email Corporativo"
                  icon={<Mail className="w-5 h-5" />}
                  placeholder="info@empresa.bo"
                  value={applyForm.email}
                  onChange={(v) => setApplyForm({ ...applyForm, email: v })}
                />
                <InputGroup
                  label="Ubicación"
                  icon={<Globe className="w-5 h-5" />}
                  placeholder="Santa Cruz - El Torno"
                  value={applyForm.location}
                  onChange={(v) => setApplyForm({ ...applyForm, location: v })}
                />
              </div>

              <button
                type="submit"
                disabled={isApplying}
                className="w-full bg-amber-500 text-slate-950 py-6 rounded-3xl font-black text-xl shadow-2xl flex items-center justify-center gap-3 hover:scale-[1.02] transition-all disabled:opacity-50"
              >
                {isApplying ? 'Enviando...' : 'Enviar Postulación'}
                <ArrowRight className="w-6 h-6" />
              </button>
            </form>
          </motion.div>
        )}

        {/* ===================== SUCCESS ===================== */}
        {view === 'success' && (
          <motion.div
            key="success"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-md bg-white dark:bg-slate-900 p-6 md:p-12 rounded-[2rem] md:rounded-[3rem] text-center border border-slate-200 dark:border-white/5 shadow-2xl"
          >
            <div className="w-24 h-24 bg-emerald-500/10 rounded-[2.5rem] flex items-center justify-center mx-auto mb-8">
              <CheckCircle2 className="w-12 h-12 text-emerald-500" />
            </div>
            <h2 className="text-4xl font-black tracking-tighter mb-4">¡Enviado!</h2>
            <p className="text-slate-500 font-medium mb-10">
              Tu solicitud quedó en estado <span className="font-black">pending</span>.
            </p>
            <button
              type="button"
              onClick={() => setView('login')}
              className="w-full bg-slate-900 dark:bg-white text-white dark:text-slate-950 py-5 rounded-2xl font-black text-lg transition-all hover:scale-105"
            >
              Entendido
            </button>
          </motion.div>
        )}

        {/* ===================== CHECK EMAIL ===================== */}
        {view === 'check_email' && (
          <motion.div
            key="check_email"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-md bg-white dark:bg-slate-900 p-12 rounded-[3rem] text-center border border-slate-200 dark:border-white/5 shadow-2xl"
          >
            <h2 className="text-3xl font-black mb-3">Revisa tu correo</h2>
            <p className="text-slate-500 font-medium mb-8">
              Te enviamos un email para confirmar tu cuenta. Luego vuelve e inicia sesión.
            </p>
            <button
              type="button"
              onClick={() => setView('login')}
              className="w-full bg-slate-900 dark:bg-white text-white dark:text-slate-950 py-5 rounded-2xl font-black text-lg transition-all hover:scale-105"
            >
              Entendido
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const InputGroup = ({
  label,
  icon,
  placeholder,
  value,
  onChange,
  type = 'text'
}: {
  label: string;
  icon: any;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
}) => (
  <div className="space-y-2">
    <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-2">{label}</label>
    <div className="relative group">
      <div className="w-5 h-5 absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-amber-500 transition-colors">
        {icon}
      </div>
      <input
        type={type}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-white/10 p-5 pl-14 rounded-2xl text-slate-900 dark:text-white outline-none focus:ring-4 ring-amber-500/10 focus:border-amber-500/50 transition-all font-bold text-sm"
      />
    </div>
  </div>
);

export default LoginPage;
