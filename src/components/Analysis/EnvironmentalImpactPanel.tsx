import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Fuel,
  Trees,
  CloudSun,
  TrendingUp,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ShieldCheck,
  BatteryCharging,
} from 'lucide-react';
import { SolarResult } from '../../types';

type Props = {
  results: SolarResult;
  onSequenceDone?: () => void;
};

type Stage = 0 | 1 | 2 | 3 | 4 | 5;
type ImpactTab = 'fuel' | 'trees' | 'co2' | 'net';

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

const CountUp: React.FC<{
  value: number;
  duration?: number;
  decimals?: number;
  suffix?: string;
}> = ({ value, duration = 1.2, decimals = 0, suffix = '' }) => {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let frame = 0;
    const totalFrames = Math.max(1, Math.round(duration * 60));
    let raf = 0;

    const step = () => {
      frame += 1;
      const p = Math.min(frame / totalFrames, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(value * eased);
      if (p < 1) raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return (
    <>
      {display.toLocaleString(undefined, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })}
      {suffix}
    </>
  );
};

const StageShell: React.FC<{
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  eyebrow?: string;
  children: React.ReactNode;
}> = ({ title, subtitle, icon, eyebrow = 'Impacto logrado', children }) => (
  <motion.div
    initial={{ opacity: 0, y: 18, scale: 0.985 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    exit={{ opacity: 0, y: -18, scale: 0.99 }}
    transition={{ duration: 0.45 }}
    className="bg-white dark:bg-slate-900 rounded-[3.25rem] border border-slate-200 dark:border-slate-800 shadow-[0_35px_80px_-30px_rgba(0,0,0,0.35)] p-5 sm:p-6 md:p-10"
  >
    <div className="flex items-center gap-4 mb-8">
      <div className="w-16 h-16 rounded-[1.6rem] bg-gradient-to-br from-amber-100 to-emerald-100 dark:from-slate-800 dark:to-slate-800 flex items-center justify-center text-amber-600 shadow-inner">
        {icon}
      </div>

      <div>
        <div className="text-[11px] font-black uppercase tracking-[0.35em] text-slate-400">
          {eyebrow}
        </div>
        <div className="text-3xl md:text-4xl font-black tracking-tight text-slate-900 dark:text-white leading-tight">
          {title}
        </div>
        <div className="text-sm md:text-base text-slate-500 font-medium mt-1.5 max-w-3xl">
          {subtitle}
        </div>
      </div>
    </div>

    {children}
  </motion.div>
);

const FuelStage: React.FC<{ liters: number }> = ({ liters }) => {
  const fillPct = clamp((liters / 5000) * 100, 8, 100);

  return (
    <StageShell
      title="Gasolina equivalente evitada"
      subtitle="Tu generación solar desplaza consumo fósil. Esta animación muestra el equivalente en combustible que ya no tendría que usarse."
      icon={<Fuel className="w-7 h-7" />}
    >
      <div className="grid grid-cols-1 xl:grid-cols-[260px_minmax(0,1fr)] gap-10 xl:gap-12 items-center">
        <div className="flex justify-center">
          <div className="relative w-40 h-80 rounded-[2.4rem] border-[5px] border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 overflow-hidden shadow-inner">
            <motion.div
              initial={{ height: 0 }}
              animate={{ height: `${fillPct}%` }}
              transition={{ duration: 1.6, ease: 'easeOut' }}
              className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-amber-500 via-yellow-400 to-yellow-200"
            />
            <div className="absolute inset-0 flex items-center justify-center text-slate-800 dark:text-slate-100 font-black text-3xl">
              {Math.round(fillPct)}%
            </div>
            <div className="absolute top-4 left-1/2 -translate-x-1/2 w-16 h-4 rounded-full bg-slate-200 dark:bg-slate-700" />
          </div>
        </div>

        <div className="min-w-0 space-y-5">
          <div className="leading-none">
            <div className="text-6xl xl:text-8xl font-black tracking-tight text-slate-900 dark:text-white break-words">
              <CountUp value={liters} duration={1.5} decimals={0} />
            </div>
            <div className="text-5xl xl:text-7xl font-black tracking-tight text-slate-900 dark:text-white mt-1">
              L
            </div>
          </div>

          <div className="text-base xl:text-lg text-slate-500 font-medium leading-relaxed max-w-2xl">
            Una forma más intuitiva de explicar al usuario el impacto de su sistema: en vez de solo hablar de CO₂, se traduce a litros de combustible fósil evitados.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="rounded-[1.75rem] bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 p-5">
              <div className="text-[10px] font-black uppercase tracking-[0.25em] text-slate-400">
                Lectura rápida
              </div>
              <div className="mt-2 text-xl font-black text-slate-900 dark:text-white">
                Impacto visible y tangible
              </div>
            </div>

            <div className="rounded-[1.75rem] bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 p-5">
              <div className="text-[10px] font-black uppercase tracking-[0.25em] text-slate-400">
                Mensaje
              </div>
              <div className="mt-2 text-xl font-black text-slate-900 dark:text-white">
                Menos fósiles, más autonomía
              </div>
            </div>
          </div>
        </div>
      </div>
    </StageShell>
  );
};

const TreesStage: React.FC<{ trees: number }> = ({ trees }) => {
  const visualTrees = clamp(Math.round(trees / 2), 3, 18);

  return (
    <StageShell
      title="Árboles equivalentes"
      subtitle="Como si estuvieras construyendo un pequeño bosque con el beneficio ambiental neto de tu instalación."
      icon={<Trees className="w-7 h-7" />}
    >
      <div className="space-y-8">
        <div className="rounded-[2.75rem] bg-gradient-to-b from-emerald-50 to-lime-100 dark:from-slate-950 dark:to-slate-900 border border-emerald-100 dark:border-slate-800 p-8 min-h-[280px]">
          <div className="grid grid-cols-3 md:grid-cols-6 gap-5">
            {Array.from({ length: visualTrees }).map((_, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, scale: 0.45, y: 18 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.36, delay: i * 0.07 }}
                className="flex flex-col items-center justify-end"
              >
                <div className="relative w-20 h-24 flex items-end justify-center">
                  <div className="absolute top-2 w-10 h-10 bg-emerald-500 rounded-full" />
                  <div className="absolute top-4 left-3 w-8 h-8 bg-emerald-600 rounded-full" />
                  <div className="absolute top-4 right-3 w-8 h-8 bg-emerald-600 rounded-full" />
                  <div className="absolute top-9 w-14 h-14 bg-emerald-700 rounded-[1.4rem]" />
                  <div className="absolute bottom-0 w-3 h-10 bg-amber-700 rounded-full" />
                </div>
              </motion.div>
            ))}
          </div>
        </div>

        <div className="text-center">
          <div className="text-4xl sm:text-6xl md:text-8xl font-black tracking-tight text-slate-900 dark:text-white leading-none">
            <CountUp value={trees} duration={1.25} decimals={1} />
          </div>
          <div className="mt-3 text-lg text-slate-500 font-medium">
            Equivalencia ambiental neta durante la vida útil del sistema.
          </div>
        </div>
      </div>
    </StageShell>
  );
};

const Co2Stage: React.FC<{ annualKg: number }> = ({ annualKg }) => {
  const puffCount = clamp(Math.round(annualKg / 120), 5, 14);

  return (
    <StageShell
      title="CO₂ anual evitado"
      subtitle="Reducción estimada de emisiones año tras año por sustituir energía convencional con generación solar."
      icon={<CloudSun className="w-7 h-7" />}
    >
      <div className="space-y-8">
        <div className="rounded-[2.75rem] bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 min-h-[280px] flex items-center justify-center gap-3 overflow-hidden">
          {Array.from({ length: puffCount }).map((_, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0.9, y: 10, scale: 0.85 }}
              animate={{
                opacity: [0.85, 0.4, 0.1],
                y: [-4, -20, -38],
                scale: [1, 1.18, 1.32]
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                delay: i * 0.14,
                ease: 'easeOut'
              }}
              className="w-8 h-8 md:w-10 md:h-10 rounded-full bg-emerald-400/50"
            />
          ))}
        </div>

        <div className="text-center">
          <div className="text-4xl sm:text-6xl md:text-8xl font-black tracking-tight text-slate-900 dark:text-white leading-none">
            <CountUp value={annualKg} duration={1.25} decimals={1} /> kg
          </div>
          <div className="mt-3 text-lg text-slate-500 font-medium">
            Emisiones evitadas en un solo año de operación.
          </div>
        </div>
      </div>
    </StageShell>
  );
};

const NetStage: React.FC<{
  netKg: number;
  footprintKg: number;
}> = ({ netKg, footprintKg }) => {
  const pct = clamp((netKg / Math.max(netKg + footprintKg, 1)) * 100, 12, 100);

  return (
    <StageShell
      title="Beneficio neto a 25 años"
      subtitle="Incluso descontando la huella inicial de fabricación, el sistema conserva una ventaja ambiental contundente."
      icon={<TrendingUp className="w-7 h-7" />}
    >
      <div className="rounded-[2.75rem] bg-gradient-to-br from-slate-900 via-emerald-900 to-teal-900 text-white p-5 sm:p-6 md:p-10 min-h-[320px] flex flex-col justify-center shadow-[0_30px_70px_-20px_rgba(0,0,0,0.4)]">
        <div className="w-full h-6 rounded-full bg-white/10 overflow-hidden mb-8">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 1.5, ease: 'easeOut' }}
            className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-lime-300"
          />
        </div>

        <div className="text-4xl sm:text-6xl md:text-8xl font-black tracking-tight leading-none">
          <CountUp value={netKg} duration={1.45} decimals={1} /> kg
        </div>

        <div className="mt-5 text-lg text-white/80 font-medium max-w-3xl">
          Beneficio ambiental acumulado del sistema durante toda su vida útil.
        </div>

        <div className="mt-6 grid md:grid-cols-2 gap-4">
          <div className="rounded-[1.6rem] bg-white/8 border border-white/10 p-5">
            <div className="text-[10px] uppercase tracking-[0.25em] font-black text-white/50">
              Huella inicial
            </div>
            <div className="mt-2 text-2xl font-black">
              {footprintKg.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg CO₂
            </div>
          </div>

          <div className="rounded-[1.6rem] bg-white/8 border border-white/10 p-5">
            <div className="text-[10px] uppercase tracking-[0.25em] font-black text-white/50">
              Balance final
            </div>
            <div className="mt-2 text-2xl font-black">
              {Math.round(pct)}% de impacto favorable
            </div>
          </div>
        </div>
      </div>
    </StageShell>
  );
};

const ImpactMiniCard: React.FC<{
  title: string;
  value: string;
  subtitle: string;
  active?: boolean;
  icon: React.ReactNode;
  onClick?: () => void;
}> = ({ title, value, subtitle, active = false, icon, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`text-left rounded-[2rem] border p-5 transition-all w-full ${
      active
        ? 'bg-slate-900 text-white border-slate-900 shadow-[0_20px_40px_-20px_rgba(0,0,0,0.45)]'
        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-amber-300 dark:hover:border-slate-700'
    }`}
  >
    <div className="flex items-start justify-between gap-3">
      <div>
        <div className={`text-[10px] font-black uppercase tracking-[0.25em] ${active ? 'text-white/60' : 'text-slate-400'}`}>
          {title}
        </div>
        <div className={`mt-2 text-2xl font-black tracking-tight ${active ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
          {value}
        </div>
        <div className={`mt-2 text-sm font-medium ${active ? 'text-white/70' : 'text-slate-500'}`}>
          {subtitle}
        </div>
      </div>

      <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${active ? 'bg-white/10 text-white' : 'bg-amber-50 dark:bg-slate-800 text-amber-600'}`}>
        {icon}
      </div>
    </div>
  </button>
);

const PremiumHighlights: React.FC = () => (
  <div className="grid md:grid-cols-3 gap-4">
    <div className="rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
      <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-slate-800 flex items-center justify-center text-amber-600 mb-4">
        <Sparkles className="w-5 h-5" />
      </div>
      <div className="text-lg font-black text-slate-900 dark:text-white">Resumen premium</div>
      <div className="mt-2 text-sm text-slate-500 font-medium">
        Presentación más aspiracional, tipo Apple Energy, para que el usuario perciba valor y modernidad.
      </div>
    </div>

    <div className="rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
      <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-slate-800 flex items-center justify-center text-emerald-600 mb-4">
        <BatteryCharging className="w-5 h-5" />
      </div>
      <div className="text-lg font-black text-slate-900 dark:text-white">Lectura inmediata</div>
      <div className="mt-2 text-sm text-slate-500 font-medium">
        El impacto deja de ser abstracto y se vuelve una historia visual entendible en segundos.
      </div>
    </div>

    <div className="rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
      <div className="w-11 h-11 rounded-2xl bg-sky-50 dark:bg-slate-800 flex items-center justify-center text-sky-600 mb-4">
        <ShieldCheck className="w-5 h-5" />
      </div>
      <div className="text-lg font-black text-slate-900 dark:text-white">Credibilidad técnica</div>
      <div className="mt-2 text-sm text-slate-500 font-medium">
        Mantiene la narrativa visual, pero conserva métricas concretas para sustentar la propuesta.
      </div>
    </div>
  </div>
);

export const EnvironmentalImpactPanel: React.FC<Props> = ({ results, onSequenceDone }) => {
  const gasoline = Number(results.gasolineEquivalentLiters ?? 0);
  const trees = Number(results.treesEquivalent ?? 0);
  const annualCo2 = Number(results.co2AvoidedAnnualKg ?? 0);
  const netCo2 = Number(results.netCo2Benefit25yKg ?? 0);
  const footprint = Number(results.carbonFootprintInitialKg ?? 0);

  const [stage, setStage] = useState<Stage>(0);
  const [sequenceFinished, setSequenceFinished] = useState(false);
  const [selectedTab, setSelectedTab] = useState<ImpactTab>('fuel');

  const sequence = useMemo(
    () => [
      1000, // intro
      2400, // fuel
      2400, // trees
      2400, // co2
      2600, // net
    ],
    []
  );

  useEffect(() => {
    setStage(0);
    setSequenceFinished(false);
    setSelectedTab('fuel');

    const timers: number[] = [];

    timers.push(window.setTimeout(() => setStage(1), sequence[0]));
    timers.push(window.setTimeout(() => setStage(2), sequence[0] + sequence[1]));
    timers.push(window.setTimeout(() => setStage(3), sequence[0] + sequence[1] + sequence[2]));
    timers.push(window.setTimeout(() => setStage(4), sequence[0] + sequence[1] + sequence[2] + sequence[3]));
    timers.push(
      window.setTimeout(() => {
        setStage(5);
        setSequenceFinished(true);
        onSequenceDone?.();
      }, sequence[0] + sequence[1] + sequence[2] + sequence[3] + sequence[4])
    );

    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [sequence, onSequenceDone, gasoline, trees, annualCo2, netCo2, footprint]);

  const nextTab = () => {
    const order: ImpactTab[] = ['fuel', 'trees', 'co2', 'net'];
    const idx = order.indexOf(selectedTab);
    setSelectedTab(order[(idx + 1) % order.length]);
  };

  const prevTab = () => {
    const order: ImpactTab[] = ['fuel', 'trees', 'co2', 'net'];
    const idx = order.indexOf(selectedTab);
    setSelectedTab(order[(idx - 1 + order.length) % order.length]);
  };

  const renderSelectedDetail = () => {
    if (selectedTab === 'fuel') return <FuelStage liters={gasoline} />;
    if (selectedTab === 'trees') return <TreesStage trees={trees} />;
    if (selectedTab === 'co2') return <Co2Stage annualKg={annualCo2} />;
    return <NetStage netKg={netCo2} footprintKg={footprint} />;
  };

  return (
    <div className="space-y-8">
      <PremiumHighlights />

      <div className="rounded-[3rem] bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white p-5 sm:p-6 md:p-10 shadow-[0_40px_90px_-30px_rgba(0,0,0,0.55)] border border-white/10">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
          <div>
            <div className="text-[11px] font-black uppercase tracking-[0.35em] text-white/50">
              Environmental Storyboard
            </div>
            <div className="mt-2 text-4xl md:text-5xl font-black tracking-tight leading-tight">
              Impacto ambiental de tu sistema
            </div>
            <div className="mt-3 text-base md:text-lg text-white/70 font-medium max-w-3xl">
              
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={prevTab}
              disabled={!sequenceFinished}
              className="w-12 h-12 rounded-2xl border border-white/10 bg-white/5 flex items-center justify-center disabled:opacity-35"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={nextTab}
              disabled={!sequenceFinished}
              className="w-12 h-12 rounded-2xl border border-white/10 bg-white/5 flex items-center justify-center disabled:opacity-35"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {stage === 0 && (
          <motion.div
            key="intro"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14 }}
            transition={{ duration: 0.45 }}
            className="bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-[3rem] p-5 sm:p-6 md:p-10 shadow-[0_25px_60px_-20px_rgba(16,185,129,0.45)]"
          >
            <div className="flex items-center gap-3 mb-3">
              <CheckCircle2 className="w-6 h-6" />
              <div className="text-[11px] font-black uppercase tracking-[0.35em] opacity-85">
                Análisis completado
              </div>
            </div>

            <div className="text-3xl md:text-4xl font-black tracking-tight leading-tight">
              Calculando el impacto ambiental de tu sistema solar...
            </div>

            <div className="mt-3 text-base md:text-lg opacity-90 font-medium">
              Traduciendo el ahorro energético a equivalencias visuales de alto impacto para el usuario final.
            </div>
          </motion.div>
        )}

        {stage === 1 && <FuelStage key="fuel" liters={gasoline} />}
        {stage === 2 && <TreesStage key="trees" trees={trees} />}
        {stage === 3 && <Co2Stage key="co2" annualKg={annualCo2} />}
        {stage === 4 && <NetStage key="net" netKg={netCo2} footprintKg={footprint} />}
      </AnimatePresence>

      {sequenceFinished && (
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-8"
        >
          <div className="bg-white dark:bg-slate-900 rounded-[3rem] border border-slate-200 dark:border-slate-800 shadow-[0_30px_70px_-25px_rgba(0,0,0,0.25)] p-6 md:p-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-900/20 flex items-center justify-center text-emerald-600">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <div className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400">
                  Impacto ambiental fijo
                </div>
                <div className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">
                  La secuencia terminó y ahora puedes revisar todo con calma
                </div>
              </div>
            </div>

            <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4">
              <ImpactMiniCard
                title="Gasolina"
                value={`${gasoline.toLocaleString(undefined, { maximumFractionDigits: 0 })} L`}
                subtitle="Combustible evitado"
                icon={<Fuel className="w-5 h-5" />}
                active={selectedTab === 'fuel'}
                onClick={() => setSelectedTab('fuel')}
              />

              <ImpactMiniCard
                title="Árboles"
                value={trees.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                subtitle="Equivalencia ambiental"
                icon={<Trees className="w-5 h-5" />}
                active={selectedTab === 'trees'}
                onClick={() => setSelectedTab('trees')}
              />

              <ImpactMiniCard
                title="CO₂ anual"
                value={`${annualCo2.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg`}
                subtitle="Reducción por año"
                icon={<CloudSun className="w-5 h-5" />}
                active={selectedTab === 'co2'}
                onClick={() => setSelectedTab('co2')}
              />

              <ImpactMiniCard
                title="Beneficio neto"
                value={`${netCo2.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg`}
                subtitle="Balance a 25 años"
                icon={<TrendingUp className="w-5 h-5" />}
                active={selectedTab === 'net'}
                onClick={() => setSelectedTab('net')}
              />
            </div>
          </div>

          {renderSelectedDetail()}
        </motion.div>
      )}
    </div>
  );
};

export default EnvironmentalImpactPanel;