import React, { useEffect } from 'react';
import { MapContainer, TileLayer, Polygon, ZoomControl, useMap } from 'react-leaflet';
import type { LatLngTuple } from 'leaflet';
import { VerifiedRoofFootprint } from '../../types';

const DEFAULT_CENTER: LatLngTuple = [-21.535, -64.73];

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

const VerifiedRoofsMap: React.FC<{ items: VerifiedRoofFootprint[] }> = ({ items }) => {
  const MB_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN as string;

  return (
    <div className="rounded-[2rem] overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
        <div className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-500">
          Mapa de techos verificados
        </div>
        <div className="text-lg font-black text-slate-900 dark:text-white">
          Footprints aprobados dibujados sobre el mapa
        </div>
      </div>

      <div className="h-[520px]">
        <MapContainer
          center={DEFAULT_CENTER}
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
            url={`https://api.mapbox.com/styles/v1/mapbox/satellite-v9/tiles/256/{z}/{x}/{y}?access_token=${MB_TOKEN}`}
            maxZoom={23}
            attribution="© Mapbox © OpenStreetMap"
          />

          {items.map((item) => {
            const coords = item.geom?.coordinates?.[0];
            if (!Array.isArray(coords) || coords.length < 3) return null;

            const positions = coords.map(
              (p) => [Number(p[1]), Number(p[0])] as [number, number]
            );

            return (
              <Polygon
                key={item.id}
                positions={positions}
                pathOptions={{
                  color: '#22C55E',
                  fillColor: '#22C55E',
                  fillOpacity: 0.22,
                  weight: 3,
                }}
              />
            );
          })}
        </MapContainer>
      </div>
    </div>
  );
};

export default VerifiedRoofsMap;