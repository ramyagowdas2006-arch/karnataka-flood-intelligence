import React, { useEffect, useMemo, useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Bar, Line } from 'react-chartjs-2';
import {
  Database,
  KeyRound,
  RefreshCw,
  Server,
  ShieldCheck,
  CloudRain,
  Waves,
  Activity,
  FileCheck2,
  AlertCircle,
  CheckCircle2,
  LogOut,
} from 'lucide-react';
import { RainfallStation, RiverStation, EarthquakeEvent } from '../types';
import {
  backendApi,
  BackendHealth,
  BackendWeatherObs,
  ReservoirSummary,
  BackendRiskLog,
  BackendUser,
  getStoredJwtToken,
  setStoredJwtToken,
} from '../services/backendApi';
import { LeafletDisasterMap } from './LeafletDisasterMap';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

interface BackendAnalyticsDashboardProps {
  rainfallStations: RainfallStation[];
  riverStations: RiverStation[];
  earthquakes: EarthquakeEvent[];
}

export const BackendAnalyticsDashboard: React.FC<BackendAnalyticsDashboardProps> = ({
  rainfallStations,
  riverStations,
  earthquakes,
}) => {
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [weatherObs, setWeatherObs] = useState<BackendWeatherObs[]>([]);
  const [reservoirs, setReservoirs] = useState<ReservoirSummary[]>([]);
  const [riskLogs, setRiskLogs] = useState<BackendRiskLog[]>([]);
  const [backendUser, setBackendUser] = useState<BackendUser | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // JWT Auth Form State
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authEmail, setAuthEmail] = useState('operator@karnataka-disaster.gov.in');
  const [authPassword, setAuthPassword] = useState('CoastalFlood@2026');
  const [authName, setAuthName] = useState('');
  const [authAgency, setAuthAgency] = useState('Karnataka State Disaster Management Authority');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Hydrological Risk Log Submission State
  const [logStation, setLogStation] = useState('Karwar');
  const [logDistrict, setLogDistrict] = useState('Uttara Kannada');
  const [logRain1h, setLogRain1h] = useState('24.5');
  const [logRain6h, setLogRain6h] = useState('52.0');
  const [logRain24h, setLogRain24h] = useState('118.4');
  const [logDischarge, setLogDischarge] = useState('940.0');
  const [logNotes, setLogNotes] = useState('Coastal surveillance verification log');
  const [logSubmitting, setLogSubmitting] = useState(false);

  const loadBackendSnapshot = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [h, resSummary, weather, logs] = await Promise.all([
        backendApi.getHealth(),
        backendApi.getReservoirsSummary(),
        backendApi.getLiveWeather(),
        backendApi.getRiskLogs(),
      ]);
      setHealth(h);
      setReservoirs(resSummary.reservoirs || []);
      setWeatherObs(weather.observations || []);
      setRiskLogs(logs.logs || []);

      if (getStoredJwtToken()) {
        try {
          const me = await backendApi.getMe();
          setBackendUser(me);
        } catch {
          setStoredJwtToken(null);
          setBackendUser(null);
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to connect to backend API endpoints.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadBackendSnapshot();
  }, []);

  const handleJwtAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthSubmitting(true);
    setErrorMsg(null);
    setSyncMessage(null);
    try {
      if (authMode === 'login') {
        const res = await backendApi.login(authEmail, authPassword);
        setBackendUser(res.user);
        setSyncMessage(`JWT authenticated as ${res.user.full_name} (${res.user.role}).`);
      } else {
        const res = await backendApi.register({
          email: authEmail,
          password: authPassword,
          full_name: authName || authEmail.split('@')[0],
          role: 'Monitoring operator',
          agency: authAgency,
        });
        setBackendUser(res.user);
        setSyncMessage(`Registered & authenticated ${res.user.full_name} in SQLite.`);
      }
      const h = await backendApi.getHealth();
      setHealth(h);
    } catch (err: any) {
      setErrorMsg(err.message || 'Authentication failed');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleJwtLogout = () => {
    setStoredJwtToken(null);
    setBackendUser(null);
    setSyncMessage('JWT session cleared.');
  };

  const handleSyncWeather = async () => {
    setErrorMsg(null);
    setSyncMessage('Fetching live Open-Meteo telemetry via Python processor...');
    try {
      const res = await backendApi.syncWeather();
      setWeatherObs(res.records || []);
      const h = await backendApi.getHealth();
      setHealth(h);
      setSyncMessage(res.message);
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleSyncEarthquakes = async () => {
    setErrorMsg(null);
    setSyncMessage('Ingesting USGS GeoJSON seismic events into SQLite...');
    try {
      const res = await backendApi.syncEarthquakes(750, 1.5);
      const h = await backendApi.getHealth();
      setHealth(h);
      setSyncMessage(res.message);
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleCreateRiskLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!backendUser) {
      setErrorMsg('Please authenticate with JWT first to persist risk screening logs to SQLite.');
      return;
    }
    setLogSubmitting(true);
    setErrorMsg(null);
    try {
      await backendApi.createRiskLog({
        station_name: logStation,
        district: logDistrict,
        rainfall_1h_mm: logRain1h ? Number(logRain1h) : null,
        rainfall_6h_mm: logRain6h ? Number(logRain6h) : null,
        rainfall_24h_mm: logRain24h ? Number(logRain24h) : null,
        discharge_m3s: logDischarge ? Number(logDischarge) : null,
        notes: logNotes,
      });
      const [logs, h] = await Promise.all([backendApi.getRiskLogs(), backendApi.getHealth()]);
      setRiskLogs(logs.logs || []);
      setHealth(h);
      setSyncMessage(`Saved hydrological screening log for ${logStation} (${logDistrict}) to SQLite.`);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setLogSubmitting(false);
    }
  };

  // Chart.js Data 1: Top 8 River Discharge vs Warning Threshold
  const riverChartData = useMemo(() => {
    const topRivers = [...riverStations]
      .filter((r) => r.discharge_m3s !== null)
      .sort((a, b) => (b.discharge_m3s ?? 0) - (a.discharge_m3s ?? 0))
      .slice(0, 8);

    return {
      labels: topRivers.map((r) => `${r.station} (${r.river})`),
      datasets: [
        {
          label: 'Observed Discharge (m³/s)',
          data: topRivers.map((r) => r.discharge_m3s ?? 0),
          backgroundColor: 'rgba(14, 165, 233, 0.75)',
          borderColor: '#38bdf8',
          borderWidth: 1,
          borderRadius: 4,
        },
        {
          label: 'Warning Level (m³/s)',
          data: topRivers.map((r) => r.warning_level_m3s),
          backgroundColor: 'rgba(245, 158, 11, 0.45)',
          borderColor: '#f59e0b',
          borderWidth: 1,
          borderRadius: 4,
        },
      ],
    };
  }, [riverStations]);

  // Chart.js Data 2: Live Open-Meteo Weather Trend across Karnataka Hubs
  const weatherChartData = useMemo(() => {
    return {
      labels: weatherObs.map((w) => w.district.split(' (')[0]),
      datasets: [
        {
          label: '24h Forecast Precipitation (mm)',
          data: weatherObs.map((w) => w.rain_24h_forecast_mm ?? 0),
          borderColor: '#22d3ee',
          backgroundColor: 'rgba(34, 211, 238, 0.18)',
          fill: true,
          tension: 0.35,
          yAxisID: 'y',
        },
        {
          label: 'Temperature (°C)',
          data: weatherObs.map((w) => w.temperature_c ?? 0),
          borderColor: '#f59e0b',
          backgroundColor: 'rgba(245, 158, 11, 0.15)',
          fill: false,
          tension: 0.35,
          yAxisID: 'y1',
        },
      ],
    };
  }, [weatherObs]);

  // Chart.js Data 3: Major Reservoir Storage Utilization (%)
  const reservoirChartData = useMemo(() => {
    return {
      labels: reservoirs.map((r) => r.reservoir.replace(' Dam', '')),
      datasets: [
        {
          label: 'Storage Utilization (%)',
          data: reservoirs.map((r) => r.storage_pct),
          backgroundColor: reservoirs.map((r) =>
            r.storage_pct >= 85
              ? 'rgba(249, 115, 22, 0.8)'
              : r.storage_pct >= 65
              ? 'rgba(6, 182, 212, 0.8)'
              : 'rgba(59, 130, 246, 0.8)'
          ),
          borderRadius: 5,
        },
      ],
    };
  }, [reservoirs]);

  // Chart.js Data 4: Independent Seismic Magnitude Profile
  const seismicChartData = useMemo(() => {
    const recent = [...earthquakes].slice(0, 10).reverse();
    return {
      labels: recent.map((eq) => eq.nearestTown.split(',')[0].slice(0, 18)),
      datasets: [
        {
          label: 'Magnitude (Mw / ML)',
          data: recent.map((eq) => eq.magnitude),
          backgroundColor: recent.map((eq) =>
            eq.magnitude >= 5 ? 'rgba(239, 68, 68, 0.8)' : eq.magnitude >= 4 ? 'rgba(249, 115, 22, 0.8)' : 'rgba(251, 191, 36, 0.8)'
          ),
          borderRadius: 4,
        },
      ],
    };
  }, [earthquakes]);

  const darkChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: { color: '#cbd5e1', font: { family: 'Plus Jakarta Sans', size: 11 } },
      },
    },
    scales: {
      x: {
        ticks: { color: '#94a3b8', font: { size: 10 } },
        grid: { color: 'rgba(30, 58, 95, 0.35)' },
      },
      y: {
        ticks: { color: '#94a3b8', font: { size: 10 } },
        grid: { color: 'rgba(30, 58, 95, 0.35)' },
      },
    },
  };

  return (
    <div className="space-y-6">
      {/* Top Overview Header */}
      <div className="bg-[#091524] border border-[#1b3452] p-5 rounded-2xl shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <Server className="w-5 h-5 text-cyan-400" />
            <span>Backend Persistence, Leaflet GIS &amp; Chart.js Analytics</span>
          </h1>
          <p className="text-xs text-slate-300 mt-1 max-w-3xl leading-relaxed">
            Modular full-stack extension powered by FastAPI-compatible Python data processors, SQLite storage, JWT authentication, Leaflet.js spatial overlays, and Chart.js hydrological/seismic trend analytics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleSyncWeather}
            className="px-3.5 py-2 rounded-xl bg-[#0b1f38] hover:bg-[#112e52] border border-[#1e4068] text-xs font-semibold text-cyan-300 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <CloudRain className="w-3.5 h-3.5" />
            <span>Sync Open-Meteo Weather</span>
          </button>
          <button
            onClick={handleSyncEarthquakes}
            className="px-3.5 py-2 rounded-xl bg-[#0b1f38] hover:bg-[#112e52] border border-[#1e4068] text-xs font-semibold text-amber-300 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Sync USGS Earthquakes</span>
          </button>
          <button
            onClick={loadBackendSnapshot}
            disabled={isLoading}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh API</span>
          </button>
        </div>
      </div>

      {/* Status & Feedback Alerts */}
      {syncMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{syncMessage}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-500/40 text-red-200 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* SQLite Telemetry Counts + JWT Authentication Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* SQLite Storage Summary (5 cols) */}
        <div className="lg:col-span-5 bg-[#091524] border border-[#1b3452] rounded-2xl p-5 shadow-md flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between border-b border-[#152942] pb-3">
            <div className="flex items-center gap-2 text-xs font-bold text-white uppercase tracking-wider">
              <Database className="w-4 h-4 text-cyan-400" />
              <span>SQLite Database Status</span>
            </div>
            <span className="text-xs font-mono text-emerald-400">
              {health?.status === 'ok' ? 'Connected' : 'Connecting...'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <div className="text-slate-400">Telemetry Rows</div>
              <div className="text-xl font-bold text-white font-mono tabular-nums">
                {health?.counts.telemetry_records ?? '—'}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Weather Hubs</div>
              <div className="text-xl font-bold text-cyan-300 font-mono tabular-nums">
                {health?.counts.weather_observations ?? '—'}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Risk Logs</div>
              <div className="text-xl font-bold text-amber-300 font-mono tabular-nums">
                {health?.counts.risk_logs ?? '—'}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Seismic Rows</div>
              <div className="text-xl font-bold text-slate-200 font-mono tabular-nums">
                {health?.counts.earthquake_records ?? '—'}
              </div>
            </div>
            <div>
              <div className="text-slate-400">SQLite Users</div>
              <div className="text-xl font-bold text-slate-200 font-mono tabular-nums">
                {health?.counts.users ?? '—'}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Reservoirs</div>
              <div className="text-xl font-bold text-sky-300 font-mono tabular-nums">
                {reservoirs.length}
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-[#152942] text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
            <span>Engine: {health?.engine || 'FastAPI + SQLAlchemy + SQLite'}</span>
            <span className="font-mono text-slate-300">{health?.timestamp_ist || ''}</span>
          </div>
        </div>

        {/* Real JWT Authentication Panel (/api/auth) (7 cols) */}
        <div className="lg:col-span-7 bg-[#091524] border border-[#1b3452] rounded-2xl p-5 shadow-md space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#152942] pb-3">
            <div className="flex items-center gap-2 text-xs font-bold text-white uppercase tracking-wider">
              <KeyRound className="w-4 h-4 text-cyan-400" />
              <span>JWT Authentication (/api/auth)</span>
            </div>

            {backendUser ? (
              <div className="flex items-center gap-3 text-xs">
                <span className="text-emerald-300 font-semibold flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {backendUser.full_name} · {backendUser.role}
                </span>
                <button
                  onClick={handleJwtLogout}
                  className="px-2.5 py-1 rounded-lg bg-red-950/40 hover:bg-red-900/60 border border-red-500/30 text-red-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Disconnect JWT</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1 bg-[#06111f] p-1 rounded-lg border border-[#172b42]">
                <button
                  onClick={() => setAuthMode('login')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                    authMode === 'login' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  onClick={() => setAuthMode('register')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                    authMode === 'register' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Register Operator
                </button>
              </div>
            )}
          </div>

          {!backendUser ? (
            <form onSubmit={handleJwtAuth} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {authMode === 'register' && (
                <>
                  <input
                    type="text"
                    required
                    placeholder="Full Name (e.g. K. Deshpande)"
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    className="bg-[#06111f] border border-[#193352] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-400"
                  />
                  <input
                    type="text"
                    placeholder="Agency / EOC"
                    value={authAgency}
                    onChange={(e) => setAuthAgency(e.target.value)}
                    className="bg-[#06111f] border border-[#193352] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-400"
                  />
                </>
              )}
              <input
                type="email"
                required
                placeholder="Operator Email"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                className="bg-[#06111f] border border-[#193352] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-400"
              />
              <input
                type="password"
                required
                placeholder="Password"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                className="bg-[#06111f] border border-[#193352] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-400"
              />
              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-slate-400">
                  Demo seeded credentials prefilled (`operator@karnataka-disaster.gov.in`) · Issues HS256 Bearer JWT
                </span>
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {authSubmitting ? 'Authenticating...' : authMode === 'login' ? 'Issue JWT Session' : 'Create SQLite Account'}
                </button>
              </div>
            </form>
          ) : (
            <div className="text-xs text-slate-300 space-y-2">
              <p>
                Active Bearer JWT session verified against SQLite (`backend/disaster_intelligence.db`). Protected endpoints like <code className="text-cyan-300">POST /api/risk-logs</code> and <code className="text-cyan-300">GET /api/auth/me</code> are authorized.
              </p>
              <div className="text-[11px] text-slate-400 font-mono">
                Agency: {backendUser.agency} · Email: {backendUser.email}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Leaflet.js Spatial Map */}
      <LeafletDisasterMap
        rainfallStations={rainfallStations}
        riverStations={riverStations}
        reservoirs={reservoirs}
        earthquakes={earthquakes}
        onSelectHydroStation={(stationName, district, rain24, discharge) => {
          setLogStation(stationName);
          setLogDistrict(district);
          if (rain24 !== null) setLogRain24h(String(rain24));
          if (discharge !== null) setLogDischarge(String(discharge));
        }}
      />

      {/* Chart.js Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Chart 1: River Discharge vs Warning Levels */}
        <div className="bg-[#091524] border border-[#1b3452] rounded-2xl p-5 shadow-md space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Waves className="w-4 h-4 text-sky-400" />
              <span>River Discharge vs. Warning Threshold (Chart.js)</span>
            </h3>
            <span className="text-[11px] text-slate-400">Top 8 gauges · m³/s</span>
          </div>
          <div className="h-[260px]">
            <Bar data={riverChartData} options={darkChartOptions} />
          </div>
        </div>

        {/* Chart 2: Live Open-Meteo Weather Trend */}
        <div className="bg-[#091524] border border-[#1b3452] rounded-2xl p-5 shadow-md space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <CloudRain className="w-4 h-4 text-cyan-400" />
              <span>Open-Meteo 24h Forecast &amp; Temperature (Chart.js)</span>
            </h3>
            <span className="text-[11px] text-slate-400">Processed via Python</span>
          </div>
          <div className="h-[260px]">
            <Line
              data={weatherChartData}
              options={{
                ...darkChartOptions,
                scales: {
                  x: darkChartOptions.scales.x,
                  y: { ...darkChartOptions.scales.y, position: 'left' as const },
                  y1: {
                    position: 'right' as const,
                    ticks: { color: '#fbbf24', font: { size: 10 } },
                    grid: { drawOnChartArea: false },
                  },
                },
              }}
            />
          </div>
        </div>

        {/* Chart 3: Karnataka Reservoir Storage Utilization */}
        <div className="bg-[#091524] border border-[#1b3452] rounded-2xl p-5 shadow-md space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Database className="w-4 h-4 text-blue-400" />
              <span>Reservoir Storage Utilization (%) (Chart.js)</span>
            </h3>
            <span className="text-[11px] text-slate-400">/api/reservoirs/summary</span>
          </div>
          <div className="h-[260px]">
            <Bar
              data={reservoirChartData}
              options={{
                ...darkChartOptions,
                scales: {
                  ...darkChartOptions.scales,
                  y: { ...darkChartOptions.scales.y, max: 100 },
                },
              }}
            />
          </div>
        </div>

        {/* Chart 4: Independent Seismic Magnitude Distribution */}
        <div className="bg-[#091524] border border-[#1b3452] rounded-2xl p-5 shadow-md space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-amber-400" />
              <span>Recent Seismic Event Magnitudes (Independent Stream)</span>
            </h3>
            <span className="text-[11px] text-slate-400">Non-flood · Mw / ML</span>
          </div>
          <div className="h-[260px]">
            <Bar data={seismicChartData} options={darkChartOptions} />
          </div>
        </div>
      </div>

      {/* Persistent SQLite Hydrological Risk Logs + Submission Form */}
      <div className="bg-[#091524] border border-[#1b3452] rounded-2xl p-5 shadow-md space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#152942] pb-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-emerald-400" />
              <span>Persisted Hydrological Risk Screening Logs (SQLite)</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Evaluated server-side by <code className="text-cyan-300">src/risk_engine.py</code> and stored in <code className="text-cyan-300">risk_logs</code>.
            </p>
          </div>
          <span className="text-xs text-slate-400 font-mono">{riskLogs.length} entries stored</span>
        </div>

        {/* Log Submission Form (Requires JWT) */}
        <form onSubmit={handleCreateRiskLog} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5 text-xs">
          <input
            type="text"
            required
            placeholder="Station"
            value={logStation}
            onChange={(e) => setLogStation(e.target.value)}
            className="bg-[#06111f] border border-[#193352] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-400"
          />
          <input
            type="text"
            required
            placeholder="District"
            value={logDistrict}
            onChange={(e) => setLogDistrict(e.target.value)}
            className="bg-[#06111f] border border-[#193352] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-400"
          />
          <input
            type="number"
            step="0.1"
            placeholder="1h Rain (mm)"
            value={logRain1h}
            onChange={(e) => setLogRain1h(e.target.value)}
            className="bg-[#06111f] border border-[#193352] rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-cyan-400"
          />
          <input
            type="number"
            step="0.1"
            placeholder="24h Rain (mm)"
            value={logRain24h}
            onChange={(e) => setLogRain24h(e.target.value)}
            className="bg-[#06111f] border border-[#193352] rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-cyan-400"
          />
          <input
            type="number"
            step="0.1"
            placeholder="Discharge (m³/s)"
            value={logDischarge}
            onChange={(e) => setLogDischarge(e.target.value)}
            className="bg-[#06111f] border border-[#193352] rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-cyan-400"
          />
          <input
            type="text"
            placeholder="Screening Notes"
            value={logNotes}
            onChange={(e) => setLogNotes(e.target.value)}
            className="bg-[#06111f] border border-[#193352] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            disabled={logSubmitting}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            {logSubmitting ? 'Saving...' : 'Log to SQLite'}
          </button>
        </form>

        {/* Logs Table */}
        <div className="overflow-x-auto rounded-xl border border-[#162a42]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#06111f] text-slate-300 font-semibold border-b border-[#162a42]">
              <tr>
                <th className="p-3">Station / District</th>
                <th className="p-3">Risk Level</th>
                <th className="p-3 text-right">Score</th>
                <th className="p-3 text-right">24h Rain</th>
                <th className="p-3 text-right">Discharge</th>
                <th className="p-3">Evaluated By</th>
                <th className="p-3">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#122438]">
              {riskLogs.map((log) => (
                <tr key={log.id} className="hover:bg-[#0c1e33] transition-colors">
                  <td className="p-3">
                    <div className="font-bold text-white">{log.station_name}</div>
                    <div className="text-[11px] text-slate-400">{log.district}</div>
                  </td>
                  <td className="p-3 font-bold font-mono">
                    <span
                      className={
                        log.risk_level === 'HIGH'
                          ? 'text-red-400'
                          : log.risk_level === 'MODERATE'
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }
                    >
                      {log.risk_level}
                    </span>
                  </td>
                  <td className="p-3 text-right font-mono tabular-nums text-white">
                    {log.risk_score !== null ? `${log.risk_score}/100` : '—'}
                  </td>
                  <td className="p-3 text-right font-mono tabular-nums text-cyan-300">
                    {log.rainfall_24h_mm !== null ? `${log.rainfall_24h_mm} mm` : '—'}
                  </td>
                  <td className="p-3 text-right font-mono tabular-nums text-sky-300">
                    {log.discharge_m3s !== null ? `${log.discharge_m3s} m³/s` : '—'}
                  </td>
                  <td className="p-3 text-slate-300">
                    <div>{log.evaluated_by}</div>
                    {log.notes && <div className="text-[10px] text-slate-400">{log.notes}</div>}
                  </td>
                  <td className="p-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                    {log.created_at}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
