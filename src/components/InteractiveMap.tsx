import React, { useState, useMemo } from 'react';
import { Layers, ZoomIn, ZoomOut, RotateCcw, MapPin, Waves, CloudRain, AlertTriangle, Info, Check, Filter, Activity } from 'lucide-react';
import { KARNATAKA_DISTRICTS, MAJOR_RIVERS, COASTAL_DISTRICTS, matchesDistrictFilter } from '../data/karnatakaDistricts';
import { RainfallStation, RiverStation, RiskLevel, EarthquakeEvent } from '../types';
import { calculateRisk } from '../services/riskEngine';

interface InteractiveMapProps {
  rainfallStations: RainfallStation[];
  riverStations: RiverStation[];
  selectedDistrict: string;
  onSelectDistrict: (district: string) => void;
  onSelectStation?: (stationName: string) => void;
  earthquakes?: EarthquakeEvent[];
  onSelectEarthquake?: (eq: EarthquakeEvent) => void;
}

export const InteractiveMap: React.FC<InteractiveMapProps> = ({
  rainfallStations,
  riverStations,
  selectedDistrict,
  onSelectDistrict,
  earthquakes = [],
  onSelectEarthquake,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  // Filters requested in Step 2:
  // 1. Station Type: 'ALL' | 'RAINFALL' | 'RIVER'
  const [stationTypeFilter, setStationTypeFilter] = useState<'ALL' | 'RAINFALL' | 'RIVER'>('ALL');
  // 2. Risk Status Filter: 'ALL' | 'HIGH' | 'MODERATE' | 'LOW' | 'INSUFFICIENT DATA'
  const [riskStatusFilter, setRiskStatusFilter] = useState<'ALL' | 'HIGH' | 'MODERATE' | 'LOW' | 'INSUFFICIENT DATA'>('ALL');
  // 3. Basin Filter
  const [selectedBasin, setSelectedBasin] = useState<string>('ALL');

  // Layers toggle
  const [showRiverNetwork, setShowRiverNetwork] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showEarthquakeLayer, setShowEarthquakeLayer] = useState(true);

  // Selected Earthquake Inspection
  const [activeEarthquakeDetails, setActiveEarthquakeDetails] = useState<EarthquakeEvent | null>(null);

  // Station Inspection Modal / Floating Panel
  const [activeStationDetails, setActiveStationDetails] = useState<{
    station: string;
    district: string;
    type: 'rain' | 'river' | 'both';
    rain?: RainfallStation;
    river?: RiverStation;
  } | null>(null);

  // Floating hover tooltip
  const [hoveredStation, setHoveredStation] = useState<{
    name: string;
    type: 'rain' | 'river' | 'earthquake';
    district: string;
    value: string;
    riskLevel?: RiskLevel;
    detail: string;
    x: number;
    y: number;
  } | null>(null);

  // SVG coordinate dimensions
  const mapWidth = 860;
  const mapHeight = 980;

  const projectCoord = (lng: number, lat: number) => {
    const minLng = 73.8;
    const maxLng = 78.8;
    const minLat = 11.4;
    const maxLat = 18.8;

    const x = ((lng - minLng) / (maxLng - minLng)) * mapWidth;
    const y = ((maxLat - lat) / (maxLat - minLat)) * mapHeight;
    return { x, y };
  };

  // Classify rainfall station risk
  const getRainStationRisk = (s: RainfallStation): RiskLevel => {
    if (s.status === 'INSUFFICIENT_DATA' || s.status === 'OFFLINE' || s.rainfall_1h_mm === null || isNaN(s.rainfall_1h_mm)) {
      return 'INSUFFICIENT DATA';
    }
    const r1 = s.rainfall_1h_mm;
    const r24 = s.rainfall_24h_mm ?? 0;
    if (r1 >= 35.0 || r24 >= 115.5) return 'HIGH';
    if (r1 >= 15.0 || r24 >= 64.5) return 'MODERATE';
    return 'LOW';
  };

  // Classify river station risk
  const getRiverStationRisk = (r: RiverStation): RiskLevel => {
    if (r.trend === 'DATA_UNAVAILABLE' || r.discharge_m3s === null || isNaN(r.discharge_m3s)) {
      return 'INSUFFICIENT DATA';
    }
    if (r.discharge_m3s >= r.danger_level_m3s) return 'HIGH';
    if (r.discharge_m3s >= r.warning_level_m3s) return 'MODERATE';
    return 'LOW';
  };

  // Filtered Rainfall Stations
  const filteredRainfall = useMemo(() => {
    if (stationTypeFilter === 'RIVER') return [];

    return rainfallStations.filter((s) => {
      // District filter
      if (!matchesDistrictFilter(s.district, selectedDistrict)) {
        return false;
      }
      // Basin filter
      if (selectedBasin !== 'ALL' && s.basin && s.basin !== selectedBasin && (selectedBasin !== 'Krishna' || !['Krishna', 'Ghataprabha', 'Malaprabha', 'Bhima'].includes(s.basin))) {
        return false;
      }
      // Risk status filter
      if (riskStatusFilter !== 'ALL') {
        const risk = getRainStationRisk(s);
        if (risk !== riskStatusFilter) return false;
      }
      return true;
    });
  }, [rainfallStations, selectedDistrict, selectedBasin, stationTypeFilter, riskStatusFilter]);

  // Filtered River Stations
  const filteredRiver = useMemo(() => {
    if (stationTypeFilter === 'RAINFALL') return [];

    return riverStations.filter((r) => {
      // District filter
      if (!matchesDistrictFilter(r.district, selectedDistrict)) {
        return false;
      }
      // Basin filter
      if (selectedBasin !== 'ALL' && r.basin !== selectedBasin && (selectedBasin !== 'Krishna' || !['Krishna', 'Ghataprabha', 'Malaprabha', 'Bhima'].includes(r.basin))) {
        return false;
      }
      // Risk status filter
      if (riskStatusFilter !== 'ALL') {
        const risk = getRiverStationRisk(r);
        if (risk !== riskStatusFilter) return false;
      }
      return true;
    });
  }, [riverStations, selectedDistrict, selectedBasin, stationTypeFilter, riskStatusFilter]);

  // Filtered Districts
  const filteredDistricts = useMemo(() => {
    return KARNATAKA_DISTRICTS.filter((d) => {
      if (selectedBasin !== 'ALL' && d.basin !== selectedBasin && (selectedBasin !== 'Krishna' || !['Krishna', 'Ghataprabha', 'Malaprabha', 'Bhima'].includes(d.basin))) {
        return false;
      }
      return true;
    });
  }, [selectedBasin]);

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y,
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  return (
    <div className="relative w-full h-[640px] lg:h-[720px] bg-[#050c18] rounded-xl border border-[#1b2f48] overflow-hidden select-none shadow-xl flex flex-col">
      {/* Top Map Control Bar */}
      <div className="relative z-20 bg-[#071424]/90 backdrop-blur-md border-b border-[#1b324e] p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        {/* Left Filters Group */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Station Type Filter */}
          <div className="flex items-center gap-1 bg-[#0b1b30] border border-[#213854] p-1 rounded-lg">
            <span className="text-[11px] text-slate-400 font-semibold px-1.5 uppercase">Type:</span>
            <button
              onClick={() => setStationTypeFilter('ALL')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                stationTypeFilter === 'ALL' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All ({rainfallStations.length + riverStations.length})
            </button>
            <button
              onClick={() => setStationTypeFilter('RAINFALL')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                stationTypeFilter === 'RAINFALL' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Rainfall Only ({rainfallStations.length})
            </button>
            <button
              onClick={() => setStationTypeFilter('RIVER')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                stationTypeFilter === 'RIVER' ? 'bg-sky-600 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              River Only ({riverStations.length})
            </button>
          </div>

          {/* Risk Status Filter */}
          <div className="flex items-center gap-1 bg-[#0b1b30] border border-[#213854] p-1 rounded-lg">
            <span className="text-[11px] text-slate-400 font-semibold px-1.5 uppercase">Status:</span>
            {(['ALL', 'HIGH', 'MODERATE', 'LOW', 'INSUFFICIENT DATA'] as const).map((lvl) => {
              const isActive = riskStatusFilter === lvl;
              let activeColor = 'bg-blue-600 text-white';
              if (lvl === 'HIGH') activeColor = 'bg-red-600 text-white';
              if (lvl === 'MODERATE') activeColor = 'bg-amber-600 text-white';
              if (lvl === 'LOW') activeColor = 'bg-emerald-600 text-white';
              if (lvl === 'INSUFFICIENT DATA') activeColor = 'bg-slate-600 text-white';

              return (
                <button
                  key={lvl}
                  onClick={() => setRiskStatusFilter(lvl)}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                    isActive ? activeColor : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {lvl === 'INSUFFICIENT DATA' ? 'Insufficient Data' : lvl}
                </button>
              );
            })}
          </div>

          {/* Basin Filter */}
          <div className="hidden sm:flex items-center gap-1 bg-[#0b1b30] border border-[#213854] p-1 rounded-lg">
            <span className="text-[11px] text-slate-400 font-semibold px-1.5 uppercase">Basin:</span>
            {['ALL', 'Krishna', 'Cauvery', 'West Flowing', 'Tungabhadra'].map((basin) => (
              <button
                key={basin}
                onClick={() => setSelectedBasin(basin)}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                  selectedBasin === basin ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {basin}
              </button>
            ))}
          </div>
        </div>

        {/* Right Map View Controls */}
        <div className="flex items-center gap-2">
          {/* River lines toggle */}
          <button
            onClick={() => setShowRiverNetwork(!showRiverNetwork)}
            className={`px-2 py-1 rounded text-[11px] border font-medium transition-colors flex items-center gap-1 ${
              showRiverNetwork ? 'bg-sky-950/60 border-sky-500/40 text-sky-300' : 'bg-[#091728] border-slate-700 text-slate-400'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden md:inline">River Network</span>
          </button>

          {/* Earthquake Layer toggle */}
          <button
            onClick={() => setShowEarthquakeLayer(!showEarthquakeLayer)}
            className={`px-2 py-1 rounded text-[11px] border font-medium transition-colors flex items-center gap-1 ${
              showEarthquakeLayer ? 'bg-amber-950/60 border-amber-500/40 text-amber-300' : 'bg-[#091728] border-slate-700 text-slate-400'
            }`}
            title="Toggle Regional Earthquake Epicentres Layer"
          >
            <Activity className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Earthquakes</span>
            {earthquakes.length > 0 && (
              <span className="px-1 rounded bg-[#071322] text-[10px] text-slate-300 font-mono">
                {earthquakes.length}
              </span>
            )}
          </button>

          {/* Quick Coastal Focus Preset */}
          <button
            onClick={() => {
              onSelectDistrict('Coastal Karnataka');
              setZoom(1.4);
              setPan({ x: 140, y: -40 });
            }}
            className="px-2 py-1 rounded text-[11px] font-semibold bg-[#0b203a] hover:bg-[#123158] border border-cyan-500/40 text-cyan-300 transition-colors flex items-center gap-1 shadow-sm"
            title="Focus on Coastal Karnataka (Uttara Kannada, Udupi, Dakshina Kannada)"
          >
            <span>🌊</span>
            <span className="hidden sm:inline">Coastal Focus</span>
          </button>

          {/* Zoom In/Out/Reset */}
          <div className="flex items-center bg-[#091728] border border-[#1e3450] rounded-lg p-0.5">
            <button
              onClick={() => setZoom((z) => Math.min(2.8, z + 0.25))}
              className="p-1 text-slate-300 hover:text-white hover:bg-slate-700/50 rounded"
              title="Zoom In"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              onClick={() => setZoom((z) => Math.max(0.75, z - 0.25))}
              className="p-1 text-slate-300 hover:text-white hover:bg-slate-700/50 rounded"
              title="Zoom Out"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              onClick={resetView}
              className="p-1 text-slate-300 hover:text-white hover:bg-slate-700/50 rounded"
              title="Reset View"
              aria-label="Reset map view"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* SVG Canvas Map Area */}
      <div
        className="relative flex-1 w-full overflow-hidden cursor-grab active:cursor-grabbing flex items-center justify-center bg-[#050c18]"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      >
        <svg
          viewBox={`0 0 ${mapWidth} ${mapHeight}`}
          className="w-full h-full max-h-full transition-transform duration-75 ease-out"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
          }}
        >
          <defs>
            <pattern id="grid-pattern" width="45" height="45" patternUnits="userSpaceOnUse">
              <path d="M 45 0 L 0 0 0 45" fill="none" stroke="#0e1f34" strokeWidth="0.5" />
            </pattern>
            <filter id="river-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {/* Grid lines */}
          <rect width={mapWidth} height={mapHeight} fill="#050c18" />
          <rect width={mapWidth} height={mapHeight} fill="url(#grid-pattern)" />

          {/* Karnataka Outer Boundary Envelope */}
          <path
            d={`M ${projectCoord(74.05, 15.0).x} ${projectCoord(74.05, 15.0).y}
               L ${projectCoord(74.2, 15.8).x} ${projectCoord(74.2, 15.8).y}
               L ${projectCoord(74.5, 16.6).x} ${projectCoord(74.5, 16.6).y}
               L ${projectCoord(75.3, 17.0).x} ${projectCoord(75.3, 17.0).y}
               L ${projectCoord(76.2, 17.5).x} ${projectCoord(76.2, 17.5).y}
               L ${projectCoord(77.2, 18.4).x} ${projectCoord(77.2, 18.4).y}
               L ${projectCoord(77.6, 18.1).x} ${projectCoord(77.6, 18.1).y}
               L ${projectCoord(77.5, 17.2).x} ${projectCoord(77.5, 17.2).y}
               L ${projectCoord(77.7, 16.2).x} ${projectCoord(77.7, 16.2).y}
               L ${projectCoord(77.2, 15.5).x} ${projectCoord(77.2, 15.5).y}
               L ${projectCoord(77.3, 14.8).x} ${projectCoord(77.3, 14.8).y}
               L ${projectCoord(78.3, 13.5).x} ${projectCoord(78.3, 13.5).y}
               L ${projectCoord(78.1, 12.8).x} ${projectCoord(78.1, 12.8).y}
               L ${projectCoord(77.4, 12.2).x} ${projectCoord(77.4, 12.2).y}
               L ${projectCoord(77.1, 11.7).x} ${projectCoord(77.1, 11.7).y}
               L ${projectCoord(76.4, 11.6).x} ${projectCoord(76.4, 11.6).y}
               L ${projectCoord(75.7, 12.0).x} ${projectCoord(75.7, 12.0).y}
               L ${projectCoord(75.1, 12.6).x} ${projectCoord(75.1, 12.6).y}
               L ${projectCoord(74.6, 13.3).x} ${projectCoord(74.6, 13.3).y}
               L ${projectCoord(74.3, 14.2).x} ${projectCoord(74.3, 14.2).y}
               Z`}
            fill="#09182c"
            stroke="#1d3858"
            strokeWidth="2.5"
            strokeDasharray="4 2"
          />

          {/* 31 District Centroid Catchments */}
          {filteredDistricts.map((district) => {
            const coord = projectCoord(district.lng, district.lat);
            const isSelected = matchesDistrictFilter(district.name, selectedDistrict) && selectedDistrict !== 'All districts';

            // Check if district has stations in view
            const hasRain = rainfallStations.some((s) => s.district.toLowerCase() === district.name.toLowerCase());
            const hasRiver = riverStations.some((r) => r.district.toLowerCase() === district.name.toLowerCase());
            const hasTelemetry = hasRain || hasRiver;

            let fillBadge = '#102237';
            let strokeColor = '#244569';
            if (!hasTelemetry) {
              fillBadge = '#0b1624';
              strokeColor = '#475569';
            } else if (district.warningStatus === 'HIGH') {
              fillBadge = isSelected ? '#7f1d1d' : '#3f141b';
              strokeColor = '#ef4444';
            } else if (district.warningStatus === 'MODERATE') {
              fillBadge = isSelected ? '#78350f' : '#3a210f';
              strokeColor = '#f59e0b';
            } else if (isSelected) {
              fillBadge = '#1e3a8a';
              strokeColor = '#3b82f6';
            }

            return (
              <g
                key={district.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectDistrict(district.name);
                }}
                className="cursor-pointer transition-all duration-200 group"
              >
                <circle
                  cx={coord.x}
                  cy={coord.y}
                  r={24}
                  fill={fillBadge}
                  stroke={strokeColor}
                  strokeWidth={isSelected ? 3 : 1.5}
                  opacity={isSelected ? 0.95 : 0.65}
                  className="transition-all duration-150 group-hover:opacity-100 group-hover:stroke-blue-400"
                />
                <circle
                  cx={coord.x}
                  cy={coord.y}
                  r={3.5}
                  fill={isSelected ? '#60a5fa' : strokeColor}
                />
                {showLabels && (
                  <text
                    x={coord.x}
                    y={coord.y + 4}
                    textAnchor="middle"
                    fill={isSelected ? '#ffffff' : hasTelemetry ? '#cbd5e1' : '#94a3b8'}
                    fontSize={isSelected ? "11px" : "10px"}
                    fontWeight={isSelected ? "700" : "500"}
                    className="pointer-events-none drop-shadow"
                  >
                    {district.name}
                  </text>
                )}
              </g>
            );
          })}

          {/* Major River Lines */}
          {showRiverNetwork &&
            MAJOR_RIVERS.map((river) => {
              const pathD = river.points.reduce((acc, pt, idx) => {
                const c = projectCoord(pt[0], pt[1]);
                return `${acc} ${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`;
              }, '');

              return (
                <g key={river.name}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke={river.color}
                    strokeWidth="2.5"
                    strokeOpacity="0.85"
                    filter="url(#river-glow)"
                  />
                  {river.points.length > 2 && (
                    <text
                      x={projectCoord(river.points[1][0], river.points[1][1]).x + 5}
                      y={projectCoord(river.points[1][0], river.points[1][1]).y - 5}
                      fill="#7dd3fc"
                      fontSize="9px"
                      fontStyle="italic"
                      fontWeight="600"
                    >
                      {river.name} River
                    </text>
                  )}
                </g>
              );
            })}

          {/* Rainfall Monitoring Stations (Plotted as Circles) */}
          {filteredRainfall.map((station) => {
            const coord = projectCoord(station.longitude, station.latitude);
            const risk = getRainStationRisk(station);

            let dotColor = '#10b981'; // LOW
            if (risk === 'HIGH') dotColor = '#ef4444';
            else if (risk === 'MODERATE') dotColor = '#f59e0b';
            else if (risk === 'INSUFFICIENT DATA') dotColor = '#64748b';

            return (
              <g
                key={`rain-${station.station}`}
                transform={`translate(${coord.x}, ${coord.y})`}
                onMouseEnter={() => {
                  setHoveredStation({
                    name: station.station,
                    type: 'rain',
                    district: station.district,
                    riskLevel: risk,
                    value: station.rainfall_1h_mm !== null
                      ? `${station.rainfall_1h_mm.toFixed(1)} mm (1h) · ${station.rainfall_24h_mm?.toFixed(1) || 0} mm (24h)`
                      : 'Observation Unavailable',
                    detail: `Elevation: ${station.elevation_m || 500}m · Basin: ${station.basin || 'N/A'} · Time: ${station.datetime}`,
                    x: coord.x,
                    y: coord.y,
                  });
                }}
                onMouseLeave={() => setHoveredStation(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveStationDetails({
                    station: station.station,
                    district: station.district,
                    type: 'rain',
                    rain: station,
                    river: riverStations.find((r) => r.station.toLowerCase() === station.station.toLowerCase()),
                  });
                }}
                className="cursor-pointer"
              >
                {risk === 'HIGH' && (
                  <circle
                    r="13"
                    fill="#ef4444"
                    opacity="0.3"
                    className="animate-ping origin-center"
                  />
                )}
                <circle
                  r="6"
                  fill={dotColor}
                  stroke="#ffffff"
                  strokeWidth="1.4"
                  className="hover:scale-150 transition-transform origin-center drop-shadow-md"
                />
              </g>
            );
          })}

          {/* River Discharge Stations (Plotted as Diamonds) */}
          {filteredRiver.map((station) => {
            const coord = projectCoord(station.longitude, station.latitude);
            const risk = getRiverStationRisk(station);

            let markerColor = '#38bdf8'; // LOW / Normal
            if (risk === 'HIGH') markerColor = '#ef4444';
            else if (risk === 'MODERATE') markerColor = '#f59e0b';
            else if (risk === 'INSUFFICIENT DATA') markerColor = '#64748b';

            return (
              <g
                key={`river-${station.station}`}
                transform={`translate(${coord.x}, ${coord.y})`}
                onMouseEnter={() => {
                  setHoveredStation({
                    name: `${station.station} Gauge`,
                    type: 'river',
                    district: station.district,
                    riskLevel: risk,
                    value: station.discharge_m3s !== null
                      ? `${station.discharge_m3s.toFixed(1)} m³/s (Trend: ${station.trend})`
                      : 'Discharge Unavailable',
                    detail: `River: ${station.river} · Warn: ${station.warning_level_m3s} · Danger: ${station.danger_level_m3s} · Time: ${station.datetime}`,
                    x: coord.x,
                    y: coord.y,
                  });
                }}
                onMouseLeave={() => setHoveredStation(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveStationDetails({
                    station: station.station,
                    district: station.district,
                    type: 'river',
                    river: station,
                    rain: rainfallStations.find((r) => r.station.toLowerCase() === station.station.toLowerCase()),
                  });
                }}
                className="cursor-pointer"
              >
                <polygon
                  points="0,-8 8,0 0,8 -8,0"
                  fill={markerColor}
                  stroke="#ffffff"
                  strokeWidth="1.4"
                  className="hover:scale-150 transition-transform origin-center drop-shadow-md"
                />
                {risk === 'HIGH' && (
                  <circle
                    r="15"
                    fill="#ef4444"
                    opacity="0.3"
                    className="animate-pulse origin-center"
                  />
                )}
              </g>
            );
          })}

          {/* Regional Earthquake Layer (Plotted when toggled) */}
          {showEarthquakeLayer && earthquakes.map((eq) => {
            if (eq.latitude < 11.2 || eq.latitude > 19.0 || eq.longitude < 73.5 || eq.longitude > 79.2) {
              return null;
            }
            const coord = projectCoord(eq.longitude, eq.latitude);
            const mag = eq.magnitude;
            let strokeColor = '#06b6d4';
            if (mag >= 5.0) strokeColor = '#ef4444';
            else if (mag >= 4.0) strokeColor = '#f97316';
            else if (mag >= 3.0) strokeColor = '#fbbf24';

            const baseRadius = Math.max(mag * 3.2, 7);

            return (
              <g
                key={`map-eq-${eq.id}`}
                transform={`translate(${coord.x}, ${coord.y})`}
                onMouseEnter={() => {
                  setHoveredStation({
                    name: `M ${eq.magnitude.toFixed(1)} ${eq.magType} Earthquake`,
                    type: 'earthquake',
                    district: eq.nearestTown,
                    value: `Depth: ${eq.depthKm} km · ${eq.distanceKm === 0 ? 'Inside Karnataka' : `${eq.distanceKm} km to border`}`,
                    detail: `${eq.place} · Time: ${eq.timeIst} · Source: ${eq.source}`,
                    x: coord.x,
                    y: coord.y,
                  });
                }}
                onMouseLeave={() => setHoveredStation(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveEarthquakeDetails(eq);
                  onSelectEarthquake?.(eq);
                }}
                className="cursor-pointer group"
              >
                {mag >= 4.0 && (
                  <circle
                    r={baseRadius * 1.8}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth="1.5"
                    opacity="0.6"
                    className="animate-pulse"
                  />
                )}
                <circle
                  r={baseRadius}
                  fill={strokeColor}
                  fillOpacity="0.25"
                  stroke={strokeColor}
                  strokeWidth="1.8"
                  className="hover:scale-125 transition-transform origin-center"
                />
                <circle
                  r="3.5"
                  fill={strokeColor}
                />
              </g>
            );
          })}
        </svg>

        {/* Floating Tooltip */}
        {hoveredStation && (
          <div
            className="pointer-events-none absolute z-30 bg-[#071526]/95 border border-[#234268] text-white p-2.5 rounded-lg shadow-2xl backdrop-blur-md text-xs max-w-xs transition-opacity"
            style={{
              left: `${Math.min(mapWidth - 220, Math.max(20, hoveredStation.x * zoom + pan.x + 15))}px`,
              top: `${Math.min(mapHeight - 140, Math.max(20, hoveredStation.y * zoom + pan.y - 45))}px`,
            }}
          >
            <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#1b3452]">
              <div className="flex items-center gap-1.5 font-bold text-slate-100">
                {hoveredStation.type === 'rain' ? (
                  <CloudRain className="w-3.5 h-3.5 text-emerald-400" />
                ) : hoveredStation.type === 'river' ? (
                  <Waves className="w-3.5 h-3.5 text-sky-400" />
                ) : (
                  <Activity className="w-3.5 h-3.5 text-amber-400" />
                )}
                <span>{hoveredStation.name}</span>
              </div>
              {hoveredStation.riskLevel && (
                <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold font-mono ${
                  hoveredStation.riskLevel === 'HIGH'
                    ? 'bg-red-950 text-red-400 border border-red-500/30'
                    : hoveredStation.riskLevel === 'MODERATE'
                    ? 'bg-amber-950 text-amber-400 border border-amber-500/30'
                    : hoveredStation.riskLevel === 'LOW'
                    ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/30'
                    : 'bg-slate-800 text-slate-400 border border-slate-600'
                }`}>
                  {hoveredStation.riskLevel}
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-300 mt-1">District: {hoveredStation.district}</div>
            <div className="text-xs font-bold text-white font-mono mt-0.5">{hoveredStation.value}</div>
            <div className="text-[10px] text-slate-400 mt-0.5 leading-tight">{hoveredStation.detail}</div>
          </div>
        )}

        {/* Selected Earthquake Inspector Floating Modal */}
        {activeEarthquakeDetails && (
          <div className="absolute top-4 left-4 z-30 w-80 max-w-[calc(100%-2rem)] bg-[#08172b]/95 border border-[#234268] p-4 rounded-xl shadow-2xl backdrop-blur-md text-white">
            <div className="flex items-center justify-between pb-2 border-b border-[#18314e]">
              <div className="flex items-center gap-1.5 font-bold text-white text-xs">
                <Activity className="w-4 h-4 text-amber-400" />
                <span>M {activeEarthquakeDetails.magnitude.toFixed(1)} {activeEarthquakeDetails.magType} Event</span>
              </div>
              <button
                onClick={() => setActiveEarthquakeDetails(null)}
                className="text-slate-400 hover:text-white text-xs px-2 py-0.5 rounded bg-slate-800/60"
              >
                ✕
              </button>
            </div>
            <div className="mt-2.5 space-y-1.5 text-xs">
              <div className="font-bold text-white">{activeEarthquakeDetails.place}</div>
              <div className="text-slate-300 text-[11px]">{activeEarthquakeDetails.nearestTown}</div>
              <div className="p-2 bg-[#06111f] rounded border border-[#162940] space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-400">Time (IST):</span>
                  <span className="font-mono text-cyan-300">{activeEarthquakeDetails.timeIst}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Depth:</span>
                  <span className="font-semibold text-white">{activeEarthquakeDetails.depthKm} km</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Proximity:</span>
                  <span className="font-semibold text-emerald-300">
                    {activeEarthquakeDetails.distanceKm === 0 ? 'Inside Karnataka' : `${activeEarthquakeDetails.distanceKm} km`}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Source:</span>
                  <span className="font-mono text-slate-300">{activeEarthquakeDetails.source} ({activeEarthquakeDetails.status})</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Selected Station Inspector Modal Panel */}
        {activeStationDetails && (
          <div className="absolute top-4 right-4 z-30 w-84 max-w-[calc(100%-2rem)] bg-[#08172b]/95 border border-[#234268] p-4 rounded-xl shadow-2xl backdrop-blur-md text-white">
            <div className="flex items-center justify-between pb-2 border-b border-[#18314e]">
              <div>
                <div className="text-sm font-bold text-white flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-blue-400" />
                  <span>{activeStationDetails.station} Station</span>
                </div>
                <div className="text-xs text-slate-400">{activeStationDetails.district} District</div>
              </div>
              <button
                onClick={() => setActiveStationDetails(null)}
                className="text-slate-400 hover:text-white text-xs px-2 py-0.5 rounded bg-slate-800/60"
              >
                ✕
              </button>
            </div>

            <div className="mt-3 space-y-2.5 text-xs">
              {/* Rain Section */}
              {activeStationDetails.rain ? (
                <div className="bg-[#0f243d] p-2.5 rounded-lg border border-[#1b3b61]">
                  <div className="flex items-center justify-between text-slate-300 font-semibold">
                    <span className="flex items-center gap-1">
                      <CloudRain className="w-3.5 h-3.5 text-emerald-400" /> Rainfall Observations
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">{activeStationDetails.rain.status}</span>
                  </div>
                  {activeStationDetails.rain.rainfall_1h_mm !== null ? (
                    <div className="grid grid-cols-3 gap-1 mt-2 text-center">
                      <div className="bg-[#081525] p-1.5 rounded">
                        <div className="text-[10px] text-slate-400">1-Hour</div>
                        <div className="text-xs font-bold text-white font-mono">{activeStationDetails.rain.rainfall_1h_mm} mm</div>
                      </div>
                      <div className="bg-[#081525] p-1.5 rounded">
                        <div className="text-[10px] text-slate-400">6-Hour</div>
                        <div className="text-xs font-bold text-white font-mono">{activeStationDetails.rain.rainfall_6h_mm} mm</div>
                      </div>
                      <div className="bg-[#081525] p-1.5 rounded">
                        <div className="text-[10px] text-slate-400">24-Hour</div>
                        <div className="text-xs font-bold text-amber-400 font-mono">{activeStationDetails.rain.rainfall_24h_mm} mm</div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-400 italic mt-1 bg-[#081525] p-1.5 rounded text-center">
                      Observation Telemetry Unavailable
                    </div>
                  )}
                  <div className="text-[10px] text-slate-400 mt-1.5">Timestamp: {activeStationDetails.rain.datetime}</div>
                </div>
              ) : (
                <div className="text-[11px] text-slate-400 italic bg-[#0a1b2e] p-2 rounded">
                  No rainfall station record at this site.
                </div>
              )}

              {/* River Section */}
              {activeStationDetails.river ? (
                <div className="bg-[#0f243d] p-2.5 rounded-lg border border-[#1b3b61]">
                  <div className="flex items-center justify-between text-slate-300 font-semibold">
                    <span className="flex items-center gap-1">
                      <Waves className="w-3.5 h-3.5 text-sky-400" /> River Flow Gauging
                    </span>
                    <span className="text-[10px] text-sky-400 font-mono font-bold">{activeStationDetails.river.trend}</span>
                  </div>
                  <div className="mt-1 flex justify-between items-baseline">
                    <span className="text-slate-400">River Name:</span>
                    <span className="font-semibold text-white">{activeStationDetails.river.river}</span>
                  </div>
                  <div className="mt-0.5 flex justify-between items-baseline">
                    <span className="text-slate-400">Current Flow:</span>
                    <span className="text-sm font-bold text-sky-300 font-mono">
                      {activeStationDetails.river.discharge_m3s !== null ? `${activeStationDetails.river.discharge_m3s} m³/s` : 'Data Unavailable'}
                    </span>
                  </div>
                  <div className="mt-1 text-[10px] text-slate-400 flex justify-between pt-1 border-t border-[#173252]">
                    <span>Warning: {activeStationDetails.river.warning_level_m3s} m³/s</span>
                    <span>Danger: {activeStationDetails.river.danger_level_m3s} m³/s</span>
                  </div>
                </div>
              ) : (
                <div className="text-[11px] text-slate-400 italic bg-[#0a1b2e] p-2 rounded">
                  No river discharge gauging record at this site.
                </div>
              )}

              {/* Calculated Risk Screening */}
              {(() => {
                const risk = calculateRisk(
                  activeStationDetails.rain?.rainfall_1h_mm,
                  activeStationDetails.rain?.rainfall_6h_mm,
                  activeStationDetails.rain?.rainfall_24h_mm,
                  activeStationDetails.river?.discharge_m3s,
                  activeStationDetails.river?.previous_discharge_m3s,
                  Boolean(activeStationDetails.river && activeStationDetails.river.discharge_m3s !== null)
                );
                const riskColor = risk.risk_level === 'HIGH'
                  ? 'text-red-400'
                  : risk.risk_level === 'MODERATE'
                  ? 'text-amber-400'
                  : risk.risk_level === 'LOW'
                  ? 'text-emerald-400'
                  : 'text-slate-400';

                return (
                  <div className="border border-[#1e3b5e] p-2.5 rounded-lg bg-[#06111e]">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-400 font-semibold">Risk Rating:</span>
                      <span className={`font-bold font-mono ${riskColor}`}>
                        {risk.risk_level} {risk.risk_score !== null ? `(${risk.risk_score}/100)` : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 mt-1 line-clamp-2">
                      {risk.recommended_action}
                    </p>
                  </div>
                );
              })()}

              {/* Quick Action Button: Filter District */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={() => onSelectDistrict(activeStationDetails.district)}
                  className="w-full py-1.5 text-center text-xs font-semibold bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors text-white"
                >
                  Filter {activeStationDetails.district} Catchment
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Explicit Bottom Legend (Mandatory Step 2: LOW, MODERATE, HIGH, INSUFFICIENT DATA) */}
      <div className="relative z-20 bg-[#071322] border-t border-[#172c44] px-4 py-2 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Legend:</span>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block shadow-sm" />
            <span className="text-slate-300">LOW</span>
            <span className="text-[10px] text-slate-500 hidden sm:inline">(&lt;15 mm/h)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block shadow-sm" />
            <span className="text-slate-300">MODERATE</span>
            <span className="text-[10px] text-slate-500 hidden sm:inline">(15–35 mm/h)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block shadow-sm" />
            <span className="text-slate-300">HIGH</span>
            <span className="text-[10px] text-slate-500 hidden sm:inline">(&gt;35 mm/h or Danger)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-500 inline-block shadow-sm" />
            <span className="text-slate-400">INSUFFICIENT DATA</span>
            <span className="text-[10px] text-slate-500 hidden sm:inline">(Offline/Missing)</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-slate-400 text-[11px]">
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-slate-400 inline-block" />
            <span>Circle = Rain Station</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 rotate-45 bg-slate-400 inline-block" />
            <span>Diamond = River Gauge</span>
          </div>
          {showEarthquakeLayer && (
            <div className="flex items-center gap-1.5 pl-2 border-l border-slate-700">
              <span className="w-2.5 h-2.5 rounded-full border border-amber-400 bg-amber-400/30 inline-block" />
              <span className="text-amber-300 font-semibold">Epicentre (Size = Magnitude)</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
