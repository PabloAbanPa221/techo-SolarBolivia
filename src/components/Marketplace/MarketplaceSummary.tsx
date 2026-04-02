
import React from 'react';
import { motion } from 'framer-motion';
import { Maximize2, Zap, DollarSign } from 'lucide-react';
import { useSolarStore } from '../../store/useSolarStore';

export const MarketplaceSummary: React.FC = () => {
  const { results, selectedRoof } = useSolarStore();

  if (!results || !selectedRoof) return null;

  return (
    <motion.div 
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="bg-slate-900 text-white p-6 rounded-[2.5rem] border border-white/5 shadow-2xl flex flex-wrap items-center justify-between gap-6"
    >
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 bg-amber-500 rounded-2xl flex items-center justify-center shadow-lg shadow-amber-500/20">
          <Zap className="text-slate-900 w-6 h-6 fill-current" />
        </div>
        <div>
          <h4 className="text-xs font-black text-slate-500 uppercase tracking-[0.2em]">Tu potencial</h4>
          <p className="text-lg font-black">{results.kwp} kWp <span className="text-slate-500 font-medium">Instalables</span></p>
        </div>
      </div>

      <div className="flex gap-8">
        <SummaryItem icon={<Maximize2 className="w-4 h-4" />} label="Área" value={`${Math.round(selectedRoof.area)} m²`} />
        <SummaryItem icon={<DollarSign className="w-4 h-4 text-emerald-500" />} label="Ahorro Est." value={`Bs ${results.savingsBs}/año`} />
      </div>
    </motion.div>
  );
};

const SummaryItem = ({ icon, label, value }: any) => (
  <div className="flex items-center gap-3">
    <div className="text-slate-600">{icon}</div>
    <div>
      <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">{label}</span>
      <span className="text-sm font-bold">{value}</span>
    </div>
  </div>
);
