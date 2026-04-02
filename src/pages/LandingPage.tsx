import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BadgeCheck,
  Bolt,
  Building2,
  ChevronDown,
  FileCheck2,
  Globe,
  ShieldCheck,
  Star,
  Timer,
  Zap
} from 'lucide-react';
import { useSolarStore } from '../store/useSolarStore';
import { UserRole } from '../types';

const fadeUp = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 }
};

const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { isLoggedIn, user } = useSolarStore();

  const postularHref = useMemo(() => {
    // Invitado: obligar a crear cuenta (signup) y volver a /apply-installer
    if (!isLoggedIn) return '/login?mode=signup&next=/apply-installer';

    // Cliente: puede postular
    if (user?.role === UserRole.CUSTOMER) return '/apply-installer';

    // Instalador/Admin: no debería postular desde aquí
    if (user?.role === UserRole.ADMIN) return '/admin';
    if (user?.role === UserRole.INSTALLER) return '/dashboard';

    return '/marketplace';
  }, [isLoggedIn, user?.role]);

  return (
    // App.tsx tiene h-screen + overflow-hidden, así que esta página debe habilitar scroll.
    <div className="h-full w-full overflow-y-auto bg-slate-950 text-white">
      {/* ===============================
          HERO (inspirado en layout Framer)
          =============================== */}
      <section className="relative overflow-hidden pt-24 pb-16">
        {/* glow */}
        <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-[1100px] h-[700px] bg-amber-500/10 blur-[140px] rounded-full -z-10" />
        <div className="absolute top-20 right-0 w-[700px] h-[500px] bg-orange-500/10 blur-[120px] rounded-full -z-10" />

        <div className="max-w-6xl mx-auto px-6">
          <div className="grid lg:grid-cols-2 gap-10 items-center">
            <div>
              <motion.div
                {...fadeUp}
                transition={{ duration: 0.5 }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10 text-amber-400 text-xs font-black uppercase tracking-widest"
              >
                <Zap className="w-3.5 h-3.5" />
                TechoSolar Bolivia
                <span className="ml-1 inline-flex items-center gap-1 text-white/60 font-bold normal-case tracking-normal">
                  <Star className="w-4 h-4 fill-current" /> 4.8
                  <span className="text-[10px]">(simulaciones reales)</span>
                </span>
              </motion.div>

              <motion.h1
                {...fadeUp}
                transition={{ duration: 0.55, delay: 0.06 }}
                className="mt-6 text-5xl md:text-6xl font-black tracking-tight leading-[1.05]"
              >
                Calcula tu potencial solar con <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 to-orange-500">1 clic</span>
              </motion.h1>

              <motion.p
                {...fadeUp}
                transition={{ duration: 0.55, delay: 0.12 }}
                className="mt-6 text-slate-300 text-lg leading-relaxed max-w-xl"
              >
                Selecciona tu techo en el mapa y obtén área estimada, energía anual y retorno (ROI). Luego compara instaladores verificados y cotiza.
              </motion.p>

              <motion.div
                {...fadeUp}
                transition={{ duration: 0.55, delay: 0.18 }}
                className="mt-10 flex flex-col sm:flex-row gap-4"
              >
                <Link
                  to="/analizar"
                  className="group inline-flex items-center justify-center gap-3 px-7 py-4 rounded-2xl bg-amber-500 text-slate-950 font-black text-base shadow-xl shadow-amber-500/20 hover:shadow-amber-500/35 hover:-translate-y-0.5 transition-all"
                >
                  Analizar mi techo
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </Link>

                <Link
                  to={postularHref}
                  className="inline-flex items-center justify-center gap-3 px-7 py-4 rounded-2xl border border-white/10 bg-white/5 hover:bg-white/10 transition-all font-black text-base"
                >
                  Soy instalador, quiero postular
                  <Building2 className="w-5 h-5" />
                </Link>
              </motion.div>

              <motion.div
                {...fadeUp}
                transition={{ duration: 0.55, delay: 0.24 }}
                className="mt-8 flex flex-wrap gap-3"
              >
                <BadgePill icon={<Timer className="w-4 h-4" />} text="Simulación en minutos" />
                <BadgePill icon={<ShieldCheck className="w-4 h-4" />} text="Instaladores verificados" />
                <BadgePill icon={<Globe className="w-4 h-4" />} text="Enfocado a Bolivia" />
              </motion.div>
            </div>

            {/* “Imagen” estilo framer (sin assets externos) */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="relative"
            >
              <div className="rounded-[2.5rem] border border-white/10 bg-gradient-to-br from-white/5 to-white/0 p-6 shadow-2xl">
                <div className="rounded-[2rem] border border-white/10 bg-slate-950/60 overflow-hidden">
                  <div className="h-12 px-5 flex items-center gap-2 border-b border-white/10 text-white/60 text-xs font-bold">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500/70" />
                    <span className="w-2.5 h-2.5 rounded-full bg-yellow-500/70" />
                    <span className="w-2.5 h-2.5 rounded-full bg-green-500/70" />
                    <span className="ml-3">Mapa • Detección • ROI</span>
                  </div>

                  <div className="p-6">
                    <div className="grid grid-cols-2 gap-4">
                      <MiniStat title="Área" value="48 m²" sub="estimada" />
                      <MiniStat title="Potencia" value="7.9 kWp" sub="recomendada" />
                      <MiniStat title="Ahorro" value="Bs 6,120/año" sub="estimado" />
                      <MiniStat title="ROI" value="4.6 años" sub="aprox." />
                    </div>

                    <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-xs font-black uppercase tracking-widest text-white/60">Marketplace</div>
                          <div className="mt-1 text-lg font-black">Instaladores verificados</div>
                          <div className="mt-1 text-sm text-slate-300">Compara fichas, experiencia y servicios.</div>
                        </div>
                        <div className="flex items-center gap-1 text-amber-300 font-black">
                          <Star className="w-4 h-4 fill-current" /> 4.8
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-xs font-black uppercase tracking-widest text-white/60">Verificación</div>
                          <div className="mt-1 text-lg font-black">Documentos + revisión</div>
                          <div className="mt-1 text-sm text-slate-300">NIT, CI, certificaciones y respaldo.</div>
                        </div>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 text-xs font-black">
                          <BadgeCheck className="w-4 h-4" /> PRO
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="absolute -top-8 -right-8 w-40 h-40 bg-amber-500/10 blur-[60px] rounded-full -z-10" />
            </motion.div>
          </div>

          <motion.div
            animate={{ y: [0, 10, 0] }}
            transition={{ repeat: Infinity, duration: 2 }}
            className="mt-14 flex flex-col items-center gap-2 text-white/60 text-xs font-black uppercase tracking-widest"
          >
            Explorar
            <ChevronDown className="w-4 h-4" />
          </motion.div>
        </div>
      </section>

      {/* ===============================
          HOW IT WORKS
          =============================== */}
      <section className="py-20 border-t border-white/5">
        <div className="max-w-6xl mx-auto px-6">
          <HeaderBlock
            eyebrow="Cómo funciona"
            title="Del mapa al cálculo, sin fricción"
            subtitle="Un flujo simple inspirado en productos modernos: rápido, claro y accionable."
          />

          <div className="grid md:grid-cols-3 gap-6 mt-12">
            <StepCard
              icon={<Globe className="w-5 h-5" />}
              title="1) Elige tu techo"
              text="Un solo clic sobre tu techo y preparamos el análisis." 
            />
            <StepCard
              icon={<Bolt className="w-5 h-5" />}
              title="2) Estimamos energía y ROI"
              text="Calculamos potencia, producción anual y ahorro estimado." 
            />
            <StepCard
              icon={<ShieldCheck className="w-5 h-5" />}
              title="3) Cotiza con instaladores"
              text="Compara empresas verificadas y solicita contacto." 
            />
          </div>
        </div>
      </section>

      {/* ===============================
          VALUE PROPS
          =============================== */}
      <section className="py-20 border-t border-white/5">
        <div className="max-w-6xl mx-auto px-6">
          <HeaderBlock
            eyebrow="Confianza"
            title="Marketplace con verificación real"
            subtitle="Evita estafas: el panel maestro valida instaladores y documentos antes de publicar productos."
          />

          <div className="grid lg:grid-cols-3 gap-6 mt-12">
            <FeatureCard
              icon={<FileCheck2 className="w-5 h-5" />}
              title="Documentos"
              text="Carga NIT, CI y respaldos. El admin aprueba o rechaza con notas." 
            />
            <FeatureCard
              icon={<ShieldCheck className="w-5 h-5" />}
              title="RLS + RPC"
              text="Nadie puede tocar productos ajenos ni auto-aprobarse desde el frontend." 
            />
            <FeatureCard
              icon={<Timer className="w-5 h-5" />}
              title="Anti-spam"
              text="Rate-limit server-side. Y si activas captcha, mejor aún." 
            />
          </div>
        </div>
      </section>

      {/* ===============================
          CTA
          =============================== */}
      <section className="py-20 border-t border-white/5">
        <div className="max-w-6xl mx-auto px-6">
          <div className="rounded-[2.5rem] border border-white/10 bg-gradient-to-br from-amber-500/15 to-white/0 p-10 md:p-14 overflow-hidden relative">
            <div className="absolute -top-24 -right-24 w-[380px] h-[380px] bg-amber-500/10 blur-[90px] rounded-full" />

            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10 text-amber-300 text-xs font-black uppercase tracking-widest">
                <Bolt className="w-4 h-4" /> Empieza hoy
              </div>
              <h3 className="mt-6 text-3xl md:text-4xl font-black tracking-tight">Haz tu primera simulación en el mapa</h3>
              <p className="mt-3 text-slate-300">Y si eres empresa instaladora, postula con verificación documental.</p>

              <div className="mt-8 flex flex-col sm:flex-row gap-4">
                <button
                  onClick={() => navigate('/analizar')}
                  className="group inline-flex items-center justify-center gap-3 px-7 py-4 rounded-2xl bg-amber-500 text-slate-950 font-black shadow-xl shadow-amber-500/15 hover:shadow-amber-500/30 hover:-translate-y-0.5 transition-all"
                >
                  Ir al mapa
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </button>

                <Link
                  to={postularHref}
                  className="inline-flex items-center justify-center gap-3 px-7 py-4 rounded-2xl border border-white/10 bg-white/5 hover:bg-white/10 transition-all font-black"
                >
                  Postular como instalador
                  <Building2 className="w-5 h-5" />
                </Link>
              </div>

              <div className="mt-6 flex flex-wrap gap-3 text-xs text-white/60">
                <span className="inline-flex items-center gap-2"><Star className="w-4 h-4 fill-current text-amber-300" /> UX tipo Framer</span>
                <span className="inline-flex items-center gap-2"><CreditCardIcon /> Marketplace</span>
                <span className="inline-flex items-center gap-2"><ShieldCheck className="w-4 h-4" /> Seguridad fuerte</span>
              </div>
            </div>
          </div>

          <div className="mt-10 pb-24 text-center text-white/40 text-xs">
            © {new Date().getFullYear()} TechoSolarBO
          </div>
        </div>
      </section>
    </div>
  );
};

const BadgePill = ({ icon, text }: { icon: React.ReactNode; text: string }) => (
  <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10 text-white/70 text-xs font-black">
    <span className="text-amber-300">{icon}</span>
    {text}
  </div>
);

const HeaderBlock = ({
  eyebrow,
  title,
  subtitle
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
}) => (
  <div className="max-w-2xl">
    <div className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-300">{eyebrow}</div>
    <h2 className="mt-3 text-3xl md:text-4xl font-black tracking-tight">{title}</h2>
    <p className="mt-3 text-slate-300">{subtitle}</p>
  </div>
);

const StepCard = ({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) => (
  <div className="rounded-[2rem] border border-white/10 bg-white/5 p-8 hover:bg-white/10 transition-all">
    <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/20 flex items-center justify-center text-amber-300">
      {icon}
    </div>
    <div className="mt-5 text-xl font-black">{title}</div>
    <div className="mt-2 text-slate-300">{text}</div>
  </div>
);

const FeatureCard = ({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) => (
  <div className="rounded-[2rem] border border-white/10 bg-white/5 p-8">
    <div className="flex items-center gap-3">
      <div className="w-11 h-11 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-amber-300">
        {icon}
      </div>
      <div className="text-lg font-black">{title}</div>
    </div>
    <div className="mt-3 text-slate-300">{text}</div>
  </div>
);

const MiniStat = ({ title, value, sub }: { title: string; value: string; sub: string }) => (
  <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
    <div className="text-[10px] font-black uppercase tracking-widest text-white/60">{title}</div>
    <div className="mt-2 text-2xl font-black">{value}</div>
    <div className="mt-1 text-xs text-slate-300">{sub}</div>
  </div>
);

const CreditCardIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="text-white/60">
    <path d="M3 7H21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <path
      d="M6 19H18C19.6569 19 21 17.6569 21 16V8C21 6.34315 19.6569 5 18 5H6C4.34315 5 3 6.34315 3 8V16C3 17.6569 4.34315 19 6 19Z"
      stroke="currentColor"
      strokeWidth="2"
    />
    <path d="M7 15H11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export default LandingPage;
