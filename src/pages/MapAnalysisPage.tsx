import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  MapContainer,
  TileLayer,
  Polygon,
  CircleMarker,
  Polyline,
  useMap,
  useMapEvents,
  ZoomControl,
} from 'react-leaflet';

import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronRight,
  Zap,
  BarChart3,
  ArrowLeft,
  Loader2,
  Search,
  ArrowRight,
  TrendingUp,
  Globe,
  Leaf,
  Award,
  Download,
  Sun,
  Calendar,
  Shield,
  CreditCard,
  CheckCircle2,
  Info,
  Satellite,
  Map,
  X,
  MapPin,
} from 'lucide-react';

import { useSolarStore } from '../store/useSolarStore';
import { InstallerCard } from '../components/Marketplace/InstallerCard';
import { MarketplaceSummary } from '../components/Marketplace/MarketplaceSummary';
import { EnvironmentalImpactPanel } from '../components/Analysis/EnvironmentalImpactPanel';
import { UserRole, SuggestedScenario } from '../types';
import { detectRoof, detectRoofONNX, exportRoofChip, saveRoofFeedback } from '../lib/api/roof';
import confetti from 'canvas-confetti';
import { InstallerDetailModal } from '../components/Marketplace/InstallerDetailModal';
const FEEDBACK_FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLSevsxZcMxqp9zbvMT_F5wTkRNJEfAyYVDXa529KvNmwGw8K9g/viewform";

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

// ── Componente interno para volar a coordenadas desde búsqueda ──
function FlyToLocation({ target }: { target: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) {
      map.flyTo(target, 18, { animate: true, duration: 1.2 });
    }
  }, [target, map]);
  return null;
}

async function computeManualRoofArea(polygon: [number, number][]) {
  const API_URL = import.meta.env.VITE_ROOF_API_URL as string;
  if (!API_URL) throw new Error('Falta VITE_ROOF_API_URL');

  const res = await fetch(`${API_URL}/roof/manual-area`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      polygon,
    }),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Error calculando techo manual: ${res.status} ${txt}`);
  }

  return await res.json();
}

function MapPageStyles() {
  return (
    <style>{`
      .solar-polygon-path {
        animation: solarPulseStroke 1.8s ease-in-out infinite;
      }

      @keyframes solarPulseStroke {
        0% { opacity: 0.95; }
        50% { opacity: 1; }
        100% { opacity: 0.95; }
      }

      .no-scrollbar::-webkit-scrollbar { display: none; }
      .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }

      .click-ripple {
        position: absolute;
        width: 20px;
        height: 20px;
        margin-left: -10px;
        margin-top: -10px;
        border-radius: 9999px;
        pointer-events: none;
        z-index: 700;
        border: 2px solid rgba(245, 158, 11, 0.9);
        animation: rippleScale 0.8s ease-out forwards;
      }

      @keyframes rippleScale {
        0% { transform: scale(0.6); opacity: 0.9; }
        100% { transform: scale(4.6); opacity: 0; }
      }

      .vertical-text {
        writing-mode: vertical-rl;
        text-orientation: mixed;
      }

      .search-box-shadow {
        box-shadow: 0 8px 32px rgba(0,0,0,0.18), 0 2px 8px rgba(0,0,0,0.10);
      }
    `}</style>
  );
}

// ── Buscador de direcciones con Nominatim ──
interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

const AddressSearch: React.FC<{
  onSelect: (lat: number, lng: number, label: string) => void;
}> = ({ onSelect }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<NominatimResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  

  const search = useCallback(async (q: string) => {
    if (q.trim().length < 3) {
      setResults([]);
      return;
    }
    setLoading(true);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&limit=5&countrycodes=bo&accept-language=es`;
      const res = await fetch(url, {
        headers: { 'Accept-Language': 'es' },
      });
      const data: NominatimResult[] = await res.json();
      setResults(data);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setQuery(val);
    setOpen(true);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => search(val), 420);
  };

  const handleSelect = (r: NominatimResult) => {
    onSelect(parseFloat(r.lat), parseFloat(r.lon), r.display_name);
    setQuery(r.display_name.split(',')[0]);
    setResults([]);
    setOpen(false);
  };

  const handleClear = () => {
    setQuery('');
    setResults([]);
    setOpen(false);
    inputRef.current?.focus();
  };

  return (
    <div className="relative w-full max-w-[340px]">
      <div className="flex items-center gap-2 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-2.5 search-box-shadow">
        <Search className="w-4 h-4 text-slate-400 shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={handleChange}
          onFocus={() => results.length > 0 && setOpen(true)}
          placeholder="Buscar dirección o barrio..."
          className="flex-1 bg-transparent text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 outline-none min-w-0"
        />
        {loading && <Loader2 className="w-4 h-4 text-amber-500 animate-spin shrink-0" />}
        {query && !loading && (
          <button onClick={handleClear} className="text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors shrink-0">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <AnimatePresence>
        {open && results.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            className="absolute top-full mt-2 left-0 right-0 bg-white/98 dark:bg-slate-900/98 backdrop-blur-xl border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden search-box-shadow z-[1600]"
          >
            {results.map((r) => (
              <button
                key={r.place_id}
                onClick={() => handleSelect(r)}
                className="w-full flex items-start gap-3 px-4 py-3 hover:bg-amber-50 dark:hover:bg-slate-800 transition-colors text-left border-b border-slate-100 dark:border-slate-800 last:border-b-0"
              >
                <MapPin className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200 leading-relaxed line-clamp-2">
                  {r.display_name}
                </span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// ── Toggle de capas ──
const LayerToggle: React.FC<{
  mode: 'sat' | 'osm';
  onToggle: () => void;
}> = ({ mode, onToggle }) => (
  <button
    onClick={onToggle}
    className={`flex items-center gap-2 px-3 py-2.5 rounded-2xl border font-black text-[10px] uppercase tracking-widest transition-all active:scale-95 search-box-shadow ${
      mode === 'sat'
        ? 'bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-slate-200 dark:border-slate-800 text-slate-700 dark:text-white hover:border-amber-500'
        : 'bg-amber-500 border-amber-400 text-slate-900'
    }`}
    title={mode === 'sat' ? 'Cambiar a mapa normal' : 'Cambiar a satelital'}
    type="button"
  >
    {mode === 'sat' ? (
      <>
        <Map className="w-4 h-4" />
        <span className="hidden sm:inline">Normal</span>
      </>
    ) : (
      <>
        <Satellite className="w-4 h-4" />
        <span className="hidden sm:inline">Satelital</span>
      </>
    )}
  </button>
);

const MapAnalysisPage: React.FC = () => {
  const {
    step,
    selectedRoof,
    results,
    setSelectedRoof,
    setSelectedManualRoof,
    setStep,
    reset,
    recommendedScenarios,
  } = useSolarStore();

  const MB_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN as string;

  const installers = useSolarStore((s) => s.installers);
  const loadInstallersFromDb = useSolarStore((s) => (s as any).loadInstallersFromDb);

  const [ripples, setRipples] = useState<{ id: number; x: number; y: number }[]>([]);
  const [isDetecting, setIsDetecting] = useState(false);
  const [detectError, setDetectError] = useState<string | null>(null);

  // ── NUEVO: modo de capa del mapa (sat | osm) ──
  const [mapMode, setMapMode] = useState<'sat' | 'osm'>('sat');

  // ── NUEVO: target para FlyTo desde búsqueda ──
  const [flyTarget, setFlyTarget] = useState<[number, number] | null>(null);

  const [datasetMode, setDatasetMode] = useState(false);
  const [lastChipId, setLastChipId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [selectedClickPoint, setSelectedClickPoint] = useState<[number, number] | null>(null);
  const [showConfirmOverlay, setShowConfirmOverlay] = useState(false);
  const [manualMode, setManualMode] = useState(false);
  const [manualPolygon, setManualPolygon] = useState<[number, number][]>([]);
  const [isSavingManualRoof, setIsSavingManualRoof] = useState(false);

  const [lastClickLatLng, setLastClickLatLng] = useState<[number, number] | null>(null);
  const [lastUiZoom, setLastUiZoom] = useState<number | null>(null);
  const [lastDetectionMeta, setLastDetectionMeta] = useState<{
    roof_id?: string;
    confidence?: number;
    geojson?: { type: 'Polygon'; coordinates: number[][][] };
  } | null>(null);
  const [isSendingFeedback, setIsSendingFeedback] = useState(false);

  const user = useSolarStore((s) => s.user);
  const isLoggedIn = useSolarStore((s) => s.isLoggedIn);
  const isAdmin = isLoggedIn && user?.role === UserRole.ADMIN;

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2200);
  };

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    if (typeof loadInstallersFromDb === 'function') {
      loadInstallersFromDb().catch(() => undefined);
    }
  }, [loadInstallersFromDb]);

  const handleReset = () => {
    reset();
    setSelectedClickPoint(null);
    setDetectError(null);
    setLastClickLatLng(null);
    setLastUiZoom(null);
    setLastDetectionMeta(null);
    setShowConfirmOverlay(false);
    setManualMode(false);
    setManualPolygon([]);
  };

  const handleRoofFeedback = async (feedback: 'correct' | 'partial' | 'incorrect') => {
    if (!selectedRoof || !lastClickLatLng || !lastDetectionMeta?.geojson) {
      showToast('No hay detección para calificar');
      return;
    }

    try {
      setIsSendingFeedback(true);

      const [clickLat, clickLng] = lastClickLatLng;

      const out = await saveRoofFeedback({
        model_version: 'v4',
        feedback,
        lat: selectedRoof.lat,
        lng: selectedRoof.lng,
        ui_zoom: lastUiZoom ?? undefined,
        infer_zoom: 19,
        click_lat: clickLat,
        click_lng: clickLng,
        area_m2: selectedRoof.area,
        confidence: lastDetectionMeta.confidence ?? 0,
        roof_id: lastDetectionMeta.roof_id,
        polygon_geojson: lastDetectionMeta.geojson,
        chip_id: lastChipId ?? undefined,
        source_type: selectedRoof.source === 'fallback' ? 'fallback' : 'model',
      });

      if (feedback === 'correct') {
        showToast(`Feedback guardado (${out.quality_tier})`);
      } else if (feedback === 'partial') {
        showToast(`Guardado para revisión (${out.quality_tier})`);
      } else {
        showToast('Marcado como incorrecto');
      }
    } catch (err: any) {
      showToast(err?.message || 'Error enviando feedback');
    } finally {
      setIsSendingFeedback(false);
    }
  };

  useEffect(() => {
    (window as any).__roofFeedback = handleRoofFeedback;
    (window as any).__roofFeedbackBusy = isSendingFeedback;

    return () => {
      delete (window as any).__roofFeedback;
      delete (window as any).__roofFeedbackBusy;
    };
  }, [isSendingFeedback, selectedRoof, lastClickLatLng, lastDetectionMeta, lastUiZoom]);

  // ── Callback cuando el usuario elige una dirección del buscador ──
  const handleAddressSelect = useCallback((lat: number, lng: number, _label: string) => {
    setFlyTarget([lat, lng]);
    // Si el mapa está en vista normal, avisar para cambiar a satelital antes de detectar
    if (mapMode === 'osm') {
      showToast('📍 Ubicación encontrada — cambia a vista Satelital para detectar el techo');
    }
  }, [mapMode]);

  const MapEvents = () => {
    const map = useMap();

    useMapEvents({
      async click(e) {
        if (step !== 1) return;

        // ── NUEVO: si está en vista normal, mostrar aviso y NO detectar ──
        if (mapMode === 'osm' && !manualMode) {
          showToast('🛰️ Cambia a vista Satelital para poder detectar el techo');
          return;
        }

        const id = Date.now();
        setRipples((prev) => [...prev, { id, x: e.containerPoint.x, y: e.containerPoint.y }]);
        window.setTimeout(() => {
          setRipples((prev) => prev.filter((r) => r.id !== id));
        }, 800);

        setDetectError(null);
        setShowConfirmOverlay(false);

        const lat = e.latlng.lat;
        const lng = e.latlng.lng;

        if (manualMode) {
          setManualPolygon((prev) => [...prev, [lat, lng]]);
          return;
        }

        setSelectedClickPoint([lat, lng]);

        const zoom = map.getZoom();
        const zoomInt = Math.round(zoom);

        setLastClickLatLng([lat, lng]);
        setLastUiZoom(zoomInt);

        const DATASET_CAPTURE_ZOOM = 19;

        if (datasetMode && isAdmin) {
          try {
            if (zoomInt !== DATASET_CAPTURE_ZOOM) {
              map.setZoom(DATASET_CAPTURE_ZOOM);
            }

            const out = await exportRoofChip({
              lat,
              lng,
              zoom: DATASET_CAPTURE_ZOOM,
              size: 512,
            });

            setLastChipId(out.id);
            showToast(`Chip guardado: ${out.id} (z19 / 512px)`);
          } catch (err: any) {
            const msg = err?.message || 'Error guardando chip';
            showToast(msg);
          }
          return;
        }

        setIsDetecting(true);
        try {
          let out;
          try {
            // La detección siempre usa 'sat' internamente — la capa visible no afecta la lógica
            out = await detectRoofONNX({ lat, lng, zoom: zoomInt, mapType: 'sat' });
          } catch (e) {
            console.warn('detectRoofONNX failed, fallback to detectRoof', e);
            out = await detectRoof({ lat, lng, zoom: zoomInt, mapType: 'sat' });
          }

          setLastDetectionMeta({
            roof_id: out.roof_id,
            confidence: out.confidence,
            geojson: out.geojson,
          });

          setSelectedRoof({
            id: out.roof_id,
            area: out.area_m2,
            lat,
            lng,
            polygon: out.polygon,
            polygonGeoJSON: out.geojson,
            source: out.source ?? 'model',
            fallbackNote: out.fallback_note ?? null,
          });

          const bounds = out.polygon.map(([pLat, pLng]) => [pLat, pLng] as [number, number]);
          if (bounds.length >= 3) {
            map.fitBounds(bounds, {
              padding: [80, 80],
              maxZoom: 21,
              animate: true,
              duration: 0.8,
            });
          }

          window.setTimeout(() => {
            setShowConfirmOverlay(true);
          }, 700);
        } catch (err: any) {
          setDetectError(err?.message || 'Error detectando el techo');
        } finally {
          setIsDetecting(false);
        }
      },

      dblclick() {
        return;
      },
    });

    return null;
  };

  // ── Tile URL según modo ──
  const tileUrl = mapMode === 'sat'
    ? `https://api.mapbox.com/styles/v1/mapbox/satellite-v9/tiles/256/{z}/{x}/{y}?access_token=${MB_TOKEN}`
    : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

  return (
    <div className="fixed left-0 right-0 bottom-0 top-16 z-0">
      <MapPageStyles />

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="absolute top-6 left-1/2 -translate-x-1/2 z-[1500] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl px-5 py-3 rounded-2xl shadow-2xl border border-slate-200/50 dark:border-slate-800/50 text-sm font-black tracking-tight max-w-[90vw] text-center"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="relative w-full h-full flex flex-col md:flex-row">
        <div className="relative w-full md:w-[96%] h-full">
          {ripples.map((r) => (
            <div key={r.id} className="click-ripple" style={{ left: r.x, top: r.y }} />
          ))}

          <div className="absolute inset-0 z-0">
            <MapContainer
              center={[-21.535, -64.73]}
              zoom={17}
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
              <FlyToLocation target={flyTarget} />

              <TileLayer
                key={mapMode}
                url={tileUrl}
                maxZoom={23}
                attribution={
                  mapMode === 'sat'
                    ? '© <a href="https://www.mapbox.com/">Mapbox</a>'
                    : '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                }
              />

              <MapEvents />

              {selectedClickPoint && (
                <CircleMarker
                  center={selectedClickPoint}
                  radius={7}
                  pathOptions={{
                    color: '#ffffff',
                    weight: 3,
                    fillColor: '#f59e0b',
                    fillOpacity: 1,
                  }}
                />
              )}

              {manualPolygon.length > 0 && (
                <>
                  <Polyline
                    positions={manualPolygon}
                    pathOptions={{ color: '#22c55e', weight: 3, opacity: 1 }}
                  />

                  {manualPolygon.length >= 3 && (
                    <Polygon
                      positions={manualPolygon}
                      pathOptions={{
                        color: '#22c55e',
                        fillColor: '#22c55e',
                        fillOpacity: 0.15,
                        weight: 3,
                        opacity: 1,
                      }}
                    />
                  )}

                  {manualPolygon.map((point, idx) => (
                    <CircleMarker
                      key={`manual-point-${idx}`}
                      center={point}
                      radius={6}
                      pathOptions={{
                        color: '#ffffff',
                        weight: 2,
                        fillColor: '#22c55e',
                        fillOpacity: 1,
                      }}
                    />
                  ))}
                </>
              )}

              {selectedRoof?.polygon && selectedRoof.polygon.length >= 3 && (
                <>
                  <Polygon
                    positions={selectedRoof.polygon}
                    pathOptions={{
                      color: '#F59E0B',
                      fillColor: '#F59E0B',
                      fillOpacity: 0.1,
                      weight: 10,
                      opacity: 0.18,
                    }}
                  />
                  <Polygon
                    positions={selectedRoof.polygon}
                    pathOptions={{
                      color: '#F59E0B',
                      fillColor: '#F59E0B',
                      fillOpacity: 0.22,
                      weight: 3,
                      opacity: 1,
                      className: 'solar-polygon-path',
                    }}
                  />
                </>
              )}
            </MapContainer>

            {/* ── BARRA SUPERIOR: Buscador + Toggle de capa ── */}
            {step === 1 && (
              <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[1200] flex items-center gap-2 w-full max-w-[600px] px-4">
                <AddressSearch onSelect={handleAddressSelect} />
                <LayerToggle
                  mode={mapMode}
                  onToggle={() => setMapMode((m) => (m === 'sat' ? 'osm' : 'sat'))}
                />
              </div>
            )}

            {/* ── Overlay banner indicador de modo ── */}
            <AnimatePresence>
              {step === 1 && mapMode === 'osm' && !isDetecting && !showConfirmOverlay && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="absolute top-20 left-1/2 -translate-x-1/2 z-[1100] bg-amber-500 text-slate-900 px-5 py-2 rounded-full shadow-lg flex items-center gap-2 text-[11px] font-black uppercase tracking-widest"
                >
                  <Map className="w-3.5 h-3.5" />
                  Vista normal — cambia a Satelital para detectar techos
                  <button
                    onClick={() => setMapMode('sat')}
                    className="ml-2 bg-slate-900 text-white px-2 py-0.5 rounded-full text-[10px] font-black hover:bg-slate-800 transition-colors"
                    type="button"
                  >
                    Cambiar
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* ── Confirm overlay ── */}
            <AnimatePresence>
              {showConfirmOverlay && selectedRoof && step === 1 && (
                <motion.div
                  initial={{ opacity: 0, y: 20, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 20, scale: 0.95 }}
                  className="absolute bottom-6 left-1/2 -translate-x-1/2 z-[900]"
                >
                  <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl px-6 py-5 rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 w-[min(92vw,420px)]">
                    <div className="text-xs font-black uppercase tracking-[0.3em] text-amber-500 mb-2">
                      Verificación
                    </div>

                    <div className="text-sm font-black text-slate-900 dark:text-white mb-2">
                      ¿Este es tu techo?
                    </div>

                    <div className="text-xs text-slate-500 mb-4 leading-relaxed">
                      Detectamos un área aproximada de{' '}
                      <span className="font-black text-amber-500">
                        {Math.round(selectedRoof.area)} m²
                      </span>
                      . Si no coincide, puedes volver a seleccionar.
                    </div>

                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          setShowConfirmOverlay(false);
                          setSelectedRoof(null);
                        }}
                        className="flex-1 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-black text-[10px] uppercase tracking-widest"
                        type="button"
                      >
                        Reintentar
                      </button>

                      <button
                        onClick={() => {
                          setShowConfirmOverlay(false);
                          setStep(2);
                        }}
                        className="flex-1 py-3 rounded-2xl bg-amber-500 text-slate-900 font-black text-[10px] uppercase tracking-widest"
                        type="button"
                      >
                        Continuar
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Dataset mode button (admin) */}
            {isAdmin && (
              <div className="absolute top-24 right-4 z-[1200] md:top-28 md:right-6">
                <button
                  onClick={() => {
                    setDatasetMode((v) => !v);
                    showToast(!datasetMode ? 'Dataset ON (capturando chips)' : 'Dataset OFF');
                  }}
                  className={`w-12 h-12 rounded-2xl shadow-2xl flex items-center justify-center border transition-all active:scale-95 ${
                    datasetMode
                      ? 'bg-amber-500 text-slate-900 border-amber-300'
                      : 'bg-white/90 dark:bg-slate-900/90 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700'
                  }`}
                  title={datasetMode ? 'Modo Dataset ON' : 'Modo Dataset OFF'}
                  type="button"
                >
                  {datasetMode ? <Download className="w-6 h-6" /> : <Zap className="w-6 h-6" />}
                </button>
              </div>
            )}
          </div>

          {/* Panel manual */}
          {step === 1 && !datasetMode && (
            <div className="absolute top-24 left-6 z-[1200] md:top-28 md:left-8">
              <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-[2rem] border border-slate-200 dark:border-slate-800 shadow-2xl p-4 w-[min(92vw,300px)]">
                <div className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400 mb-2">
                  Delimitación manual
                </div>

                <div className="text-sm font-black text-slate-900 dark:text-white mb-2">
                  ¿La detección no salió bien?
                </div>

                <div className="text-xs text-slate-500 leading-relaxed mb-4">
                  Puedes dibujar el contorno del techo punto por punto sobre el mapa y usar ese polígono para la simulación.
                </div>

                <div className="flex flex-col gap-2">
                  {!manualMode ? (
                    <button
                      type="button"
                      onClick={() => {
                        setManualMode(true);
                        setManualPolygon([]);
                        setSelectedRoof(null);
                        setShowConfirmOverlay(false);
                        // Al activar modo manual, cambiar a satelital automáticamente
                        if (mapMode === 'osm') {
                          setMapMode('sat');
                          showToast('Vista cambiada a Satelital para modo manual');
                        } else {
                          showToast('Modo manual activado');
                        }
                      }}
                      className="w-full py-3 rounded-2xl bg-emerald-500 text-white font-black text-[10px] uppercase tracking-widest"
                    >
                      Activar modo manual
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          if (manualPolygon.length < 3) {
                            showToast('Necesitas al menos 3 puntos');
                            return;
                          }

                          try {
                            setIsSavingManualRoof(true);

                            const out = await computeManualRoofArea(manualPolygon);

                            const centroidLat =
                              typeof out.centroid_lat === 'number'
                                ? out.centroid_lat
                                : manualPolygon.reduce((acc, p) => acc + p[0], 0) / manualPolygon.length;

                            const centroidLng =
                              typeof out.centroid_lng === 'number'
                                ? out.centroid_lng
                                : manualPolygon.reduce((acc, p) => acc + p[1], 0) / manualPolygon.length;

                            const manualRoofId = `manual_${Date.now()}`;
                            const manualArea = Number(out.area_m2 ?? 0);
                            const manualGeoJSON = out.polygon_geojson ?? null;

                            setSelectedManualRoof({
                              id: manualRoofId,
                              area: manualArea,
                              lat: centroidLat,
                              lng: centroidLng,
                              polygon: manualPolygon,
                              polygonGeoJSON: manualGeoJSON,
                              source: 'manual',
                              confidence: 1,
                              fallbackNote: null,
                              chipId: lastChipId ?? null,
                            });

                            await saveRoofFeedback({
                              model_version: 'v4',
                              feedback: 'correct',
                              lat: centroidLat,
                              lng: centroidLng,
                              ui_zoom: lastUiZoom ?? undefined,
                              infer_zoom: 19,
                              click_lat: lastClickLatLng?.[0] ?? centroidLat,
                              click_lng: lastClickLatLng?.[1] ?? centroidLng,
                              area_m2: manualArea,
                              confidence: 1,
                              roof_id: manualRoofId,
                              polygon_geojson: manualGeoJSON,
                              manual_polygon_geojson: manualGeoJSON,
                              chip_id: lastChipId ?? undefined,
                              chip_width: 512,
                              chip_height: 512,
                              source_type: 'manual',
                            });

                            setManualMode(false);
                            setManualPolygon([]);
                            setShowConfirmOverlay(false);
                            setStep(2);
                            showToast('Techo manual guardado');

                          } catch (err: any) {
                            showToast(err?.message || 'No se pudo guardar el techo manual');
                          } finally {
                            setIsSavingManualRoof(false);
                          }
                        }}
                        disabled={isSavingManualRoof}
                        className="w-full py-3 rounded-2xl bg-amber-500 text-slate-900 font-black text-[10px] uppercase tracking-widest disabled:opacity-50"
                      >
                        {isSavingManualRoof ? 'Guardando...' : 'Usar techo manual'}
                      </button>

                      <button
                        type="button"
                        onClick={() => setManualPolygon([])}
                        className="w-full py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-black text-[10px] uppercase tracking-widest"
                      >
                        Limpiar puntos
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setManualMode(false);
                          setManualPolygon([]);
                          showToast('Modo manual desactivado');
                        }}
                        className="w-full py-3 rounded-2xl bg-rose-500 text-white font-black text-[10px] uppercase tracking-widest"
                      >
                        Cancelar modo manual
                      </button>

                      <div className="text-[10px] text-slate-500 font-bold leading-relaxed pt-1">
                        Puntos marcados: {manualPolygon.length}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Indicador central de acción */}
          <AnimatePresence>
            {step === 1 && !isDetecting && !showConfirmOverlay && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="absolute bottom-8 left-1/2 -translate-x-1/2 z-[400] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl px-8 py-4 rounded-full shadow-[0_20px_50px_rgba(0,0,0,0.2)] border border-slate-200/50 dark:border-slate-800/50 flex items-center gap-4"
              >
                <div className={`w-3 h-3 rounded-full shadow-[0_0_15px_rgba(245,158,11,0.5)] ${mapMode === 'sat' ? 'bg-amber-500 animate-ping' : 'bg-slate-400'}`} />
                <span className="text-sm font-black tracking-tight text-slate-800 dark:text-white uppercase">
                  {datasetMode && isAdmin
                    ? 'Modo Dataset: toca para guardar chips'
                    : manualMode
                      ? 'Modo manual: marca los puntos del techo'
                      : mapMode === 'osm'
                        ? 'Usa el buscador y cambia a Satelital para detectar'
                        : 'Toca el techo de tu vivienda'}
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {detectError && step === 1 && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="absolute top-24 left-1/2 -translate-x-1/2 z-[450] bg-rose-50 text-rose-800 border border-rose-200 px-6 py-3 rounded-2xl shadow-lg"
              >
                <div className="text-sm font-semibold">No pudimos detectar el techo</div>
                <div className="text-xs opacity-80 mt-0.5">{detectError}</div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {(selectedRoof || isDetecting || step > 1) && step < 4 && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 z-[500] pointer-events-none"
              >
                <div className="h-full w-full bg-white dark:bg-slate-900 pointer-events-auto flex flex-col overflow-hidden">
                  <div className="p-8 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <button
                      onClick={handleReset}
                      className="p-3 bg-slate-100 dark:bg-slate-800 hover:bg-amber-500 hover:text-white rounded-2xl transition-all shadow-sm"
                      type="button"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>

                    <div className="flex gap-2">
                      {[1, 2, 3].map((s) => (
                        <div
                          key={s}
                          className={`h-1.5 w-8 rounded-full transition-all duration-700 ${
                            s <= step ? 'bg-amber-500' : 'bg-slate-200 dark:bg-slate-800'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto no-scrollbar p-4 sm:p-6 xl:p-6 md:p-10">
                    {isDetecting ? (
                      <div className="h-full flex flex-col items-center justify-center text-center space-y-10">
                        <div className="relative">
                          <Loader2 className="w-24 h-24 text-amber-500 animate-spin opacity-10" />
                          <Zap className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 text-amber-500 animate-pulse" />
                        </div>
                        <div>
                          <h3 className="font-black text-3xl tracking-tighter mb-3">Detectando potencial</h3>
                          <p className="text-slate-500 text-base font-medium">
                            Escaneando el techo seleccionado...
                          </p>
                        </div>
                      </div>
                    ) : step === 2 ? (
                      <StepEnergy />
                    ) : step === 3 && results ? (
                      <StepReport onGoToMarketplace={() => setStep(4)} />
                    ) : null}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {step === 4 && <MarketplaceOverlay onBack={() => setStep(3)} installers={installers} />}
          </AnimatePresence>
        </div>

        <aside className="hidden md:flex md:w-[4%] h-full bg-slate-50 dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex-col items-center py-10 gap-10 overflow-hidden z-[600]">
          <div className="opacity-30 hover:opacity-100 transition-opacity flex flex-col items-center gap-1 mb-4">
            <Globe className="w-6 h-6 text-slate-400" />
            <span className="text-[6px] font-black uppercase vertical-text tracking-[0.5em] text-slate-400">
              BOLIVIA
            </span>
          </div>

          <div className="flex-1 flex flex-col gap-8 items-center">
            <CompactIcon icon={<Award className="w-5 h-5" />} tooltip="Certificación ENDE" />
            <CompactIcon icon={<Leaf className="w-5 h-5" />} tooltip="Energía limpia" />
            <CompactIcon icon={<TrendingUp className="w-5 h-5" />} tooltip="Ahorro proyectado" />

            <div className="w-6 h-[1px] bg-slate-200 dark:bg-slate-800" />

            {isAdmin ? (
              <button
                onClick={() => {
                  setDatasetMode((v) => !v);
                  showToast(!datasetMode ? 'Dataset ON (capturando chips)' : 'Dataset OFF');
                }}
                className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all shadow-lg hover:scale-110 active:scale-95 ${
                  datasetMode ? 'bg-amber-500 text-slate-900' : 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                }`}
                title={datasetMode ? 'Modo Dataset ON (guardando chips)' : 'Modo Dataset OFF'}
                type="button"
              >
                {datasetMode ? <Download className="w-5 h-5" /> : <Zap className="w-5 h-5 fill-current" />}
              </button>
            ) : (
              <button
                className="w-10 h-10 bg-amber-500 text-slate-900 rounded-xl flex items-center justify-center transition-all shadow-lg hover:scale-110 active:scale-95"
                title="Analizar techo"
                type="button"
              >
                <Zap className="w-5 h-5 fill-current" />
              </button>
            )}
          </div>

          <div className="flex flex-col items-center gap-8 pb-4">
            <button className="text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors" type="button">
              <Search className="w-6 h-6" />
            </button>
            <div className="w-10 h-10 bg-gradient-to-tr from-slate-200 to-slate-100 dark:from-slate-800 dark:to-slate-700 rounded-2xl border-2 border-white dark:border-slate-600 shadow-xl overflow-hidden">
              <img src="https://api.dicebear.com/7.x/shapes/svg?seed=SolarRail" alt="User" />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

const CompactIcon = ({ icon, tooltip }: { icon: React.ReactNode; tooltip: string }) => (
  <div className="group relative flex flex-col items-center cursor-help">
    <div className="w-10 h-10 text-slate-400 hover:text-amber-500 hover:bg-white dark:hover:bg-slate-800 rounded-xl flex items-center justify-center transition-all">
      {icon}
    </div>
    <div className="absolute right-full mr-4 top-1/2 -translate-y-1/2 bg-slate-900 text-white text-[10px] px-3 py-2 rounded-xl whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-all shadow-2xl font-black uppercase tracking-widest z-[1000] border border-white/10">
      {tooltip}
    </div>
  </div>
);

const FieldHelp = ({ text }: { text: string }) => (
  <div className="mt-2 flex items-start gap-2 text-xs text-slate-500 leading-relaxed">
    <Info className="w-4 h-4 mt-0.5 shrink-0 text-amber-500" />
    <span>{text}</span>
  </div>
);

const RoofPreviewCard = ({
  roof,
  onReset,
  compact = false,
}: {
  roof:
    | {
        area: number;
        lat?: number;
        lng?: number;
        polygon?: [number, number][];
      }
    | null
    | undefined;
  onReset?: () => void;
  compact?: boolean;
}) => {

  const MB_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN as string;

  const size = compact ? 420 : 520;
  const zoom = 19.8;

  const centerLat =
    typeof roof?.lat === 'number'
      ? roof.lat
      : roof?.polygon && roof.polygon.length > 0
        ? roof.polygon.reduce((acc, p) => acc + p[0], 0) / roof.polygon.length
        : -21.535;

  const centerLng =
    typeof roof?.lng === 'number'
      ? roof.lng
      : roof?.polygon && roof.polygon.length > 0
        ? roof.polygon.reduce((acc, p) => acc + p[1], 0) / roof.polygon.length
        : -64.73;

  // La preview del techo siempre usa imagen satelital de Mapbox — nunca cambia
  const staticUrl =
    roof && MB_TOKEN
      ? `https://api.mapbox.com/styles/v1/mapbox/satellite-v9/static/${centerLng},${centerLat},${zoom},0/${size}x${size}?access_token=${MB_TOKEN}`
      : '';

const [roofBase64, setRoofBase64] = useState<string | null>(null);
const setRoofBase64Global = useSolarStore((s: any) => s.setRoofBase64);

  useEffect(() => {
    if (!staticUrl) return;

    const convert = async () => {
      try {
        const res = await fetch(staticUrl);
        const blob = await res.blob();

        const reader = new FileReader();
        reader.onloadend = () => {
          const base64 = reader.result as string;
          setRoofBase64(base64);
          setRoofBase64Global(base64);
        };
        reader.readAsDataURL(blob);
      } catch (e) {
        console.error('Error convirtiendo imagen:', e);
      }
    };

    convert();
  }, [staticUrl, setRoofBase64Global]);

  const previewPolygon = useMemo<[number, number][]>(() => {
    if (!roof?.polygon || roof.polygon.length < 3) return [];

    const pts = roof.polygon;

    const polyCenterLat = pts.reduce((acc, p) => acc + p[0], 0) / pts.length;
    const polyCenterLng = pts.reduce((acc, p) => acc + p[1], 0) / pts.length;

    const VISUAL_SCALE = 1.20;

    return pts.map(([lat, lng]) => {
      const dLat = lat - polyCenterLat;
      const dLng = lng - polyCenterLng;

      return [
        polyCenterLat + dLat * VISUAL_SCALE,
        polyCenterLng + dLng * VISUAL_SCALE,
      ];
    });
  }, [roof]);

  const polygonPoints = useMemo(() => {
    if (!previewPolygon || previewPolygon.length < 3) return '';

    const project = (lat: number, lng: number) => {
      const sin = Math.sin((lat * Math.PI) / 180);
      const scale = 256 * Math.pow(2, zoom);

      const x = ((lng + 180) / 360) * scale;
      const y =
        (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale;

      return { x, y };
    };

    const centerProjected = project(centerLat, centerLng);
    const half = size / 2;

    return previewPolygon
      .map(([lat, lng]) => {
        const p = project(lat, lng);
        const x = p.x - centerProjected.x + half;
        const y = p.y - centerProjected.y + half;
        return `${x},${y}`;
      })
      .join(' ');
  }, [previewPolygon, centerLat, centerLng, size]);

  if (!roof) return null;

  return (
    <div
      className={`bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[2rem] shadow-sm overflow-hidden ${
        compact ? 'p-4' : 'p-5'
      }`}
    >
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <div className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-500 mb-1">
            Techo seleccionado
          </div>
          <div className="text-sm font-black text-slate-900 dark:text-white">
            {Math.round(roof.area)} m² detectados
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Esta simulación se calcula sobre el techo resaltado en la imagen satelital.
          </div>
        </div>

        {onReset && (
          <button
            onClick={onReset}
            type="button"
            className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-[10px] font-black uppercase tracking-widest text-slate-700 dark:text-slate-200 hover:bg-amber-500 hover:text-slate-900 transition-all"
          >
            Cambiar
          </button>
        )}
      </div>

      <div className="flex justify-center">
        <div className="relative w-full max-w-[520px] aspect-square rounded-[1.5rem] overflow-hidden border border-slate-200/70 dark:border-slate-700 bg-slate-950 shadow-inner">
          {staticUrl ? (
            <img
              src={staticUrl}
              alt="Vista satelital del techo detectado"
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-slate-950" />
          )}

          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(245,158,11,0.12),transparent_60%)] pointer-events-none" />

          <svg
            viewBox={`0 0 ${size} ${size}`}
            className="absolute inset-0 w-full h-full pointer-events-none"
            preserveAspectRatio="none"
          >
            {polygonPoints && (
              <>
                <polygon
                  points={polygonPoints}
                  fill="rgba(245,158,11,0.16)"
                  stroke="rgba(245,158,11,0.28)"
                  strokeWidth="18"
                  strokeLinejoin="round"
                />
                <polygon
                  points={polygonPoints}
                  fill="rgba(245,158,11,0.22)"
                  stroke="#F59E0B"
                  strokeWidth="5"
                  strokeLinejoin="round"
                />
              </>
            )}
          </svg>

          <div className="absolute left-3 top-3">
            <div className="px-2.5 py-1 rounded-full bg-emerald-500/95 text-white text-[10px] font-black uppercase tracking-widest shadow-lg">
              Confirmado
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const StepEnergy = () => {
  const {
    energyInput,
    setEnergyInput,
    selectedRoof,
    coverageFraction,
    setCoverageFraction,
    userCategory,
    setUserCategory,
    calculateResults,
    reset
  } = useSolarStore();

  const [isCalculating, setIsCalculating] = useState(false);

  const handleContinue = async () => {
    try {
      setIsCalculating(true);
      await calculateResults();
    } finally {
      setIsCalculating(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-8">
      <div>
        <span className="text-[10px] font-black uppercase tracking-[0.5em] text-amber-500 block mb-3">
          Paso 02 · Datos de consumo
        </span>

        <h3 className="text-5xl font-black tracking-tighter leading-none mb-4">
          {Math.round(selectedRoof?.area || 0)}
          <span className="text-xl font-medium text-slate-300 ml-2">m² detectados</span>
        </h3>

        <p className="text-sm text-slate-500 font-medium leading-relaxed max-w-2xl">
          Ingresa los datos de tu factura mensual. Con eso estimaremos cuánto sistema solar puedes instalar,
          cuánto costaría y qué porcentaje real de tu consumo se podría cubrir con el techo disponible.
        </p>
        {selectedRoof?.source === 'fallback' && selectedRoof?.fallbackNote && (
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-300">
            {selectedRoof.fallbackNote}
          </div>
        )}
      </div>
      <RoofPreviewCard
        roof={selectedRoof}
        onReset={() => reset()}
      />

      {selectedRoof?.source !== 'manual' && (
        <div className="bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 p-5 rounded-[2rem]">
          <div className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400 mb-2">
            Validación IA
          </div>
          <div className="text-sm font-black text-slate-900 dark:text-white mb-3">
            ¿La detección del techo se ve correcta?
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={() => (window as any).__roofFeedback?.('correct')}
              disabled={(window as any).__roofFeedbackBusy}
              className="py-3 rounded-2xl bg-emerald-500 text-white font-black text-[10px] uppercase tracking-widest disabled:opacity-50"
              type="button"
            >
              Correcto
            </button>
            <button
              onClick={() => (window as any).__roofFeedback?.('partial')}
              disabled={(window as any).__roofFeedbackBusy}
              className="py-3 rounded-2xl bg-amber-500 text-slate-900 font-black text-[10px] uppercase tracking-widest disabled:opacity-50"
              type="button"
            >
              Más o menos
            </button>
            <button
              onClick={() => (window as any).__roofFeedback?.('incorrect')}
              disabled={(window as any).__roofFeedbackBusy}
              className="py-3 rounded-2xl bg-rose-500 text-white font-black text-[10px] uppercase tracking-widest disabled:opacity-50"
              type="button"
            >
              Incorrecto
            </button>
          </div>
        </div>
      )}

      <div className="bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 p-6 rounded-[2.5rem]">
        <div className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400 mb-3">
          Tipo de usuario
        </div>

        <div className="grid grid-cols-3 gap-3">
          {(['residential', 'commercial', 'industrial'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setUserCategory(cat)}
              className={`py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all ${
                userCategory === cat
                  ? 'bg-white dark:bg-slate-800 border-2 border-amber-500 text-slate-900 dark:text-white shadow-lg'
                  : 'bg-slate-100 dark:bg-slate-900 border-2 border-transparent text-slate-500'
              }`}
            >
              {cat === 'residential' ? 'Residencial' : cat === 'commercial' ? 'Comercial' : 'Industrial'}
            </button>
          ))}
        </div>

        <FieldHelp text="Selecciona la categoría que más se parece al uso del inmueble. Esto ayuda a aplicar la tarifa y el comportamiento de consumo correctos." />
      </div>

      <div className="grid grid-cols-1 gap-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 rounded-[2.5rem] shadow-sm">
          <div className="text-sm font-black text-slate-900 dark:text-white mb-2">
            Monto mensual pagado
          </div>

          <div className="relative group">
            <input
              type="number"
              value={energyInput.billBs || ''}
              onChange={(e) => setEnergyInput({ billBs: Number(e.target.value) })}
              placeholder="Ej. 250"
              className="w-full p-8 bg-slate-50 dark:bg-slate-950 border-2 border-slate-100 dark:border-slate-800 rounded-[2.5rem] outline-none focus:border-amber-500 transition-all text-3xl font-black text-center shadow-inner"
            />
            <div className="absolute right-8 top-1/2 -translate-y-1/2 text-slate-300 font-black text-xl">
              Bs
            </div>
          </div>

          <FieldHelp text="Es el total que normalmente pagas cada mes en tu factura de luz. Puedes encontrarlo en la parte final del documento." />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 rounded-[2.5rem] shadow-sm">
          <div className="text-sm font-black text-slate-900 dark:text-white mb-2">
            Consumo mensual
          </div>

          <div className="relative group">
            <input
              type="number"
              value={energyInput.consumptionKwh || ''}
              onChange={(e) => setEnergyInput({ consumptionKwh: Number(e.target.value) })}
              placeholder="Ej. 180"
              className="w-full p-8 bg-slate-50 dark:bg-slate-950 border-2 border-slate-100 dark:border-slate-800 rounded-[2.5rem] outline-none focus:border-amber-500 transition-all text-3xl font-black text-center shadow-inner"
            />
            <div className="absolute right-8 top-1/2 -translate-y-1/2 text-slate-300 font-black text-xl">
              kWh
            </div>
          </div>

          <FieldHelp text="Busca en tu factura el dato de consumo del mes, expresado en kWh. Ese valor representa cuánta energía usaste en el periodo." />
        </div>
      </div>

      <div className="bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 p-6 rounded-[2.5rem]">
        <div className="flex items-center justify-between mb-3">
          <div>
            <div className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400">
              Cobertura deseada
            </div>
            <div className="text-sm font-black text-slate-900 dark:text-white">
              ¿Qué porcentaje de tu consumo quieres cubrir?
            </div>
          </div>
          <div className="text-xl font-black text-amber-500">{Math.round(coverageFraction * 100)}%</div>
        </div>

        <input
          type="range"
          min={30}
          max={100}
          step={5}
          value={Math.round(coverageFraction * 100)}
          onChange={(e) => setCoverageFraction(Number(e.target.value) / 100)}
          className="w-full"
        />

        <FieldHelp text="100% significa intentar cubrir todo tu consumo. Si el techo no tiene área suficiente, la simulación mostrará automáticamente el porcentaje máximo posible." />
      </div>

      <button
        onClick={handleContinue}
        disabled={!energyInput.billBs || !energyInput.consumptionKwh || isCalculating}
        className="w-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 py-6 rounded-[2.5rem] font-black text-xl flex items-center justify-center gap-4 shadow-xl hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-30"
        type="button"
      >
        {isCalculating ? (
          <>
            <Loader2 className="w-6 h-6 animate-spin" />
            Generando simulación
          </>
        ) : (
          <>
            Ver simulación <ChevronRight className="w-6 h-6" />
          </>
        )}
      </button>
    </motion.div>
  );
};

const StepReport = ({ onGoToMarketplace }: { onGoToMarketplace: () => void }) => {
  const {
    results,
    selectedRoof,
    downloadLastQuotePdf,
    isLoggedIn,
    energyInput,
    coverageFraction,
    reset,
    setStep,
    recommendedScenarios,
  } = useSolarStore();

  const [isDownloading, setIsDownloading] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [askLead, setAskLead] = useState(false);
  const [lead, setLead] = useState({ name: '', phone: '', city: '' });
  const [impactSequenceDone, setImpactSequenceDone] = useState(false);

  const confettiDoneRef = useRef(false);

  useEffect(() => {
    if (!results || confettiDoneRef.current) return;
    confettiDoneRef.current = true;

    const duration = 1800;
    const end = Date.now() + duration;

    const frame = () => {
      confetti({ particleCount: 6, spread: 70, startVelocity: 35, origin: { x: 0 } });
      confetti({ particleCount: 6, spread: 70, startVelocity: 35, origin: { x: 1 } });
      if (Date.now() < end) requestAnimationFrame(frame);
    };

    confetti({ particleCount: 120, spread: 90, origin: { y: 0.6 } });
    frame();
  }, [results]);

  useEffect(() => {
    return () => { confettiDoneRef.current = false; };
  }, []);

  if (!results) return null;

  const roofSource = selectedRoof?.source ?? 'model';
  const fallbackNote = selectedRoof?.fallbackNote ?? null;

  const installCost = Number(results.estimatedCost ?? 0);
  const currentBillAnnualBs = Number(results.currentBillAnnualBs ?? 0);
  const costWithoutSolar25y = Number(results.gridCost25yBs ?? ((Number(energyInput.billBs ?? 0) || 0) * 12 * 25));
  const solarCost25y = Number(results.solarCost25yBs ?? 0);
  const economicDifference = Number(results.netSavings25yBs ?? 0);
  const equivalentYearsOfCurrentBill = Number(results.equivalentYearsOfCurrentBill ?? 0);

  const roofLimitActive = Boolean(results.roofLimitReached);
  const requestedCoveragePct = Math.round(Number(coverageFraction ?? 0) * 100);
  const maxCoveragePct = Math.round(coverageDisplay(results.maxCoverageFractionByRoof));
  const appliedCoveragePct = Math.round(coverageDisplay(results.recommendedCoverageFraction));

  const doDownload = async (leadData?: { name?: string; phone?: string; city?: string }) => {
    setErrMsg(null);
    setIsDownloading(true);
    try {
      await downloadLastQuotePdf(leadData);
      setShowSuccess(true);
      window.setTimeout(() => setShowSuccess(false), 3000);
    } catch (e: any) {
      setErrMsg(e?.message || 'No se pudo descargar el PDF');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleDownload = () => {
    if (!isLoggedIn) { setAskLead(true); return; }
    void doDownload();
  };

  const summaryCards = [
    { icon: <Zap className="w-4 h-4" />, label: 'Potencia recomendada', value: `${safeNum(results.kwp, 3)} kWp`, desc: 'Tamaño estimado del sistema solar' },
    { icon: <Leaf className="w-4 h-4" />, label: 'Energía anual', value: `${results.annualKwh.toLocaleString()} kWh`, desc: 'Electricidad generada en un año' },
    { icon: <CreditCard className="w-4 h-4" />, label: 'Ahorro anual', value: `Bs ${results.savingsBs.toLocaleString()}`, desc: 'Reducción estimada en tu factura' },
    { icon: <Calendar className="w-4 h-4" />, label: 'Retorno estimado', value: `${safeNum(results.roiYears, 1)} años`, desc: 'Tiempo aproximado para recuperar la inversión' },
    { icon: <Sun className="w-4 h-4" />, label: 'HSP anual usada', value: `${safeNum(results.hspAnnualUsed, 1)} h`, desc: 'Radiación solar histórica usada en el cálculo' },
  ];

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-amber-500 text-slate-900 rounded-xl flex items-center justify-center shadow-lg">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-xs font-black uppercase tracking-[0.2em] text-slate-900 dark:text-white">
              Simulación solar
            </h4>
            <RoofPreviewCard roof={selectedRoof} onReset={() => { reset(); setStep(1); }} compact />
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest leading-none">
              Resultado explicado en lenguaje simple
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <a
            href={FEEDBACK_FORM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest bg-emerald-500 text-white hover:bg-emerald-600 hover:scale-105 active:scale-95 transition-all"
          >
            <CheckCircle2 className="w-4 h-4" />
            AYUDANOS A MEJORAR CON ESTA ENCUESTA 
          </a>

          <button
            onClick={handleDownload}
            disabled={isDownloading}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
              isDownloading
                ? 'bg-slate-100 text-slate-400'
                : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:scale-105 active:scale-95'
            }`}
            type="button"
          >
            {isDownloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {isDownloading ? 'Preparando PDF...' : 'Descargar PDF'}
          </button>
        </div>
      </div>



      <AnimatePresence>
        {errMsg && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} className="bg-rose-50 text-rose-800 border border-rose-200 p-4 rounded-2xl text-xs font-bold">
            {errMsg}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {askLead && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[2000] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98, y: 10 }} className="w-full max-w-md bg-white dark:bg-slate-950 rounded-[2.5rem] p-8 shadow-2xl border border-slate-200 dark:border-slate-800">
              <div className="mb-6">
                <div className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-500">Guardar cotización</div>
                <h4 className="text-2xl font-black tracking-tighter text-slate-900 dark:text-white">Antes de descargar</h4>
                <p className="text-xs text-slate-500 font-medium mt-2">Puedes dejarnos tus datos para guardar esta cotización y compartirla después.</p>
              </div>
              <div className="space-y-3">
                <input value={lead.name} onChange={(e) => setLead((s) => ({ ...s, name: e.target.value }))} placeholder="Nombre (opcional)" className="w-full px-5 py-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 outline-none" />
                <input value={lead.phone} onChange={(e) => setLead((s) => ({ ...s, phone: e.target.value }))} placeholder="Teléfono (opcional)" className="w-full px-5 py-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 outline-none" />
                <input value={lead.city} onChange={(e) => setLead((s) => ({ ...s, city: e.target.value }))} placeholder="Ciudad (opcional)" className="w-full px-5 py-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 outline-none" />
              </div>
              <div className="flex gap-3 mt-8">
                <button onClick={() => setAskLead(false)} className="flex-1 py-4 rounded-2xl border border-slate-200 dark:border-slate-800 font-black text-xs uppercase tracking-widest" type="button">Cancelar</button>
                <button onClick={() => { setAskLead(false); void doDownload({ name: lead.name || undefined, phone: lead.phone || undefined, city: lead.city || undefined }); }} className="flex-1 py-4 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-black text-xs uppercase tracking-widest" type="button">Descargar PDF</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div initial={{ opacity: 0, y: 18, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.45 }} className="bg-gradient-to-br from-emerald-500 to-emerald-600 p-6 md:p-10 rounded-[2rem] md:rounded-[3.5rem] text-white shadow-[0_30px_60px_-15px_rgba(16,185,129,0.3)] relative overflow-hidden">
        {roofSource === 'fallback' && fallbackNote && (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 p-6 rounded-[2.5rem] shadow-sm">
            <div className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-600 mb-2">Apoyo de detección</div>
            <div className="text-sm font-black text-slate-900 dark:text-white leading-snug">{fallbackNote}</div>
          </motion.div>
        )}

        {roofSource === 'manual' && (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 p-6 rounded-[2.5rem] shadow-sm">
            <div className="text-[10px] font-black uppercase tracking-[0.3em] text-emerald-600 mb-2">Delimitación manual</div>
            <div className="text-sm font-black text-slate-900 dark:text-white leading-snug">Este resultado fue calculado usando un polígono dibujado manualmente por el usuario sobre el mapa.</div>
          </motion.div>
        )}

        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-2 opacity-80">
            <TrendingUp className="w-4 h-4" />
            <span className="text-[10px] font-black uppercase tracking-[0.3em]">Resumen principal</span>
          </div>
          <div className="text-5xl font-black tracking-tighter mb-3">
            Bs <AnimatedNumber value={installCost} />
          </div>
          <p className="text-lg font-black mb-2">Costo estimado del sistema solar</p>
          <p className="text-sm font-bold opacity-85 leading-relaxed max-w-[85%]">
            Para tu techo de {Math.round(selectedRoof?.area || 0)} m², el sistema estima una instalación capaz de generar aproximadamente {results.annualKwh.toLocaleString()} kWh al año.
          </p>
        </div>
        <Sun className="absolute -right-12 -bottom-12 w-64 h-64 text-white/10 rotate-12" />
      </motion.div>

      <div className="grid grid-cols-2 gap-4">
        <LargeCompareCard title="Instalar paneles solares" value={`Bs ${Math.round(installCost).toLocaleString()}`} subtitle="Costo estimado total del sistema" desc="Es la inversión aproximada para implementar el sistema recomendado." />
        <LargeCompareCard title="Seguir pagando luz 25 años" value={`Bs ${Math.round(costWithoutSolar25y).toLocaleString()}`} subtitle="Costo referencial sin instalar paneles" desc="Es lo que pagarías manteniendo una factura mensual similar durante 25 años." />
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 rounded-[2.5rem] shadow-sm">
        <div className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400 mb-2">Comparación simple</div>
        <div className="text-3xl font-black text-slate-900 dark:text-white tracking-tight mb-2">Diferencia aproximada: Bs {Math.round(economicDifference).toLocaleString()}</div>
        <div className="text-sm text-slate-500 font-medium leading-relaxed">Este valor compara el costo estimado del sistema frente a seguir pagando facturas similares durante 25 años. Es una referencia simple para ayudar a tomar una decisión.</div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 rounded-[2.5rem] shadow-sm">
        <div className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400 mb-2">Equivalencia frente a tu factura actual</div>
        <div className="text-3xl font-black text-slate-900 dark:text-white tracking-tight mb-2">{safeNum(equivalentYearsOfCurrentBill, 1)} años</div>
        <div className="text-sm text-slate-500 font-medium leading-relaxed">El costo estimado del sistema solar equivale aproximadamente a {safeNum(equivalentYearsOfCurrentBill, 1)} años de seguir pagando una factura anual cercana a Bs {Math.round(currentBillAnnualBs).toLocaleString()}.</div>
      </div>

      {roofLimitActive && (
        <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 p-6 rounded-[2.5rem] shadow-sm">
          <div className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-600 mb-2">Límite por área disponible</div>
          <div className="text-sm font-black text-slate-900 dark:text-white leading-snug">Tu techo no tiene área suficiente para cubrir completamente el porcentaje solicitado. La simulación se ajustó automáticamente al máximo técnicamente posible con el espacio disponible.</div>
          <div className="grid grid-cols-3 gap-3 mt-4">
            <MiniStat label="Cobertura solicitada" value={`${requestedCoveragePct}%`} />
            <MiniStat label="Máximo por techo" value={`${maxCoveragePct}%`} />
            <MiniStat label="Cobertura aplicada" value={`${appliedCoveragePct}%`} />
          </div>
          <div className="grid grid-cols-2 gap-3 mt-3">
            <MiniStat label="Área requerida" value={`${safeNum(results.requiredAreaM2, 2)} m²`} />
            <MiniStat label="Área disponible" value={`${safeNum(results.usableAreaM2, 2)} m²`} />
          </div>
        </div>
      )}

      {results.guidanceNote && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 rounded-[2.5rem] shadow-sm">
          <div className="text-[8px] font-black uppercase text-slate-400 tracking-[0.2em] mb-2">Explicación del resultado</div>
          <div className="text-sm font-black text-slate-900 dark:text-white leading-snug">{results.guidanceNote}</div>
        </motion.div>
      )}

      <motion.div initial="hidden" animate="visible" variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.08 } } }} className="grid grid-cols-2 gap-4">
        {summaryCards.map((item, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 20, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.4 }}>
            <ReportCard icon={item.icon} label={item.label} value={item.value} desc={item.desc} />
          </motion.div>
        ))}
      </motion.div>

      {recommendedScenarios?.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 rounded-[2.5rem] shadow-sm">
          <div className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400 mb-2">Escenarios sugeridos</div>
          <div className="text-xl font-black text-slate-900 dark:text-white mb-4">Combinaciones recomendadas para tu caso</div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {recommendedScenarios.map((scenario: SuggestedScenario, idx: number) => (
              <div key={`${scenario.recommendationType}-${idx}`} className="rounded-[2rem] border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-5">
                <div className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-500 mb-2">{scenario.label}</div>
                <div className="text-2xl font-black text-slate-900 dark:text-white mb-1">{scenario.kwp.toFixed(2)} kWp</div>
                <div className="text-sm text-slate-500 font-medium mb-4">Cobertura objetivo: {Math.round(scenario.coverageFraction * 100)}%</div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between gap-3"><span className="text-slate-500">Energía anual</span><span className="font-black text-slate-900 dark:text-white">{Math.round(scenario.annualKwh).toLocaleString()} kWh</span></div>
                  <div className="flex justify-between gap-3"><span className="text-slate-500">Costo estimado</span><span className="font-black text-slate-900 dark:text-white">Bs {Math.round(scenario.estimatedCostBs).toLocaleString()}</span></div>
                  <div className="flex justify-between gap-3"><span className="text-slate-500">Ahorro anual</span><span className="font-black text-slate-900 dark:text-white">Bs {Math.round(scenario.savingsBsYear).toLocaleString()}</span></div>
                  <div className="flex justify-between gap-3"><span className="text-slate-500">ROI</span><span className="font-black text-slate-900 dark:text-white">{scenario.roiYears == null ? '—' : `${scenario.roiYears.toFixed(1)} años`}</span></div>
                </div>
                {scenario.note && <div className="mt-4 text-xs text-slate-500 font-medium leading-relaxed">{scenario.note}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      <EnvironmentalImpactPanel results={results} onSequenceDone={() => setImpactSequenceDone(true)} />

      {impactSequenceDone && (
        <>
          <AnimatePresence>
            {showSuccess && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-3 bg-emerald-500/10 border border-emerald-500/20 p-4 rounded-2xl text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-5 h-5" />
                <span className="text-xs font-black uppercase tracking-widest">Informe descargado con éxito</span>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="space-y-4 pt-4">
            <button onClick={onGoToMarketplace} className="w-full bg-amber-500 text-slate-900 py-7 rounded-[3rem] font-black text-xl flex items-center justify-center gap-4 group shadow-2xl hover:-translate-y-1 active:scale-95 transition-all" type="button">
              Ver instaladores recomendados
              <ArrowRight className="w-6 h-6 group-hover:translate-x-2 transition-transform" />
            </button>
            <p className="text-center text-[9px] text-slate-400 font-bold uppercase tracking-[0.2em] px-10 leading-relaxed">
              *Cálculos basados en radiación solar histórica y en los datos ingresados por el usuario.
            </p>
          </div>
        </>
      )}
    </div>
  );
};

const AnimatedNumber = ({ value, duration = 1 }: { value: number; duration?: number }) => {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    let start = 0;
    const increment = value / (duration * 60);
    const step = () => {
      start += increment;
      if (start >= value) { setDisplay(value); return; }
      setDisplay(start);
      requestAnimationFrame(step);
    };
    step();
  }, [value, duration]);
  return <span>{Math.round(display).toLocaleString()}</span>;
};

const ReportCard = ({ icon, label, value, desc }: { icon: React.ReactNode; label: string; value: string; desc: string }) => (
  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 rounded-[2.5rem] flex flex-col hover:border-amber-500/30 transition-all group shadow-sm">
    <div className="text-amber-500 mb-3 bg-amber-50 dark:bg-amber-900/10 w-8 h-8 rounded-lg flex items-center justify-center group-hover:scale-110 transition-transform">{icon}</div>
    <div className="text-[8px] font-black uppercase text-slate-400 tracking-[0.2em] mb-1">{label}</div>
    <div className="text-xl font-black text-slate-900 dark:text-white tracking-tighter mb-1 leading-none">{value}</div>
    <div className="text-[10px] text-slate-500 font-medium leading-snug">{desc}</div>
  </div>
);

const LargeCompareCard = ({ title, value, subtitle, desc }: { title: string; value: string; subtitle: string; desc: string }) => (
  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-7 rounded-[2.5rem] shadow-sm">
    <div className="text-[10px] font-black uppercase tracking-[0.25em] text-slate-400 mb-2">{title}</div>
    <div className="text-3xl font-black tracking-tight text-slate-900 dark:text-white mb-2">{value}</div>
    <div className="text-sm font-black text-slate-700 dark:text-slate-200 mb-2">{subtitle}</div>
    <div className="text-sm text-slate-500 font-medium leading-relaxed">{desc}</div>
  </div>
);

const MiniStat = ({ label, value }: { label: string; value: string }) => (
  <div className="bg-white/70 dark:bg-slate-900/60 border border-amber-200/50 dark:border-amber-900/30 p-4 rounded-2xl">
    <div className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-400 mb-1">{label}</div>
    <div className="text-lg font-black text-slate-900 dark:text-white">{value}</div>
  </div>
);

const MarketplaceOverlay = ({ onBack, installers }: { onBack: () => void; installers: any[] }) => {
  const top = (installers ?? []).slice(0, 6);
  const [selectedInstaller, setSelectedInstaller] = useState<any | null>(null);

  return (
    <motion.div key="marketplace-full" initial={{ opacity: 0, scale: 0.95, x: 100 }} animate={{ opacity: 1, scale: 1, x: 0 }} exit={{ opacity: 0, scale: 1.05, x: 100 }} className="absolute inset-0 z-[1000] bg-white dark:bg-slate-950 overflow-y-auto no-scrollbar">
      <div className="max-w-7xl mx-auto px-16 py-24">
        <div className="flex flex-col md:flex-row md:items-center gap-6 md:gap-10 mb-10 md:mb-20">
          <button onClick={onBack} className="p-8 bg-white dark:bg-slate-900 rounded-[3rem] shadow-2xl hover:bg-slate-50 active:scale-95 transition-all border border-slate-100 dark:border-slate-800" type="button">
            <ArrowLeft className="w-10 h-10 text-slate-900 dark:text-white" />
          </button>
          <div>
            <h2 className="text-4xl md:text-7xl font-black tracking-tighter leading-none mb-4">Proveedores</h2>
            <p className="text-slate-500 font-bold text-2xl uppercase tracking-widest opacity-60">Instalación garantizada en toda Bolivia.</p>
          </div>
        </div>

        <MarketplaceSummary />

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-12 mt-10 md:mt-20">
          {top.length === 0 ? (
            <div className="md:col-span-2 lg:col-span-3">
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/40 p-6 md:p-6 md:p-10">
                <div className="text-slate-900 dark:text-white text-xl font-black tracking-tight mb-2">Aún no hay instaladores aprobados</div>
                <div className="text-slate-500 font-medium max-w-2xl">Cuando existan instaladores aprobados en Supabase, aparecerán aquí automáticamente.</div>
              </div>
            </div>
          ) : (
            top.map((inst: any) => (
              <InstallerCard key={inst.id ?? inst.installer_id} installer={inst} onClick={() => setSelectedInstaller(inst)} />
            ))
          )}
        </div>
      </div>
      <AnimatePresence>
        {selectedInstaller && <InstallerDetailModal installer={selectedInstaller} onClose={() => setSelectedInstaller(null)} />}
      </AnimatePresence>
    </motion.div>
  );
};

function safeNum(v: number | undefined | null, decimals = 1) {
  const n = Number(v ?? 0);
  if (!Number.isFinite(n)) return '0';
  return n.toFixed(decimals);
}

function coverageDisplay(v: number | undefined | null) {
  const n = Number(v ?? 0);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, n * 100));
}

export default MapAnalysisPage;
