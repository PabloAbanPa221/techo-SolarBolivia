import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BarChart3,
  CheckCircle2,
  XCircle,
  Clock3,
  Filter,
  Download,
  Database,
  ShieldCheck,
  Layers3,
  Bot,
  Eye,
} from 'lucide-react';
import { useSolarStore } from '../../store/useSolarStore';
import {
  RoofFeedback,
  RoofFeedbackQualityTier,
  RoofFeedbackReviewStatus,
  RoofSource,
} from '../../types';
import FeedbackPreviewModal from './FeedbackPreviewModal';
import { approveFootprint } from '../../lib/api/roof';
import VerifiedRoofsMap from './VerifiedRoofsMap';
import { listVerifiedFootprints } from '../../lib/api/roof';
import { VerifiedRoofFootprint } from '../../types';

const FeedbackTrainingPanel: React.FC = () => {
  const {
    roofFeedbackItems,
    roofFeedbackMonthlyMetrics,
    roofFeedbackMonthlyByModel,
    datasetExportResult,
    isLoadingRoofFeedback,
    isReviewingRoofFeedback,
    isExportingTrainingDataset,
    loadRoofFeedbackAdmin,
    loadRoofFeedbackMonthlyMetrics,
    loadRoofFeedbackMonthlyByModel,
    reviewRoofFeedbackItem,
    exportRoofTrainingDataset,
  } = useSolarStore();

  const [filters, setFilters] = useState<{
    month?: string;
    review_status?: RoofFeedbackReviewStatus | '';
    quality_tier?: RoofFeedbackQualityTier | '';
    source_type?: RoofSource | '';
    approved_for_training?: '' | 'true' | 'false';
  }>({
    month: '',
    review_status: '',
    quality_tier: '',
    source_type: '',
    approved_for_training: '',
  });

  const [exportForm, setExportForm] = useState({
    name: '',
    notes: '',
    include_gold: true,
    include_silver: false,
    include_gold_candidate: true,
    only_approved_for_training: true,
    month: '',
    limit: 500,
    val_ratio: 0.15,
    test_ratio: 0.1,
  });

  const [toast, setToast] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<RoofFeedback | null>(null);
  const [verifiedItems, setVerifiedItems] = useState<VerifiedRoofFootprint[]>([]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2500);
  };

  useEffect(() => {
  void loadRoofFeedbackMonthlyMetrics();
  void loadRoofFeedbackMonthlyByModel();
  void loadRoofFeedbackAdmin({ limit: 100 });

  listVerifiedFootprints()
    .then((out) => setVerifiedItems(out.items ?? []))
    .catch(() => setVerifiedItems([]));
}, []);

  const latestMetrics = roofFeedbackMonthlyMetrics?.[0];

  const pendingCount = useMemo(
    () => roofFeedbackItems.filter((x) => x.review_status === 'pending').length,
    [roofFeedbackItems]
  );

  const goldCount = useMemo(
    () => roofFeedbackItems.filter((x) => x.quality_tier === 'gold').length,
    [roofFeedbackItems]
  );

  const manualCount = useMemo(
    () => roofFeedbackItems.filter((x) => x.source_type === 'manual').length,
    [roofFeedbackItems]
  );

  const handleApplyFilters = async () => {
    try {
      await loadRoofFeedbackAdmin({
        month: filters.month || undefined,
        review_status: (filters.review_status || undefined) as RoofFeedbackReviewStatus | undefined,
        quality_tier: (filters.quality_tier || undefined) as RoofFeedbackQualityTier | undefined,
        source_type: (filters.source_type || undefined) as RoofSource | undefined,
        approved_for_training:
          filters.approved_for_training === ''
            ? undefined
            : filters.approved_for_training === 'true',
        limit: 100,
      });
    } catch (e: any) {
      showToast(e?.message || 'No se pudo filtrar feedback');
    }
  };

  const handleReview = async (
    item: RoofFeedback,
    payload: {
      review_status: RoofFeedbackReviewStatus;
      quality_tier?: RoofFeedbackQualityTier;
      approved_for_training?: boolean;
      notes_admin?: string | null;
    }
  ) => {
    try {
      await reviewRoofFeedbackItem(item.id, payload);
      await loadRoofFeedbackAdmin({
        month: filters.month || undefined,
        review_status: (filters.review_status || undefined) as RoofFeedbackReviewStatus | undefined,
        quality_tier: (filters.quality_tier || undefined) as RoofFeedbackQualityTier | undefined,
        source_type: (filters.source_type || undefined) as RoofSource | undefined,
        approved_for_training:
          filters.approved_for_training === ''
            ? undefined
            : filters.approved_for_training === 'true',
        limit: 100,
      });
      await loadRoofFeedbackMonthlyMetrics();
      await loadRoofFeedbackMonthlyByModel();
      showToast('Muestra actualizada');
    } catch (e: any) {
      showToast(e?.message || 'No se pudo revisar la muestra');
    }
  };

  const handleApproveGoldAndPersist = async (item: RoofFeedback) => {
    try {
      await reviewRoofFeedbackItem(item.id, {
        review_status: 'approved',
        quality_tier: 'gold',
        approved_for_training: true,
      });

      const polygonGeoJSON =
        item.reviewed_polygon_geojson ||
        item.manual_polygon_geojson ||
        item.polygon_geojson;

      if (!polygonGeoJSON) {
        throw new Error('La muestra no tiene geometría para guardar como footprint verificado.');
      }

      await approveFootprint({
        feedback_id: item.id,
        lat: Number(item.lat ?? item.click_lat ?? 0),
        lng: Number(item.lng ?? item.click_lng ?? 0),
        area_m2: Number(item.area_m2 ?? 0),
        confidence: item.confidence ?? undefined,
        geojson: polygonGeoJSON,
        source_origin: item.source_type ?? 'unknown',
        model_version: item.model_version ?? 'v4',
      });

      await loadRoofFeedbackAdmin({
        month: filters.month || undefined,
        review_status: (filters.review_status || undefined) as RoofFeedbackReviewStatus | undefined,
        quality_tier: (filters.quality_tier || undefined) as RoofFeedbackQualityTier | undefined,
        source_type: (filters.source_type || undefined) as RoofSource | undefined,
        approved_for_training:
          filters.approved_for_training === ''
            ? undefined
            : filters.approved_for_training === 'true',
        limit: 100,
      });

      await loadRoofFeedbackMonthlyMetrics();
      await loadRoofFeedbackMonthlyByModel();

      const verified = await listVerifiedFootprints().catch(() => ({ items: [] }));
      setVerifiedItems(verified.items ?? []);

      setPreviewItem(null);
      showToast('Muestra aprobada como GOLD y guardada en techos verificados');
    } catch (e: any) {
      showToast(e?.message || 'No se pudo aprobar y persistir el footprint');
    }
  };

  const handleExport = async () => {
    try {
      if (!exportForm.name.trim()) {
        showToast('Pon un nombre al lote de exportación');
        return;
      }

      const out = await exportRoofTrainingDataset({
        name: exportForm.name.trim(),
        notes: exportForm.notes.trim() || undefined,
        include_gold: exportForm.include_gold,
        include_silver: exportForm.include_silver,
        include_gold_candidate: exportForm.include_gold_candidate,
        only_approved_for_training: exportForm.only_approved_for_training,
        month: exportForm.month || undefined,
        limit: Number(exportForm.limit || 500),
        val_ratio: Number(exportForm.val_ratio || 0.15),
        test_ratio: Number(exportForm.test_ratio || 0.1),
      });

      showToast(`Dataset exportado: ${out.total_items} muestras`);
    } catch (e: any) {
      showToast(e?.message || 'No se pudo exportar dataset');
    }
  };

  return (
    <div className="space-y-8">
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="fixed top-24 left-1/2 -translate-x-1/2 z-[3000] bg-slate-950 text-white px-5 py-3 rounded-2xl shadow-2xl text-sm font-black"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      <div>
        <div className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-500 mb-2">
          Aprendizaje supervisado
        </div>
        <h2 className="text-3xl font-black tracking-tight text-slate-900 dark:text-white">
          Mejora continua del modelo
        </h2>
        <p className="text-slate-500 font-medium mt-2 max-w-3xl">
          Este panel permite revisar muestras reales del sistema, clasificar su calidad,
          medir el desempeño del modelo y generar lotes exportables para reentrenamiento.
        </p>
      </div>

      <div className="grid md:grid-cols-4 gap-4">
        <MetricCard
          icon={<Clock3 className="w-5 h-5" />}
          label="Pendientes"
          value={pendingCount}
          sub="Muestras por revisar"
        />
        <MetricCard
          icon={<ShieldCheck className="w-5 h-5" />}
          label="Gold"
          value={goldCount}
          sub="Alta calidad"
        />
        <MetricCard
          icon={<Layers3 className="w-5 h-5" />}
          label="Manuales"
          value={manualCount}
          sub="Dibujadas por usuario"
        />
        <MetricCard
          icon={<Database className="w-5 h-5" />}
          label="Aprobadas"
          value={latestMetrics?.total_approved_for_training ?? 0}
          sub="Listas para entrenar"
        />
      </div>

      <div className="grid xl:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-5">
            <BarChart3 className="w-5 h-5 text-amber-500" />
            <h3 className="text-lg font-black tracking-tight">Métricas mensuales</h3>
          </div>

          <div className="space-y-3">
            {(roofFeedbackMonthlyMetrics ?? []).slice(0, 6).map((row) => (
              <div
                key={row.month_bucket}
                className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4"
              >
                <div className="flex items-center justify-between gap-3 mb-2">
                  <div className="text-sm font-black text-slate-900 dark:text-white">
                    {formatMonth(row.month_bucket)}
                  </div>
                  <div className="text-xs font-black text-slate-500 uppercase tracking-widest">
                    {row.total_samples} muestras
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <MiniMetric label="Correctas" value={row.total_correct} />
                  <MiniMetric label="Parciales" value={row.total_partial} />
                  <MiniMetric label="Incorrectas" value={row.total_incorrect} />
                  <MiniMetric label="Gold" value={row.total_gold} />
                  <MiniMetric label="Silver" value={row.total_silver} />
                  <MiniMetric label="Manual" value={row.total_manual} />
                </div>
              </div>
            ))}

            {roofFeedbackMonthlyMetrics.length === 0 && (
              <EmptyState text="Aún no hay métricas mensuales registradas." />
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-5">
            <Bot className="w-5 h-5 text-amber-500" />
            <h3 className="text-lg font-black tracking-tight">Desempeño por versión</h3>
          </div>

          <div className="space-y-3">
            {(roofFeedbackMonthlyByModel ?? []).slice(0, 8).map((row, idx) => (
              <div
                key={`${row.month_bucket}_${row.model_version}_${idx}`}
                className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4"
              >
                <div className="flex items-center justify-between gap-3 mb-2">
                  <div>
                    <div className="text-sm font-black text-slate-900 dark:text-white">
                      {row.model_version}
                    </div>
                    <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                      {formatMonth(row.month_bucket)}
                    </div>
                  </div>
                  <div className="text-xs font-black text-slate-500 uppercase tracking-widest">
                    {row.total_samples} muestras
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <MiniMetric label="Correctas" value={row.total_correct} />
                  <MiniMetric label="Parciales" value={row.total_partial} />
                  <MiniMetric label="Incorrectas" value={row.total_incorrect} />
                  <MiniMetric label="Modelo" value={row.total_model} />
                  <MiniMetric label="Fallback" value={row.total_fallback} />
                  <MiniMetric label="Manual" value={row.total_manual} />
                </div>
              </div>
            ))}

            {roofFeedbackMonthlyByModel.length === 0 && (
              <EmptyState text="Aún no hay métricas por versión de modelo." />
            )}
          </div>
        </div>
      </div>

      <VerifiedRoofsMap items={verifiedItems} />

      <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-5">
          <Filter className="w-5 h-5 text-amber-500" />
          <h3 className="text-lg font-black tracking-tight">Filtros de revisión</h3>
        </div>

        <div className="grid md:grid-cols-5 gap-3">
          <Input
            label="Mes (YYYY-MM)"
            value={filters.month ?? ''}
            onChange={(v) => setFilters((s) => ({ ...s, month: v }))}
            placeholder="2026-04"
          />

          <Select
            label="Estado"
            value={filters.review_status ?? ''}
            onChange={(v) => setFilters((s) => ({ ...s, review_status: v as any }))}
            options={[
              { value: '', label: 'Todos' },
              { value: 'pending', label: 'Pendiente' },
              { value: 'approved', label: 'Aprobado' },
              { value: 'rejected', label: 'Rechazado' },
            ]}
          />

          <Select
            label="Calidad"
            value={filters.quality_tier ?? ''}
            onChange={(v) => setFilters((s) => ({ ...s, quality_tier: v as any }))}
            options={[
              { value: '', label: 'Todas' },
              { value: 'bronze', label: 'Bronze' },
              { value: 'silver', label: 'Silver' },
              { value: 'gold_candidate', label: 'Gold candidate' },
              { value: 'gold', label: 'Gold' },
            ]}
          />

          <Select
            label="Fuente"
            value={filters.source_type ?? ''}
            onChange={(v) => setFilters((s) => ({ ...s, source_type: v as any }))}
            options={[
              { value: '', label: 'Todas' },
              { value: 'model', label: 'Modelo' },
              { value: 'fallback', label: 'Fallback' },
              { value: 'manual', label: 'Manual' },
            ]}
          />

          <Select
            label="Aprobada entrenamiento"
            value={filters.approved_for_training ?? ''}
            onChange={(v) => setFilters((s) => ({ ...s, approved_for_training: v as any }))}
            options={[
              { value: '', label: 'Todos' },
              { value: 'true', label: 'Sí' },
              { value: 'false', label: 'No' },
            ]}
          />
        </div>

        <div className="mt-4 flex gap-3">
          <button
            onClick={handleApplyFilters}
            className="px-5 py-3 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-black text-sm"
            type="button"
          >
            Aplicar filtros
          </button>

          <button
            onClick={() => {
              setFilters({
                month: '',
                review_status: '',
                quality_tier: '',
                source_type: '',
                approved_for_training: '',
              });
              void loadRoofFeedbackAdmin({ limit: 100 });
            }}
            className="px-5 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 font-black text-sm"
            type="button"
          >
            Limpiar
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-5">
          <ShieldCheck className="w-5 h-5 text-amber-500" />
          <h3 className="text-lg font-black tracking-tight">Cola de revisión</h3>
        </div>

        <div className="space-y-4">
          {isLoadingRoofFeedback ? (
            <EmptyState text="Cargando muestras..." />
          ) : roofFeedbackItems.length === 0 ? (
            <EmptyState text="No hay muestras para mostrar con los filtros actuales." />
          ) : (
            roofFeedbackItems.map((item) => (
              <FeedbackRow
                key={item.id}
                item={item}
                busy={isReviewingRoofFeedback}
                onPreview={() => setPreviewItem(item)}
                onApproveGold={() => handleApproveGoldAndPersist(item)}
                onSetSilver={() =>
                  handleReview(item, {
                    review_status: 'approved',
                    quality_tier: 'silver',
                    approved_for_training: true,
                  })
                }
                onReject={() =>
                  handleReview(item, {
                    review_status: 'rejected',
                    approved_for_training: false,
                  })
                }
              />
            ))
          )}
        </div>
      </div>

      {/* 🔥 MODAL SIEMPRE AQUÍ (FUERA DE TODO) */}
    <FeedbackPreviewModal
      open={!!previewItem}
      item={previewItem}
      onClose={() => setPreviewItem(null)}
      onApproveGold={
        previewItem
          ? () => handleApproveGoldAndPersist(previewItem)
          : undefined
      }
    />

      <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-5">
          <Download className="w-5 h-5 text-amber-500" />
          <h3 className="text-lg font-black tracking-tight">Exportación para entrenamiento</h3>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-5">
          <Download className="w-5 h-5 text-amber-500" />
          <h3 className="text-lg font-black tracking-tight">Exportación para entrenamiento</h3>
        </div>

        {/* ...todo tu bloque de exportación... */}
      </div>

      <FeedbackPreviewModal
        open={!!previewItem}
        item={previewItem}
        onClose={() => setPreviewItem(null)}
        onApproveGold={
          previewItem
            ? () => handleApproveGoldAndPersist(previewItem)
            : undefined
        }
      />
        <div className="grid md:grid-cols-2 gap-4">
          <Input
            label="Nombre del lote"
            value={exportForm.name}
            onChange={(v) => setExportForm((s) => ({ ...s, name: v }))}
            placeholder="dataset_techos_abril_2026"
          />

          <Input
            label="Mes (opcional)"
            type="month"
            value={exportForm.month}
            onChange={(v) => setExportForm((s) => ({ ...s, month: v }))}
            placeholder="2026-04"
          />

          <div className="md:col-span-2">
            <TextArea
              label="Notas"
              value={exportForm.notes}
              onChange={(v) => setExportForm((s) => ({ ...s, notes: v }))}
              placeholder="Ej. Exportación de muestras aprobadas tras revisión de abril."
            />
          </div>

          <Input
            label="Límite"
            value={String(exportForm.limit)}
            onChange={(v) => setExportForm((s) => ({ ...s, limit: Number(v || 500) }))}
            placeholder="500"
            type="number"
          />

          <Input
            label="Val ratio"
            value={String(exportForm.val_ratio)}
            onChange={(v) => setExportForm((s) => ({ ...s, val_ratio: Number(v || 0.15) }))}
            placeholder="0.15"
            type="number"
          />

          <Input
            label="Test ratio"
            value={String(exportForm.test_ratio)}
            onChange={(v) => setExportForm((s) => ({ ...s, test_ratio: Number(v || 0.1) }))}
            placeholder="0.10"
            type="number"
          />

          <div className="md:col-span-2 grid grid-cols-2 md:grid-cols-4 gap-3 mt-2">
            <Toggle
              label="Gold"
              checked={exportForm.include_gold}
              onChange={(checked) => setExportForm((s) => ({ ...s, include_gold: checked }))}
            />
            <Toggle
              label="Silver"
              checked={exportForm.include_silver}
              onChange={(checked) => setExportForm((s) => ({ ...s, include_silver: checked }))}
            />
            <Toggle
              label="Gold candidate"
              checked={exportForm.include_gold_candidate}
              onChange={(checked) =>
                setExportForm((s) => ({ ...s, include_gold_candidate: checked }))
              }
            />
            <Toggle
              label="Solo aprobadas"
              checked={exportForm.only_approved_for_training}
              onChange={(checked) =>
                setExportForm((s) => ({ ...s, only_approved_for_training: checked }))
              }
            />
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            onClick={handleExport}
            disabled={isExportingTrainingDataset}
            className="px-6 py-4 rounded-2xl bg-amber-500 text-slate-950 font-black text-sm disabled:opacity-50"
            type="button"
          >
            {isExportingTrainingDataset ? 'Exportando...' : 'Exportar dataset'}
          </button>

          {datasetExportResult && (
            <div className="text-sm font-bold text-slate-500">
              Último export: <span className="text-slate-900 dark:text-white">{datasetExportResult.name}</span>{' '}
              · {datasetExportResult.total_items} muestras
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const MetricCard = ({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  sub: string;
}) => (
  <div className="rounded-[2rem] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
    <div className="flex items-center gap-3 mb-4">
      <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
        {icon}
      </div>
      <div className="text-[10px] font-black uppercase tracking-[0.25em] text-slate-400">
        {label}
      </div>
    </div>
    <div className="text-3xl font-black tracking-tight text-slate-900 dark:text-white">{value}</div>
    <div className="text-xs text-slate-500 font-bold mt-1">{sub}</div>
  </div>
);

const MiniMetric = ({ label, value }: { label: string; value: number }) => (
  <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-2">
    <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">{label}</div>
    <div className="text-sm font-black text-slate-900 dark:text-white">{value}</div>
  </div>
);

const FeedbackRow = ({
  item,
  busy,
  onPreview,
  onApproveGold,
  onSetSilver,
  onReject,
}: {
  item: RoofFeedback;
  busy: boolean;
  onPreview: () => void;
  onApproveGold: () => void;
  onSetSilver: () => void;
  onReject: () => void;
}) => (

  <div className="rounded-[2rem] border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-5">
    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge text={item.model_version || 'N/A'} />
          <Badge text={item.source_type || 'unknown'} />
          <Badge text={item.feedback} />
          <Badge text={item.review_status} />
          <Badge text={item.quality_tier} />
          {item.approved_for_training && <Badge text="approved_for_training" tone="green" />}
        </div>

        <div className="text-sm font-black text-slate-900 dark:text-white">
          Área: {Number(item.area_m2 ?? 0).toFixed(2)} m² · Confianza: {Number(item.confidence ?? 0).toFixed(3)}
        </div>

        <div className="text-xs text-slate-500 font-medium">
          {item.city || 'Sin ciudad'} {item.department ? `· ${item.department}` : ''} ·{' '}
          {formatDate(item.created_at)}
        </div>

        <div className="text-xs text-slate-500 font-medium break-all">
          Chip: {item.chip_path || '—'}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          onClick={onPreview}
          disabled={busy}
          className="px-4 py-3 rounded-2xl bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white font-black text-xs flex items-center gap-2 disabled:opacity-50"
          type="button"
        >
          <Eye className="w-4 h-4" />
          Ver muestra
        </button>

        <button
          onClick={onApproveGold}
          disabled={busy}
          className="px-4 py-3 rounded-2xl bg-emerald-500 text-white font-black text-xs flex items-center gap-2 disabled:opacity-50"
          type="button"
        >
          <CheckCircle2 className="w-4 h-4" />
          Aprobar gold
        </button>

        <button
          onClick={onSetSilver}
          disabled={busy}
          className="px-4 py-3 rounded-2xl bg-amber-500 text-slate-950 font-black text-xs flex items-center gap-2 disabled:opacity-50"
          type="button"
        >
          <ShieldCheck className="w-4 h-4" />
          Dejar silver
        </button>

        <button
          onClick={onReject}
          disabled={busy}
          className="px-4 py-3 rounded-2xl bg-rose-500 text-white font-black text-xs flex items-center gap-2 disabled:opacity-50"
          type="button"
        >
          <XCircle className="w-4 h-4" />
          Rechazar
        </button>
      </div>
    </div>
  </div>
);

const Badge = ({
  text,
  tone = 'slate',
}: {
  text: string;
  tone?: 'slate' | 'green';
}) => (
  <span
    className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${
      tone === 'green'
        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
        : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
    }`}
  >
    {text}
  </span>
);

const EmptyState = ({ text }: { text: string }) => (
  <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm font-bold text-slate-500">
    {text}
  </div>
);

const Input = ({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
}) => (
  <div className="space-y-1.5">
    <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">
      {label}
    </label>
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 font-bold text-sm outline-none"
    />
  </div>
);

const TextArea = ({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) => (
  <div className="space-y-1.5">
    <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">
      {label}
    </label>
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full p-4 min-h-[110px] bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 font-bold text-sm outline-none"
    />
  </div>
);

const Select = ({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) => (
  <div className="space-y-1.5">
    <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">
      {label}
    </label>
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 font-bold text-sm outline-none"
    >
      {options.map((opt) => (
        <option key={`${label}_${opt.value}`} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  </div>
);

const Toggle = ({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) => (
  <button
    onClick={() => onChange(!checked)}
    type="button"
    className={`p-4 rounded-2xl border text-left transition-all ${
      checked
        ? 'border-amber-500 bg-amber-500/10'
        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
    }`}
  >
    <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">{label}</div>
    <div className="mt-2 text-sm font-black text-slate-900 dark:text-white">
      {checked ? 'Incluido' : 'Excluido'}
    </div>
  </button>
);

function formatMonth(v: string) {
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleDateString('es-BO', { year: 'numeric', month: 'long' });
}

function formatDate(v?: string) {
  if (!v) return 'Sin fecha';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleDateString('es-BO', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

export default FeedbackTrainingPanel;