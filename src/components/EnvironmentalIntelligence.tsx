import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Thermometer,
  Droplets,
  CloudRain,
  Wind,
  Compass,
  Gauge,
  Sprout,
  Waves,
  FlaskConical,
  RefreshCw,
  Clock,
  MapPin,
  SlidersHorizontal,
  ChevronRight,
} from 'lucide-react';
import {
  RainfallStation,
  RiverStation,
  DataSourceStatusType,
} from '../types';
import {
  KARNATAKA_DISTRICTS,
  COASTAL_DISTRICTS,
} from '../data/karnatakaDistricts';
import {
  backendApi,
  BackendWeatherObs,
  fetchLiveDistrictWeather,
  formatCompassDirection,
} from '../services/backendApi';
import { RainfallMonitoring } from './RainfallMonitoring';

interface EnvironmentalIntelligenceProps {
  selectedDistrict: string;
  onSelectDistrict: (district: string) => void;
  rainfallStations: RainfallStation[];
  riverStations?: RiverStation[];
  dataFreshnessTimestamp: string;
  onNavigateTab?: (tab: string) => void;
}

const StatusBadge: React.FC<{ status: DataSourceStatusType }> = ({ status }) => {
  const styles: Record<DataSourceStatusType, string> = {
    LIVE: 'bg-emerald-500/15 text-[#6ee7b7] border-emerald-400/30',
    HISTORICAL: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
    DELAYED: 'bg-orange-500/15 text-orange-300 border-orange-400/30',
    UNAVAILABLE: 'bg-slate-800/80 text-slate-400 border-slate-700',
    DEMO: 'bg-amber-500/20 text-amber-200 border-amber-400/50',
  };

  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold tracking-wide shrink-0 ${styles[status]}`}
    >
      {status}
    </span>
  );
};

function computeWeatherFeedStatus(
  obs: BackendWeatherObs | null,
  syncError: boolean
): DataSourceStatusType {
  if (!obs) return syncError ? 'UNAVAILABLE' : 'DELAYED';
  // Check if observation timestamp is older than 2 hours in IST date parsing where possible
  const match = obs.observed_at?.match(/(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})/);
  if (match) {
    const parsedMs = Date.parse(`${match[1]}T${match[2]}:00+05:30`);
    if (!Number.isNaN(parsedMs)) {
      const ageMinutes = (Date.now() - parsedMs) / 60000;
      if (ageMinutes > 120) return 'DELAYED';
    }
  }
  return 'LIVE';
}

export const EnvironmentalIntelligence: React.FC<EnvironmentalIntelligenceProps> = ({
  selectedDistrict,
  onSelectDistrict,
  rainfallStations,
  riverStations = [],
  dataFreshnessTimestamp,
  onNavigateTab,
}) => {
  const [districtWeather, setDistrictWeather] = useState<BackendWeatherObs | null>(null);
  const [coastalWeatherMap, setCoastalWeatherMap] = useState<Record<string, BackendWeatherObs | null>>({});
  const [hubWeatherList, setHubWeatherList] = useState<BackendWeatherObs[]>([]);
  const [loadingWeather, setLoadingWeather] = useState<boolean>(true);
  const [syncError, setSyncError] = useState<boolean>(false);
  const [lastSuccessfulUpdate, setLastSuccessfulUpdate] = useState<string>('Pending initial sync');
  const [activeSubView, setActiveSubView] = useState<'parameters' | 'rainfall'>('parameters');

  const activeDistrict = useMemo(() => {
    if (selectedDistrict === 'All districts' || selectedDistrict === 'Coastal Karnataka') {
      return KARNATAKA_DISTRICTS.find((d) => d.name === 'Dakshina Kannada') || KARNATAKA_DISTRICTS[0];
    }
    return (
      KARNATAKA_DISTRICTS.find((d) => d.name.toLowerCase() === selectedDistrict.toLowerCase()) ||
      KARNATAKA_DISTRICTS[0]
    );
  }, [selectedDistrict]);

  const coastalDistrictObjects = useMemo(
    () =>
      COASTAL_DISTRICTS.map((name) =>
        KARNATAKA_DISTRICTS.find((d) => d.name === name)
      ).filter((d): d is NonNullable<typeof d> => Boolean(d)),
    []
  );

  const interiorDistrictObjects = useMemo(
    () =>
      KARNATAKA_DISTRICTS.filter((d) => !COASTAL_DISTRICTS.includes(d.name)).sort((a, b) =>
        a.name.localeCompare(b.name)
      ),
    []
  );

  const matchingRainStation = useMemo(() => {
    const matches = rainfallStations.filter(
      (s) => s.district.toLowerCase() === activeDistrict.name.toLowerCase() && s.rainfall_24h_mm !== null
    );
    if (matches.length === 0) return null;
    return [...matches].sort((a, b) => (b.rainfall_24h_mm ?? 0) - (a.rainfall_24h_mm ?? 0))[0];
  }, [rainfallStations, activeDistrict]);

  const matchingRiverStation = useMemo(() => {
    const matches = riverStations.filter(
      (r) =>
        r.district.toLowerCase() === activeDistrict.name.toLowerCase() &&
        (r.discharge_m3s !== null || r.water_level_m !== undefined)
    );
    if (matches.length === 0) return null;
    return [...matches].sort((a, b) => (b.discharge_m3s ?? 0) - (a.discharge_m3s ?? 0))[0];
  }, [riverStations, activeDistrict]);

  const refreshObservations = useCallback(
    async (triggerBackendSync: boolean = false) => {
      setLoadingWeather(true);
      setSyncError(false);
      try {
        const coastalPromises = coastalDistrictObjects.map(async (cd) => {
          const obs = await fetchLiveDistrictWeather(cd.name, cd.lat, cd.lng);
          return [cd.name, obs] as const;
        });

        const [liveSingle, backendHubs, ...coastalResults] = await Promise.all([
          fetchLiveDistrictWeather(activeDistrict.name, activeDistrict.lat, activeDistrict.lng),
          triggerBackendSync
            ? backendApi
                .syncWeather()
                .then((res) => ({ observations: res.records || [] }))
                .catch(() => ({ observations: [] as BackendWeatherObs[] }))
            : backendApi.getLiveWeather().catch(() => ({ observations: [] as BackendWeatherObs[] })),
          ...coastalPromises,
        ]);

        setDistrictWeather(liveSingle);
        setHubWeatherList(backendHubs.observations || []);

        const cMap: Record<string, BackendWeatherObs | null> = {};
        coastalResults.forEach(([name, obs]) => {
          cMap[name] = obs;
        });
        setCoastalWeatherMap(cMap);

        if (liveSingle || coastalResults.some(([, o]) => o !== null)) {
          setLastSuccessfulUpdate(
            new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST'
          );
        } else {
          setSyncError(true);
        }
      } catch {
        setSyncError(true);
      } finally {
        setLoadingWeather(false);
      }
    },
    [activeDistrict.name, activeDistrict.lat, activeDistrict.lng, coastalDistrictObjects]
  );

  useEffect(() => {
    refreshObservations(false);
  }, [refreshObservations]);

  const liveWeatherStatus = computeWeatherFeedStatus(districtWeather, syncError);
  const obsTime = districtWeather?.observed_at || 'Unavailable';
  const weatherSource = districtWeather?.provider || 'Open-Meteo Atmospheric Model';
  const locationLabel = `${activeDistrict.headquarters}, ${activeDistrict.name} (${activeDistrict.lat.toFixed(2)}°N, ${activeDistrict.lng.toFixed(2)}°E)`;

  const atmosphericCards = [
    {
      label: 'Air Temperature',
      value:
        districtWeather?.temperature_c !== null && districtWeather?.temperature_c !== undefined
          ? `${districtWeather.temperature_c.toFixed(1)} °C`
          : 'Unavailable',
      detail: '2 m surface dry-bulb air temperature',
      source: weatherSource,
      location: locationLabel,
      observedAt: obsTime,
      lastUpdated: lastSuccessfulUpdate,
      status:
        districtWeather?.temperature_c !== null && districtWeather?.temperature_c !== undefined
          ? liveWeatherStatus
          : ('UNAVAILABLE' as DataSourceStatusType),
      icon: Thermometer,
      accent: 'text-amber-300',
    },
    {
      label: 'Relative Humidity',
      value:
        districtWeather?.humidity_pct !== null && districtWeather?.humidity_pct !== undefined
          ? `${districtWeather.humidity_pct}%`
          : 'Unavailable',
      detail: 'Surface water vapour saturation',
      source: weatherSource,
      location: locationLabel,
      observedAt: obsTime,
      lastUpdated: lastSuccessfulUpdate,
      status:
        districtWeather?.humidity_pct !== null && districtWeather?.humidity_pct !== undefined
          ? liveWeatherStatus
          : ('UNAVAILABLE' as DataSourceStatusType),
      icon: Droplets,
      accent: 'text-sky-300',
    },
    {
      label: 'Rainfall',
      value:
        districtWeather?.precipitation_mm !== null && districtWeather?.precipitation_mm !== undefined
          ? `${districtWeather.precipitation_mm.toFixed(1)} mm`
          : 'Unavailable',
      detail: matchingRainStation
        ? `Station CSV (${matchingRainStation.station}): ${matchingRainStation.rainfall_24h_mm} mm / 24h (HISTORICAL)`
        : `24h Forecast Total: ${districtWeather?.rain_24h_forecast_mm ?? 'Unavailable'} mm`,
      source: districtWeather ? weatherSource : 'KSNDMC Baseline CSV',
      location: matchingRainStation ? `${matchingRainStation.station}, ${activeDistrict.name}` : locationLabel,
      observedAt: obsTime,
      lastUpdated: lastSuccessfulUpdate,
      status:
        districtWeather?.precipitation_mm !== null && districtWeather?.precipitation_mm !== undefined
          ? liveWeatherStatus
          : matchingRainStation
          ? ('HISTORICAL' as DataSourceStatusType)
          : ('UNAVAILABLE' as DataSourceStatusType),
      icon: CloudRain,
      accent: 'text-[#5eead4]',
    },
    {
      label: 'Wind Speed',
      value:
        districtWeather?.wind_speed_kmh !== null && districtWeather?.wind_speed_kmh !== undefined
          ? `${districtWeather.wind_speed_kmh.toFixed(1)} km/h`
          : 'Unavailable',
      detail: '10 m sustained surface wind speed',
      source: weatherSource,
      location: locationLabel,
      observedAt: obsTime,
      lastUpdated: lastSuccessfulUpdate,
      status:
        districtWeather?.wind_speed_kmh !== null && districtWeather?.wind_speed_kmh !== undefined
          ? liveWeatherStatus
          : ('UNAVAILABLE' as DataSourceStatusType),
      icon: Wind,
      accent: 'text-cyan-300',
    },
    {
      label: 'Wind Direction',
      value: formatCompassDirection(districtWeather?.wind_direction_deg),
      detail: 'Azimuthal compass bearing (degrees)',
      source: weatherSource,
      location: locationLabel,
      observedAt: obsTime,
      lastUpdated: lastSuccessfulUpdate,
      status:
        districtWeather?.wind_direction_deg !== null && districtWeather?.wind_direction_deg !== undefined
          ? liveWeatherStatus
          : ('UNAVAILABLE' as DataSourceStatusType),
      icon: Compass,
      accent: 'text-indigo-300',
    },
    {
      label: 'Atmospheric Pressure',
      value:
        districtWeather?.pressure_hpa !== null && districtWeather?.pressure_hpa !== undefined
          ? `${districtWeather.pressure_hpa.toFixed(1)} hPa`
          : 'Unavailable',
      detail: 'Surface barometric pressure (monsoon trough watch)',
      source: weatherSource,
      location: locationLabel,
      observedAt: obsTime,
      lastUpdated: lastSuccessfulUpdate,
      status:
        districtWeather?.pressure_hpa !== null && districtWeather?.pressure_hpa !== undefined
          ? liveWeatherStatus
          : ('UNAVAILABLE' as DataSourceStatusType),
      icon: Gauge,
      accent: 'text-[#2dd4bf]',
    },
  ];

  const hydroAndIoTCards = [
    {
      label: 'River Water Level (Stage)',
      value:
        matchingRiverStation?.water_level_m !== undefined &&
        matchingRiverStation?.water_level_m !== null
          ? `${matchingRiverStation.water_level_m.toFixed(2)} m`
          : 'Unavailable',
      detail: matchingRiverStation
        ? `${matchingRiverStation.river} River · Gauge: ${matchingRiverStation.station}`
        : `No verified CWC/KSNDMC river gauge mapped inside ${activeDistrict.name}`,
      source: matchingRiverStation ? 'CWC / KSNDMC CSV Baseline (data/rivers.csv)' : 'Pending CWC API Access',
      location: matchingRiverStation
        ? `${matchingRiverStation.station}, ${matchingRiverStation.district}`
        : activeDistrict.name,
      observedAt: matchingRiverStation ? matchingRiverStation.datetime : 'Unavailable',
      lastUpdated: matchingRiverStation ? dataFreshnessTimestamp : 'Not connected',
      status: (matchingRiverStation?.water_level_m !== undefined &&
      matchingRiverStation?.water_level_m !== null
        ? 'HISTORICAL'
        : 'UNAVAILABLE') as DataSourceStatusType,
      icon: Waves,
      accent: 'text-sky-300',
    },
    {
      label: 'River Discharge Flow',
      value:
        matchingRiverStation?.discharge_m3s !== null &&
        matchingRiverStation?.discharge_m3s !== undefined
          ? `${matchingRiverStation.discharge_m3s.toLocaleString()} m³/s`
          : 'Unavailable',
      detail: matchingRiverStation
        ? `Trend: ${matchingRiverStation.trend} · Warning: ${matchingRiverStation.warning_level_m3s.toLocaleString()} m³/s`
        : `No river discharge stream connected for ${activeDistrict.name}`,
      source: matchingRiverStation ? 'CWC / KSNDMC CSV Baseline (data/rivers.csv)' : 'Pending CWC / India-WRIS API',
      location: matchingRiverStation
        ? `${matchingRiverStation.station}, ${matchingRiverStation.district}`
        : activeDistrict.name,
      observedAt: matchingRiverStation ? matchingRiverStation.datetime : 'Unavailable',
      lastUpdated: matchingRiverStation ? dataFreshnessTimestamp : 'Not connected',
      status: (matchingRiverStation?.discharge_m3s !== null &&
      matchingRiverStation?.discharge_m3s !== undefined
        ? 'HISTORICAL'
        : 'UNAVAILABLE') as DataSourceStatusType,
      icon: Waves,
      accent: 'text-cyan-300',
    },
    {
      label: 'Water Temperature',
      value: 'Unavailable',
      detail: 'Requires submerged in-situ thermistor / RTD sensor on river gauge pier',
      source: 'Physical IoT Water Probe Required (Not Connected)',
      location: matchingRiverStation ? `${matchingRiverStation.station} Slot` : `${activeDistrict.name} Basin Slot`,
      observedAt: 'No live sensor stream',
      lastUpdated: 'Unavailable',
      status: 'UNAVAILABLE' as DataSourceStatusType,
      icon: Thermometer,
      accent: 'text-slate-400',
    },
    {
      label: 'Soil Moisture',
      value: 'Unavailable',
      detail: 'Requires physical volumetric TDR/dielectric soil probe or KSNDMC agro-met feed',
      source: 'Physical IoT Soil Sensor / KSNDMC Feed Required',
      location: `${activeDistrict.name} Catchment Zone`,
      observedAt: 'No live sensor stream',
      lastUpdated: 'Unavailable',
      status: 'UNAVAILABLE' as DataSourceStatusType,
      icon: Sprout,
      accent: 'text-slate-400',
    },
    {
      label: 'Water Quality (pH · DO · Turbidity)',
      value: 'Unavailable',
      detail: 'Displayed strictly when calibrated KSPCB / CPCB sonde or IoT sensor data is connected',
      source: 'Physical IoT Sonde / KSPCB API Required',
      location: `${activeDistrict.name} Water Quality Slot`,
      observedAt: 'No live sensor stream',
      lastUpdated: 'Unavailable',
      status: 'UNAVAILABLE' as DataSourceStatusType,
      icon: FlaskConical,
      accent: 'text-slate-400',
    },
  ];

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Header, District Selector & Refresh Control */}
      <section className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-[11px] font-mono font-semibold tracking-[0.18em] text-[#5eead4]">
              ENVIRONMENTAL MONITORING &amp; DATA INTEGRATION
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight">
              Karnataka Environmental Observations — {activeDistrict.name}
            </h1>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              Live atmospheric telemetry, verified hydrological baselines, and transparent source status across Karnataka. Prioritizes Coastal Karnataka (Uttara Kannada, Udupi, Dakshina Kannada) without fabricating offline sensor feeds.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#07131e] border border-cyan-500/25">
              <MapPin className="w-4 h-4 text-[#5eead4]" />
              <select
                value={activeDistrict.name}
                onChange={(e) => onSelectDistrict(e.target.value)}
                aria-label="Select Karnataka District"
                className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer"
              >
                <optgroup label="Coastal Priority Districts" className="bg-[#07131e]">
                  {coastalDistrictObjects.map((d) => (
                    <option key={d.id} value={d.name} className="bg-[#07131e]">
                      {d.name} (Coastal Priority)
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Interior & Malnad Districts" className="bg-[#07131e]">
                  {interiorDistrictObjects.map((d) => (
                    <option key={d.id} value={d.name} className="bg-[#07131e]">
                      {d.name} ({d.division})
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <button
              onClick={() => refreshObservations(true)}
              disabled={loadingWeather}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2dd4bf]/15 hover:bg-[#2dd4bf]/25 border border-[#2dd4bf]/45 text-xs font-semibold text-[#5eead4] cursor-pointer disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingWeather ? 'animate-spin' : ''}`} />
              <span>{loadingWeather ? 'Refreshing...' : 'Refresh Observation'}</span>
            </button>
          </div>
        </div>

        {/* Sub-view Switcher & Freshness Summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.08]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setActiveSubView('parameters')}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                activeSubView === 'parameters'
                  ? 'bg-gradient-to-r from-[#2dd4bf] to-[#38bdf8] text-[#031017] font-bold'
                  : 'bg-[#07131e] text-slate-300 hover:text-white border border-cyan-500/15'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Environmental Parameters &amp; Sensors</span>
            </button>
            <button
              onClick={() => setActiveSubView('rainfall')}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                activeSubView === 'rainfall'
                  ? 'bg-gradient-to-r from-[#2dd4bf] to-[#38bdf8] text-[#031017] font-bold'
                  : 'bg-[#07131e] text-slate-300 hover:text-white border border-cyan-500/15'
              }`}
            >
              <CloudRain className="w-3.5 h-3.5" />
              <span>Station Rainfall Table ({rainfallStations.length} CSV)</span>
            </button>
          </div>

          <div className="text-[11px] font-mono text-slate-400">
            Last Successful Update: <span className="text-[#5eead4]">{lastSuccessfulUpdate}</span>
          </div>
        </div>
      </section>

      {activeSubView === 'rainfall' ? (
        <RainfallMonitoring
          stations={rainfallStations}
          selectedDistrict={selectedDistrict}
          onSelectDistrict={onSelectDistrict}
        />
      ) : (
        <>
          {/* Coastal Karnataka Priority Strip (Uttara Kannada, Udupi, Dakshina Kannada) */}
          <section className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-white">
                  Coastal Karnataka Priority Watch (Uttara Kannada · Udupi · Dakshina Kannada)
                </h2>
                <p className="text-xs text-slate-400">
                  Click any coastal district below to inspect full meteorological and river station parameters.
                </p>
              </div>
              <StatusBadge status={liveWeatherStatus} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {coastalDistrictObjects.map((cd) => {
                const cWeather = coastalWeatherMap[cd.name];
                const cRain = rainfallStations
                  .filter((s) => s.district.toLowerCase() === cd.name.toLowerCase() && s.rainfall_24h_mm !== null)
                  .sort((a, b) => (b.rainfall_24h_mm ?? 0) - (a.rainfall_24h_mm ?? 0))[0];
                const cRiver = riverStations
                  .filter((r) => r.district.toLowerCase() === cd.name.toLowerCase() && r.discharge_m3s !== null)
                  .sort((a, b) => (b.discharge_m3s ?? 0) - (a.discharge_m3s ?? 0))[0];
                const isSelected = activeDistrict.name === cd.name;

                return (
                  <button
                    key={cd.id}
                    onClick={() => onSelectDistrict(cd.name)}
                    className={`text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                      isSelected
                        ? 'bg-[#2dd4bf]/12 border-[#2dd4bf]/60'
                        : 'bg-[#06101e] border-white/[0.08] hover:border-[#2dd4bf]/35'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">{cd.name}</span>
                      <span className="text-[10px] font-mono text-[#5eead4]">{cd.headquarters}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                      <div>
                        <div className="text-[10px] text-slate-500">Temp (LIVE)</div>
                        <div className="text-white font-semibold">
                          {cWeather?.temperature_c !== null && cWeather?.temperature_c !== undefined
                            ? `${cWeather.temperature_c.toFixed(1)}°C`
                            : 'Unavailable'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">24h Rain (HIST)</div>
                        <div className="text-[#5eead4] font-semibold">
                          {cRain?.rainfall_24h_mm !== null && cRain?.rainfall_24h_mm !== undefined
                            ? `${cRain.rainfall_24h_mm} mm`
                            : 'Unavailable'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">River (HIST)</div>
                        <div className="text-sky-300 font-semibold">
                          {cRiver?.water_level_m !== undefined
                            ? `${cRiver.water_level_m.toFixed(1)}m`
                            : cRiver?.discharge_m3s
                            ? `${cRiver.discharge_m3s}`
                            : 'Unavailable'}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Group 1: Atmospheric & Meteorological Parameters (6 Core Metrics) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">
                Atmospheric &amp; Meteorological Telemetry — {activeDistrict.name}
              </h2>
              <span className="text-[11px] font-mono text-slate-400">
                Source: Open-Meteo Live Model
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {atmosphericCards.map((param) => {
                const Icon = param.icon;
                const isUnavailable = param.status === 'UNAVAILABLE';
                return (
                  <div
                    key={param.label}
                    className={`glass-panel rounded-2xl p-5 flex flex-col justify-between gap-3 ${
                      isUnavailable ? 'opacity-80' : ''
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                          <Icon className={`w-4 h-4 ${param.accent}`} />
                          <span>{param.label}</span>
                        </div>
                        <StatusBadge status={param.status} />
                      </div>

                      <div
                        className={`text-2xl font-mono font-bold tabular-nums ${
                          isUnavailable ? 'text-slate-400' : 'text-white'
                        }`}
                      >
                        {param.value}
                      </div>

                      <p className="text-[11px] text-slate-400 leading-relaxed">{param.detail}</p>
                    </div>

                    <div className="pt-3 border-t border-white/[0.08] space-y-1 text-[11px] text-slate-400 font-mono">
                      <div className="truncate">
                        <span className="text-slate-500">Location:</span> {param.location}
                      </div>
                      <div className="truncate">
                        <span className="text-slate-500">Source:</span> {param.source}
                      </div>
                      <div className="flex items-center justify-between gap-2 truncate">
                        <span className="flex items-center gap-1 truncate">
                          <Clock className="w-3 h-3 text-slate-500 shrink-0" />
                          <span className="truncate">Obs: {param.observedAt}</span>
                        </span>
                      </div>
                      <div className="truncate text-slate-500">
                        Last Update: {param.lastUpdated}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Group 2: Hydrological & In-Situ IoT Environmental Parameters */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">
                Hydrological Gauges, Soil &amp; Water Quality Sensors — {activeDistrict.name}
              </h2>
              <span className="text-[11px] font-mono text-slate-400">
                Genuine Readings Only · Unconnected Probes Marked UNAVAILABLE
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {hydroAndIoTCards.map((param) => {
                const Icon = param.icon;
                const isUnavailable = param.status === 'UNAVAILABLE';
                return (
                  <div
                    key={param.label}
                    className={`glass-panel rounded-2xl p-5 flex flex-col justify-between gap-3 ${
                      isUnavailable ? 'border-slate-800/80 bg-[#060d18]/75' : ''
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                          <Icon className={`w-4 h-4 ${param.accent}`} />
                          <span>{param.label}</span>
                        </div>
                        <StatusBadge status={param.status} />
                      </div>

                      <div
                        className={`text-2xl font-mono font-bold tabular-nums ${
                          isUnavailable ? 'text-slate-500' : 'text-white'
                        }`}
                      >
                        {param.value}
                      </div>

                      <p className="text-[11px] text-slate-400 leading-relaxed">{param.detail}</p>
                    </div>

                    <div className="pt-3 border-t border-white/[0.08] space-y-1 text-[11px] text-slate-400 font-mono">
                      <div className="truncate">
                        <span className="text-slate-500">Location:</span> {param.location}
                      </div>
                      <div className="truncate">
                        <span className="text-slate-500">Source:</span> {param.source}
                      </div>
                      <div className="truncate">
                        <span className="text-slate-500">Obs Time:</span> {param.observedAt}
                      </div>
                      <div className="truncate text-slate-500">
                        Last Update: {param.lastUpdated}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Compact Provenance Link Strip */}
          {onNavigateTab && (
            <div className="glass-panel rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-slate-300">
                Sources shown strictly reflect verified Open-Meteo telemetry, historical CSV baselines, and physically unconnected sensor slots.
              </span>
              <button
                onClick={() => onNavigateTab('datasources')}
                className="inline-flex items-center gap-1 font-semibold text-[#5eead4] hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <span>Inspect Full Data Sources Audit</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Backend SQLite Cached Weather Hubs Table */}
          {hubWeatherList.length > 0 && (
            <section className="glass-panel rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-white">SQLite Cached Monitoring Hubs</h2>
                  <StatusBadge status="LIVE" />
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  Source: `/api/weather/live` (Open-Meteo + Python Processor)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="py-2 pr-4 font-medium">Hub</th>
                      <th className="py-2 pr-4 font-medium">Temp</th>
                      <th className="py-2 pr-4 font-medium">Humidity</th>
                      <th className="py-2 pr-4 font-medium">Wind</th>
                      <th className="py-2 pr-4 font-medium">24h Rain Forecast</th>
                      <th className="py-2 font-medium">Observed Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] font-mono tabular-nums">
                    {hubWeatherList.map((row) => (
                      <tr key={row.district} className="text-slate-200">
                        <td className="py-2.5 pr-4 font-sans font-medium text-white">{row.district}</td>
                        <td className="py-2.5 pr-4">{row.temperature_c ?? 'Unavailable'} °C</td>
                        <td className="py-2.5 pr-4">{row.humidity_pct ?? 'Unavailable'}%</td>
                        <td className="py-2.5 pr-4">{row.wind_speed_kmh ?? 'Unavailable'} km/h</td>
                        <td className="py-2.5 pr-4">{row.rain_24h_forecast_mm ?? 'Unavailable'} mm</td>
                        <td className="py-2.5 text-slate-400 text-[11px]">{row.observed_at}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
