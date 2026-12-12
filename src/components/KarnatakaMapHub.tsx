import React, { useEffect, useState, useMemo } from 'react';
import { Box, Layers, Map as MapIcon, Compass, MapPin } from 'lucide-react';
import { RainfallStation, RiverStation, EarthquakeEvent } from '../types';
import { KARNATAKA_DISTRICTS, COASTAL_DISTRICTS } from '../data/karnatakaDistricts';
import { Karnataka3DMap } from './Karnataka3DMap';
import { InteractiveMap } from './InteractiveMap';
import { LeafletDisasterMap } from './LeafletDisasterMap';
import { backendApi, ReservoirSummary } from '../services/backendApi';

interface KarnatakaMapHubProps {
  rainfallStations: RainfallStation[];
  riverStations: RiverStation[];
  earthquakes: EarthquakeEvent[];
  selectedDistrict: string;
  onSelectDistrict: (district: string) => void;
  onNavigateTab?: (tab: string) => void;
}

export const KarnatakaMapHub: React.FC<KarnatakaMapHubProps> = ({
  rainfallStations,
  riverStations,
  earthquakes,
  selectedDistrict,
  onSelectDistrict,
  onNavigateTab,
}) => {
  const [mapMode, setMapMode] = useState<'3d' | '2d' | 'leaflet'>('3d');
  const [reservoirs, setReservoirs] = useState<ReservoirSummary[]>([]);

  useEffect(() => {
    backendApi
      .getReservoirsSummary()
      .then((res) => setReservoirs(res.reservoirs || []))
      .catch(() => setReservoirs([]));
  }, []);

  const sortedDistricts = useMemo(() => {
    return [...KARNATAKA_DISTRICTS].sort((a, b) => {
      const aC = COASTAL_DISTRICTS.includes(a.name) ? 1 : 0;
      const bC = COASTAL_DISTRICTS.includes(b.name) ? 1 : 0;
      if (aC !== bC) return bC - aC;
      return a.name.localeCompare(b.name);
    });
  }, []);

  return (
    <div className="space-y-4">
      {/* Top Workspace Header & View Mode Switcher */}
      <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#5eead4]">
            <Compass className="w-4 h-4" />
            <span>Geospatial Intelligence Viewport · 31 Karnataka Districts &amp; Map Layers</span>
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight mt-1">
            Interactive Karnataka 3D Geospatial Map
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            Toggle terrain, weather, coastal, rainfall, river gauge, and seismic layers directly on the map or select a district below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start xl:self-auto">
          {/* Compact District Focus Selector */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#060f1d] border border-cyan-500/20">
            <MapPin className="w-3.5 h-3.5 text-[#5eead4] shrink-0" />
            <select
              value={selectedDistrict}
              onChange={(e) => onSelectDistrict(e.target.value)}
              aria-label="Focus district on map"
              className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer"
            >
              <option value="Coastal Karnataka" className="bg-[#060f1d]">
                Coastal Karnataka Priority
              </option>
              <option value="All districts" className="bg-[#060f1d]">
                All 31 Districts
              </option>
              {sortedDistricts.map((d) => (
                <option key={d.id} value={d.name} className="bg-[#060f1d]">
                  {d.name} ({d.division})
                </option>
              ))}
            </select>
          </div>

          {/* Mode Switcher */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#060f1d] border border-cyan-500/20">
            <button
              onClick={() => setMapMode('3d')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mapMode === '3d'
                  ? 'bg-gradient-to-r from-[#2dd4bf] to-[#38bdf8] text-[#031017] font-bold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              <span>3D Terrain Map</span>
            </button>
            <button
              onClick={() => setMapMode('2d')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mapMode === '2d'
                  ? 'bg-gradient-to-r from-[#2dd4bf] to-[#38bdf8] text-[#031017] font-bold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>2D District Vector</span>
            </button>
            <button
              onClick={() => setMapMode('leaflet')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mapMode === 'leaflet'
                  ? 'bg-gradient-to-r from-[#2dd4bf] to-[#38bdf8] text-[#031017] font-bold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>GIS Satellite (Leaflet)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Map Viewport */}
      {mapMode === '3d' && (
        <Karnataka3DMap
          rainfallStations={rainfallStations}
          riverStations={riverStations}
          earthquakes={earthquakes}
          selectedDistrict={selectedDistrict}
          onSelectDistrict={onSelectDistrict}
          variant="full"
          onNavigateTab={onNavigateTab}
        />
      )}

      {mapMode === '2d' && (
        <InteractiveMap
          rainfallStations={rainfallStations}
          riverStations={riverStations}
          selectedDistrict={selectedDistrict}
          onSelectDistrict={onSelectDistrict}
          earthquakes={earthquakes}
        />
      )}

      {mapMode === 'leaflet' && (
        <LeafletDisasterMap
          rainfallStations={rainfallStations}
          riverStations={riverStations}
          reservoirs={reservoirs}
          earthquakes={earthquakes}
        />
      )}
    </div>
  );
};

