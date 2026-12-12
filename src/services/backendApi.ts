/**
 * Backend API Client for FastAPI / Express + SQLite + JWT Auth endpoints (/api/*)
 */

const JWT_STORAGE_KEY = 'kfi_jwt_access_token';

export interface BackendHealth {
  status: string;
  engine: string;
  database: string;
  counts: {
    users: number;
    telemetry_records: number;
    weather_observations: number;
    earthquake_records: number;
    risk_logs: number;
  };
  timestamp_ist: string;
}

export interface BackendUser {
  id: number;
  email: string;
  full_name: string;
  role: string;
  agency: string;
  assigned_district?: string | null;
  is_demo?: boolean;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: BackendUser;
}

export interface BackendWeatherObs {
  id?: number;
  district: string;
  latitude: number;
  longitude: number;
  temperature_c: number | null;
  precipitation_mm: number | null;
  rain_24h_forecast_mm: number | null;
  wind_speed_kmh: number | null;
  wind_direction_deg?: number | null;
  pressure_hpa?: number | null;
  humidity_pct: number | null;
  observed_at: string;
  provider: string;
}

export interface ReservoirSummary {
  reservoir: string;
  river: string;
  district: string;
  basin: string;
  latitude: number;
  longitude: number;
  capacity_tmc: number;
  current_tmc: number;
  inflow_cusecs: number;
  outflow_cusecs: number;
  storage_pct: number;
  net_inflow_cusecs: number;
  status: string;
}

export interface BackendRiskLog {
  id: number;
  station_name: string;
  district: string;
  risk_level: string;
  risk_score: number | null;
  rainfall_1h_mm: number | null;
  rainfall_6h_mm: number | null;
  rainfall_24h_mm: number | null;
  discharge_m3s: number | null;
  evaluated_by: string;
  notes: string | null;
  created_at: string;
}

let memoryJwtToken: string | null = null;

export function getStoredJwtToken(): string | null {
  if (memoryJwtToken) return memoryJwtToken;
  try {
    return localStorage.getItem(JWT_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredJwtToken(token: string | null): void {
  memoryJwtToken = token;
  try {
    if (token) {
      localStorage.setItem(JWT_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(JWT_STORAGE_KEY);
    }
  } catch {
    // ignore storage failures
  }
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredJwtToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`https://karnataka-flood-intelligence.onrender.com${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || data.error || `HTTP ${res.status}`);
  }
  return data as T;
}

export const backendApi = {
  getHealth: () => apiRequest<BackendHealth>('/api/health'),

  login: async (email: string, password: string) => {
    const res = await apiRequest<AuthTokenResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setStoredJwtToken(res.access_token);
    return res;
  },

  register: async (payload: {
    email: string;
    password: string;
    full_name: string;
    role: string;
    agency: string;
  }) => {
    const res = await apiRequest<AuthTokenResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setStoredJwtToken(res.access_token);
    return res;
  },

  getMe: () => apiRequest<BackendUser>('/api/auth/me'),

  getRainfallTelemetry: (district?: string) =>
    apiRequest<{ count: number; records: any[] }>(
      district ? `/api/telemetry/rainfall?district=${encodeURIComponent(district)}` : '/api/telemetry/rainfall'
    ),

  getRiverTelemetry: (district?: string) =>
    apiRequest<{ count: number; records: any[] }>(
      district ? `/api/telemetry/rivers?district=${encodeURIComponent(district)}` : '/api/telemetry/rivers'
    ),

  getReservoirsSummary: () =>
    apiRequest<{ count: number; reservoirs: ReservoirSummary[]; timestamp_ist: string }>('/api/reservoirs/summary'),

  getLiveWeather: () =>
    apiRequest<{ count: number; observations: BackendWeatherObs[] }>('/api/weather/live'),

  syncWeather: () =>
    apiRequest<{ status: string; synced_count: number; message: string; timestamp_ist: string; records: BackendWeatherObs[] }>(
      '/api/weather/sync',
      { method: 'POST' }
    ),

  getRecentEarthquakes: () =>
    apiRequest<{ count: number; records: any[] }>('/api/earthquakes/recent'),

  syncEarthquakes: (radiusKm = 750, minMagnitude = 1.5) =>
    apiRequest<{ status: string; synced_count: number; message: string; timestamp_ist: string; records: any[] }>(
      `/api/earthquakes/sync?radius_km=${radiusKm}&min_magnitude=${minMagnitude}`,
      { method: 'POST' }
    ),

  getRiskLogs: () =>
    apiRequest<{ count: number; logs: BackendRiskLog[] }>('/api/risk-logs'),

  createRiskLog: (payload: {
    station_name: string;
    district: string;
    rainfall_1h_mm?: number | null;
    rainfall_6h_mm?: number | null;
    rainfall_24h_mm?: number | null;
    discharge_m3s?: number | null;
    previous_discharge_m3s?: number | null;
    notes?: string;
  }) =>
    apiRequest<BackendRiskLog>('/api/risk-logs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAlerts: () =>
    apiRequest<{
      alerts: BackendAlertRecord[];
      audit_logs: BackendAlertAuditLog[];
      thresholds: AlertThresholdSettings;
      counts: { active: number; recent: number; resolved: number; total: number };
      providers: AlertProvidersStatus;
    }>('/api/alerts'),

  createAlertCandidates: (candidates: AlertCandidateInput[], actor = 'Alert Engine') =>
    apiRequest<{
      created_count: number;
      suppressed_count: number;
      created: BackendAlertRecord[];
      suppressed: Array<{ dedupe_key: string; existing_code: string }>;
    }>('/api/alerts', {
      method: 'POST',
      body: JSON.stringify({ candidates, actor }),
    }),

  verifyAlert: (id: number, decision: 'APPROVE' | 'REJECT', note = '') =>
    apiRequest<{ alert: BackendAlertRecord }>(`/api/alerts/${id}/verify`, {
      method: 'POST',
      body: JSON.stringify({ decision, note }),
    }),

  resolveAlert: (id: number, note = '') =>
    apiRequest<{ alert: BackendAlertRecord }>(`/api/alerts/${id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    }),

  dispatchAlert: (id: number, testSimulation = false) =>
    apiRequest<{ status: string; message: string; alert: BackendAlertRecord }>(`/api/alerts/${id}/dispatch`, {
      method: 'POST',
      body: JSON.stringify({ test_simulation: testSimulation }),
    }),

  getSubscriptions: () =>
    apiRequest<{ count: number; subscriptions: DistrictSubscription[] }>('/api/alerts/subscriptions'),

  createSubscription: (payload: {
    subscriber_label: string;
    channel: 'email' | 'sms';
    contact: string;
    districts: string[];
    categories: string[];
    opt_in_confirmed: boolean;
  }) =>
    apiRequest<{ subscription: DistrictSubscription }>('/api/alerts/subscriptions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  removeSubscription: (id: number) =>
    apiRequest<{ deleted: boolean; id: number }>(`/api/alerts/subscriptions/${id}`, {
      method: 'DELETE',
    }),

  getAuthorities: () =>
    apiRequest<{ count: number; authorities: AuthorityRecipientRecord[] }>('/api/alerts/authorities'),

  createAuthority: (payload: {
    agency_name: string;
    role_title: string;
    district: string;
    channel: 'email' | 'sms' | 'webhook';
    contact: string;
  }) =>
    apiRequest<{ authority: AuthorityRecipientRecord }>('/api/alerts/authorities', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  removeAuthority: (id: number) =>
    apiRequest<{ deleted: boolean; id: number }>(`/api/alerts/authorities/${id}`, {
      method: 'DELETE',
    }),

  saveThresholds: (config: AlertThresholdSettings) =>
    apiRequest<{ thresholds: AlertThresholdSettings; updated_by: string; updated_at: string }>('/api/alerts/thresholds', {
      method: 'POST',
      body: JSON.stringify({ config }),
    }),

  getLiveNews: (topic: 'all' | 'flood' | 'earthquake' = 'all') =>
    apiRequest<LiveNewsResponse>(`/api/news/live?topic=${encodeURIComponent(topic)}`),
};

export interface LiveNewsArticle {
  id: string;
  title: string;
  source: string;
  url: string;
  published_at_utc: string;
  published_at_ist: string;
}

export interface LiveNewsResponse {
  status: 'LIVE' | 'UNAVAILABLE';
  topic: string;
  feed_source: string;
  fetched_at_ist: string;
  count: number;
  message?: string;
  articles: LiveNewsArticle[];
}

export type AlertCategoryType = 'Flood' | 'Earthquake' | 'Meteorological';
export type AlertSeverityType = 'Information' | 'Advisory' | 'Warning' | 'Critical';
export type AlertLifecycleState = 'ACTIVE' | 'RECENT' | 'RESOLVED';

export interface BackendAlertRecord {
  id: number;
  alert_code: string;
  category: AlertCategoryType;
  district: string;
  location: string;
  severity: AlertSeverityType;
  state: AlertLifecycleState;
  triggering_condition: string;
  observation_summary: string;
  data_source: string;
  official_ref?: string;
  event_timestamp: string;
  freshness_status: 'LIVE' | 'HISTORICAL' | 'DELAYED' | 'SIMULATED_TEST';
  data_quality_notes?: string;
  verification_status: 'UNVERIFIED_CANDIDATE' | 'PENDING_REVIEW' | 'VERIFIED_APPROVED' | 'REJECTED';
  verified_by?: string | null;
  delivery_status: 'NOT_DISPATCHED' | 'SIMULATED_TEST' | 'DISPATCHED' | 'PROVIDER_UNCONFIGURED' | 'FAILED';
  audience: string;
  safety_guidance: string;
  dedupe_key: string;
  is_simulated_test: boolean;
  created_at: string;
  updated_at: string;
  resolved_at?: string | null;
}

export interface BackendAlertAuditLog {
  id: number;
  alert_id: number | null;
  alert_code: string | null;
  action: string;
  actor: string;
  details: string;
  created_at: string;
}

export interface AlertThresholdSettings {
  flood: {
    rainfall1hWarningMm: number;
    rainfall6hWarningMm: number;
    rainfall24hAdvisoryMm: number;
    rainfall24hWarningMm: number;
    rainfall24hCriticalMm: number;
    useStationCwcThresholds: boolean;
    dischargeSurgeRatePct: number;
    maxTelemetryAgeHours: number;
  };
  earthquake: {
    minAdvisoryMagnitude: number;
    minWarningMagnitude: number;
    minCriticalMagnitude: number;
    maxDistanceKm: number;
  };
}

export interface AlertCandidateInput {
  category: AlertCategoryType;
  district: string;
  location: string;
  severity: AlertSeverityType;
  state?: AlertLifecycleState;
  triggering_condition: string;
  observation_summary: string;
  data_source: string;
  official_ref?: string;
  event_timestamp: string;
  freshness_status: 'LIVE' | 'HISTORICAL' | 'DELAYED' | 'SIMULATED_TEST';
  data_quality_notes?: string;
  audience?: string;
  safety_guidance: string;
  dedupe_key: string;
  is_simulated_test?: boolean;
}

export interface AlertProviderChannelStatus {
  configured: boolean;
  label: string;
  status: 'CONFIGURED' | 'NOT_CONFIGURED';
  detail: string;
}

export interface AlertProvidersStatus {
  email: AlertProviderChannelStatus;
  sms: AlertProviderChannelStatus;
  webhook: AlertProviderChannelStatus;
}

export interface DistrictSubscription {
  id: number;
  subscriber_label: string;
  channel: 'email' | 'sms';
  masked_contact: string;
  districts: string[];
  categories: string[];
  opt_in_confirmed: boolean;
  is_active: boolean;
  created_at: string;
}

export interface AuthorityRecipientRecord {
  id: number;
  agency_name: string;
  role_title: string;
  district: string;
  channel: string;
  masked_contact: string;
  is_authorized: boolean;
  created_at: string;
}

export function formatCompassDirection(deg: number | null | undefined): string {
  if (deg === null || deg === undefined || Number.isNaN(deg)) return 'Unavailable';
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const idx = Math.round(((deg % 360) + 360) % 360 / 22.5) % 16;
  return `${dirs[idx]} (${Math.round(deg)}°)`;
}

export async function fetchLiveDistrictWeather(
  districtName: string,
  latitude: number,
  longitude: number
): Promise<BackendWeatherObs | null> {
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
      `&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_direction_10m,surface_pressure` +
      `&hourly=precipitation&forecast_days=1&timezone=Asia%2FKolkata`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const payload = await res.json();
    const current = payload?.current || {};
    const hourly: number[] = Array.isArray(payload?.hourly?.precipitation) ? payload.hourly.precipitation : [];
    const rain24 = hourly.slice(0, 24).reduce((acc, v) => acc + (Number(v) || 0), 0);
    const observedTime = current.time
      ? `${String(current.time).replace('T', ' ')} IST`
      : new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST';

    return {
      district: districtName,
      latitude,
      longitude,
      temperature_c: current.temperature_2m ?? null,
      precipitation_mm: current.precipitation ?? null,
      rain_24h_forecast_mm: Number(rain24.toFixed(2)),
      wind_speed_kmh: current.wind_speed_10m ?? null,
      wind_direction_deg: current.wind_direction_10m ?? null,
      pressure_hpa: current.surface_pressure ?? null,
      humidity_pct: current.relative_humidity_2m ?? null,
      observed_at: observedTime,
      provider: 'Open-Meteo API (Live Telemetry)',
    };
  } catch {
    return null;
  }
}

