import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { RainfallStation, RiverStation, EarthquakeEvent } from '../types';
import { ReservoirSummary } from '../services/backendApi';
import { Layers, Compass } from 'lucide-react';

interface LeafletDisasterMapProps {
  rainfallStations: RainfallStation[];
  riverStations: RiverStation[];
  reservoirs: ReservoirSummary[];
  earthquakes: EarthquakeEvent[];
  onSelectHydroStation?: (stationName: string, district: string, rainfall24h: number | null, discharge: number | null) => void;
}

export const LeafletDisasterMap: React.FC<LeafletDisasterMapProps> = ({
  rainfallStations,
  riverStations,
  reservoirs,
  earthquakes,
  onSelectHydroStation,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layersRef = useRef<{
    rainfall: L.LayerGroup;
    rivers: L.LayerGroup;
    reservoirs: L.LayerGroup;
    earthquakes: L.LayerGroup;
  } | null>(null);

  const [showRainfall, setShowRainfall] = useState(true);
  const [showRivers, setShowRivers] = useState(true);
  const [showReservoirs, setShowReservoirs] = useState(true);
  const [showEarthquakes, setShowEarthquakes] = useState(true);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [14.52, 75.72],
      zoom: 7,
      zoomControl: true,
    });

    // Dark CartoDB DarkMatter basemap matching control-room navy theme
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 18,
    }).addTo(map);

    const rainfallLayer = L.layerGroup().addTo(map);
    const riversLayer = L.layerGroup().addTo(map);
    const reservoirsLayer = L.layerGroup().addTo(map);
    const earthquakesLayer = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;
    layersRef.current = {
      rainfall: rainfallLayer,
      rivers: riversLayer,
      reservoirs: reservoirsLayer,
      earthquakes: earthquakesLayer,
    };

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layersRef.current = null;
    };
  }, []);

  // Sync markers whenever telemetry or toggles change
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layers = layersRef.current;
    if (!map || !layers) return;

    layers.rainfall.clearLayers();
    layers.rivers.clearLayers();
    layers.reservoirs.clearLayers();
    layers.earthquakes.clearLayers();

    if (showRainfall) {
      rainfallStations.forEach((st) => {
        const r24 = st.rainfall_24h_mm ?? 0;
        const r1 = st.rainfall_1h_mm ?? 0;
        let color = '#10b981';
        if (st.status === 'OFFLINE' || st.status === 'INSUFFICIENT_DATA') color = '#64748b';
        else if (r1 >= 35 || r24 >= 115.5) color = '#ef4444';
        else if (r1 >= 15 || r24 >= 64.5) color = '#f59e0b';

        const marker = L.circleMarker([st.latitude, st.longitude], {
          radius: 6,
          color: '#ffffff',
          weight: 1.2,
          fillColor: color,
          fillOpacity: 0.85,
        });

        marker.bindPopup(`
          <div style="font-family: 'Plus Jakarta Sans', sans-serif; min-width: 190px; color: #0f172a;">
            <div style="font-weight: 700; font-size: 13px;">${st.station} Rain Gauge</div>
            <div style="font-size: 11px; color: #475569; margin-bottom: 6px;">${st.district} District</div>
            <div style="font-size: 12px;"><strong>24h Rainfall:</strong> ${st.rainfall_24h_mm ?? 'N/A'} mm</div>
            <div style="font-size: 12px;"><strong>1h Intensity:</strong> ${st.rainfall_1h_mm ?? 'N/A'} mm</div>
            <div style="font-size: 11px; color: #64748b; margin-top: 4px;">${st.latitude.toFixed(3)}° N, ${st.longitude.toFixed(3)}° E</div>
          </div>
        `);

        marker.on('click', () => {
          onSelectHydroStation?.(st.station, st.district, st.rainfall_24h_mm, null);
        });

        marker.addTo(layers.rainfall);
      });
    }

    if (showRivers) {
      riverStations.forEach((rv) => {
        const d = rv.discharge_m3s;
        let color = '#38bdf8';
        if (d === null) color = '#64748b';
        else if (d >= rv.danger_level_m3s) color = '#ef4444';
        else if (d >= rv.warning_level_m3s) color = '#f59e0b';

        const marker = L.circleMarker([rv.latitude, rv.longitude], {
          radius: 7,
          color: '#0f172a',
          weight: 1.5,
          fillColor: color,
          fillOpacity: 0.9,
        });

        marker.bindPopup(`
          <div style="font-family: 'Plus Jakarta Sans', sans-serif; min-width: 195px; color: #0f172a;">
            <div style="font-weight: 700; font-size: 13px;">${rv.station} River Gauge</div>
            <div style="font-size: 11px; color: #475569; margin-bottom: 6px;">${rv.river} River · ${rv.district}</div>
            <div style="font-size: 12px;"><strong>Discharge:</strong> ${d !== null ? `${d} m³/s` : 'Unavailable'}</div>
            <div style="font-size: 11px;">Warn: ${rv.warning_level_m3s} m³/s · Danger: ${rv.danger_level_m3s} m³/s</div>
            <div style="font-size: 11px; color: #0369a1; margin-top: 3px;">Trend: ${rv.trend}</div>
          </div>
        `);

        marker.on('click', () => {
          onSelectHydroStation?.(rv.station, rv.district, null, rv.discharge_m3s);
        });

        marker.addTo(layers.rivers);
      });
    }

    if (showReservoirs) {
      reservoirs.forEach((res) => {
        const pct = res.storage_pct;
        const color = pct >= 85 ? '#f97316' : pct >= 65 ? '#06b6d4' : '#3b82f6';
        const marker = L.circleMarker([res.latitude, res.longitude], {
          radius: 9,
          color: '#e0f2fe',
          weight: 2,
          fillColor: color,
          fillOpacity: 0.85,
        });

        marker.bindPopup(`
          <div style="font-family: 'Plus Jakarta Sans', sans-serif; min-width: 210px; color: #0f172a;">
            <div style="font-weight: 700; font-size: 13px;">${res.reservoir}</div>
            <div style="font-size: 11px; color: #475569; margin-bottom: 6px;">${res.river} Basin · ${res.district}</div>
            <div style="font-size: 12px;"><strong>Storage:</strong> ${res.current_tmc} / ${res.capacity_tmc} TMC (${pct}%)</div>
            <div style="font-size: 12px;"><strong>Inflow / Outflow:</strong> ${res.inflow_cusecs.toLocaleString()} / ${res.outflow_cusecs.toLocaleString()} cusecs</div>
          </div>
        `);

        marker.addTo(layers.reservoirs);
      });
    }

    if (showEarthquakes) {
      earthquakes.forEach((eq) => {
        const mag = eq.magnitude;
        const color = mag >= 5 ? '#ef4444' : mag >= 4 ? '#f97316' : mag >= 3 ? '#fbbf24' : '#22d3ee';
        const radius = Math.max(mag * 3, 6);

        const marker = L.circleMarker([eq.latitude, eq.longitude], {
          radius,
          color,
          weight: 2,
          fillColor: color,
          fillOpacity: 0.25,
        });

        marker.bindPopup(`
          <div style="font-family: 'Plus Jakarta Sans', sans-serif; min-width: 210px; color: #0f172a;">
            <div style="font-weight: 700; font-size: 13px;">M ${mag.toFixed(1)} ${eq.magType} Earthquake</div>
            <div style="font-size: 11px; color: #475569; margin-bottom: 6px;">${eq.place}</div>
            <div style="font-size: 12px;"><strong>Time (IST):</strong> ${eq.timeIst}</div>
            <div style="font-size: 12px;"><strong>Depth:</strong> ${eq.depthKm} km · <strong>Source:</strong> ${eq.source}</div>
            <div style="font-size: 11px; color: #64748b; margin-top: 4px;">Independent seismic monitoring (non-flood)</div>
          </div>
        `);

        marker.addTo(layers.earthquakes);
      });
    }
  }, [rainfallStations, riverStations, reservoirs, earthquakes, showRainfall, showRivers, showReservoirs, showEarthquakes, onSelectHydroStation]);

  const focusView = (lat: number, lng: number, zoom: number) => {
    mapInstanceRef.current?.setView([lat, lng], zoom, { animate: true });
  };

  return (
    <div className="bg-[#091524] border border-[#1b3452] rounded-2xl overflow-hidden shadow-lg">
      {/* Leaflet Map Toolbar */}
      <div className="p-4 border-b border-[#172c44] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-cyan-400" />
          <h2 className="text-sm font-bold text-white tracking-tight">
            Leaflet.js Interactive Geospatial Layer
          </h2>
          <span className="text-xs text-slate-400 hidden sm:inline">
            · Dark CARTO basemap · Click any station to inspect or log screening
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setShowRainfall(!showRainfall)}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              showRainfall
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                : 'bg-[#06111f] border-[#193352] text-slate-400'
            }`}
          >
            Rainfall ({rainfallStations.length})
          </button>
          <button
            onClick={() => setShowRivers(!showRivers)}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              showRivers
                ? 'bg-sky-950/60 border-sky-500/40 text-sky-300'
                : 'bg-[#06111f] border-[#193352] text-slate-400'
            }`}
          >
            Rivers ({riverStations.length})
          </button>
          <button
            onClick={() => setShowReservoirs(!showReservoirs)}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              showReservoirs
                ? 'bg-blue-950/60 border-blue-500/40 text-blue-300'
                : 'bg-[#06111f] border-[#193352] text-slate-400'
            }`}
          >
            Reservoirs ({reservoirs.length})
          </button>
          <button
            onClick={() => setShowEarthquakes(!showEarthquakes)}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              showEarthquakes
                ? 'bg-amber-950/60 border-amber-500/40 text-amber-300'
                : 'bg-[#06111f] border-[#193352] text-slate-400'
            }`}
          >
            Seismic ({earthquakes.length})
          </button>
          <button
            onClick={() => focusView(13.8, 74.6, 8)}
            className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors cursor-pointer"
          >
            Coastal Zoom
          </button>
          <button
            onClick={() => focusView(14.52, 75.72, 7)}
            className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[#06111f] hover:bg-[#0f2540] border border-[#193352] text-slate-300 transition-colors cursor-pointer"
          >
            Reset Karnataka
          </button>
        </div>
      </div>

      {/* Leaflet Viewport */}
      <div
        ref={mapContainerRef}
        className="w-full h-[460px] bg-[#060e1a] z-10"
      />

      {/* Clean Unboxed Legend */}
      <div className="px-4 py-2.5 bg-[#071322] border-t border-[#172c44] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5 text-slate-400 font-semibold">
            <Layers className="w-3.5 h-3.5 text-cyan-400" />
            Map Legend:
          </span>
          <span>Emerald/Amber/Red = Low/Moderate/High Rainfall &amp; River</span>
          <span>·</span>
          <span>Large Blue Ring = Major Reservoir</span>
          <span>·</span>
          <span>Hollow Amber/Orange Ring = Earthquake Epicentre (Independent Stream)</span>
        </div>
      </div>
    </div>
  );
};
