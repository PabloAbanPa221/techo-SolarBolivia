import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, ImageIcon, X } from 'lucide-react';
import { MapContainer, Polygon, TileLayer, ZoomControl, useMap } from 'react-leaflet';
import { RoofFeedback, RoofFeedbackPreview } from '../../types';
import { getRoofFeedbackPreview } from '../../lib/api/roof';

type Props = {
  open: boolean;
  item: RoofFeedback | null;
  onClose: () => void;
  onApproveGold?: () => void;
};

type TabKey = 'chip' | 'auto' | 'manual' | 'reviewed' | 'map';

const SATELLITE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';


function FixLeafletSize() {
  const map = useMap();

  useEffect(() => {
    const t1 = window.setTimeout(() => map.invalidateSize(), 0);
    const t2 = window.setTimeout(() => map.invalidateSize(), 150);

    const onResize = () => map.invalidateSize();
    window.addEventListener('resize', onResize);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', onResize);
    };
  }, [map]);

  return null;
}


const FeedbackPreviewModal: React.FC<Props> = ({
  open,
  item,
  onClose,
  onApproveGold,
}) => {
  const [preview, setPreview] = useState<RoofFeedbackPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<TabKey>('map');

  useEffect(() => {
    if (!open || !item?.id) return;

    let mounted = true;
    setLoading(true);
    setPreview(null);

    getRoofFeedbackPreview(item.id)
      .then((data) => {
        if (!mounted) return;
        setPreview(data);
      })
      .catch(() => {
        if (!mounted) return;
        setPreview(null);
      })
      .finally(() => {
        if (!mounted) return;
        setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [open, item?.id]);

  const currentImage =
    tab === 'chip'
      ? preview?.chip_url
      : tab === 'manual'
      ? preview?.manual_mask_url
      : tab === 'reviewed'
      ? preview?.reviewed_mask_url
      : tab === 'auto'
      ? preview?.auto_mask_url
      : null;

  const polygonCoords = useMemo(() => {
    const geo =
      preview?.reviewed_polygon_geojson ||
      preview?.manual_polygon_geojson ||
      preview?.polygon_geojson ||
      item?.reviewed_polygon_geojson ||
      item?.manual_polygon_geojson ||
      item?.polygon_geojson;

    const coords = geo?.coordinates?.[0];
    if (!Array.isArray(coords) || coords.length < 3) return [] as [number, number][];

    return coords
      .filter((p: any) => Array.isArray(p) && p.length >= 2)
      .map((p: any) => [Number(p[1]), Number(p[0])] as [number, number]);
  }, [preview, item]);

  const mapCenter = useMemo<LatLngTuple>(() => {
    if (polygonCoords.length > 0) {
      const avgLat =
        polygonCoords.reduce((acc, p) => acc + p[0], 0) / polygonCoords.length;
      const avgLng =
        polygonCoords.reduce((acc, p) => acc + p[1], 0) / polygonCoords.length;
      return [avgLat, avgLng];
    }

    return [
      Number(item?.lat ?? item?.click_lat ?? -21.535),
      Number(item?.lng ?? item?.click_lng ?? -64.73),
    ];
  }, [polygonCoords, item]);

  return (
    <AnimatePresence>
      {open && item && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[4000] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            className="w-full max-w-6xl rounded-[2rem] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-500">
                  Verificación visual
                </div>
                <div className="text-lg font-black text-slate-900 dark:text-white">
                  Área: {Number(item.area_m2 ?? 0).toFixed(2)} m² · Confianza:{' '}
                  {Number(item.confidence ?? 0).toFixed(3)}
                </div>
              </div>

              <button
                onClick={onClose}
                className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center"
                type="button"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid lg:grid-cols-[1.2fr_0.8fr] gap-0">
              <div className="p-5 border-r border-slate-200 dark:border-slate-800">
                <div className="flex gap-2 mb-4 flex-wrap">
                  <TabButton active={tab === 'map'} onClick={() => setTab('map')} label="Mapa" />
                  <TabButton active={tab === 'chip'} onClick={() => setTab('chip')} label="Chip" />
                  <TabButton active={tab === 'auto'} onClick={() => setTab('auto')} label="Máscara auto" />
                  <TabButton active={tab === 'manual'} onClick={() => setTab('manual')} label="Máscara manual" />
                  <TabButton active={tab === 'reviewed'} onClick={() => setTab('reviewed')} label="Máscara revisada" />
                </div>

                <div className="rounded-[1.5rem] overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 aspect-square flex items-center justify-center">
                  {loading ? (
                    <div className="text-sm font-bold text-slate-500">Cargando preview...</div>
                  ) : tab === 'map' ? (
                    <div className="w-full h-full">

                      <MapContainer
                        center={mapCenter}
                        zoom={19}
                        zoomControl={false}
                        maxZoom={23}
                        zoomSnap={0.5}
                        zoomDelta={0.5}
                        wheelPxPerZoomLevel={80}
                        scrollWheelZoom={true}
                        className="w-full h-full"
                        >
                        <FixLeafletSize />
                        <ZoomControl position="bottomright" />

                        <TileLayer
                            url={`https://api.mapbox.com/styles/v1/mapbox/satellite-v9/tiles/256/{z}/{x}/{y}?access_token=${import.meta.env.VITE_MAPBOX_TOKEN}`}
                            maxZoom={23}
                            attribution="© Mapbox © OpenStreetMap"
                        />

                        {polygonCoords.length >= 3 && (
                            <Polygon
                            positions={polygonCoords}
                            pathOptions={{
                                color: '#22C55E',
                                fillColor: '#22C55E',
                                fillOpacity: 0.22,
                                weight: 3,
                            }}
                            />
                        )}
                        </MapContainer>
                    </div>
                  ) : currentImage ? (
                    <img
                      src={currentImage}
                      alt="Preview de muestra"
                      className="w-full h-full object-contain bg-slate-50 dark:bg-slate-950"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-3 text-slate-500">
                      <ImageIcon className="w-10 h-10" />
                      <div className="text-sm font-bold">No hay imagen disponible para esta pestaña</div>
                    </div>
                  )}
                </div>
              </div>

              <div className="p-5 space-y-4">
                <InfoRow label="Modelo" value={item.model_version || 'N/A'} />
                <InfoRow label="Fuente" value={(item.source_type || 'unknown').toString()} />
                <InfoRow label="Feedback usuario" value={item.feedback} />
                <InfoRow label="Estado revisión" value={item.review_status} />
                <InfoRow label="Calidad" value={item.quality_tier} />
                <InfoRow label="Ciudad" value={item.city || 'Sin ciudad'} />
                <InfoRow label="Fecha" value={formatDate(item.created_at)} />
                <InfoRow label="Chip path" value={item.chip_path || '—'} />
                <InfoRow label="Chip id" value={item.chip_id || '—'} />

                <button
                  onClick={onApproveGold}
                  disabled={!onApproveGold}
                  className="w-full py-4 rounded-2xl bg-emerald-500 text-white font-black text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                  type="button"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Aprobar GOLD y guardar footprint
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const TabButton = ({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) => (
  <button
    onClick={onClick}
    className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest border ${
      active
        ? 'bg-amber-500 text-slate-950 border-amber-500'
        : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
    }`}
    type="button"
  >
    {label}
  </button>
);

const InfoRow = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-4 py-3">
    <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">{label}</div>
    <div className="mt-1 text-sm font-black text-slate-900 dark:text-white break-all">{value}</div>
  </div>
);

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

export default FeedbackPreviewModal;