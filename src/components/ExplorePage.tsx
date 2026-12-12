import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CloudSun,
  Waves,
  Activity,
  Compass,
  Bell,
  Mic,
  Users,
  RefreshCw,
  Clock,
} from 'lucide-react';
import { RainfallStation, RiverStation, EarthquakeEvent } from '../types';
import { backendApi, BackendWeatherObs } from '../services/backendApi';

interface ExplorePageProps {
  onNavigateTab: (tab: string) => void;
  rainfallStations: RainfallStation[];
  riverStations: RiverStation[];
  earthquakes: EarthquakeEvent[];
  earthquakeStatus: 'LIVE' | 'FALLBACK_VERIFIED' | 'ERROR';
  dataFreshnessTimestamp: string;
}

export const ExplorePage: React.FC<ExplorePageProps> = ({
  onNavigateTab,
  rainfallStations,
  riverStations,
  earthquakes,
  earthquakeStatus,
  dataFreshnessTimestamp,
}) => {
  const [weatherObs, setWeatherObs] = useState<BackendWeatherObs[]>([]);
  const [syncing, setSyncing] = useState(false);

  const loadWeather = async () => {
    try {
      const res = await backendApi.getLiveWeather();
      setWeatherObs(res.observations || []);
    } catch {
      setWeatherObs([]);
    }
  };

  const handleSyncWeather = async () => {
    setSyncing(true);
    try {
      const res = await backendApi.syncWeather();
      setWeatherObs(res.records || []);
    } catch {
      await loadWeather();
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    loadWeather();
  }, []);

  const features = [
    {
      id: 'overview',
      title: 'Monitoring Dashboard',
      desc: 'Inspect temperature, humidity, rainfall, river flow, and seismic updates across Karnataka.',
      icon: CloudSun,
      accent: 'text-[#6ee7b7]',
    },
    {
      id: 'flood',
      title: 'Flood Intelligence & Coastal Watch',
      desc: 'Rule-based flood risk assessment focusing on Uttara Kannada, Udupi, Dakshina Kannada, and major river basins.',
      icon: Waves,
      accent: 'text-sky-400',
    },
    {
      id: 'earthquake',
      title: 'Earthquake Intelligence',
      desc: 'Verified seismic feeds from USGS & National Centre for Seismology (NCS) records with non-prediction transparency.',
      icon: Activity,
      accent: 'text-amber-400',
    },
    {
      id: 'map',
      title: '31-District Interactive Map',
      desc: 'Explore 3D relief, 2D surveillance boundaries, Leaflet GIS layers, weather metrics, and station coordinates.',
      icon: Compass,
      accent: 'text-[#5eead4]',
    },
    {
      id: 'alerts',
      title: 'Smart Alert Workflow',
      desc: 'Structured verification pipeline from telemetry collection to authorized KSDMA/DDMA public alert review.',
      icon: Bell,
      accent: 'text-cyan-300',
    },
    {
      id: 'kaveri',
      title: 'KAVERI Voice Assistant',
      desc: 'Ask everyday weather, flood safety, and seismic status questions in English or Kannada.',
      icon: Mic,
      accent: 'text-[#6ee7b7]',
    },
  ];

  const activeRainCount = rainfallStations.filter((s) => s.status === 'ACTIVE').length;
  const warningRivers = riverStations.filter(
    (r) => r.discharge_m3s !== null && r.discharge_m3s >= r.warning_level_m3s
  ).length;
  const nearbyQuakes = earthquakes.filter((e) => e.distanceKm <= 300).length;

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      {/* Platform Introduction */}
      <section className="glass-panel rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3 max-w-3xl">
          <div className="text-xs font-medium tracking-[0.18em] text-[#5eead4]">
            EXPLORE THE PLATFORM
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Understand Our Environment. Prepare for Tomorrow.
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Karnataka Disaster Intelligence brings together hydrological telemetry, daily environmental weather conditions,
            coastal river discharge monitoring, and verified seismic archives across all 31 districts of Karnataka—separating
            real-time feeds from historical or unconnected sensors with complete clarity.
          </p>
        </div>

        <div className="flex flex-wrap gap-3 shrink-0">
          <button
            onClick={() => onNavigateTab('overview')}
            className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#6ee7b7] to-[#2dd4bf] text-[#031214] font-semibold text-xs tracking-wide cursor-pointer whitespace-nowrap flex items-center gap-2"
          >
            <span>Open Main Dashboard</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onNavigateTab('about')}
            className="px-5 py-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.1] border border-white/15 text-slate-100 font-medium text-xs tracking-wide cursor-pointer whitespace-nowrap flex items-center gap-2"
          >
            <Users className="w-3.5 h-3.5 text-[#5eead4]" />
            <span>Safety &amp; Help</span>
          </button>
        </div>
      </section>

      {/* Latest Environmental & Monitoring Summary */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Latest Environmental &amp; Hazard Snapshot
            </h2>
            <p className="text-xs text-slate-400">
              Combines live Open-Meteo API hubs (when synced), live USGS earthquakes, and baseline CSV station datasets.
            </p>
          </div>
          <button
            onClick={handleSyncWeather}
            disabled={syncing}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#081924] hover:bg-[#0d2838] border border-cyan-500/30 text-xs font-semibold text-[#5eead4] cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing Open-Meteo...' : 'Sync Live Open-Meteo Weather'}</span>
          </button>
        </div>

        {/* Baseline Verification Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="glass-panel rounded-xl p-4 space-y-1">
            <div className="text-[11px] text-slate-400">Rainfall Stations (CSV Baseline)</div>
            <div className="text-2xl font-mono font-bold text-white tabular-nums">
              {activeRainCount} / {rainfallStations.length}
            </div>
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Clock className="w-3 h-3 text-slate-500" />
              <span>Snapshot: {dataFreshnessTimestamp} (HISTORICAL)</span>
            </div>
          </div>

          <div className="glass-panel rounded-xl p-4 space-y-1">
            <div className="text-[11px] text-slate-400">River Discharge Gauges (CWC Baseline)</div>
            <div className="text-2xl font-mono font-bold text-white tabular-nums">
              {riverStations.length} gauges
            </div>
            <div className="text-[11px] text-amber-300">
              {warningRivers} above warning stage · Historical CSV
            </div>
          </div>

          <div className="glass-panel rounded-xl p-4 space-y-1">
            <div className="text-[11px] text-slate-400">Regional Seismic Events (&le;300 km)</div>
            <div className="text-2xl font-mono font-bold text-white tabular-nums">
              {nearbyQuakes} events
            </div>
            <div className="text-[11px] text-[#5eead4]">
              Source: USGS FDSNWS ({earthquakeStatus === 'LIVE' ? 'LIVE' : 'Verified Archive'})
            </div>
          </div>
        </div>

        {/* Live Open-Meteo Hubs if synced */}
        {weatherObs.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {weatherObs.map((w) => (
              <div key={w.district} className="glass-panel rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">{w.district}</span>
                  <span className="text-[11px] font-mono text-[#6ee7b7]">LIVE</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                  <div>
                    <div className="text-[10px] text-slate-400 font-sans">Temp</div>
                    <div className="text-white font-semibold">
                      {w.temperature_c !== null ? `${w.temperature_c}°C` : 'N/A'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-sans">Humidity</div>
                    <div className="text-white font-semibold">
                      {w.humidity_pct !== null ? `${w.humidity_pct}%` : 'N/A'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-sans">Wind</div>
                    <div className="text-white font-semibold">
                      {w.wind_speed_kmh !== null ? `${w.wind_speed_kmh} km/h` : 'N/A'}
                    </div>
                  </div>
                </div>
                <div className="text-[10px] text-slate-400">
                  {w.provider} · {w.observed_at}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="glass-panel rounded-xl p-4 text-xs text-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>
              Live Open-Meteo hub readings are not synced yet in this session. Click <strong>Sync Live Open-Meteo Weather</strong> to fetch genuine meteorological data for Karnataka.
            </span>
            <span className="text-[11px] font-mono text-slate-400 shrink-0">STATUS: ON-DEMAND</span>
          </div>
        )}
      </section>

      {/* Major Monitoring Features Grid */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-bold text-white">Major Monitoring Modules</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {features.map((feat) => {
            const Icon = feat.icon;
            return (
              <button
                key={feat.id}
                onClick={() => onNavigateTab(feat.id)}
                className="glass-panel glass-panel-hover rounded-2xl p-5 text-left space-y-3 cursor-pointer flex flex-col justify-between"
              >
                <div className="space-y-2.5">
                  <Icon className={`w-5 h-5 ${feat.accent}`} />
                  <h3 className="text-sm font-bold text-white">{feat.title}</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">{feat.desc}</p>
                </div>
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5eead4]">
                  <span>Open Module</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
