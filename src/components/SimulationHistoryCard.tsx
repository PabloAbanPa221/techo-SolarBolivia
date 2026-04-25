// src/components/SimulationHistoryCard.tsx
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Zap,
  TrendingUp,
  Leaf,
  DollarSign,
  MapPin,
  Calendar,
  Sun,
  X,
  FileDown,
  Loader2,
  BarChart3,
  Wallet,
  Clock,
  MessageCircle,
  ExternalLink,
} from 'lucide-react';
import { QuoteHistory } from '../types';

interface Props {
  quote: QuoteHistory;
  index: number;
}

const categoryLabel: Record<string, string> = {
  residential: 'Residencial',
  commercial: 'Comercial',
  industrial: 'Industrial',
};

const categoryColor: Record<string, string> = {
  residential: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  commercial: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  industrial: 'bg-purple-500/10 text-purple-600 dark:text-purple-400',
};

function fmt(n: number | null | undefined, decimals = 1): string {
  if (n == null) return '—';
  return n.toLocaleString('es-BO', { maximumFractionDigits: decimals });
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('es-BO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

// ── Modal de reporte completo ─────────────────────────────────────────────────
const ReportModal: React.FC<{ quote: QuoteHistory; onClose: () => void }> = ({
  quote,
  onClose,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [dlError, setDlError] = useState<string | null>(null);
  const r = quote.result;

  const handleDownloadPdf = async () => {
    const apiUrl = (import.meta.env.VITE_ROOF_API_URL as string) ?? '';
    if (!apiUrl) {
      setDlError('No está configurada la URL del backend (VITE_ROOF_API_URL).');
      return;
    }
    setDownloading(true);
    setDlError(null);
    try {
      const url = `${apiUrl}/quotes/${encodeURIComponent(quote.id)}/pdf?token=${encodeURIComponent(
        quote.publicToken
      )}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roof_image_base64: null }),
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(`Error ${res.status}: ${txt || 'No se pudo generar el PDF'}`);
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `cotizacion_${quote.id}.pdf`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(objUrl);
      }, 1000);
    } catch (e: any) {
      setDlError(e?.message ?? 'No se pudo descargar el PDF.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[6000] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
        onClick={onClose}
      />

      <motion.div
        initial={{ scale: 0.93, opacity: 0, y: 16 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.93, opacity: 0, y: 16 }}
        transition={{ type: 'spring', stiffness: 280, damping: 22 }}
        className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-[2rem] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-8 py-5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-amber-500/10 rounded-xl flex items-center justify-center">
              <Sun className="w-5 h-5 text-amber-500" />
            </div>
            <div>
              <div className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-0.5">
                Reporte de simulación
              </div>
              <div className="font-black text-slate-900 dark:text-white text-sm">
                {categoryLabel[quote.category ?? 'residential'] ?? quote.category}
                {quote.leadCity ? ` · ${quote.leadCity}` : ''}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-8 space-y-6 max-h-[70vh] overflow-y-auto">

          {/* Datos básicos */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <InfoChip
              icon={<Calendar className="w-3.5 h-3.5 text-slate-400" />}
              label="Fecha"
              value={fmtDate(quote.createdAt)}
            />
            <InfoChip
              icon={<MapPin className="w-3.5 h-3.5 text-slate-400" />}
              label="Área analizada"
              value={`${fmt(quote.areaM2)} m²`}
            />
            {quote.consumptionKwhMonth != null && quote.consumptionKwhMonth > 0 && (
              <InfoChip
                icon={<Zap className="w-3.5 h-3.5 text-slate-400" />}
                label="Consumo mensual"
                value={`${fmt(quote.consumptionKwhMonth, 0)} kWh`}
              />
            )}
            {quote.billBsMonth != null && quote.billBsMonth > 0 && (
              <InfoChip
                icon={<Wallet className="w-3.5 h-3.5 text-slate-400" />}
                label="Factura mensual"
                value={`Bs ${fmt(quote.billBsMonth, 0)}`}
              />
            )}
          </div>

          {/* Resultados principales */}
          {r ? (
            <>
              <div>
                <div className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-500 mb-3">
                  Resultados del sistema
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <ResultCard
                    icon={<Zap className="w-4 h-4 text-amber-500" />}
                    label="Potencia sistema"
                    value={`${fmt(r.kwp)} kWp`}
                    highlight
                  />
                  <ResultCard
                    icon={<BarChart3 className="w-4 h-4 text-blue-500" />}
                    label="Generación anual"
                    value={`${fmt(r.annualKwh, 0)} kWh`}
                  />
                  <ResultCard
                    icon={<TrendingUp className="w-4 h-4 text-emerald-500" />}
                    label="Ahorro anual"
                    value={`Bs ${fmt(r.savingsBsYear, 0)}`}
                  />
                  <ResultCard
                    icon={<Leaf className="w-4 h-4 text-green-500" />}
                    label="CO₂ evitado"
                    value={
                      r.co2AvoidedAnnualKg != null
                        ? `${fmt(r.co2AvoidedAnnualKg / 1000)} t/año`
                        : '—'
                    }
                  />
                </div>
              </div>

              <div>
                <div className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400 mb-3">
                  Análisis financiero
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <FinanceRow
                    icon={<DollarSign className="w-4 h-4 text-slate-500" />}
                    label="Costo estimado sistema"
                    value={`Bs ${fmt(r.estimatedCostBs, 0)}`}
                  />
                  <FinanceRow
                    icon={<Clock className="w-4 h-4 text-slate-500" />}
                    label="Retorno de inversión"
                    value={r.roiYears != null ? `${fmt(r.roiYears)} años` : '—'}
                  />
                  {r.vanBs != null && (
                    <FinanceRow
                      icon={<TrendingUp className="w-4 h-4 text-slate-500" />}
                      label="VAN (25 años)"
                      value={`Bs ${fmt(r.vanBs, 0)}`}
                    />
                  )}
                  {r.tirPct != null && (
                    <FinanceRow
                      icon={<BarChart3 className="w-4 h-4 text-slate-500" />}
                      label="TIR"
                      value={`${fmt(r.tirPct, 1)} %`}
                    />
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-6 text-center text-slate-400 text-sm font-medium">
              No hay resultados calculados para esta simulación.
            </div>
          )}

          {/* Error descarga */}
          {dlError && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm font-medium">
              {dlError}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-8 py-5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row gap-3">
          <button
            onClick={handleDownloadPdf}
            disabled={downloading}
            className="flex-1 flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 text-slate-900 font-black py-3 px-6 rounded-xl transition-all hover:scale-[1.02] disabled:opacity-60 disabled:cursor-not-allowed text-sm"
          >
            {downloading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileDown className="w-4 h-4" />
            )}
            {downloading ? 'Generando PDF…' : 'Descargar PDF'}
          </button>

          {quote.publicToken && (
            <a
              href={`/#/seguimiento/${quote.publicToken}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black py-3 px-5 rounded-xl transition-all hover:scale-[1.02] text-sm"
            >
              <MessageCircle className="w-4 h-4" />
              Chat seguimiento
              <ExternalLink className="w-3.5 h-3.5 opacity-60" />
            </a>
          )}

          <button
            onClick={onClose}
            className="sm:w-auto flex items-center justify-center gap-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold py-3 px-5 rounded-xl transition-colors text-sm"
          >
            Cerrar
          </button>
        </div>
      </motion.div>
    </div>
  );
};

// ── Sub-componentes del modal ─────────────────────────────────────────────────
const InfoChip: React.FC<{ icon: React.ReactNode; label: string; value: string }> = ({
  icon,
  label,
  value,
}) => (
  <div className="flex items-start gap-2 bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3">
    <div className="mt-0.5 shrink-0">{icon}</div>
    <div>
      <div className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-0.5">
        {label}
      </div>
      <div className="text-sm font-black text-slate-900 dark:text-white">{value}</div>
    </div>
  </div>
);

const ResultCard: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string;
  highlight?: boolean;
}> = ({ icon, label, value, highlight }) => (
  <div
    className={`rounded-xl p-4 ${
      highlight
        ? 'bg-amber-500/10 border border-amber-500/20'
        : 'bg-slate-50 dark:bg-slate-800/50'
    }`}
  >
    <div className="flex items-center gap-1.5 mb-2">
      {icon}
      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
        {label}
      </span>
    </div>
    <div className="text-base font-black text-slate-900 dark:text-white">{value}</div>
  </div>
);

const FinanceRow: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string;
}> = ({ icon, label, value }) => (
  <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-800/40 rounded-xl px-4 py-3">
    <div className="flex items-center gap-2">
      {icon}
      <span className="text-xs font-bold text-slate-500">{label}</span>
    </div>
    <span className="text-sm font-black text-slate-900 dark:text-white">{value}</span>
  </div>
);

// ── Tarjeta del historial ─────────────────────────────────────────────────────
const SimulationHistoryCard: React.FC<Props> = ({ quote, index }) => {
  const [modalOpen, setModalOpen] = useState(false);
  const r = quote.result;

  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: index * 0.06 }}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:border-amber-400/50 transition-all hover:shadow-lg hover:shadow-amber-500/5 group"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-amber-500/10 rounded-xl flex items-center justify-center shrink-0 group-hover:bg-amber-500/20 transition-colors">
              <Sun className="w-5 h-5 text-amber-500" />
            </div>
            <div>
              <span
                className={`inline-block text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full mb-1 ${
                  categoryColor[quote.category ?? 'residential']
                }`}
              >
                {categoryLabel[quote.category ?? 'residential'] ?? quote.category}
              </span>
              {quote.leadCity && (
                <div className="flex items-center gap-1 text-slate-400 text-xs">
                  <MapPin className="w-3 h-3" />
                  <span>{quote.leadCity}</span>
                </div>
              )}
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="flex items-center gap-1 text-slate-400 text-[11px] mb-2 justify-end">
              <Calendar className="w-3 h-3" />
              <span>{fmtDate(quote.createdAt)}</span>
            </div>
            {/* Botón que abre el modal en lugar de navegar */}
            <button
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-amber-500 hover:text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-1.5 rounded-lg transition-all"
            >
              Ver reporte
            </button>
          </div>
        </div>

        {/* Área / consumo */}
        <div className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          Techo analizado:{' '}
          <span className="font-bold text-slate-700 dark:text-slate-200">
            {fmt(quote.areaM2)} m²
          </span>
          {quote.consumptionKwhMonth != null && quote.consumptionKwhMonth > 0 && (
            <>
              {' · '}Consumo:{' '}
              <span className="font-bold text-slate-700 dark:text-slate-200">
                {fmt(quote.consumptionKwhMonth, 0)} kWh/mes
              </span>
            </>
          )}
        </div>

        {/* Métricas en miniatura */}
        {r ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Metric
              icon={<Zap className="w-4 h-4 text-amber-500" />}
              label="Sistema"
              value={`${fmt(r.kwp)} kWp`}
            />
            <Metric
              icon={<TrendingUp className="w-4 h-4 text-emerald-500" />}
              label="Ahorro/año"
              value={`Bs ${fmt(r.savingsBsYear, 0)}`}
            />
            <Metric
              icon={<DollarSign className="w-4 h-4 text-blue-500" />}
              label="ROI"
              value={r.roiYears != null ? `${fmt(r.roiYears)} años` : '—'}
            />
            <Metric
              icon={<Leaf className="w-4 h-4 text-green-500" />}
              label="CO₂ evitado"
              value={
                r.co2AvoidedAnnualKg != null
                  ? `${fmt(r.co2AvoidedAnnualKg / 1000)} t/año`
                  : '—'
              }
            />
          </div>
        ) : (
          <p className="text-xs text-slate-400 italic">
            Sin resultados calculados para esta simulación.
          </p>
        )}
      </motion.div>

      {/* Modal reporte completo + PDF */}
      <AnimatePresence>
        {modalOpen && (
          <ReportModal quote={quote} onClose={() => setModalOpen(false)} />
        )}
      </AnimatePresence>
    </>
  );
};

const Metric: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string;
}> = ({ icon, label, value }) => (
  <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3">
    <div className="flex items-center gap-1.5 mb-1">
      {icon}
      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
        {label}
      </span>
    </div>
    <div className="text-sm font-black text-slate-900 dark:text-white">{value}</div>
  </div>
);

export default SimulationHistoryCard;
