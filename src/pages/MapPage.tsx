import React, { useState, useCallback } from 'react';
import { MapContainer, TileLayer, Polygon, useMapEvents, useMap, ZoomControl } from 'react-leaflet';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Info,
  MousePointer2,
  Maximize2,
  Locate,
  Layers,
  X,
  Zap,
  DollarSign,
  BarChart3,
  Download,
  Send,
  AlertCircle,
  TrendingUp
} from 'lucide-react';

import { UserRole, AppState, RoofAnalysis } from '../types';
import { detectRoof, exportRoofChip } from '../lib/api/roof';

interface MapPageProps {
  role: UserRole;
}

const MapPage: React.FC<MapPageProps> = ({ role }) => {
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [selectedRoof, setSelectedRoof] = useState<RoofAnalysis | null>(null);
  const [mapType, setMapType] = useState<'osm' | 'sat'>('sat');
  const [clickPos, setClickPos] = useState<[number, number] | null>(null);

  // ✅ Dataset mode
  const [datasetMode, setDatasetMode] = useState(false);
  const [lastChipId, setLastChipId] = useState<string | null>(null);

  // ✅ Mini toast
  const [toast, setToast] = useState<string | null>(null);

  const runDetection = useCallback(async (lat: number, lng: number) => {
    setAppState(AppState.LOADING);
    setClickPos([lat, lng]);
    setSelectedRoof(null);

    try {
      const out = await detectRoof({ lat, lng, mapType });

      // Resumen rápido (estimación UI)
      const area = out.area_m2;
      const potentialKwp = Number((area * 0.15).toFixed(1));
      const annualKwh = Math.round(area * 1800 * 0.75);
      const savingsUsd = Math.round(annualKwh * 0.12);

      const roof: RoofAnalysis = {
        id: out.roof_id,
        lat,
        lng,
        area,
        potentialKwp,
        annualKwh,
        savingsUsd,
        roiYears: 6.5,
        polygon: out.polygon
      };

      setSelectedRoof(roof);
      setAppState(AppState.SUCCESS);
    } catch {
      setAppState(AppState.ERROR);
    }
  }, [mapType]);

  // ✅ Click handler: dataset OR normal detection
  const handleMapClick = useCallback(async (lat: number, lng: number) => {
    if (!datasetMode) {
      return runDetection(lat, lng);
    }

    try {
      const out = await exportRoofChip({ lat, lng });
      setLastChipId(out.id);

      setToast(`✅ Chip guardado: ${out.id}`);
      window.setTimeout(() => setToast(null), 1800);
    } catch (e) {
      console.error('Error exportando chip:', e);
      setToast('❌ Error guardando chip');
      window.setTimeout(() => setToast(null), 1800);
    }
  }, [datasetMode, runDetection]);

  return (
    <div className="relative h-[calc(100vh-64px)] w-full overflow-hidden bg-slate-900">

      {/* ✅ Toast mini aviso */}
      {toast && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[3000] px-4 py-2 rounded-xl shadow-lg bg-white/90 backdrop-blur border border-slate-200 text-slate-800 text-sm pointer-events-none">
          {toast}
        </div>
      )}

      <MapContainer
        center={[-21.535, -64.73]} // ✅ Tarija (para recolectar dataset)
        zoom={16}
        zoomControl={false}
        maxZoom={22}
        scrollWheelZoom={true}
        className="z-0"
      >
        <ZoomControl position="bottomright" />

        <TileLayer
          url={mapType === 'sat'
            ? "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            : "https://{s}.tile.openstreetmap.org/{z}/{y}/{x}.png"
          }
          attribution={mapType === 'sat' ? 'Esri' : 'OSM'}
          maxZoom={22}
        />

        <MapClickHandler onClick={handleMapClick} />

        {selectedRoof && (
          <Polygon
            positions={selectedRoof.polygon}
            pathOptions={{
              color: '#f59e0b',
              fillOpacity: 0.4,
              weight: 3,
              dashArray: '5, 10'
            }}
          />
        )}

        <MapControls
          onToggleLayer={() => setMapType(mapType === 'osm' ? 'sat' : 'osm')}
          mapType={mapType}
          datasetMode={datasetMode}
          onToggleDataset={() => setDatasetMode(v => !v)}
        />
      </MapContainer>

      {/* Overlays */}
      <div className="absolute top-6 left-6 pointer-events-none z-[1000] hidden md:block">
        <motion.div
          initial={{ x: -100, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-md p-4 rounded-2xl shadow-2xl border border-white/20 max-w-xs pointer-events-auto"
        >
          <div className="flex items-center gap-3 mb-2">
            <div className="w-8 h-8 bg-amber-500 rounded-lg flex items-center justify-center">
              <MousePointer2 className="w-4 h-4 text-white" />
            </div>
            <h3 className="font-bold text-sm">Analizador de Techo</h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Haz clic sobre un techo para analizar. Activa Dataset para guardar chips de entrenamiento (Tarija).
          </p>
          <div className="mt-3 text-[11px] text-slate-600 dark:text-slate-400">
            <span className="font-bold">Dataset:</span> {datasetMode ? 'ON ✅' : 'OFF'}
            {lastChipId ? <span className="ml-2 font-mono">Último: {lastChipId}</span> : null}
          </div>
        </motion.div>
      </div>

      <AnimatePresence>
        {appState === AppState.LOADING && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/20 backdrop-blur-sm z-[2000] pointer-events-none">
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              className="bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-2xl flex flex-col items-center gap-6 border border-slate-200 dark:border-slate-800"
            >
              <div className="relative">
                <div className="w-20 h-20 border-4 border-amber-500/20 border-t-amber-500 rounded-full animate-spin" />
                <Zap className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 text-amber-500 animate-pulse" />
              </div>
              <div className="text-center">
                <h4 className="font-bold text-xl mb-1">Detectando Estructura</h4>
                <p className="text-sm text-slate-500">Analizando radiación y obstáculos...</p>
              </div>
              <div className="w-48 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <motion.div
                  initial={{ x: '-100%' }}
                  animate={{ x: '100%' }}
                  transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                  className="w-full h-full bg-amber-500"
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {appState === AppState.ERROR && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="absolute top-6 right-6 z-[2100] bg-rose-50 text-rose-800 border border-rose-200 px-5 py-4 rounded-2xl shadow-xl flex items-start gap-3"
          >
            <AlertCircle className="w-5 h-5 mt-0.5" />
            <div>
              <div className="font-bold text-sm">No se pudo detectar el techo</div>
              <div className="text-xs opacity-80 mt-0.5">
                Verifica que el Roof API esté encendido y VITE_ROOF_API_URL esté configurado.
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selectedRoof && appState === AppState.SUCCESS && (
          <ResultsPanel
            analysis={selectedRoof}
            onClose={() => {
              setAppState(AppState.IDLE);
              setSelectedRoof(null);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

const MapClickHandler = ({ onClick }: { onClick: (lat: number, lng: number) => void }) => {
  useMapEvents({
    click: (e) => onClick(e.latlng.lat, e.latlng.lng),
  });
  return null;
};

const MapControls = ({
  onToggleLayer,
  mapType,
  datasetMode,
  onToggleDataset,
}: {
  onToggleLayer: () => void;
  mapType: string;
  datasetMode: boolean;
  onToggleDataset: () => void;
}) => {
  const map = useMap();

  const handleLocate = () => {
    map.locate().on('locationfound', (e) => {
      map.flyTo(e.latlng, 18);
    });
  };

  // ✅ Si tu sidebar derecha tapa los controles, mueve esto:
  // right-6 -> right-20
  // bottom-10 -> bottom-24
  return (
    <div className="absolute bottom-10 right-6 flex flex-col gap-3 z-[3000]">
      <button
        onClick={handleLocate}
        className="w-12 h-12 bg-white dark:bg-slate-900 rounded-xl shadow-xl flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors border border-slate-200 dark:border-slate-700"
        title="Mi ubicación"
      >
        <Locate className="w-5 h-5 text-slate-600 dark:text-slate-400" />
      </button>

      {/* ✅ Botón capa */}
      <button
        onClick={onToggleLayer}
        className="w-12 h-12 bg-white dark:bg-slate-900 rounded-xl shadow-xl flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors border border-slate-200 dark:border-slate-700"
        title="Cambiar capa"
      >
        <Layers className="w-5 h-5 text-slate-600 dark:text-slate-400" />
      </button>

      {/* ✅ Botón dataset */}
      <button
        onClick={onToggleDataset}
        className={`w-12 h-12 rounded-xl shadow-xl flex items-center justify-center transition-colors border
          ${datasetMode
            ? 'bg-amber-500 border-amber-300 text-white'
            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        title={datasetMode ? 'Modo Dataset: ON (guardando chips)' : 'Modo Dataset: OFF'}
      >
        <Download className="w-5 h-5" />
      </button>

      <div className="flex flex-col rounded-xl overflow-hidden shadow-xl border border-slate-200 dark:border-slate-700">
        <button
          onClick={() => map.zoomIn()}
          className="w-12 h-12 bg-white dark:bg-slate-900 flex items-center justify-center border-b border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors text-xl font-bold"
        >
          +
        </button>
        <button
          onClick={() => map.zoomOut()}
          className="w-12 h-12 bg-white dark:bg-slate-900 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors text-xl font-bold"
        >
          −
        </button>
      </div>
    </div>
  );
};

const ResultsPanel = ({ analysis, onClose }: { analysis: RoofAnalysis, onClose: () => void }) => {
  return (
    <motion.div
      initial={{ y: '100%', opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: '100%', opacity: 0 }}
      transition={{ type: 'spring', damping: 25, stiffness: 200 }}
      className="absolute bottom-0 md:bottom-auto md:top-6 md:right-6 w-full md:w-[400px] h-auto md:max-h-[calc(100vh-100px)] z-[1000] p-4 pointer-events-none"
    >
      <div className="bg-white dark:bg-slate-900 rounded-t-3xl md:rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden pointer-events-auto flex flex-col max-h-[70vh] md:max-h-full">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-amber-50/50 dark:bg-amber-900/10">
          <div>
            <h2 className="font-bold text-lg">Análisis de Techo</h2>
            <p className="text-xs text-slate-500 font-mono">Ref: {analysis.id}</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-full transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <MetricCard icon={<Maximize2 className="w-4 h-4" />} label="Área Útil" value={`${analysis.area} m²`} sub="Detección satelital" />
            <MetricCard icon={<Zap className="w-4 h-4" />} label="Potencia" value={`${analysis.potentialKwp} kWp`} sub="Estimado solar" />
          </div>

          <div className="bg-slate-50 dark:bg-slate-950 p-5 rounded-2xl border border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 mb-4">
              <BarChart3 className="w-4 h-4 text-amber-500" />
              <h4 className="font-bold text-sm">Generación Anual</h4>
            </div>
            <div className="flex items-end gap-2 mb-2">
              <span className="text-3xl font-black text-amber-500">{analysis.annualKwh.toLocaleString()}</span>
              <span className="text-sm font-bold text-slate-400 pb-1">kWh / año</span>
            </div>
            <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
              <div className="bg-amber-500 h-full w-[70%]" />
            </div>
            <p className="text-[10px] text-slate-500 mt-3 flex items-center gap-1">
              <Info className="w-3 h-3" /> Basado en radiación promedio en Bolivia.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-green-50 dark:bg-green-900/10 p-4 rounded-2xl border border-green-100 dark:border-green-900/30">
              <div className="flex items-center gap-2 text-green-600 dark:text-green-400 mb-1">
                <DollarSign className="w-3 h-3" />
                <span className="text-[10px] font-bold uppercase tracking-wider">Ahorro / Año</span>
              </div>
              <div className="text-xl font-bold">${analysis.savingsUsd} USD</div>
            </div>
            <div className="bg-blue-50 dark:bg-blue-900/10 p-4 rounded-2xl border border-blue-100 dark:border-blue-900/30">
              <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 mb-1">
                <TrendingUp className="w-3 h-3" />
                <span className="text-[10px] font-bold uppercase tracking-wider">Retorno (ROI)</span>
              </div>
              <div className="text-xl font-bold">{analysis.roiYears} años</div>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <button className="w-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 py-4 rounded-2xl font-bold flex items-center justify-center gap-2 hover:opacity-90 transition-opacity active:scale-[0.98]">
              <Send className="w-4 h-4" /> Enviar a un Instalador
            </button>
            <button className="w-full bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white py-4 rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
              <Download className="w-4 h-4" /> Descargar Reporte PDF
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

const MetricCard = ({ icon, label, value, sub }: { icon: any, label: string, value: string, sub?: string }) => (
  <div className="p-4 rounded-2xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
    <div className="flex items-center gap-2 text-slate-400 mb-1">
      {icon}
      <span className="text-[10px] font-bold uppercase tracking-wider">{label}</span>
    </div>
    <div className="text-xl font-black">{value}</div>
    <div className="text-[10px] text-slate-500 mt-1">{sub}</div>
  </div>
);

export default MapPage;