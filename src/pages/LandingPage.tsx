import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
  Zap,
  BarChart3,
  Sparkles,
  SunMedium,
} from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useSolarStore } from '../store/useSolarStore';
import { UserRole } from '../types';

gsap.registerPlugin(ScrollTrigger);

const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { isLoggedIn, user } = useSolarStore();

  const rootRef = useRef<HTMLDivElement | null>(null);
  const heroTitleRef = useRef<HTMLHeadingElement | null>(null);
  const heroTextRef = useRef<HTMLParagraphElement | null>(null);
  const heroActionsRef = useRef<HTMLDivElement | null>(null);
  const heroVisualRef = useRef<HTMLDivElement | null>(null);
  const statsRef = useRef<HTMLDivElement | null>(null);
  const storySectionRef = useRef<HTMLDivElement | null>(null);
  const storyTrackRef = useRef<HTMLDivElement | null>(null);
  const storyVisualRef = useRef<HTMLDivElement | null>(null);
  const storyCardsRef = useRef<(HTMLDivElement | null)[]>([]);
  const featureCardsRef = useRef<(HTMLDivElement | null)[]>([]);
  const ctaRef = useRef<HTMLDivElement | null>(null);

  const postularHref = useMemo(() => {
    if (!isLoggedIn) return '/login?mode=signup&next=/apply-installer';
    if (user?.role === UserRole.CUSTOMER) return '/apply-installer';
    if (user?.role === UserRole.ADMIN) return '/admin';
    if (user?.role === UserRole.INSTALLER) return '/dashboard';
    return '/marketplace';
  }, [isLoggedIn, user?.role]);

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(
        heroTitleRef.current,
        { opacity: 0, y: 42 },
        { opacity: 1, y: 0, duration: 0.9, ease: 'power3.out' }
      );

      gsap.fromTo(
        heroTextRef.current,
        { opacity: 0, y: 28 },
        { opacity: 1, y: 0, duration: 0.8, delay: 0.12, ease: 'power3.out' }
      );

      gsap.fromTo(
        heroActionsRef.current,
        { opacity: 0, y: 24 },
        { opacity: 1, y: 0, duration: 0.8, delay: 0.2, ease: 'power3.out' }
      );

      gsap.fromTo(
        heroVisualRef.current,
        { opacity: 0, scale: 0.94, y: 30 },
        { opacity: 1, scale: 1, y: 0, duration: 1, delay: 0.18, ease: 'power3.out' }
      );

      gsap.fromTo(
        '.landing-stat-card',
        { opacity: 0, y: 26 },
        {
          opacity: 1,
          y: 0,
          duration: 0.65,
          stagger: 0.1,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: statsRef.current,
            start: 'top 85%',
          },
        }
      );

      featureCardsRef.current.forEach((card, i) => {
        if (!card) return;
        gsap.fromTo(
          card,
          { opacity: 0, y: 28 },
          {
            opacity: 1,
            y: 0,
            duration: 0.7,
            delay: i * 0.05,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: card,
              start: 'top 88%',
            },
          }
        );
      });

      if (storySectionRef.current && storyTrackRef.current) {
        gsap.to(storyTrackRef.current, {
          yPercent: -58,
          ease: 'none',
          scrollTrigger: {
            trigger: storySectionRef.current,
            start: 'top top',
            end: '+=2100',
            scrub: true,
            pin: true,
            anticipatePin: 1,
          },
        });

        gsap.to(storyVisualRef.current, {
          scale: 1.05,
          rotate: 6,
          ease: 'none',
          scrollTrigger: {
            trigger: storySectionRef.current,
            start: 'top top',
            end: '+=2100',
            scrub: true,
          },
        });

        storyCardsRef.current.forEach((card, i) => {
          if (!card) return;
          gsap.fromTo(
            card,
            { opacity: 0.2, y: 42 },
            {
              opacity: 1,
              y: 0,
              ease: 'none',
              scrollTrigger: {
                trigger: storySectionRef.current,
                start: `${12 + i * 20}% top`,
                end: `${28 + i * 20}% top`,
                scrub: true,
              },
            }
          );
        });
      }

      gsap.fromTo(
        ctaRef.current,
        { opacity: 0, y: 38 },
        {
          opacity: 1,
          y: 0,
          duration: 0.8,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: ctaRef.current,
            start: 'top 82%',
          },
        }
      );
    }, rootRef);

    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={rootRef}
      className="landing-premium h-full w-full overflow-y-auto bg-slate-950 text-white"
    >
      {/* HERO */}
      <section className="relative overflow-hidden pt-24 pb-16 min-h-screen flex items-center">
        <div className="absolute inset-0 landing-grid opacity-25" />
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[90vw] max-w-[1100px] h-[55vh] max-h-[700px] bg-amber-500/10 blur-[140px] rounded-full -z-10" />
        <div className="absolute top-24 right-0 w-[80vw] max-w-[700px] h-[45vh] max-h-[500px] bg-orange-500/10 blur-[120px] rounded-full -z-10" />
        <div className="absolute bottom-0 left-0 w-[70vw] max-w-[500px] h-[35vh] max-h-[300px] bg-cyan-500/10 blur-[110px] rounded-full -z-10" />

        <div className="max-w-6xl mx-auto px-6 w-full">
          <div className="grid lg:grid-cols-2 gap-10 items-center">
            <div>
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10 text-amber-400 text-xs font-black uppercase tracking-widest">
                <Zap className="w-3.5 h-3.5" />
                TechoSolar Bolivia
                <span className="ml-1 inline-flex items-center gap-1 text-white/60 font-bold normal-case tracking-normal">
                  <Star className="w-4 h-4 fill-current" /> 4.8
                  <span className="text-[10px]">(simulaciones reales)</span>
                </span>
              </div>

              <h1
                ref={heroTitleRef}
                className="mt-6 text-4xl sm:text-5xl md:text-6xl xl:text-7xl font-black tracking-tight leading-[1.02]"
              >
                Calcula tu potencial solar con{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 to-orange-500">
                  1 clic
                </span>
              </h1>

              <p
                ref={heroTextRef}
                className="mt-6 text-slate-300 text-lg leading-relaxed max-w-xl"
              >
                Selecciona tu techo en el mapa y obtén área estimada, energía anual y retorno de
                inversión. Luego compara instaladores verificados y cotiza dentro del ecosistema.
              </p>

              <div
                ref={heroActionsRef}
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
              </div>

              <div className="mt-8 flex flex-wrap gap-3">
                <BadgePill icon={<Timer className="w-4 h-4" />} text="Simulación en minutos" />
                <BadgePill icon={<ShieldCheck className="w-4 h-4" />} text="Instaladores verificados" />
                <BadgePill icon={<Globe className="w-4 h-4" />} text="Enfocado a Bolivia" />
              </div>
            </div>

            <div ref={heroVisualRef} className="relative">
              <div className="rounded-[2.5rem] border border-white/10 bg-gradient-to-br from-white/5 to-white/0 p-6 shadow-2xl">
                <div className="rounded-[2rem] border border-white/10 bg-slate-950/70 overflow-hidden">
                  <div className="h-12 px-5 flex items-center gap-2 border-b border-white/10 text-white/60 text-xs font-bold">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500/70" />
                    <span className="w-2.5 h-2.5 rounded-full bg-yellow-500/70" />
                    <span className="w-2.5 h-2.5 rounded-full bg-green-500/70" />
                    <span className="ml-3">Mapa • Detección • ROI</span>
                  </div>

                  <div className="p-6">
                    <div className="relative rounded-[1.6rem] border border-white/10 bg-[#07101d] overflow-hidden h-[230px]">
                      <div className="absolute inset-0 opacity-25 landing-grid" />
                      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,rgba(34,211,238,0.18),transparent_24%),radial-gradient(circle_at_75%_70%,rgba(251,191,36,0.2),transparent_25%),linear-gradient(180deg,#08111e_0%,#06101a_100%)]" />
                      <div className="absolute top-[18%] left-[16%] w-[52%] h-[42%] rounded-[1.2rem] border-2 border-amber-400/90 bg-amber-400/12 shadow-[0_0_24px_rgba(251,191,36,0.18)]">
                        <div className="absolute -top-3 left-4 px-3 py-1 rounded-full bg-emerald-400 text-slate-950 text-[10px] font-black uppercase tracking-[0.2em]">
                          Detectado
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 mt-4">
                      <MiniStat title="Área" value="48 m²" sub="estimada" />
                      <MiniStat title="Potencia" value="7.9 kWp" sub="recomendada" />
                      <MiniStat title="Ahorro" value="Bs 6,120/año" sub="estimado" />
                      <MiniStat title="ROI" value="4.6 años" sub="aprox." />
                    </div>

                    <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-xs font-black uppercase tracking-widest text-white/60">
                            Marketplace
                          </div>
                          <div className="mt-1 text-lg font-black">Instaladores verificados</div>
                          <div className="mt-1 text-sm text-slate-300">
                            Compara fichas, experiencia y servicios.
                          </div>
                        </div>
                        <div className="flex items-center gap-1 text-amber-300 font-black">
                          <Star className="w-4 h-4 fill-current" /> 4.8
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-xs font-black uppercase tracking-widest text-white/60">
                            Verificación
                          </div>
                          <div className="mt-1 text-lg font-black">Documentos + revisión</div>
                          <div className="mt-1 text-sm text-slate-300">
                            NIT, CI, certificaciones y respaldo.
                          </div>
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
            </div>
          </div>

          <div className="mt-14 flex flex-col items-center gap-2 text-white/60 text-xs font-black uppercase tracking-widest animate-bounce">
            Explorar
            <ChevronDown className="w-4 h-4" />
          </div>
        </div>
      </section>

      {/* STATS */}
      <section ref={statsRef} className="pb-10">
        <div className="max-w-6xl mx-auto px-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard value="1 clic" label="para iniciar el análisis" />
          <StatCard value="IA + GIS" label="detección y cálculo integrados" />
          <StatCard value="ROI" label="estimación económica inmediata" />
          <StatCard value="Marketplace" label="instaladores y productos" />
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="py-20 border-t border-white/5">
        <div className="max-w-6xl mx-auto px-6">
          <HeaderBlock
            eyebrow="Cómo funciona"
            title="Del mapa al cálculo, sin fricción"
            subtitle="Un flujo simple, visual y accionable para convertir el interés en decisión."
          />

          <div className="grid md:grid-cols-3 gap-6 mt-12">
            {[
              {
                icon: <Globe className="w-5 h-5" />,
                title: '1) Elige tu techo',
                text: 'Un solo clic sobre el mapa prepara el análisis geoespacial.',
              },
              {
                icon: <Bolt className="w-5 h-5" />,
                title: '2) Estimamos energía y ROI',
                text: 'Calculamos potencia, producción anual, ahorro y retorno estimado.',
              },
              {
                icon: <ShieldCheck className="w-5 h-5" />,
                title: '3) Cotiza con instaladores',
                text: 'Compara empresas verificadas y continúa el flujo comercial.',
              },
            ].map((item, i) => (
              <StepCard
                key={item.title}
                ref={(el) => (featureCardsRef.current[i] = el)}
                icon={item.icon}
                title={item.title}
                text={item.text}
              />
            ))}
          </div>
        </div>
      </section>

      {/* STORYTELLING */}
      <section ref={storySectionRef} className="py-8 border-t border-white/5">
        <div className="max-w-6xl mx-auto px-6 grid lg:grid-cols-[0.95fr_1.05fr] gap-10 min-h-screen items-start">
          <div className="lg:sticky lg:top-24">
            <div className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-300">
              Experiencia premium
            </div>
            <h2 className="mt-3 text-3xl md:text-5xl font-black tracking-tight leading-[1.02]">
              La landing explica el sistema mientras el usuario avanza.
            </h2>
            <p className="mt-4 text-slate-300 max-w-xl">
              Esta sección agrega una sensación más cinematográfica: el bloque se fija, el contenido
              cambia con el scroll y la página se siente más viva sin meterse todavía a 3D pesado.
            </p>

            <div
              ref={storyVisualRef}
              className="relative mt-8 h-[360px] rounded-[2.2rem] border border-white/10 bg-[#08101d] overflow-hidden"
            >
              <div className="absolute inset-0 opacity-25 landing-grid" />
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_15%,rgba(251,191,36,0.24),transparent_22%),radial-gradient(circle_at_22%_75%,rgba(34,211,238,0.14),transparent_20%),linear-gradient(180deg,#07101d_0%,#050913_100%)]" />
              <div className="absolute top-[18%] left-1/2 -translate-x-1/2 w-40 h-40 rounded-full border border-amber-300/20 bg-amber-300/10 blur-sm" />
              <div className="absolute inset-x-0 top-[22%] flex justify-center">
                <div className="w-[220px] h-[120px] rounded-[1.6rem] border-2 border-amber-400/90 bg-amber-300/12 shadow-[0_0_30px_rgba(251,191,36,0.18)]" />
              </div>

              <div className="absolute bottom-8 left-8 right-8 grid grid-cols-3 gap-3">
                <MiniChip icon={<Sparkles className="w-4 h-4" />} text="IA" />
                <MiniChip icon={<BarChart3 className="w-4 h-4" />} text="ROI" />
                <MiniChip icon={<SunMedium className="w-4 h-4" />} text="Solar" />
              </div>
            </div>
          </div>

          <div className="relative h-[2100px]">
            <div ref={storyTrackRef} className="space-y-14 pt-24">
              {[
                {
                  title: 'Selecciona el techo',
                  text: 'El usuario interactúa con el mapa satelital y marca la superficie sobre la cual quiere realizar el análisis.',
                },
                {
                  title: 'IA detecta el polígono',
                  text: 'El backend procesa el clic, ejecuta la inferencia y devuelve una geometría utilizable para cálculo.',
                },
                {
                  title: 'Calcula viabilidad',
                  text: 'Se estiman potencia, ahorro anual, retorno de inversión y métricas relevantes para toma de decisión.',
                },
                {
                  title: 'Conecta con instaladores',
                  text: 'El flujo puede continuar dentro del marketplace con empresas verificadas y productos vinculados.',
                },
              ].map((item, i) => (
                <div
                  key={item.title}
                  ref={(el) => (storyCardsRef.current[i] = el)}
                  className="rounded-[2rem] border border-white/10 bg-white/5 backdrop-blur-lg p-8 md:p-10 max-w-2xl ml-auto"
                >
                  <div className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-300">
                    Paso {String(i + 1).padStart(2, '0')}
                  </div>
                  <h3 className="mt-3 text-2xl md:text-4xl font-black tracking-tight">{item.title}</h3>
                  <p className="mt-3 text-slate-300 leading-relaxed">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* TRUST */}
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
              text="Carga NIT, CI y respaldos. El administrador aprueba o rechaza con observaciones."
            />
            <FeatureCard
              icon={<ShieldCheck className="w-5 h-5" />}
              title="RLS + RPC"
              text="El frontend no puede alterar productos ajenos ni auto-aprobar instaladores fuera del flujo seguro."
            />
            <FeatureCard
              icon={<Timer className="w-5 h-5" />}
              title="Protecciones"
              text="Puedes complementar el sistema con rate-limit y validaciones adicionales para reducir spam."
            />
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 border-t border-white/5">
        <div className="max-w-6xl mx-auto px-6">
          <div
            ref={ctaRef}
            className="rounded-[2.5rem] border border-white/10 bg-gradient-to-br from-amber-500/15 to-white/0 p-6 md:p-10 lg:p-14 overflow-hidden relative"
          >
            <div className="absolute -top-24 -right-24 w-[380px] h-[380px] bg-amber-500/10 blur-[90px] rounded-full" />

            <div className="max-w-2xl relative z-10">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10 text-amber-300 text-xs font-black uppercase tracking-widest">
                <Bolt className="w-4 h-4" /> Empieza hoy
              </div>

              <h3 className="mt-6 text-3xl md:text-4xl font-black tracking-tight">
                Haz tu primera simulación en el mapa
              </h3>

              <p className="mt-3 text-slate-300">
                Y si eres empresa instaladora, postula con verificación documental y entra al ecosistema.
              </p>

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
                <span className="inline-flex items-center gap-2">
                  <Star className="w-4 h-4 fill-current text-amber-300" /> Scroll premium
                </span>
                <span className="inline-flex items-center gap-2">
                  <CreditCardIcon /> Marketplace
                </span>
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4" /> Seguridad fuerte
                </span>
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
  subtitle,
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

const StepCard = React.forwardRef<
  HTMLDivElement,
  { icon: React.ReactNode; title: string; text: string }
>(({ icon, title, text }, ref) => (
  <div
    ref={ref}
    className="rounded-[2rem] border border-white/10 bg-white/5 p-8 hover:bg-white/10 transition-all"
  >
    <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/20 flex items-center justify-center text-amber-300">
      {icon}
    </div>
    <div className="mt-5 text-xl font-black">{title}</div>
    <div className="mt-2 text-slate-300">{text}</div>
  </div>
));
StepCard.displayName = 'StepCard';

const FeatureCard = ({
  icon,
  title,
  text,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
}) => (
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

const MiniStat = ({
  title,
  value,
  sub,
}: {
  title: string;
  value: string;
  sub: string;
}) => (
  <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
    <div className="text-[10px] font-black uppercase tracking-widest text-white/60">{title}</div>
    <div className="mt-2 text-2xl font-black">{value}</div>
    <div className="mt-1 text-xs text-slate-300">{sub}</div>
  </div>
);

const StatCard = ({ value, label }: { value: string; label: string }) => (
  <div className="landing-stat-card rounded-[1.8rem] border border-white/10 bg-white/[0.04] backdrop-blur-lg p-6">
    <div className="text-3xl md:text-4xl font-black tracking-tight text-white">{value}</div>
    <div className="mt-2 text-sm text-slate-400 font-medium">{label}</div>
  </div>
);

const MiniChip = ({ icon, text }: { icon: React.ReactNode; text: string }) => (
  <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center flex flex-col items-center justify-center gap-1">
    <div className="text-amber-300">{icon}</div>
    <div className="text-[10px] uppercase tracking-[0.18em] text-slate-300 font-black">{text}</div>
  </div>
);

const CreditCardIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="text-white/60"
  >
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