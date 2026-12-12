import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudRain,
  Database,
  FileSpreadsheet,
  Radio,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Thermometer,
  Waves,
  Wind,
} from 'lucide-react';
import weatherGhatsPhoto from '../assets/images/dashboard_weather_ghats_1796923331777.jpg';
import rainfallKarnatakaPhoto from '../assets/images/dashboard_rainfall_karnataka_1796923331593.jpg';
import riverReservoirPhoto from '../assets/images/dashboard_river_reservoir_1796923331621.jpg';
import earthquakeSatellitePhoto from '../assets/images/dashboard_earthquake_satellite_1796923331884.jpg';
import {
  DataSourceStatusType,
  DemoSimulationState,
  EarthquakeEvent,
  RainfallStation,
  RiskAssessmentResult,
  RiverStation,
} from '../types';
import {
  KARNATAKA_DISTRICTS,
  matchesDistrictFilter,
} from '../data/karnatakaDistricts';
import {
  backendApi,
  BackendHealth,
  BackendWeatherObs,
  fetchLiveDistrictWeather,
  formatCompassDirection,
  ReservoirSummary,
} from '../services/backendApi';
import { fetchEarthquakeData } from '../services/earthquakeService';

interface LiveOverviewProps {
  selectedDistrict: string;
  latestRainfallStation?: RainfallStation;
  latestRiverStation?: RiverStation;
  activeRisk: RiskAssessmentResult;
  rainfallStations: RainfallStation[];
  riverStations: RiverStation[];
  totalRainStations: number;
  totalRiverStations: number;
  dataFreshnessTimestamp: string;
  onSelectDistrict?: (district: string) => void;
  onNavigateTab?: (tab: string) => void;
  earthquakes?: EarthquakeEvent[];
  earthquakeStatus?: 'LIVE' | 'FALLBACK_VERIFIED' | 'ERROR';
  earthquakeLastFetch?: string;
  demoSimulation?: DemoSimulationState | null;
  onResetDemo?: () => void;
  onSyncEarthquakes?: (
    events: EarthquakeEvent[],
    status: 'LIVE' | 'FALLBACK_VERIFIED' | 'ERROR',
    lastFetch: string
  ) => void;
}

type SlideId = 'weather' | 'rainfall' | 'river' | 'earthquake';

interface SlideMetric {
  label: string;
  value: string;
  detail: string;
}

interface MonitoringSlide {
  id: SlideId;
  indexLabel: string;
  category: string;
  title: string;
  subtitle: string;
  image: string;
  imageAlt: string;
  photoCreditContext: string;
  status: DataSourceStatusType;
  source: string;
  observedAt: string;
  targetTab: 'map' | 'flood' | 'earthquake';
  targetLabel: string;
  metrics: SlideMetric[];
  fallbackVisual: 'weather' | 'rainfall' | 'river' | 'earthquake';
}

interface ActivityRow {
  id: string;
  observationType: string;
  location: string;
  recordedValue: string;
  dataStatus: DataSourceStatusType;
  observationTime: string;
  source: string;
  sortEpochMs: number;
}

interface ConnectivityItem {
  id: string;
  name: string;
  role: string;
  statusLabel: 'CONNECTED' | 'LIVE' | 'HISTORICAL' | 'DELAYED' | 'UNAVAILABLE';
  statusType: DataSourceStatusType;
  freshness: string;
  detail: string;
  icon: React.ComponentType<{ className?: string }>;
}

function parseTimestampEpoch(raw?: string | null): number {
  if (!raw) return 0;
  const trimmed = raw.trim();
  // Match YYYY-MM-DD HH:MM(:SS)? with optional IST
  const isoLike = trimmed
    .replace(/\s+IST$/i, '')
    .replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}(?::\d{2})?)$/, '$1T$2+05:30');
  const parsed = Date.parse(isoLike);
  if (!Number.isNaN(parsed)) return parsed;
  const fallback = Date.parse(trimmed.replace(/\s+IST$/i, ' GMT+0530'));
  return Number.isNaN(fallback) ? 0 : fallback;
}

function formatNowIst(): string {
  return (
    new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }) + ' IST'
  );
}

const InstitutionalStatusBadge: React.FC<{
  status: DataSourceStatusType;
  labelOverride?: string;
}> = ({ status, labelOverride }) => {
  const styles: Record<DataSourceStatusType, string> = {
    LIVE: 'bg-[#0d3326] text-[#5eead4] border-[#2dd4bf]/40',
    HISTORICAL: 'bg-[#2a220b] text-[#e5c468] border-[#c9a64b]/45',
    DELAYED: 'bg-[#2d1e09] text-amber-300 border-amber-500/45',
    UNAVAILABLE: 'bg-[#111c17] text-[#94a39e] border-[#263c32]',
    DEMO: 'bg-[#332208] text-amber-200 border-amber-400/60',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-mono font-semibold tracking-wider uppercase whitespace-nowrap ${styles[status]}`}
    >
      {labelOverride || status}
    </span>
  );
};

export const LiveOverview: React.FC<LiveOverviewProps> = ({
  selectedDistrict,
  latestRainfallStation,
  latestRiverStation,
  activeRisk,
  rainfallStations,
  riverStations,
  totalRainStations,
  totalRiverStations,
  dataFreshnessTimestamp,
  onSelectDistrict,
  onNavigateTab,
  earthquakes = [],
  earthquakeStatus = 'LIVE',
  earthquakeLastFetch,
  demoSimulation,
  onResetDemo,
  onSyncEarthquakes,
}) => {
  const [activeSlide, setActiveSlide] = useState<number>(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Live API & backend SQLite states
  const [backendHealth, setBackendHealth] = useState<BackendHealth | null>(null);
  const [healthStatus, setHealthStatus] = useState<'CONNECTED' | 'UNAVAILABLE' | 'CHECKING'>('CHECKING');

  const [liveWeather, setLiveWeather] = useState<BackendWeatherObs | null>(null);
  const [cachedWeatherRows, setCachedWeatherRows] = useState<BackendWeatherObs[]>([]);
  const [weatherLoading, setWeatherLoading] = useState<boolean>(true);

  const [reservoirs, setReservoirs] = useState<ReservoirSummary[]>([]);
  const [backendEarthquakes, setBackendEarthquakes] = useState<any[]>([]);
  const [backendRainRows, setBackendRainRows] = useState<any[]>([]);
  const [backendRiverRows, setBackendRiverRows] = useState<any[]>([]);

  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lastSyncIst, setLastSyncIst] = useState<string>(() => formatNowIst());
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const weatherDistrict = useMemo(() => {
    if (selectedDistrict === 'Coastal Karnataka' || selectedDistrict === 'All districts') {
      return KARNATAKA_DISTRICTS.find((d) => d.name === 'Dakshina Kannada') || KARNATAKA_DISTRICTS[0];
    }
    return (
      KARNATAKA_DISTRICTS.find((d) => d.name.toLowerCase() === selectedDistrict.toLowerCase()) ||
      KARNATAKA_DISTRICTS[0]
    );
  }, [selectedDistrict]);

  const loadDashboardChannels = useCallback(
    async (explicitSync: boolean) => {
      if (explicitSync) {
        setIsRefreshing(true);
        setRefreshError(null);
      } else {
        setWeatherLoading(true);
      }

      const [
        healthRes,
        districtWeatherRes,
        backendWeatherRes,
        reservoirRes,
        rainRes,
        riverRes,
        eqDbRes,
        eqLiveRes,
      ] = await Promise.allSettled([
        backendApi.getHealth(),
        fetchLiveDistrictWeather(weatherDistrict.name, weatherDistrict.lat, weatherDistrict.lng),
        explicitSync ? backendApi.syncWeather() : backendApi.getLiveWeather(),
        backendApi.getReservoirsSummary(),
        backendApi.getRainfallTelemetry(),
        backendApi.getRiverTelemetry(),
        explicitSync ? backendApi.syncEarthquakes(750, 1.5) : backendApi.getRecentEarthquakes(),
        explicitSync ? fetchEarthquakeData() : Promise.resolve(null),
      ]);

      let anyChannelSuccess = false;

      if (healthRes.status === 'fulfilled') {
        setBackendHealth(healthRes.value);
        setHealthStatus('CONNECTED');
        anyChannelSuccess = true;
      } else {
        setHealthStatus('UNAVAILABLE');
      }

      if (districtWeatherRes.status === 'fulfilled' && districtWeatherRes.value) {
        setLiveWeather(districtWeatherRes.value);
        anyChannelSuccess = true;
      } else if (explicitSync) {
        setLiveWeather(null);
      }
      setWeatherLoading(false);

      if (backendWeatherRes.status === 'fulfilled') {
        const obs =
          'observations' in backendWeatherRes.value
            ? backendWeatherRes.value.observations
            : backendWeatherRes.value.records;
        if (Array.isArray(obs)) {
          setCachedWeatherRows(obs);
          anyChannelSuccess = true;
        }
      }

      if (reservoirRes.status === 'fulfilled') {
        setReservoirs(reservoirRes.value.reservoirs || []);
        anyChannelSuccess = true;
      }

      if (rainRes.status === 'fulfilled') {
        setBackendRainRows(rainRes.value.records || []);
        anyChannelSuccess = true;
      }

      if (riverRes.status === 'fulfilled') {
        setBackendRiverRows(riverRes.value.records || []);
        anyChannelSuccess = true;
      }

      if (eqDbRes.status === 'fulfilled') {
        setBackendEarthquakes(eqDbRes.value.records || []);
        anyChannelSuccess = true;
      }

      if (eqLiveRes.status === 'fulfilled' && eqLiveRes.value && onSyncEarthquakes) {
        onSyncEarthquakes(
          eqLiveRes.value.events,
          eqLiveRes.value.connectionStatus,
          eqLiveRes.value.lastSuccessfulFetch
        );
        anyChannelSuccess = true;
      }

      if (anyChannelSuccess) {
        setLastSyncIst(formatNowIst());
      } else if (explicitSync) {
        setRefreshError('Unable to reach telemetry endpoints during synchronization.');
      }

      if (explicitSync) {
        setIsRefreshing(false);
      }
    },
    [weatherDistrict.name, weatherDistrict.lat, weatherDistrict.lng, onSyncEarthquakes]
  );

  useEffect(() => {
    let mounted = true;
    if (mounted) {
      loadDashboardChannels(false);
    }
    return () => {
      mounted = false;
    };
  }, [loadDashboardChannels]);

  // Scoped stations
  const scopedRainStations = useMemo(
    () => rainfallStations.filter((s) => matchesDistrictFilter(s.district, selectedDistrict)),
    [rainfallStations, selectedDistrict]
  );

  const scopedRiverStations = useMemo(
    () => riverStations.filter((r) => matchesDistrictFilter(r.district, selectedDistrict)),
    [riverStations, selectedDistrict]
  );

  const peakRainStation = useMemo(() => {
    const active = scopedRainStations.filter((s) => s.rainfall_24h_mm !== null);
    if (active.length === 0) return latestRainfallStation || null;
    return [...active].sort((a, b) => (b.rainfall_24h_mm ?? 0) - (a.rainfall_24h_mm ?? 0))[0];
  }, [scopedRainStations, latestRainfallStation]);

  const offlineRainCount = useMemo(
    () => scopedRainStations.filter((s) => s.status !== 'ACTIVE' || s.rainfall_24h_mm === null).length,
    [scopedRainStations]
  );

  const peakRiverStation = useMemo(() => {
    const active = scopedRiverStations.filter((r) => r.discharge_m3s !== null);
    if (active.length === 0) return latestRiverStation || null;
    return [...active].sort((a, b) => (b.discharge_m3s ?? 0) - (a.discharge_m3s ?? 0))[0];
  }, [scopedRiverStations, latestRiverStation]);

  const avgReservoirStoragePct = useMemo(() => {
    if (reservoirs.length === 0) return null;
    const sum = reservoirs.reduce((acc, r) => acc + (Number(r.storage_pct) || 0), 0);
    return Number((sum / reservoirs.length).toFixed(1));
  }, [reservoirs]);

  const nearbyEarthquakes = useMemo(
    () => earthquakes.filter((e) => e.distanceKm <= 300),
    [earthquakes]
  );

  const latestEq = useMemo(() => {
    const pool = nearbyEarthquakes.length > 0 ? nearbyEarthquakes : earthquakes;
    if (pool.length === 0) return null;
    return [...pool].sort((a, b) => b.epochMs - a.epochMs)[0];
  }, [nearbyEarthquakes, earthquakes]);

  const weatherStatus: DataSourceStatusType = useMemo(() => {
    if (weatherLoading && !liveWeather && cachedWeatherRows.length === 0) return 'DELAYED';
    if (liveWeather) return 'LIVE';
    if (cachedWeatherRows.length > 0) return 'DELAYED';
    return 'UNAVAILABLE';
  }, [weatherLoading, liveWeather, cachedWeatherRows.length]);

  const activeWeatherObs = useMemo(() => {
    if (liveWeather) return liveWeather;
    const matched = cachedWeatherRows.find(
      (r) => r.district.toLowerCase() === weatherDistrict.name.toLowerCase()
    );
    return matched || cachedWeatherRows[0] || null;
  }, [liveWeather, cachedWeatherRows, weatherDistrict.name]);

  const rainCsvStatus: DataSourceStatusType = useMemo(() => {
    if (peakRainStation && peakRainStation.rainfall_24h_mm !== null) return 'HISTORICAL';
    return 'UNAVAILABLE';
  }, [peakRainStation]);

  const riverCsvStatus: DataSourceStatusType = useMemo(() => {
    if (peakRiverStation && peakRiverStation.discharge_m3s !== null) return 'HISTORICAL';
    return 'UNAVAILABLE';
  }, [peakRiverStation]);

  const eqFeedStatus: DataSourceStatusType = useMemo(() => {
    if (!latestEq && backendEarthquakes.length === 0) {
      return earthquakeStatus === 'ERROR' ? 'UNAVAILABLE' : 'DELAYED';
    }
    return earthquakeStatus === 'LIVE' ? 'LIVE' : 'HISTORICAL';
  }, [latestEq, backendEarthquakes.length, earthquakeStatus]);

  // Data Connectivity Panel Items (All 5 required sources)
  const connectivityItems: ConnectivityItem[] = useMemo(() => {
    const apiConnected = healthStatus === 'CONNECTED' && backendHealth?.status === 'ok';
    const openMeteoLive = Boolean(liveWeather);
    const openMeteoCached = cachedWeatherRows.length > 0;
    const rainRecordCount = backendRainRows.length > 0 ? backendRainRows.length : totalRainStations;
    const riverRecordCount = backendRiverRows.length > 0 ? backendRiverRows.length : totalRiverStations;
    const totalOfflineRain = rainfallStations.filter((s) => s.status !== 'ACTIVE').length;

    return [
      {
        id: 'app-api',
        name: 'Application API',
        role: 'SQLite Persistence & Python Engine (/api/health)',
        statusLabel: apiConnected ? 'CONNECTED' : healthStatus === 'CHECKING' ? 'DELAYED' : 'UNAVAILABLE',
        statusType: apiConnected ? 'LIVE' : healthStatus === 'CHECKING' ? 'DELAYED' : 'UNAVAILABLE',
        freshness: backendHealth?.timestamp_ist || 'On request',
        detail: apiConnected
          ? `${backendHealth?.database} · ${backendHealth?.counts.telemetry_records ?? 0} telemetry · ${backendHealth?.counts.risk_logs ?? 0} risk logs`
          : 'Backend health endpoint unreachable',
        icon: Server,
      },
      {
        id: 'open-meteo',
        name: 'Open-Meteo weather',
        role: 'Atmospheric Forecast & Surface Conditions API',
        statusLabel: openMeteoLive ? 'LIVE' : openMeteoCached ? 'DELAYED' : 'UNAVAILABLE',
        statusType: openMeteoLive ? 'LIVE' : openMeteoCached ? 'DELAYED' : 'UNAVAILABLE',
        freshness: activeWeatherObs?.observed_at || 'Unavailable',
        detail: openMeteoLive
          ? `Live query for ${weatherDistrict.name} (${cachedWeatherRows.length} hubs in SQLite)`
          : openMeteoCached
          ? `Serving cached SQLite snapshot (${cachedWeatherRows.length} districts)`
          : 'External Open-Meteo endpoint unreachable',
        icon: Wind,
      },
      {
        id: 'usgs-eq',
        name: 'USGS earthquake feed',
        role: 'USGS FDSNWS GeoJSON + NCS/KSNDMC Catalog',
        statusLabel:
          earthquakeStatus === 'LIVE'
            ? 'LIVE'
            : earthquakes.length > 0
            ? 'HISTORICAL'
            : 'UNAVAILABLE',
        statusType: eqFeedStatus,
        freshness: earthquakeLastFetch || 'On initialization',
        detail:
          earthquakeStatus === 'LIVE'
            ? `${earthquakes.length} regional events indexed (${nearbyEarthquakes.length} within 300 km)`
            : `${earthquakes.length} verified catalog records loaded (${backendEarthquakes.length} in SQLite)`,
        icon: Radio,
      },
      {
        id: 'ksndmc-rain',
        name: 'KSNDMC rainfall dataset',
        role: 'Station Rain Gauge Baseline (data/rainfall.csv)',
        statusLabel: rainRecordCount > 0 ? 'HISTORICAL' : 'UNAVAILABLE',
        statusType: rainRecordCount > 0 ? 'HISTORICAL' : 'UNAVAILABLE',
        freshness: `Baseline: ${dataFreshnessTimestamp}`,
        detail:
          rainRecordCount > 0
            ? `${rainRecordCount} gauges ingested (${totalOfflineRain} offline/insufficient data)`
            : 'Rainfall CSV dataset unavailable',
        icon: FileSpreadsheet,
      },
      {
        id: 'cwc-river',
        name: 'CWC river dataset',
        role: 'Central Water Commission Discharge & Reservoirs',
        statusLabel: riverRecordCount > 0 ? 'HISTORICAL' : 'UNAVAILABLE',
        statusType: riverRecordCount > 0 ? 'HISTORICAL' : 'UNAVAILABLE',
        freshness: `Baseline: ${dataFreshnessTimestamp}`,
        detail:
          riverRecordCount > 0
            ? `${riverRecordCount} river stations · ${reservoirs.length} state reservoirs tracked`
            : 'River CSV dataset unavailable',
        icon: Database,
      },
    ];
  }, [
    healthStatus,
    backendHealth,
    liveWeather,
    cachedWeatherRows.length,
    activeWeatherObs,
    weatherDistrict.name,
    earthquakeStatus,
    eqFeedStatus,
    earthquakeLastFetch,
    earthquakes.length,
    nearbyEarthquakes.length,
    backendEarthquakes.length,
    backendRainRows.length,
    backendRiverRows.length,
    totalRainStations,
    totalRiverStations,
    rainfallStations,
    dataFreshnessTimestamp,
    reservoirs.length,
  ]);

  const channelAvailabilitySummary = useMemo(() => {
    const responsive = connectivityItems.filter((c) => c.statusType !== 'UNAVAILABLE').length;
    const liveCount = connectivityItems.filter((c) => c.statusType === 'LIVE').length;
    const historicalCount = connectivityItems.filter((c) => c.statusType === 'HISTORICAL').length;
    return {
      responsive,
      total: connectivityItems.length,
      liveCount,
      historicalCount,
    };
  }, [connectivityItems]);

  // Overall Monitoring Status (strictly grounded in activeRisk + telemetry feeds)
  const overallMonitoringBanner = useMemo(() => {
    if (activeRisk.risk_level === 'HIGH') {
      return {
        label: 'ELEVATED WATCH (HIGH)',
        badgeClass: 'bg-[#361611] text-amber-300 border-amber-500/50',
        dotClass: 'bg-amber-400',
        summary: `Hydrological threshold exceeded in ${selectedDistrict}${
          activeRisk.risk_score !== null ? ` (Risk Index ${activeRisk.risk_score.toFixed(0)}/100)` : ''
        }`,
      };
    }
    if (activeRisk.risk_level === 'MODERATE') {
      return {
        label: 'ADVISORY WATCH (MODERATE)',
        badgeClass: 'bg-[#2a210a] text-[#e5c468] border-[#c9a64b]/50',
        dotClass: 'bg-[#d4af37]',
        summary: `Elevated catchment indicators in ${selectedDistrict}${
          activeRisk.risk_score !== null ? ` (Risk Index ${activeRisk.risk_score.toFixed(0)}/100)` : ''
        }`,
      };
    }
    if (activeRisk.risk_level === 'LOW') {
      return {
        label: 'NOMINAL MONITORING (LOW)',
        badgeClass: 'bg-[#0b2e21] text-[#5eead4] border-[#2dd4bf]/45',
        dotClass: 'bg-[#2dd4bf]',
        summary: `Within baseline operating thresholds across ${selectedDistrict}`,
      };
    }
    return {
      label: 'PARTIAL TELEMETRY',
      badgeClass: 'bg-[#12221b] text-[#cbd5d0] border-[#2c4a3c]',
      dotClass: 'bg-[#94a39e]',
      summary: `Insufficient sensor factors in ${selectedDistrict} for composite score`,
    };
  }, [activeRisk, selectedDistrict]);

  // Strictly 4 Slideshow Categories (60/40 Photographic Split, Manual Only)
  const slides: MonitoringSlide[] = useMemo(
    () => [
      {
        id: 'weather',
        indexLabel: '01',
        category: 'Weather',
        title: `Western Ghats & Surface Conditions — ${weatherDistrict.name}`,
        subtitle: `Real-time 2m surface meteorology from Open-Meteo for ${weatherDistrict.headquarters} headquarters.`,
        image: weatherGhatsPhoto,
        imageAlt: 'Western Ghats monsoon clouds drifting above emerald mountain ridges in Karnataka',
        photoCreditContext: 'Western Ghats Escarpment · Atmospheric Corridor',
        status: weatherStatus,
        source: activeWeatherObs?.provider || 'Open-Meteo Atmospheric API',
        observedAt: activeWeatherObs?.observed_at || 'Unavailable',
        targetTab: 'map',
        targetLabel: 'View Details',
        fallbackVisual: 'weather',
        metrics: [
          {
            label: 'Air Temperature',
            value:
              activeWeatherObs?.temperature_c !== null && activeWeatherObs?.temperature_c !== undefined
                ? `${activeWeatherObs.temperature_c.toFixed(1)} °C`
                : 'Unavailable',
            detail: '2m surface sensor model',
          },
          {
            label: 'Relative Humidity',
            value:
              activeWeatherObs?.humidity_pct !== null && activeWeatherObs?.humidity_pct !== undefined
                ? `${activeWeatherObs.humidity_pct}%`
                : 'Unavailable',
            detail: 'Boundary-layer moisture',
          },
          {
            label: 'Wind Speed & Dir',
            value:
              activeWeatherObs?.wind_speed_kmh !== null && activeWeatherObs?.wind_speed_kmh !== undefined
                ? `${activeWeatherObs.wind_speed_kmh.toFixed(1)} km/h`
                : 'Unavailable',
            detail:
              activeWeatherObs?.wind_direction_deg !== undefined
                ? formatCompassDirection(activeWeatherObs.wind_direction_deg)
                : '10m surface vector',
          },
          {
            label: 'Atmospheric Pressure',
            value:
              activeWeatherObs?.pressure_hpa !== null && activeWeatherObs?.pressure_hpa !== undefined
                ? `${activeWeatherObs.pressure_hpa.toFixed(0)} hPa`
                : activeWeatherObs?.rain_24h_forecast_mm !== null &&
                  activeWeatherObs?.rain_24h_forecast_mm !== undefined
                ? `${activeWeatherObs.rain_24h_forecast_mm.toFixed(1)} mm`
                : 'Unavailable',
            detail:
              activeWeatherObs?.pressure_hpa !== undefined && activeWeatherObs?.pressure_hpa !== null
                ? 'Surface barometric'
                : '24h forecast rain',
          },
        ],
      },
      {
        id: 'rainfall',
        indexLabel: '02',
        category: 'Rainfall',
        title: `Karnataka Monsoon Precipitation — ${selectedDistrict}`,
        subtitle:
          'Station rain-gauge accumulations (KSNDMC baseline) alongside Open-Meteo live precipitation.',
        image: rainfallKarnatakaPhoto,
        imageAlt: 'Heavy monsoon rain sweeping across green terraced hills in Karnataka',
        photoCreditContext: 'Malnad & Coastal Catchment · Monsoon Precipitation',
        status: rainCsvStatus,
        source: 'KSNDMC Baseline (data/rainfall.csv) + Open-Meteo Live',
        observedAt: peakRainStation ? `${peakRainStation.datetime} IST` : dataFreshnessTimestamp,
        targetTab: 'flood',
        targetLabel: 'View Details',
        fallbackVisual: 'rainfall',
        metrics: [
          {
            label: 'Peak 24h Rainfall',
            value:
              peakRainStation?.rainfall_24h_mm !== null && peakRainStation?.rainfall_24h_mm !== undefined
                ? `${peakRainStation.rainfall_24h_mm.toFixed(1)} mm`
                : 'Unavailable',
            detail: peakRainStation
              ? `${peakRainStation.station} (${peakRainStation.district}) · HISTORICAL`
              : 'No reporting gauge',
          },
          {
            label: 'Peak 6h / 1h Rain',
            value:
              peakRainStation?.rainfall_6h_mm !== null && peakRainStation?.rainfall_6h_mm !== undefined
                ? `${peakRainStation.rainfall_6h_mm.toFixed(1)} / ${
                    peakRainStation.rainfall_1h_mm?.toFixed(1) ?? '—'
                  } mm`
                : 'Unavailable',
            detail: 'Short-duration catchment load',
          },
          {
            label: 'Live Model Precip',
            value:
              activeWeatherObs?.precipitation_mm !== null && activeWeatherObs?.precipitation_mm !== undefined
                ? `${activeWeatherObs.precipitation_mm.toFixed(1)} mm`
                : 'Unavailable',
            detail: `${weatherDistrict.name} · LIVE Open-Meteo`,
          },
          {
            label: 'Gauge Coverage',
            value: `${scopedRainStations.length - offlineRainCount} / ${scopedRainStations.length}`,
            detail:
              offlineRainCount > 0
                ? `${offlineRainCount} offline / insufficient data`
                : 'All scoped gauges reporting',
          },
        ],
      },
      {
        id: 'river',
        indexLabel: '03',
        category: 'River Monitoring',
        title: peakRiverStation
          ? `${peakRiverStation.river} Basin & Reservoir Storage`
          : `Karnataka River Basins — ${selectedDistrict}`,
        subtitle:
          'River stage heights, discharge rates against CWC warning thresholds, and reservoir capacity.',
        image: riverReservoirPhoto,
        imageAlt: 'Aerial view of winding Karnataka river reservoir and dam surrounded by emerald forest',
        photoCreditContext: 'Karnataka River Valley & Reservoir Spillway',
        status: riverCsvStatus,
        source: 'CWC / KSNDMC (data/river.csv) & SQLite Reservoirs',
        observedAt: peakRiverStation ? `${peakRiverStation.datetime} IST` : dataFreshnessTimestamp,
        targetTab: 'flood',
        targetLabel: 'View Details',
        fallbackVisual: 'river',
        metrics: [
          {
            label: 'Discharge Flow',
            value:
              peakRiverStation?.discharge_m3s !== null && peakRiverStation?.discharge_m3s !== undefined
                ? `${peakRiverStation.discharge_m3s.toLocaleString()} m³/s`
                : 'Unavailable',
            detail: peakRiverStation
              ? `${peakRiverStation.station} (${peakRiverStation.river})`
              : 'No active gauge',
          },
          {
            label: 'River Water Level',
            value:
              peakRiverStation?.water_level_m !== null && peakRiverStation?.water_level_m !== undefined
                ? `${peakRiverStation.water_level_m.toFixed(2)} m`
                : 'Unavailable',
            detail: peakRiverStation ? `Trend: ${peakRiverStation.trend}` : 'Stage telemetry',
          },
          {
            label: 'CWC Warning Level',
            value: peakRiverStation
              ? `${peakRiverStation.warning_level_m3s.toLocaleString()} m³/s`
              : 'Unavailable',
            detail: peakRiverStation
              ? `Danger: ${peakRiverStation.danger_level_m3s.toLocaleString()} m³/s`
              : 'Station benchmark',
          },
          {
            label: 'State Reservoirs Avg',
            value: avgReservoirStoragePct !== null ? `${avgReservoirStoragePct}%` : 'Unavailable',
            detail:
              reservoirs.length > 0
                ? `Across ${reservoirs.length} monitored dams`
                : 'Awaiting reservoir summary',
          },
        ],
      },
      {
        id: 'earthquake',
        indexLabel: '04',
        category: 'Earthquake Monitoring',
        title: 'Southern Peninsula & Karnataka Seismic Feed',
        subtitle:
          'Verified crustal tremor events sourced from USGS FDSNWS GeoJSON and NCS/KSNDMC archives.',
        image: earthquakeSatellitePhoto,
        imageAlt: 'Orbital satellite view over Southern India and the Arabian Sea coastline',
        photoCreditContext: 'Peninsular India · Orbital Seismic Observation Zone',
        status: eqFeedStatus,
        source: latestEq?.source || 'USGS FDSNWS / NCS Catalog',
        observedAt: latestEq?.timeIst || earthquakeLastFetch || 'Unavailable',
        targetTab: 'earthquake',
        targetLabel: 'View Details',
        fallbackVisual: 'earthquake',
        metrics: [
          {
            label: 'Latest Magnitude',
            value: latestEq ? `M ${latestEq.magnitude.toFixed(1)}` : 'Unavailable',
            detail: latestEq ? `${latestEq.magType} · ${latestEq.category}` : 'No verified events',
          },
          {
            label: 'Epicentre Location',
            value: latestEq ? latestEq.nearestTown : 'Unavailable',
            detail: latestEq ? latestEq.stateOrRegion : 'Regional corridor',
          },
          {
            label: 'Depth & Distance',
            value: latestEq ? `${latestEq.depthKm} km · ${latestEq.distanceKm} km` : 'Unavailable',
            detail: 'Focal depth · Border offset',
          },
          {
            label: '300 km Radius Events',
            value: `${nearbyEarthquakes.length}`,
            detail: `${earthquakes.length} total catalog records`,
          },
        ],
      },
    ],
    [
      weatherDistrict,
      weatherStatus,
      activeWeatherObs,
      selectedDistrict,
      rainCsvStatus,
      peakRainStation,
      dataFreshnessTimestamp,
      scopedRainStations.length,
      offlineRainCount,
      peakRiverStation,
      riverCsvStatus,
      avgReservoirStoragePct,
      reservoirs.length,
      eqFeedStatus,
      latestEq,
      earthquakeLastFetch,
      nearbyEarthquakes.length,
      earthquakes.length,
    ]
  );

  const currentSlide = slides[activeSlide] || slides[0];

  const handlePrevSlide = () => {
    setActiveSlide((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleNextSlide = () => {
    setActiveSlide((prev) => (prev + 1) % slides.length);
  };

  // Recent Monitoring Activity Table: 5 latest verified observations strictly from live/SQLite/CSV records
  const recentActivityRows: ActivityRow[] = useMemo(() => {
    const candidates: ActivityRow[] = [];

    // 1. Live Open-Meteo District Weather
    if (activeWeatherObs) {
      candidates.push({
        id: `live-wx-${activeWeatherObs.district}`,
        observationType: 'Surface Weather',
        location: `${activeWeatherObs.district} HQ`,
        recordedValue:
          activeWeatherObs.temperature_c !== null
            ? `${activeWeatherObs.temperature_c.toFixed(1)} °C · ${activeWeatherObs.humidity_pct ?? '—'}% RH · ${
                activeWeatherObs.wind_speed_kmh?.toFixed(1) ?? '—'
              } km/h`
            : 'Unavailable',
        dataStatus: liveWeather ? 'LIVE' : 'DELAYED',
        observationTime: activeWeatherObs.observed_at,
        source: 'Open-Meteo API',
        sortEpochMs: parseTimestampEpoch(activeWeatherObs.observed_at) || Date.now(),
      });
    }

    // 2. Top SQLite Weather Observations (different district from activeWeatherObs)
    for (const w of cachedWeatherRows.slice(0, 3)) {
      if (activeWeatherObs && w.district.toLowerCase() === activeWeatherObs.district.toLowerCase()) {
        continue;
      }
      if (w.temperature_c === null) continue;
      candidates.push({
        id: `db-wx-${w.district}`,
        observationType: 'Regional Weather',
        location: w.district,
        recordedValue: `${w.temperature_c.toFixed(1)} °C · ${w.humidity_pct ?? '—'}% RH`,
        dataStatus: 'LIVE',
        observationTime: w.observed_at,
        source: w.provider || 'Open-Meteo SQLite',
        sortEpochMs: parseTimestampEpoch(w.observed_at),
      });
    }

    // 3. Latest Verified Earthquakes (top 2 recent events)
    const sortedEq = [...earthquakes].sort((a, b) => b.epochMs - a.epochMs);
    for (const eq of sortedEq.slice(0, 2)) {
      candidates.push({
        id: `eq-${eq.id}`,
        observationType: 'Seismic Event',
        location: `${eq.nearestTown} (${eq.stateOrRegion})`,
        recordedValue: `M ${eq.magnitude.toFixed(1)} · ${eq.depthKm} km depth`,
        dataStatus: eq.status === 'HISTORICAL' ? 'HISTORICAL' : earthquakeStatus === 'LIVE' ? 'LIVE' : 'HISTORICAL',
        observationTime: eq.timeIst,
        source: `${eq.source} (${eq.status})`,
        sortEpochMs: eq.epochMs,
      });
    }

    // 4. Verified Peak Rainfall Station (scoped or state)
    const rainSource = peakRainStation || rainfallStations.find((r) => r.rainfall_24h_mm !== null);
    if (rainSource && rainSource.rainfall_24h_mm !== null) {
      candidates.push({
        id: `rain-${rainSource.station}`,
        observationType: 'Rainfall Gauge',
        location: `${rainSource.station}, ${rainSource.district}`,
        recordedValue: `${rainSource.rainfall_24h_mm.toFixed(1)} mm (24h)`,
        dataStatus: 'HISTORICAL',
        observationTime: `${rainSource.datetime} IST`,
        source: 'KSNDMC (rainfall.csv)',
        sortEpochMs: parseTimestampEpoch(rainSource.datetime),
      });
    }

    // 5. Verified Peak River Gauge
    const riverSource = peakRiverStation || riverStations.find((r) => r.discharge_m3s !== null);
    if (riverSource && riverSource.discharge_m3s !== null) {
      candidates.push({
        id: `river-${riverSource.station}`,
        observationType: 'River Discharge',
        location: `${riverSource.station} (${riverSource.river})`,
        recordedValue: `${riverSource.discharge_m3s.toLocaleString()} m³/s${
          riverSource.water_level_m !== undefined ? ` · ${riverSource.water_level_m.toFixed(2)} m` : ''
        }`,
        dataStatus: 'HISTORICAL',
        observationTime: `${riverSource.datetime} IST`,
        source: 'CWC (river.csv)',
        sortEpochMs: parseTimestampEpoch(riverSource.datetime),
      });
    }

    // Sort descending by genuine observation timestamp and keep strictly top 5
    return candidates.sort((a, b) => b.sortEpochMs - a.sortEpochMs).slice(0, 5);
  }, [
    activeWeatherObs,
    liveWeather,
    cachedWeatherRows,
    earthquakes,
    earthquakeStatus,
    peakRainStation,
    rainfallStations,
    peakRiverStation,
    riverStations,
  ]);

  return (
    <div className="max-w-7xl mx-auto rounded-2xl bg-[#04100b] border border-emerald-900/60 p-4 sm:p-6 lg:p-7 space-y-6 text-slate-100">
      {/* DEMO ONLY Warning Notification Banner (Preserved cleanly in Amber / Charcoal Green) */}
      {demoSimulation?.active && demoSimulation.thresholdCrossed && (
        <div className="rounded-xl border border-amber-400/50 bg-[#1f1606] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <InstitutionalStatusBadge status="DEMO" labelOverride="DEMO ONLY · SIMULATED ALERT" />
                <span className="text-sm font-semibold text-white">{demoSimulation.headline}</span>
              </div>
              <p className="text-xs text-[#d1d9d4] leading-relaxed">
                <strong className="text-white">District:</strong> {demoSimulation.district} ·{' '}
                <strong className="text-white">Trigger:</strong> {demoSimulation.reason}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onNavigateTab && (
              <button
                onClick={() => onNavigateTab('demo')}
                className="px-3.5 py-2 rounded-lg bg-[#091d14] hover:bg-[#0f2e20] border border-amber-400/40 text-xs font-semibold text-amber-200 cursor-pointer whitespace-nowrap transition-colors"
              >
                Inspect Demo Outputs
              </button>
            )}
            {onResetDemo && (
              <button
                onClick={onResetDemo}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#2a1210] hover:bg-[#3b1916] border border-amber-500/40 text-xs font-semibold text-amber-200 cursor-pointer whitespace-nowrap transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 1. INSTITUTIONAL DASHBOARD HEADER */}
      <header className="rounded-xl bg-[#071710] border border-emerald-900/70 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[11px] font-mono font-semibold tracking-[0.2em] text-[#c9a64b] uppercase">
              <ShieldCheck className="w-4 h-4 text-[#c9a64b]" />
              <span>KARNATAKA DISASTER INTELLIGENCE</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight">
              Environmental Monitoring &amp; Disaster Decision Support
            </h1>
            <p className="text-xs text-[#9eb0a7]">
              Verified atmospheric telemetry, station hydrology, and seismic feeds across Karnataka monitoring corridors.
            </p>
          </div>

          {/* Scope Selector + Refresh Data Control */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {onSelectDistrict && (
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#04100b] border border-emerald-900/80 text-xs text-[#cbd5d0]">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#c9a64b]" />
                <span className="text-[#94a39e] font-medium">Scope:</span>
                <select
                  aria-label="Karnataka monitoring scope"
                  value={selectedDistrict}
                  onChange={(e) => onSelectDistrict(e.target.value)}
                  className="bg-transparent text-white font-semibold focus:outline-none cursor-pointer pr-1"
                >
                  <option value="Coastal Karnataka" className="bg-[#061610] text-white">
                    Coastal Karnataka
                  </option>
                  <option value="All districts" className="bg-[#061610] text-white">
                    All Karnataka (31 Districts)
                  </option>
                  {KARNATAKA_DISTRICTS.map((dist) => (
                    <option key={dist.id} value={dist.name} className="bg-[#061610] text-white">
                      {dist.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <button
              type="button"
              onClick={() => loadDashboardChannels(true)}
              disabled={isRefreshing}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0f3829] hover:bg-[#144a36] disabled:opacity-60 border border-[#2dd4bf]/45 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#5eead4] ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Synchronizing...' : 'Refresh Data'}</span>
            </button>
          </div>
        </div>

        {/* Institutional Status Strip */}
        <div className="pt-4 border-t border-emerald-900/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
          <div className="rounded-lg bg-[#04100b] border border-emerald-900/60 px-3.5 py-2.5 space-y-1">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#8fa399]">
              Overall Monitoring Status
            </div>
            <div className="flex items-center gap-2 pt-0.5">
              <span className={`w-2 h-2 rounded-full shrink-0 ${overallMonitoringBanner.dotClass}`} />
              <span className="font-mono font-bold text-white text-xs tracking-wide">
                {overallMonitoringBanner.label}
              </span>
            </div>
            <div className="text-[11px] text-[#9eb0a7] truncate" title={overallMonitoringBanner.summary}>
              {overallMonitoringBanner.summary}
            </div>
          </div>

          <div className="rounded-lg bg-[#04100b] border border-emerald-900/60 px-3.5 py-2.5 space-y-1">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#8fa399]">
              Karnataka Monitoring Scope
            </div>
            <div className="font-semibold text-white truncate">{selectedDistrict}</div>
            <div className="text-[11px] font-mono tabular-nums text-[#9eb0a7]">
              {scopedRainStations.length} Rain · {scopedRiverStations.length} River stations
            </div>
          </div>

          <div className="rounded-lg bg-[#04100b] border border-emerald-900/60 px-3.5 py-2.5 space-y-1">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#8fa399]">
              Last Synchronization
            </div>
            <div className="flex items-center gap-1.5 font-mono tabular-nums font-semibold text-[#5eead4]">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{lastSyncIst}</span>
            </div>
            <div className="text-[11px] font-mono tabular-nums text-[#9eb0a7] truncate">
              CSV Baseline: {dataFreshnessTimestamp}
            </div>
          </div>

          <div className="rounded-lg bg-[#04100b] border border-emerald-900/60 px-3.5 py-2.5 space-y-1">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#8fa399]">
              System &amp; Data Availability
            </div>
            <div className="font-mono tabular-nums font-semibold text-[#e5c468]">
              {channelAvailabilitySummary.responsive} / {channelAvailabilitySummary.total} Channels Active
            </div>
            <div className="text-[11px] font-mono tabular-nums text-[#9eb0a7]">
              {channelAvailabilitySummary.liveCount} Live API · {channelAvailabilitySummary.historicalCount} Historical CSV
            </div>
          </div>
        </div>

        {refreshError && (
          <div className="rounded-lg bg-[#2b1a09] border border-amber-500/40 px-3.5 py-2 text-xs text-amber-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{refreshError}</span>
          </div>
        )}
      </header>

      {/* 2. FOUR-CATEGORY PHOTOGRAPHIC SLIDESHOW (MANUAL ONLY, 60/40 SPLIT) */}
      <section
        aria-label="Monitoring domain slideshow"
        className="rounded-xl bg-[#071710] border border-emerald-900/70 overflow-hidden"
      >
        {/* Category Tab Strip */}
        <div className="border-b border-emerald-900/60 bg-[#05120d] px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Monitoring categories">
            {slides.map((slide, idx) => {
              const isSelected = idx === activeSlide;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveSlide(idx)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'bg-[#0e3022] text-white border border-[#c9a64b]/55'
                      : 'text-[#9eb0a7] hover:text-white hover:bg-[#092017] border border-transparent'
                  }`}
                >
                  <span
                    className={`font-mono text-[10px] ${
                      isSelected ? 'text-[#c9a64b]' : 'text-[#6c8278]'
                    }`}
                  >
                    {slide.indexLabel}
                  </span>
                  <span>{slide.category}</span>
                </button>
              );
            })}
          </div>

          <div className="text-[11px] font-mono text-[#8fa399] hidden sm:block">
            Manual Navigation · Slide {activeSlide + 1} of {slides.length}
          </div>
        </div>

        {/* 60% Photo / 40% Information Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-[60fr_40fr] items-stretch">
          {/* Left ~60%: Documentary Photography */}
          <div className="relative bg-[#030b08] min-h-[270px] sm:min-h-[340px] lg:min-h-[410px] overflow-hidden border-b lg:border-b-0 lg:border-r border-emerald-900/60">
            {!failedImages[currentSlide.id] ? (
              <img
                src={currentSlide.image}
                alt={currentSlide.imageAlt}
                referrerPolicy="no-referrer"
                onError={() =>
                  setFailedImages((prev) => ({
                    ...prev,
                    [currentSlide.id]: true,
                  }))
                }
                className="w-full h-full object-cover object-center block"
              />
            ) : (
              <div className="w-full h-full min-h-[300px] flex flex-col items-center justify-center p-8 bg-[#05140e] text-center space-y-2">
                {currentSlide.fallbackVisual === 'weather' && <Wind className="w-10 h-10 text-[#5eead4]" />}
                {currentSlide.fallbackVisual === 'rainfall' && <CloudRain className="w-10 h-10 text-[#5eead4]" />}
                {currentSlide.fallbackVisual === 'river' && <Waves className="w-10 h-10 text-[#c9a64b]" />}
                {currentSlide.fallbackVisual === 'earthquake' && <Activity className="w-10 h-10 text-amber-400" />}
                <div className="text-sm font-semibold text-white">{currentSlide.category} Visual</div>
                <div className="text-xs text-[#9eb0a7] max-w-sm">{currentSlide.imageAlt}</div>
              </div>
            )}

            {/* Subtle edge gradient exclusively along bottom strip for crisp photographic caption readability */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#030b08]/90 via-[#030b08]/45 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#e2ece7] tracking-wide">
                {currentSlide.photoCreditContext}
              </span>
              <InstitutionalStatusBadge status={currentSlide.status} />
            </div>
          </div>

          {/* Right ~40%: Institutional Observation Summary Panel */}
          <div className="p-5 sm:p-6 flex flex-col justify-between bg-[#071710] space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-[0.16em] text-[#c9a64b]">
                  {currentSlide.id === 'weather' && <Thermometer className="w-3.5 h-3.5 text-[#5eead4]" />}
                  {currentSlide.id === 'rainfall' && <CloudRain className="w-3.5 h-3.5 text-[#5eead4]" />}
                  {currentSlide.id === 'river' && <Waves className="w-3.5 h-3.5 text-[#5eead4]" />}
                  {currentSlide.id === 'earthquake' && <Activity className="w-3.5 h-3.5 text-amber-400" />}
                  <span>{currentSlide.category}</span>
                </span>
                <InstitutionalStatusBadge status={currentSlide.status} />
              </div>

              <div className="space-y-1">
                <h2 className="font-display text-lg sm:text-xl font-bold text-white leading-snug">
                  {currentSlide.title}
                </h2>
                <p className="text-xs text-[#9eb0a7] leading-relaxed">{currentSlide.subtitle}</p>
              </div>

              {/* Essential Measurements Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {currentSlide.metrics.map((m) => (
                  <div
                    key={m.label}
                    className="rounded-lg bg-[#04100b] border border-emerald-900/70 px-3.5 py-2.5 space-y-1"
                  >
                    <div className="text-[11px] font-medium text-[#8fa399]">{m.label}</div>
                    <div className="font-mono tabular-nums text-base font-bold text-white truncate" title={m.value}>
                      {m.value}
                    </div>
                    <div className="text-[10px] text-[#7f968b] truncate" title={m.detail}>
                      {m.detail}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-emerald-900/60 space-y-3">
              <div className="text-[11px] font-mono text-[#9eb0a7] space-y-0.5">
                <div className="truncate">
                  <span className="text-[#788f84]">Source:</span> {currentSlide.source}
                </div>
                <div className="tabular-nums truncate">
                  <span className="text-[#788f84]">Observed:</span> {currentSlide.observedAt}
                </div>
              </div>

              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab(currentSlide.targetTab)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0f3829] hover:bg-[#164e39] border border-[#2dd4bf]/45 text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  <span>
                    {currentSlide.targetLabel} — {currentSlide.category}
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-[#5eead4]" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Manual Previous / Slide Indicators / Next Bar */}
        <div className="border-t border-emerald-900/60 bg-[#05120d] px-4 sm:px-5 py-3 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={handlePrevSlide}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#081c14] hover:bg-[#0e2d20] border border-emerald-900/80 text-xs font-semibold text-[#d1d9d4] hover:text-white transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4 text-[#c9a64b]" />
            <span>Previous</span>
          </button>

          <div className="flex items-center gap-2" role="group" aria-label="Slide indicators">
            {slides.map((s, idx) => {
              const active = idx === activeSlide;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveSlide(idx)}
                  aria-label={`Slide ${idx + 1}: ${s.category}`}
                  aria-current={active ? 'true' : undefined}
                  className={`h-2.5 rounded-full transition-all cursor-pointer ${
                    active
                      ? 'w-8 bg-[#c9a64b] border border-[#f5d57a]/60'
                      : 'w-2.5 bg-[#1b3a2d] hover:bg-[#2c5c48]'
                  }`}
                />
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleNextSlide}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#081c14] hover:bg-[#0e2d20] border border-emerald-900/80 text-xs font-semibold text-[#d1d9d4] hover:text-white transition-colors cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4 text-[#c9a64b]" />
          </button>
        </div>
      </section>

      {/* 3. RECENT MONITORING ACTIVITY TABLE (5 LATEST VERIFIED OBSERVATIONS) */}
      <section className="rounded-xl bg-[#071710] border border-emerald-900/70 overflow-hidden">
        <div className="px-5 py-4 border-b border-emerald-900/60 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-white">Recent Monitoring Activity</h2>
            <p className="text-xs text-[#9eb0a7]">
              Five latest verified records ordered chronologically across meteorological, seismic, and hydrological feeds.
            </p>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-[#c9a64b]">
            Showing {recentActivityRows.length} Verified Observations
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#04100b] text-[#8fa399] font-mono text-[11px] uppercase tracking-wider border-b border-emerald-900/70">
              <tr>
                <th className="py-3 px-4 font-semibold">Observation Type</th>
                <th className="py-3 px-4 font-semibold">Location</th>
                <th className="py-3 px-4 font-semibold">Recorded Value</th>
                <th className="py-3 px-4 font-semibold">Data Status</th>
                <th className="py-3 px-4 font-semibold">Observation Time</th>
                <th className="py-3 px-4 font-semibold">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-emerald-900/45">
              {recentActivityRows.length > 0 ? (
                recentActivityRows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#0b2319] transition-colors">
                    <td className="py-3 px-4 font-semibold text-white whitespace-nowrap">
                      {row.observationType}
                    </td>
                    <td className="py-3 px-4 text-[#d1d9d4]">{row.location}</td>
                    <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#5eead4] whitespace-nowrap">
                      {row.recordedValue}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <InstitutionalStatusBadge status={row.dataStatus} />
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[#cbd5d0] whitespace-nowrap">
                      {row.observationTime}
                    </td>
                    <td className="py-3 px-4 text-[#9eb0a7] whitespace-nowrap">{row.source}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-8 px-4 text-center text-[#9eb0a7]">
                    No verified observation records currently available. Select Refresh Data to query connected sources.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
