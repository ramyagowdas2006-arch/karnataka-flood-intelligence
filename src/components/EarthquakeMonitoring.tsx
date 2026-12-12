import React, { useState, useMemo, useEffect } from 'react';
import {
  Activity,
  AlertTriangle,
  Compass,
  ExternalLink,
  Filter,
  Info,
  Layers,
  MapPin,
  RefreshCw,
  Search,
  Sliders,
  Shield,
  Clock,
  ArrowUpDown,
  CheckCircle2,
  Calendar,
  Eye,
  Radio,
  ChevronRight,
  Maximize2,
  History,
} from 'lucide-react';
import { EarthquakeEvent, EarthquakeFilterState } from '../types';
import {
  fetchEarthquakeData,
  filterEarthquakes,
  EarthquakeFetchResult,
} from '../services/earthquakeService';
import {
  KARNATAKA_BOUNDARY_POLY,
  KARNATAKA_CENTROID,
  SEISMIC_SCIENTIFIC_CONTEXT,
  VERIFIED_HISTORICAL_EARTHQUAKES,
} from '../data/earthquakeData';
import { KARNATAKA_DISTRICTS } from '../data/karnatakaDistricts';

interface EarthquakeMonitoringProps {
  onNavigateTab?: (tab: string) => void;
}

export const EarthquakeMonitoring: React.FC<EarthquakeMonitoringProps> = ({ onNavigateTab }) => {
  const [dataResult, setDataResult] = useState<EarthquakeFetchResult | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [filters, setFilters] = useState<EarthquakeFilterState>({
    radiusKm: 300,
    minMagnitude: 1.5,
    timeWindow: '1y',
    sourceFilter: 'ALL',
    searchQuery: '',
    selectedEventId: null,
  });

  // Table sorting state
  const [sortField, setSortField] = useState<'epochMs' | 'magnitude' | 'depthKm' | 'distanceKm'>('epochMs');
  const [sortAsc, setSortAsc] = useState<boolean>(false);

  // Map interactive state (zoom and pan)
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [showRadiusCircle, setShowRadiusCircle] = useState<boolean>(true);
  const [seismicSection, setSeismicSection] = useState<'live' | 'historical'>('live');

  const historicalTimeline = useMemo(
    () => [...VERIFIED_HISTORICAL_EARTHQUAKES].sort((a, b) => b.epochMs - a.epochMs),
    []
  );

  const zoneIIIDistricts = useMemo(
    () =>
      KARNATAKA_DISTRICTS.filter((d) =>
        ['Uttara Kannada', 'Udupi', 'Dakshina Kannada', 'Vijayapura', 'Bidar', 'Belagavi', 'Kalaburagi'].includes(
          d.name
        )
      ),
    []
  );

  // Load earthquake data
  const loadData = async () => {
    setIsLoading(true);
    try {
      const result = await fetchEarthquakeData({
        radiusKm: filters.radiusKm,
        minMagnitude: filters.minMagnitude,
        daysBack: filters.timeWindow === '7d' ? 7 : filters.timeWindow === '30d' ? 30 : filters.timeWindow === '90d' ? 90 : 365,
      });
      setDataResult(result);
      if (!filters.selectedEventId && result.events.length > 0) {
        setFilters((prev) => ({ ...prev, selectedEventId: result.events[0].id }));
      }
    } catch (e) {
      console.error('Failed to load earthquake data', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const allEvents = dataResult?.events || [];

  // Filtered earthquakes
  const filteredEvents = useMemo(() => {
    return filterEarthquakes(allEvents, filters);
  }, [allEvents, filters]);

  // Sorted earthquakes for the table
  const sortedEvents = useMemo(() => {
    return [...filteredEvents].sort((a, b) => {
      let valA = a[sortField];
      let valB = b[sortField];
      if (typeof valA === 'number' && typeof valB === 'number') {
        return sortAsc ? valA - valB : valB - valA;
      }
      return 0;
    });
  }, [filteredEvents, sortField, sortAsc]);

  // Selected event object
  const selectedEvent = useMemo(() => {
    if (!filters.selectedEventId) return filteredEvents[0] || null;
    return allEvents.find((e) => e.id === filters.selectedEventId) || filteredEvents[0] || null;
  }, [filters.selectedEventId, allEvents, filteredEvents]);

  // Strongest event in filtered subset
  const strongestEvent = useMemo(() => {
    if (filteredEvents.length === 0) return null;
    return [...filteredEvents].sort((a, b) => b.magnitude - a.magnitude)[0];
  }, [filteredEvents]);

  // Nearest event to Karnataka boundary in filtered subset
  const nearestEvent = useMemo(() => {
    if (filteredEvents.length === 0) return null;
    return [...filteredEvents].sort((a, b) => a.distanceKm - b.distanceKm)[0];
  }, [filteredEvents]);

  // Events inside Karnataka count
  const insideKarnatakaCount = useMemo(() => {
    return filteredEvents.filter((e) => e.isInsideKarnataka).length;
  }, [filteredEvents]);

  // Map coordinates projection
  // Lat: 10.0 to 20.0, Lng: 71.5 to 81.0
  const mapWidth = 900;
  const mapHeight = 850;
  const minLng = 71.5;
  const maxLng = 81.0;
  const minLat = 10.5;
  const maxLat = 20.0;

  const projectCoord = (lng: number, lat: number) => {
    const x = ((lng - minLng) / (maxLng - minLng)) * mapWidth;
    const y = ((maxLat - lat) / (maxLat - minLat)) * mapHeight;
    return { x, y };
  };

  const karnatakaSvgPath = useMemo(() => {
    return (
      'M ' +
      KARNATAKA_BOUNDARY_POLY.map(([lat, lng]) => {
        const { x, y } = projectCoord(lng, lat);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      }).join(' L ') +
      ' Z'
    );
  }, []);

  const centroidCoord = useMemo(() => {
    return projectCoord(KARNATAKA_CENTROID.lng, KARNATAKA_CENTROID.lat);
  }, []);

  // Radius circle representation in SVG (approximate pixels for km)
  const radiusPixels = useMemo(() => {
    const kmPerDegreeLat = 111;
    const pixelsPerDegreeLat = mapHeight / (maxLat - minLat);
    const pixelsPerKm = pixelsPerDegreeLat / kmPerDegreeLat;
    return (filters.radiusKm + 180) * pixelsPerKm;
  }, [filters.radiusKm]);

  // Magnitude visual styling helpers
  const getMagColor = (mag: number) => {
    if (mag >= 5.0) return { bg: 'bg-red-500', text: 'text-red-400', border: 'border-red-500', stroke: '#ef4444', ring: 'rgba(239, 68, 68, 0.4)' };
    if (mag >= 4.0) return { bg: 'bg-orange-500', text: 'text-orange-400', border: 'border-orange-500', stroke: '#f97316', ring: 'rgba(249, 115, 22, 0.35)' };
    if (mag >= 3.0) return { bg: 'bg-amber-400', text: 'text-amber-300', border: 'border-amber-400', stroke: '#fbbf24', ring: 'rgba(251, 191, 36, 0.3)' };
    return { bg: 'bg-cyan-500', text: 'text-cyan-300', border: 'border-cyan-500', stroke: '#06b6d4', ring: 'rgba(6, 182, 212, 0.25)' };
  };

  const handleSort = (field: 'epochMs' | 'magnitude' | 'depthKm' | 'distanceKm') => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header, Plain-Language Intro & Live/Historical Section Switcher */}
      <div className="bg-[#091524] border border-[#1b3452] p-5 rounded-2xl shadow-lg space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="p-1 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/30">
                <Activity className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold text-amber-300 tracking-wider uppercase">
                Seismic Surveillance Stream
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-bold text-white tracking-tight">
              Earthquake Monitoring — Karnataka &amp; Surrounding Regions
            </h1>
            <p className="text-xs text-slate-300 mt-1 max-w-3xl leading-relaxed">
              Verified reports of underground earth tremors around Karnataka (showing epicentre location, magnitude strength, depth below ground, and date/time) from USGS and National Center for Seismology (NCS). Earthquakes cannot be predicted; only confirmed records are shown.
            </p>
          </div>

          {/* Live Status Bar */}
          <div className="flex flex-wrap items-center gap-2.5 bg-[#06101d] border border-[#162940] p-3 rounded-xl shrink-0 text-xs">
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  dataResult?.connectionStatus === 'LIVE' ? 'bg-emerald-400' : 'bg-sky-400'
                }`}
              />
              <span className="font-semibold text-slate-200">
                {dataResult?.connectionStatus === 'LIVE' ? 'LIVE (USGS API)' : 'HISTORICAL CATALOG'}
              </span>
            </div>

            <div className="h-4 w-px bg-slate-700 hidden sm:block" />

            <div className="text-[11px] text-slate-400">
              Updated: <span className="text-cyan-300 font-mono font-medium">{dataResult?.lastSuccessfulFetch || 'Checking...'}</span>
            </div>

            <button
              onClick={loadData}
              disabled={isLoading}
              className="flex items-center gap-1 px-2.5 py-1 bg-[#0a1e36] hover:bg-[#112d4f] border border-[#1d3d63] text-sky-300 rounded-lg text-[11px] font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              title="Refresh Earthquake Data from USGS API"
            >
              <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin text-amber-400' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Sub-view switcher inside Earthquake Monitoring */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/[0.08]">
          <button
            onClick={() => setSeismicSection('live')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              seismicSection === 'live'
                ? 'bg-cyan-500 text-slate-950 font-bold'
                : 'bg-[#07131e] text-slate-300 hover:text-white border border-cyan-500/15'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Epicentre Map &amp; Recent Events</span>
          </button>
          <button
            onClick={() => setSeismicSection('historical')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              seismicSection === 'historical'
                ? 'bg-amber-400 text-slate-950 font-bold'
                : 'bg-[#07131e] text-slate-300 hover:text-white border border-amber-400/20'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Historical Earthquakes &amp; District Seismic Zones</span>
          </button>
        </div>
      </div>

      {seismicSection === 'historical' ? (
        <div className="space-y-6">
          {/* Verified Historical Timeline */}
          <div className="bg-[#091524] border border-[#1b3452] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <div>
                <h2 className="text-base font-bold text-white">
                  Historical Earthquake Timeline (NCS / KSNDMC / USGS Verified)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Verified past tremors inside Karnataka and nearby peninsular border zones. Status: HISTORICAL.
                </p>
              </div>
              <span className="text-xs font-mono text-amber-300">
                {historicalTimeline.length} historical records
              </span>
            </div>

            <div className="space-y-3">
              {historicalTimeline.map((eq) => (
                <div
                  key={eq.id}
                  className="p-4 rounded-xl bg-[#071120] border border-slate-800 hover:border-amber-400/40 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-amber-300">
                        M {eq.magnitude.toFixed(1)} {eq.magType}
                      </span>
                      <span className="text-slate-600">·</span>
                      <span className="font-mono text-cyan-300 tabular-nums">{eq.timeIst}</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-400">{eq.source} ({eq.status})</span>
                    </div>
                    <div className="text-sm font-bold text-white">{eq.place}</div>
                    <div className="text-xs text-slate-400">
                      {eq.nearestTown} · {eq.nearestKarnatakaBorder}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-xs shrink-0">
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400">Coordinates</div>
                      <div className="font-mono tabular-nums text-slate-200">
                        {eq.latitude.toFixed(2)}°N, {eq.longitude.toFixed(2)}°E
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400">Depth</div>
                      <div className="font-mono tabular-nums text-white font-semibold">
                        {eq.depthKm} km
                      </div>
                    </div>
                    {eq.url && (
                      <a
                        href={eq.url}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 rounded-lg bg-[#0b1b30] hover:bg-[#132c4d] border border-cyan-500/20 text-cyan-300 transition-colors"
                        title="Open official catalog reference"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* District-wise Geographical Seismic Analysis (IS 1893:2016) */}
          <div className="bg-[#091524] border border-[#1b3452] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <MapPin className="w-4 h-4 text-cyan-400" />
              <span>District-Wise Geographical Seismic Zoning (IS 1893:2016)</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {SEISMIC_SCIENTIFIC_CONTEXT.zoneClassification.zoneII}{' '}
              {SEISMIC_SCIENTIFIC_CONTEXT.zoneClassification.zoneIII}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {zoneIIIDistricts.map((d) => (
                <div
                  key={d.id}
                  className="p-3 rounded-xl bg-[#071120] border border-amber-500/25 text-xs"
                >
                  <div className="font-bold text-white">{d.name}</div>
                  <div className="text-[11px] text-amber-300 mt-0.5">Zone III (Coastal / Border)</div>
                  <div className="text-[10px] font-mono text-slate-400 mt-1 tabular-nums">
                    {d.lat.toFixed(2)}°N, {d.lng.toFixed(2)}°E
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>

      {/* 2. Key Metrics Cards (Exactly 4 cards, professional dark navy styling) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Events Detected */}
        <div className="bg-[#091524] border border-[#193352] rounded-2xl p-4 sm:p-5 shadow-md flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold mb-2">
              <span className="flex items-center gap-1.5 text-cyan-400">
                <Radio className="w-4 h-4" />
                Detected Events
              </span>
              <span className="text-[11px] text-slate-400">
                Within {filters.radiusKm} km
              </span>
            </div>
            <div className="text-2xl font-extrabold text-white tracking-tight">
              {filteredEvents.length}
              <span className="text-xs font-normal text-slate-400 ml-1.5">events</span>
            </div>
            <p className="text-xs text-slate-300 mt-1">
              {insideKarnatakaCount} within Karnataka · {filteredEvents.length - insideKarnatakaCount} in border states
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-[#13263d] text-[11px] text-slate-400 flex items-center justify-between">
            <span>Filter window:</span>
            <span className="text-slate-200 font-medium">
              {filters.timeWindow === '7d' ? 'Last 7 Days' : filters.timeWindow === '30d' ? 'Last 30 Days' : filters.timeWindow === '90d' ? 'Last 90 Days' : filters.timeWindow === '1y' ? 'Past 1 Year' : 'All Historical'}
            </span>
          </div>
        </div>

        {/* Card 2: Strongest Recorded Event */}
        <div className="bg-[#091524] border border-[#193352] rounded-2xl p-4 sm:p-5 shadow-md flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold mb-2">
              <span className="flex items-center gap-1.5 text-amber-400">
                <AlertTriangle className="w-4 h-4" />
                Strongest Event
              </span>
              {strongestEvent && (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-400/20 text-amber-300 border border-amber-400/30">
                  {strongestEvent.category}
                </span>
              )}
            </div>
            <div className="text-2xl font-extrabold text-white tracking-tight flex items-baseline gap-1.5">
              {strongestEvent ? (
                <>
                  <span>M {strongestEvent.magnitude.toFixed(1)}</span>
                  <span className="text-xs font-mono text-slate-400">{strongestEvent.magType}</span>
                </>
              ) : (
                <span className="text-base text-slate-400">None in range</span>
              )}
            </div>
            <p className="text-xs text-slate-300 mt-1 truncate">
              {strongestEvent ? strongestEvent.place : 'No events meeting criteria'}
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-[#13263d] text-[11px] text-slate-400 flex items-center justify-between">
            <span>Focal depth:</span>
            <span className="text-slate-200 font-semibold">
              {strongestEvent ? `${strongestEvent.depthKm} km` : '—'}
            </span>
          </div>
        </div>

        {/* Card 3: Nearest Event to Karnataka */}
        <div className="bg-[#091524] border border-[#193352] rounded-2xl p-4 sm:p-5 shadow-md flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold mb-2">
              <span className="flex items-center gap-1.5 text-blue-400">
                <MapPin className="w-4 h-4" />
                Nearest Epicentre
              </span>
              <span className="text-[11px] text-slate-400">Proximity</span>
            </div>
            <div className="text-2xl font-extrabold text-white tracking-tight">
              {nearestEvent ? (
                nearestEvent.distanceKm === 0 ? (
                  <span className="text-emerald-400 text-lg sm:text-xl font-bold">Inside Karnataka</span>
                ) : (
                  <span>{nearestEvent.distanceKm} <span className="text-xs font-normal text-slate-400">km</span></span>
                )
              ) : (
                <span className="text-base text-slate-400">None in range</span>
              )}
            </div>
            <p className="text-xs text-slate-300 mt-1 truncate">
              {nearestEvent ? nearestEvent.nearestTown : 'No events in radius'}
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-[#13263d] text-[11px] text-slate-400 flex items-center justify-between">
            <span>Border zone:</span>
            <span className="text-slate-200 font-medium truncate max-w-[170px]">
              {nearestEvent ? nearestEvent.stateOrRegion : '—'}
            </span>
          </div>
        </div>

        {/* Card 4: Scientific Tectonic Setting */}
        <div className="bg-[#091524] border border-[#193352] rounded-2xl p-4 sm:p-5 shadow-md flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold mb-2">
              <span className="flex items-center gap-1.5 text-emerald-400">
                <Shield className="w-4 h-4" />
                Seismic Zoning
              </span>
              <span className="text-[10px] font-mono text-emerald-400">IS 1893</span>
            </div>
            <div className="text-base sm:text-lg font-bold text-white tracking-tight">
              Zone II &amp; Zone III
            </div>
            <p className="text-xs text-slate-300 mt-1">
              Stable Continental Region (SCR) · Low-to-Moderate natural seismicity
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-[#13263d] text-[11px] text-slate-400 flex items-center justify-between">
            <span>Coastline classification:</span>
            <span className="text-cyan-300 font-medium">Zone III (Moderate)</span>
          </div>
        </div>
      </div>

      {/* 3. Interactive Filter & Configuration Toolbar */}
      <div className="bg-[#091524] border border-[#1b3452] p-4 rounded-2xl shadow-md space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-white uppercase tracking-wider">
            <Sliders className="w-4 h-4 text-cyan-400" />
            <span>Surveillance Parameters &amp; Geographic Filters</span>
          </div>

          <div className="text-xs text-slate-400">
            Showing <strong className="text-white">{filteredEvents.length}</strong> of{' '}
            <strong className="text-white">{allEvents.length}</strong> catalog records
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {/* Filter 1: Search Radius */}
          <div className="bg-[#06111f] border border-[#162a42] p-3 rounded-xl space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-300">Search Radius:</span>
              <span className="text-cyan-400 font-mono font-bold">{filters.radiusKm} km</span>
            </div>
            <input
              type="range"
              min="50"
              max="600"
              step="25"
              value={filters.radiusKm}
              onChange={(e) => setFilters({ ...filters, radiusKm: Number(e.target.value) })}
              className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-cyan-400"
            />
            <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
              <span>50 km</span>
              <span className="text-sky-300">300 km (Default)</span>
              <span>600 km</span>
            </div>
          </div>

          {/* Filter 2: Min Magnitude */}
          <div className="bg-[#06111f] border border-[#162a42] p-3 rounded-xl space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 block">
              Minimum Magnitude:
            </label>
            <div className="grid grid-cols-4 gap-1">
              {[
                { label: 'All', val: 1.5 },
                { label: '2.5+', val: 2.5 },
                { label: '3.5+', val: 3.5 },
                { label: '4.5+', val: 4.5 },
              ].map((m) => (
                <button
                  key={m.label}
                  onClick={() => setFilters({ ...filters, minMagnitude: m.val })}
                  className={`py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    filters.minMagnitude === m.val
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-[#091524] text-slate-300 hover:text-white border border-[#162a42]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="text-[10px] text-slate-400 text-center">
              {filters.minMagnitude < 3.0 ? 'Includes micro-tremors' : 'Felt & significant events only'}
            </div>
          </div>

          {/* Filter 3: Time Horizon */}
          <div className="bg-[#06111f] border border-[#162a42] p-3 rounded-xl space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 block">
              Time Horizon:
            </label>
            <select
              value={filters.timeWindow}
              onChange={(e) => setFilters({ ...filters, timeWindow: e.target.value as any })}
              className="w-full bg-[#091524] border border-[#1b3452] text-xs text-white p-1.5 rounded-lg focus:outline-none focus:border-cyan-400 cursor-pointer font-medium"
            >
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
              <option value="1y">Past 1 Year (Verified)</option>
              <option value="all">All Historical Records</option>
            </select>
            <div className="text-[10px] text-slate-400">
              Live queries cover current seismicity
            </div>
          </div>

          {/* Filter 4: Text Search */}
          <div className="bg-[#06111f] border border-[#162a42] p-3 rounded-xl space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 block">
              Filter by Town / State:
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="e.g. Vijayapura, Sullia, Wayanad..."
                value={filters.searchQuery}
                onChange={(e) => setFilters({ ...filters, searchQuery: e.target.value })}
                className="w-full bg-[#091524] border border-[#1b3452] text-xs text-white pl-8 pr-3 py-1.5 rounded-lg focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div className="text-[10px] text-slate-400 flex justify-between">
              <span>Source:</span>
              <button
                onClick={() =>
                  setFilters({
                    ...filters,
                    sourceFilter:
                      filters.sourceFilter === 'ALL'
                        ? 'USGS'
                        : filters.sourceFilter === 'USGS'
                        ? 'NCS'
                        : filters.sourceFilter === 'NCS'
                        ? 'KSNDMC'
                        : 'ALL',
                  })
                }
                className="text-cyan-400 hover:underline cursor-pointer font-semibold"
              >
                {filters.sourceFilter === 'ALL' ? 'All Providers' : filters.sourceFilter}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Spatial Map & Selected Event Split Screen */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Interactive Earthquake Map (7 Columns on large screens) */}
        <div className="lg:col-span-7 bg-[#091524] border border-[#1b3452] rounded-2xl p-4 shadow-lg flex flex-col space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-cyan-400" />
              <span className="text-xs font-bold text-white tracking-wider uppercase">
                Regional Epicentre Spatial Map
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setShowRadiusCircle(!showRadiusCircle)}
                className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                  showRadiusCircle
                    ? 'bg-blue-600/30 text-blue-300 border border-blue-500/40'
                    : 'bg-[#06111f] text-slate-400 border border-[#193352]'
                }`}
                title="Toggle 300 km Buffer Guideline"
              >
                Radius Guideline
              </button>
              <button
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className="p-1 rounded bg-[#06111f] hover:bg-slate-800 text-slate-300 border border-[#193352] text-xs cursor-pointer"
                title="Reset Map Pan and Zoom"
              >
                Reset
              </button>
            </div>
          </div>

          {/* SVG Map Container */}
          <div
            className="relative w-full h-[450px] sm:h-[500px] bg-[#050c18] border border-[#15283f] rounded-xl overflow-hidden cursor-grab active:cursor-grabbing select-none"
            onMouseDown={(e) => {
              setIsDragging(true);
              setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
            }}
            onMouseMove={(e) => {
              if (isDragging) {
                setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
              }
            }}
            onMouseUp={() => setIsDragging(false)}
            onMouseLeave={() => setIsDragging(false)}
          >
            <svg
              viewBox={`0 0 ${mapWidth} ${mapHeight}`}
              className="w-full h-full"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: 'center center',
                transition: isDragging ? 'none' : 'transform 0.15s ease-out',
              }}
            >
              <defs>
                {/* Subtle Grid Pattern */}
                <pattern id="eq-grid" width="60" height="60" patternUnits="userSpaceOnUse">
                  <path d="M 60 0 L 0 0 0 60" fill="none" stroke="#0e2238" strokeWidth="0.8" />
                </pattern>

                {/* Pulsing ring animation for epicentres */}
                <radialGradient id="epicentre-pulse-grad" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#ef4444" stopOpacity="0.8" />
                  <stop offset="60%" stopColor="#ef4444" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Background Grid */}
              <rect width={mapWidth} height={mapHeight} fill="url(#eq-grid)" />

              {/* Arabian Sea Water Region (Western Coast) */}
              <path
                d={`M 0,0 L ${projectCoord(74.0, 20.0).x},0 L ${projectCoord(74.1, 14.8).x},${projectCoord(74.1, 14.8).y} L ${projectCoord(74.8, 12.5).x},${projectCoord(74.8, 12.5).y} L ${projectCoord(75.1, 10.5).x},${mapHeight} L 0,${mapHeight} Z`}
                fill="#07192d"
                opacity="0.6"
              />
              <text x="35" y="160" fill="#2d527a" fontSize="13" fontWeight="bold" letterSpacing="3">
                ARABIAN SEA
              </text>

              {/* Neighboring States Watermark Labels */}
              <text x={projectCoord(74.5, 18.8).x} y={projectCoord(74.5, 18.8).y} fill="#1a3654" fontSize="14" fontWeight="bold">
                MAHARASHTRA
              </text>
              <text x={projectCoord(73.9, 15.4).x} y={projectCoord(73.9, 15.4).y} fill="#1a3654" fontSize="11" fontWeight="bold">
                GOA
              </text>
              <text x={projectCoord(78.5, 16.2).x} y={projectCoord(78.5, 16.2).y} fill="#1a3654" fontSize="13" fontWeight="bold">
                TELANGANA / AP
              </text>
              <text x={projectCoord(76.5, 10.9).x} y={projectCoord(76.5, 10.9).y} fill="#1a3654" fontSize="13" fontWeight="bold">
                KERALA
              </text>
              <text x={projectCoord(78.5, 11.5).x} y={projectCoord(78.5, 11.5).y} fill="#1a3654" fontSize="13" fontWeight="bold">
                TAMIL NADU
              </text>

              {/* Configurable Radius Guideline Circle around Karnataka */}
              {showRadiusCircle && (
                <circle
                  cx={centroidCoord.x}
                  cy={centroidCoord.y}
                  r={radiusPixels}
                  fill="none"
                  stroke="#1b426d"
                  strokeWidth="1.5"
                  strokeDasharray="6 4"
                  opacity="0.8"
                />
              )}

              {/* Karnataka State Polygon Fill & Outline */}
              <path
                d={karnatakaSvgPath}
                fill="#0c233c"
                stroke="#0284c7"
                strokeWidth="2.2"
                strokeLinejoin="round"
                className="transition-colors hover:fill-[#0f2c4c]"
              />

              {/* Karnataka Label at centroid */}
              <text
                x={centroidCoord.x}
                y={centroidCoord.y}
                textAnchor="middle"
                fill="#7dd3fc"
                fontSize="14"
                fontWeight="800"
                letterSpacing="2"
                opacity="0.9"
              >
                KARNATAKA
              </text>

              {/* Key Landmark Cities in Karnataka */}
              {[
                { name: 'Bengaluru', lat: 12.97, lng: 77.59 },
                { name: 'Karwar (Coast)', lat: 14.82, lng: 74.13 },
                { name: 'Mangaluru (Coast)', lat: 12.87, lng: 74.84 },
                { name: 'Belagavi', lat: 15.85, lng: 74.50 },
                { name: 'Vijayapura', lat: 16.83, lng: 75.71 },
                { name: 'Kalaburagi', lat: 17.33, lng: 76.83 },
                { name: 'Mysuru', lat: 12.30, lng: 76.64 },
              ].map((city) => {
                const pt = projectCoord(city.lng, city.lat);
                return (
                  <g key={city.name}>
                    <circle cx={pt.x} cy={pt.y} r="2.5" fill="#38bdf8" />
                    <text
                      x={pt.x + 5}
                      y={pt.y + 3}
                      fill="#94a3b8"
                      fontSize="9"
                      fontWeight="600"
                    >
                      {city.name}
                    </text>
                  </g>
                );
              })}

              {/* Earthquake Epicentres */}
              {filteredEvents.map((ev) => {
                const pt = projectCoord(ev.longitude, ev.latitude);
                const isSelected = selectedEvent?.id === ev.id;
                const mag = ev.magnitude;
                const styling = getMagColor(mag);

                // Marker size proportional to magnitude
                const baseRadius = Math.max(mag * 3.5, 7);

                return (
                  <g
                    key={ev.id}
                    onClick={() => setFilters({ ...filters, selectedEventId: ev.id })}
                    className="cursor-pointer group"
                  >
                    {/* Pulsing ring for significant or selected events */}
                    {(mag >= 4.0 || isSelected) && (
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={baseRadius * (isSelected ? 2.4 : 1.8)}
                        fill="none"
                        stroke={styling.stroke}
                        strokeWidth={isSelected ? '2.5' : '1.5'}
                        opacity={isSelected ? '0.9' : '0.5'}
                        strokeDasharray={isSelected ? 'none' : '3 3'}
                        className="animate-pulse"
                      />
                    )}

                    {/* Outer Circle */}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={baseRadius}
                      fill={styling.ring}
                      stroke={styling.stroke}
                      strokeWidth={isSelected ? '2.5' : '1.5'}
                    />

                    {/* Inner Epicentre Dot */}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={Math.max(baseRadius * 0.45, 3)}
                      fill={styling.stroke}
                    />

                    {/* Magnitude Label on Marker */}
                    <text
                      x={pt.x}
                      y={pt.y + 3}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="9"
                      fontWeight="bold"
                    >
                      {mag.toFixed(1)}
                    </text>

                    {/* Tooltip on Hover */}
                    <title>{`${ev.magnitude.toFixed(1)} ${ev.magType} - ${ev.place}\nDepth: ${ev.depthKm} km\n${ev.timeIst}`}</title>
                  </g>
                );
              })}
            </svg>

            {/* Map Floating Controls */}
            <div className="absolute bottom-3 right-3 flex items-center gap-1 bg-[#071322]/90 backdrop-blur-md border border-[#1b3452] p-1 rounded-xl shadow-lg">
              <button
                onClick={() => setZoom(Math.min(zoom + 0.25, 3))}
                className="w-7 h-7 flex items-center justify-center rounded-lg bg-[#0a1b2e] hover:bg-blue-600 text-white font-bold text-sm cursor-pointer transition-colors"
                title="Zoom In"
              >
                +
              </button>
              <button
                onClick={() => setZoom(Math.max(zoom - 0.25, 0.75))}
                className="w-7 h-7 flex items-center justify-center rounded-lg bg-[#0a1b2e] hover:bg-blue-600 text-white font-bold text-sm cursor-pointer transition-colors"
                title="Zoom Out"
              >
                &minus;
              </button>
            </div>

            {/* Map Legend Overlay */}
            <div className="absolute top-3 left-3 bg-[#071322]/90 backdrop-blur-md border border-[#1b3452] p-2.5 rounded-xl shadow-lg text-[10px] space-y-1.5 max-w-[210px] hidden sm:block">
              <div className="font-bold text-slate-200 uppercase tracking-wider text-[9px] flex items-center gap-1">
                <Layers className="w-3 h-3 text-cyan-400" />
                Magnitude Legend
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-full bg-cyan-500/30 border border-cyan-400 flex items-center justify-center text-[8px] text-white font-bold">&lt;3</span>
                <span className="text-slate-300">Micro / Minor (&lt; 3.0)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-full bg-amber-400/30 border border-amber-400 flex items-center justify-center text-[8px] text-white font-bold">3+</span>
                <span className="text-slate-300">Minor (3.0 – 3.9)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-full bg-orange-500/30 border border-orange-500 flex items-center justify-center text-[8px] text-white font-bold">4+</span>
                <span className="text-slate-300">Light (4.0 – 4.9)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-full bg-red-500/30 border border-red-500 flex items-center justify-center text-[8px] text-white font-bold">5+</span>
                <span className="text-slate-300">Moderate / Strong (5.0+)</span>
              </div>
            </div>
          </div>
        </div>

        {/* Selected Event Details Card / Inspector (5 Columns) */}
        <div className="lg:col-span-5 bg-[#091524] border border-[#1b3452] rounded-2xl p-5 shadow-lg flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#162a42]">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-bold text-white tracking-wide uppercase">
                  Event Technical Dossier
                </h3>
              </div>
              {selectedEvent && (
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                    selectedEvent.source === 'USGS'
                      ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  }`}
                >
                  Source: {selectedEvent.source}
                </span>
              )}
            </div>

            {selectedEvent ? (
              <div className="mt-4 space-y-4">
                {/* Magnitude Hero Display */}
                <div className="flex items-center justify-between p-3.5 bg-[#06111f] border border-[#162940] rounded-xl">
                  <div>
                    <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                      Reported Magnitude
                    </span>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="text-3xl font-extrabold text-white tracking-tight">
                        M {selectedEvent.magnitude.toFixed(1)}
                      </span>
                      <span className="text-sm font-mono text-cyan-400 font-bold">
                        {selectedEvent.magType} scale
                      </span>
                    </div>
                  </div>

                  <div className="text-right">
                    <span
                      className={`inline-block px-2.5 py-1 rounded-lg text-xs font-bold ${
                        selectedEvent.category === 'Strong' || selectedEvent.category === 'Major'
                          ? 'bg-red-500/30 text-red-200 border border-red-500/50'
                          : selectedEvent.category === 'Light'
                          ? 'bg-orange-500/30 text-orange-200 border border-orange-500/50'
                          : selectedEvent.category === 'Moderate'
                          ? 'bg-amber-500/30 text-amber-200 border border-amber-500/50'
                          : 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                      }`}
                    >
                      {selectedEvent.category} Category
                    </span>
                    <div className="text-[10px] text-slate-400 mt-1">
                      Status: {selectedEvent.status}
                    </div>
                  </div>
                </div>

                {/* Location & Nearest Town */}
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Location &amp; Nearest Town
                  </span>
                  <div className="text-sm font-bold text-white leading-snug">
                    {selectedEvent.place}
                  </div>
                  <div className="text-xs text-sky-300 font-medium flex items-center gap-1.5 pt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span>{selectedEvent.nearestTown}</span>
                  </div>
                </div>

                {/* Timestamp and Depth Grid */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-[#06111f] border border-[#162940] rounded-xl space-y-1">
                    <span className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-cyan-400" />
                      Date &amp; Time (IST)
                    </span>
                    <div className="font-bold text-white text-xs leading-snug">
                      {selectedEvent.timeIst}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      UTC: {selectedEvent.timeUtc.replace('T', ' ').substring(0, 19)}
                    </div>
                  </div>

                  <div className="p-3 bg-[#06111f] border border-[#162940] rounded-xl space-y-1">
                    <span className="text-[10px] text-slate-400">Focal Depth</span>
                    <div className="font-bold text-white text-sm">
                      {selectedEvent.depthKm} km
                    </div>
                    <div className="text-[10px] text-cyan-300 font-medium">
                      {selectedEvent.depthKm <= 15 ? 'Shallow Crustal' : 'Mid-Crustal'}
                    </div>
                  </div>
                </div>

                {/* Coordinates & Proximity Grid */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-[#06111f] border border-[#162940] rounded-xl space-y-1">
                    <span className="text-[10px] text-slate-400">Coordinates</span>
                    <div className="font-mono font-bold text-slate-200">
                      {selectedEvent.latitude.toFixed(3)}° N
                    </div>
                    <div className="font-mono font-bold text-slate-200">
                      {selectedEvent.longitude.toFixed(3)}° E
                    </div>
                  </div>

                  <div className="p-3 bg-[#06111f] border border-[#162940] rounded-xl space-y-1">
                    <span className="text-[10px] text-slate-400">Karnataka Proximity</span>
                    <div className="font-bold text-white">
                      {selectedEvent.distanceKm === 0 ? (
                        <span className="text-emerald-400">Within Karnataka</span>
                      ) : (
                        <span>{selectedEvent.distanceKm} km to border</span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-300 line-clamp-1">
                      {selectedEvent.nearestKarnatakaBorder}
                    </div>
                  </div>
                </div>

                {/* Felt Reports & External Link */}
                <div className="flex items-center justify-between text-xs pt-2">
                  <div className="text-slate-300 text-[11px]">
                    Felt Reports:{' '}
                    <strong className="text-white">
                      {selectedEvent.feltReports ? `${selectedEvent.feltReports} responses` : 'Not reported'}
                    </strong>
                  </div>

                  {selectedEvent.url && (
                    <a
                      href={selectedEvent.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 font-semibold text-xs transition-colors"
                    >
                      <span>Official Bulletin</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-slate-400 space-y-2">
                <Activity className="w-8 h-8 mx-auto text-slate-600" />
                <p className="text-xs">No event selected. Click any marker on the map or row in the table below.</p>
              </div>
            )}
          </div>

          {/* Scientific Disclaimer Note */}
          <div className="p-3 bg-[#06101d] border border-[#16263b] rounded-xl text-[11px] text-slate-400 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong className="text-slate-200">Scientific Distinction:</strong> Magnitude represents total seismic energy released at the hypocentre; felt surface shaking (Intensity) decreases rapidly with distance from the epicentre.
            </div>
          </div>
        </div>
      </div>

      {/* 5. Clean Table: Recent Earthquakes Near Karnataka */}
      <div className="bg-[#091524] border border-[#1b3452] rounded-2xl p-5 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-400" />
              <span>Recent Earthquakes Near Karnataka</span>
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Verified seismic records within {filters.radiusKm} km of Karnataka. Sortable by date, magnitude, depth, and distance.
            </p>
          </div>

          <div className="text-xs text-slate-400">
            {sortedEvents.length} records matching current criteria
          </div>
        </div>

        {/* Table Container */}
        {sortedEvents.length > 0 ? (
          <div className="overflow-x-auto rounded-xl border border-[#162a42]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#06111f] text-slate-300 font-semibold border-b border-[#162a42] uppercase text-[10px] tracking-wider">
                <tr>
                  <th
                    onClick={() => handleSort('epochMs')}
                    className="p-3 cursor-pointer hover:text-white transition-colors"
                  >
                    <div className="flex items-center gap-1">
                      <span>Date &amp; Time (IST)</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </div>
                  </th>
                  <th className="p-3">Location &amp; Nearest Town</th>
                  <th
                    onClick={() => handleSort('magnitude')}
                    className="p-3 cursor-pointer hover:text-white transition-colors"
                  >
                    <div className="flex items-center gap-1">
                      <span>Magnitude</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('depthKm')}
                    className="p-3 cursor-pointer hover:text-white transition-colors"
                  >
                    <div className="flex items-center gap-1">
                      <span>Depth</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('distanceKm')}
                    className="p-3 cursor-pointer hover:text-white transition-colors"
                  >
                    <div className="flex items-center gap-1">
                      <span>Distance</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </div>
                  </th>
                  <th className="p-3">Source</th>
                  <th className="p-3 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#122438]">
                {sortedEvents.map((ev) => {
                  const isSelected = selectedEvent?.id === ev.id;
                  const styling = getMagColor(ev.magnitude);

                  return (
                    <tr
                      key={ev.id}
                      onClick={() => setFilters({ ...filters, selectedEventId: ev.id })}
                      className={`hover:bg-[#0c1e33] transition-colors cursor-pointer ${
                        isSelected ? 'bg-[#0f2847] border-l-2 border-cyan-400' : ''
                      }`}
                    >
                      {/* Date & Time */}
                      <td className="p-3 whitespace-nowrap font-medium text-slate-200">
                        <div>{ev.timeIst}</div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          UTC: {ev.timeUtc.replace('T', ' ').substring(0, 16)}
                        </div>
                      </td>

                      {/* Location */}
                      <td className="p-3">
                        <div className="font-bold text-white line-clamp-1">{ev.place}</div>
                        <div className="text-[11px] text-slate-400 line-clamp-1">
                          {ev.nearestTown} · <span className="text-sky-300 font-medium">{ev.stateOrRegion}</span>
                        </div>
                      </td>

                      {/* Magnitude */}
                      <td className="p-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs text-white ${styling.bg} shadow-sm`}
                          >
                            {ev.magnitude.toFixed(1)}
                          </span>
                          <div>
                            <div className="font-semibold text-white text-[11px]">{ev.category}</div>
                            <div className="text-[10px] text-slate-400 font-mono">{ev.magType}</div>
                          </div>
                        </div>
                      </td>

                      {/* Depth */}
                      <td className="p-3 whitespace-nowrap font-medium text-slate-200">
                        {ev.depthKm.toFixed(1)} km
                      </td>

                      {/* Distance */}
                      <td className="p-3 whitespace-nowrap">
                        {ev.distanceKm === 0 ? (
                          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            Inside Karnataka
                          </span>
                        ) : (
                          <span className="text-slate-300 font-medium">
                            {ev.distanceKm} km to border
                          </span>
                        )}
                      </td>

                      {/* Source */}
                      <td className="p-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#06111f] text-slate-300 border border-[#162940]">
                          {ev.source}
                        </span>
                      </td>

                      {/* Action */}
                      <td className="p-3 whitespace-nowrap text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setFilters({ ...filters, selectedEventId: ev.id });
                          }}
                          className="px-2.5 py-1 bg-[#091b30] hover:bg-blue-600 text-cyan-300 hover:text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-12 px-4 text-center bg-[#06111f] border border-[#162a42] rounded-xl space-y-2">
            <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-400" />
            <h3 className="text-sm font-bold text-white">
              No matching events in the selected period
            </h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              No earthquakes above magnitude M {filters.minMagnitude} were detected within {filters.radiusKm} km of Karnataka during the chosen time window.
            </p>
            <button
              onClick={() =>
                setFilters({
                  ...filters,
                  minMagnitude: 1.5,
                  radiusKm: 400,
                  timeWindow: 'all',
                  searchQuery: '',
                })
              }
              className="mt-2 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              Reset Filters to View All Records
            </button>
          </div>
        )}
      </div>

      {/* 6. Scientific Rigour, Seismic Zoning & Flood Independence Section */}
      <div className="bg-[#091524] border border-[#1b3452] rounded-2xl p-5 shadow-lg space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-cyan-400" />
          <h2 className="text-sm font-bold text-white tracking-wider uppercase">
            Scientific Principles &amp; Seismotectonic Context
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          {/* Box 1: Seismotectonics of Karnataka */}
          <div className="p-4 bg-[#06111f] border border-[#162940] rounded-xl space-y-2">
            <div className="font-bold text-sky-300 flex items-center gap-1.5">
              <span>Karnataka Tectonic Regime</span>
            </div>
            <p className="text-slate-300 leading-relaxed text-[11px]">
              Karnataka is situated within the Indian Peninsular Shield, a Stable Continental Region (SCR) characterized by Precambrian basement rocks. The majority of Karnataka falls in <strong>Seismic Zone II</strong> (Low Damage Risk), while coastal districts and the northern border are <strong>Zone III</strong> (Moderate Damage Risk).
            </p>
          </div>

          {/* Box 2: Magnitude vs Intensity */}
          <div className="p-4 bg-[#06111f] border border-[#162940] rounded-xl space-y-2">
            <div className="font-bold text-cyan-300 flex items-center gap-1.5">
              <span>Magnitude vs. Felt Intensity</span>
            </div>
            <p className="text-slate-300 leading-relaxed text-[11px]">
              <strong>Magnitude</strong> is a logarithmic measurement of total energy radiated from the underground rupture. In contrast, <strong>Modified Mercalli Intensity (MMI)</strong> measures surface shaking experienced at a specific spot. Micro-earthquakes (&lt; 3.0) rarely cause damage even when felt directly at the epicentre.
            </p>
          </div>

          {/* Box 3: Flood Independence Guarantee */}
          <div className="p-4 bg-[#06111f] border border-blue-500/30 rounded-xl space-y-2">
            <div className="font-bold text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Strict Flood Independence</span>
            </div>
            <p className="text-slate-300 leading-relaxed text-[11px]">
              Earthquake surveillance is completely separate from flood risk screening. Peninsular river floods are driven entirely by precipitation and reservoir management, not seismic events. There is no claim of earthquake early-warning alarms or earthquake predictions.
            </p>
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
};
