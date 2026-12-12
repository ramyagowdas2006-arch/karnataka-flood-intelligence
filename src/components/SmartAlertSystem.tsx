import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import {
  Bell,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Send,
  Users,
  Building2,
  Sliders,
  History,
  Activity,
  Waves,
  RefreshCw,
  Search,
  Lock,
  ExternalLink,
  Mail,
  MessageSquare,
  Webhook,
  FlaskConical,
  Trash2,
  FileCheck2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  RainfallStation,
  RiverStation,
  EarthquakeEvent,
  DemoSimulationState,
  AuthUser,
} from '../types';
import { KARNATAKA_DISTRICTS, COASTAL_DISTRICTS } from '../data/karnatakaDistricts';
import {
  backendApi,
  BackendAlertRecord,
  BackendAlertAuditLog,
  AlertThresholdSettings,
  AlertProvidersStatus,
  DistrictSubscription,
  AuthorityRecipientRecord,
  BackendWeatherObs,
  getStoredJwtToken,
  setStoredJwtToken,
} from '../services/backendApi';
import {
  DEFAULT_ALERT_THRESHOLDS,
  runFloodAlertEngine,
  runEarthquakeAlertEngine,
} from '../services/alertEngine';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

interface SmartAlertSystemProps {
  rainfallStations: RainfallStation[];
  riverStations: RiverStation[];
  earthquakes?: EarthquakeEvent[];
  selectedDistrict: string;
  currentUser?: AuthUser | null;
  demoSimulation?: DemoSimulationState | null;
}

type CentreViewTab = 'centre' | 'engines' | 'subscriptions' | 'history';
type LifecycleFilter = 'ALL' | 'ACTIVE' | 'RECENT' | 'RESOLVED';

export const SmartAlertSystem: React.FC<SmartAlertSystemProps> = ({
  rainfallStations,
  riverStations,
  earthquakes = [],
  selectedDistrict,
  currentUser,
  demoSimulation,
}) => {
  const [viewTab, setViewTab] = useState<CentreViewTab>('centre');
  const [lifecycleFilter, setLifecycleFilter] = useState<LifecycleFilter>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'Flood' | 'Earthquake' | 'Meteorological'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedAlertId, setExpandedAlertId] = useState<number | null>(null);

  // Persisted SQLite Data State
  const [alerts, setAlerts] = useState<BackendAlertRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<BackendAlertAuditLog[]>([]);
  const [thresholds, setThresholds] = useState<AlertThresholdSettings>(DEFAULT_ALERT_THRESHOLDS);
  const [providers, setProviders] = useState<AlertProvidersStatus | null>(null);
  const [subscriptions, setSubscriptions] = useState<DistrictSubscription[]>([]);
  const [authorities, setAuthorities] = useState<AuthorityRecipientRecord[]>([]);
  const [liveWeather, setLiveWeather] = useState<BackendWeatherObs[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusBanner, setStatusBanner] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  // Operator JWT Authorization state
  const [hasJwt, setHasJwt] = useState<boolean>(Boolean(getStoredJwtToken()));
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authEmail, setAuthEmail] = useState(currentUser?.email || 'operator@karnataka-disaster.gov.in');
  const [authPassword, setAuthPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Public District Subscription Form
  const [subLabel, setSubLabel] = useState('');
  const [subChannel, setSubChannel] = useState<'email' | 'sms'>('email');
  const [subContact, setSubContact] = useState('');
  const [subDistricts, setSubDistricts] = useState<string[]>(
    selectedDistrict !== 'All districts' && selectedDistrict !== 'Coastal Karnataka'
      ? [selectedDistrict]
      : ['Dakshina Kannada', 'Udupi', 'Uttara Kannada']
  );
  const [subCategories, setSubCategories] = useState<string[]>(['Flood', 'Earthquake']);
  const [subOptIn, setSubOptIn] = useState(false);

  // Authority Recipient Form
  const [authAgency, setAuthAgency] = useState('');
  const [authRoleTitle, setAuthRoleTitle] = useState('District Emergency Duty Officer');
  const [authDist, setAuthDist] = useState('Dakshina Kannada');
  const [authChan, setAuthChan] = useState<'email' | 'sms' | 'webhook'>('email');
  const [authContact, setAuthContact] = useState('');

  // Simulated Dry-Run Event Builder
  const [simDistrict, setSimDistrict] = useState('Dakshina Kannada');
  const [simHazard, setSimHazard] = useState<'Flood' | 'Earthquake'>('Flood');
  const [simSeverity, setSimSeverity] = useState<'Advisory' | 'Warning' | 'Critical'>('Warning');

  const loadAlertCentreData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [alertData, subData, authData, weatherData] = await Promise.all([
        backendApi.getAlerts(),
        backendApi.getSubscriptions(),
        backendApi.getAuthorities(),
        backendApi.getLiveWeather().catch(() => ({ observations: [] })),
      ]);
      setAlerts(alertData.alerts || []);
      setAuditLogs(alertData.audit_logs || []);
      if (alertData.thresholds && alertData.thresholds.flood) {
        setThresholds(alertData.thresholds);
      }
      setProviders(alertData.providers || null);
      setSubscriptions(subData.subscriptions || []);
      setAuthorities(authData.authorities || []);
      setLiveWeather(weatherData.observations || []);
    } catch (err: any) {
      setStatusBanner({ type: 'err', text: err.message || 'Unable to load Alert Centre records.' });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAlertCentreData();
  }, [loadAlertCentreData]);

  // Run Flood & Earthquake Alert Engines locally on active datasets
  const floodEvaluation = useMemo(
    () => runFloodAlertEngine(rainfallStations, riverStations, thresholds, liveWeather),
    [rainfallStations, riverStations, thresholds, liveWeather]
  );

  const earthquakeEvaluation = useMemo(
    () => runEarthquakeAlertEngine(earthquakes, thresholds),
    [earthquakes, thresholds]
  );

  const filteredAlerts = useMemo(() => {
    return alerts.filter((a) => {
      if (lifecycleFilter !== 'ALL' && a.state !== lifecycleFilter) return false;
      if (categoryFilter !== 'ALL' && a.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          a.alert_code.toLowerCase().includes(q) ||
          a.district.toLowerCase().includes(q) ||
          a.location.toLowerCase().includes(q) ||
          a.triggering_condition.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [alerts, lifecycleFilter, categoryFilter, searchQuery]);

  const counts = useMemo(
    () => ({
      active: alerts.filter((a) => a.state === 'ACTIVE').length,
      recent: alerts.filter((a) => a.state === 'RECENT').length,
      resolved: alerts.filter((a) => a.state === 'RESOLVED').length,
      pendingReview: alerts.filter(
        (a) => a.verification_status === 'PENDING_REVIEW' || a.verification_status === 'UNVERIFIED_CANDIDATE'
      ).length,
      verified: alerts.filter((a) => a.verification_status === 'VERIFIED_APPROVED').length,
      dispatched: alerts.filter((a) => a.delivery_status === 'DISPATCHED').length,
    }),
    [alerts]
  );

  const alertChartData = useMemo(() => {
    const categories = ['Flood', 'Earthquake', 'Meteorological'] as const;
    return {
      labels: ['Flood', 'Earthquake', 'Meteorological'],
      datasets: [
        {
          label: 'Active',
          data: categories.map((c) => alerts.filter((a) => a.category === c && a.state === 'ACTIVE').length),
          backgroundColor: 'rgba(248, 113, 113, 0.78)',
          borderRadius: 6,
        },
        {
          label: 'Recent',
          data: categories.map((c) => alerts.filter((a) => a.category === c && a.state === 'RECENT').length),
          backgroundColor: 'rgba(251, 191, 36, 0.75)',
          borderRadius: 6,
        },
        {
          label: 'Resolved',
          data: categories.map((c) => alerts.filter((a) => a.category === c && a.state === 'RESOLVED').length),
          backgroundColor: 'rgba(45, 212, 191, 0.75)',
          borderRadius: 6,
        },
      ],
    };
  }, [alerts]);

  const workflowStages = [
    { step: '01', title: 'Data Collection', stat: `${rainfallStations.length + riverStations.length} gauges · ${earthquakes.length} seismic` },
    { step: '02', title: 'Validation', stat: `${floodEvaluation.checks.missingObservationsCount} missing flagged` },
    { step: '03', title: 'Threshold Check', stat: `${floodEvaluation.candidates.length + earthquakeEvaluation.candidates.length} candidates` },
    { step: '04', title: 'Alert Creation', stat: `${counts.active + counts.recent} active/recent` },
    { step: '05', title: 'Officer Verification', stat: `${counts.verified} approved` },
    { step: '06', title: 'Delivery Gateway', stat: providers?.webhook.configured || providers?.email.configured || providers?.sms.configured ? 'Provider Ready' : 'Not Configured' },
    { step: '07', title: 'Audit History', stat: `${auditLogs.length} audit entries` },
  ];

  const handleJwtLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      const res = await backendApi.login(authEmail, authPassword);
      setHasJwt(true);
      setShowAuthModal(false);
      setAuthPassword('');
      setStatusBanner({
        type: 'ok',
        text: `Authorized officer session active for ${res.user.full_name} (${res.user.role}).`,
      });
    } catch (err: any) {
      setStatusBanner({ type: 'err', text: err.message || 'Officer JWT login failed.' });
    } finally {
      setAuthBusy(false);
    }
  };

  const ensureOperatorAuth = (): boolean => {
    if (!getStoredJwtToken()) {
      setHasJwt(false);
      setShowAuthModal(true);
      setStatusBanner({
        type: 'warn',
        text: 'Officer authentication (JWT) is required before verifying, resolving, configuring thresholds, or dispatching alerts.',
      });
      return false;
    }
    return true;
  };

  const handleScanEnginesAndQueue = async () => {
    const combined = [...floodEvaluation.candidates, ...earthquakeEvaluation.candidates];
    if (combined.length === 0) {
      setStatusBanner({
        type: 'ok',
        text: 'Engines scanned all stations & seismic feeds: no new threshold breaches detected.',
      });
      return;
    }
    try {
      const res = await backendApi.createAlertCandidates(combined, 'Flood & Earthquake Alert Engines');
      await loadAlertCentreData();
      setStatusBanner({
        type: 'ok',
        text: `Engine scan complete: ${res.created_count} new alert candidate(s) queued for verification, ${res.suppressed_count} duplicate(s) suppressed.`,
      });
    } catch (err: any) {
      setStatusBanner({ type: 'err', text: err.message || 'Failed to queue alert candidates.' });
    }
  };

  const handleCreateSimulatedTest = async () => {
    const nowStr = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST';
    const candidate =
      simHazard === 'Flood'
        ? {
            category: 'Flood' as const,
            district: simDistrict,
            location: `${simDistrict} Dry-Run Verification Station`,
            severity: simSeverity,
            state: 'ACTIVE' as const,
            triggering_condition: `SIMULATED DRY-RUN TEST: River discharge +22% surge & 24h rainfall >${thresholds.flood.rainfall24hWarningMm} mm`,
            observation_summary: `Dry-Run Telemetry Check · District: ${simDistrict} · Rainfall & Discharge thresholds simulated cleanly`,
            data_source: 'Simulated Verification Test Harness (Non-Production)',
            official_ref: 'Internal Verification Protocol — Not an Official Emergency Bulletin',
            event_timestamp: nowStr,
            freshness_status: 'SIMULATED_TEST' as const,
            data_quality_notes: 'Simulated dry-run event created explicitly to verify workflow before live provider dispatch.',
            audience: 'Control Room Dry-Run Only',
            safety_guidance: 'TEST SIMULATION ONLY — Do not distribute to public channels.',
            dedupe_key: `SIM|Flood|${simDistrict}|${simSeverity}|${Date.now()}`,
            is_simulated_test: true,
          }
        : {
            category: 'Earthquake' as const,
            district: simDistrict,
            location: `${simDistrict} Seismic Dry-Run Reference`,
            severity: simSeverity,
            state: 'ACTIVE' as const,
            triggering_condition: `SIMULATED DRY-RUN TEST: Post-event M${thresholds.earthquake.minWarningMagnitude.toFixed(1)} seismic verification test`,
            observation_summary: `Dry-Run Magnitude M${thresholds.earthquake.minWarningMagnitude.toFixed(1)} · Depth 10.0 km · Epicentre Verification Drill`,
            data_source: 'Simulated Verification Test Harness (Non-Production)',
            official_ref: 'Internal Seismic Drill — Earthquakes cannot be predicted',
            event_timestamp: nowStr,
            freshness_status: 'SIMULATED_TEST' as const,
            data_quality_notes: 'Simulated seismic notification pipeline test.',
            audience: 'Control Room Dry-Run Only',
            safety_guidance: 'TEST SIMULATION ONLY — Standard Drop, Cover, Hold On preparedness verification.',
            dedupe_key: `SIM|Earthquake|${simDistrict}|${simSeverity}|${Date.now()}`,
            is_simulated_test: true,
          };

    try {
      const res = await backendApi.createAlertCandidates([candidate], 'Dry-Run Test Runner');
      await loadAlertCentreData();
      setViewTab('centre');
      setStatusBanner({
        type: 'ok',
        text: `Created simulated dry-run event (${res.created[0]?.alert_code || 'SIM'}). Safe for officer verification and dry-run dispatch testing.`,
      });
    } catch (err: any) {
      setStatusBanner({ type: 'err', text: err.message });
    }
  };

  const handleVerify = async (alert: BackendAlertRecord, decision: 'APPROVE' | 'REJECT') => {
    if (!ensureOperatorAuth()) return;
    try {
      await backendApi.verifyAlert(alert.id, decision);
      await loadAlertCentreData();
      setStatusBanner({
        type: 'ok',
        text:
          decision === 'APPROVE'
            ? `${alert.alert_code} verified and approved by authorized officer.`
            : `${alert.alert_code} rejected and archived.`,
      });
    } catch (err: any) {
      if (String(err.message).includes('JWT') || String(err.message).includes('401')) {
        setStoredJwtToken(null);
        setHasJwt(false);
        setShowAuthModal(true);
      }
      setStatusBanner({ type: 'err', text: err.message });
    }
  };

  const handleDispatch = async (alert: BackendAlertRecord, testSimulation: boolean) => {
    if (!ensureOperatorAuth()) return;
    try {
      const res = await backendApi.dispatchAlert(alert.id, testSimulation);
      await loadAlertCentreData();
      setStatusBanner({
        type: res.status === 'DISPATCHED' || res.status === 'SIMULATED_TEST' ? 'ok' : 'warn',
        text: res.message,
      });
    } catch (err: any) {
      setStatusBanner({ type: 'err', text: err.message });
    }
  };

  const handleResolve = async (alert: BackendAlertRecord) => {
    if (!ensureOperatorAuth()) return;
    try {
      await backendApi.resolveAlert(alert.id);
      await loadAlertCentreData();
      setStatusBanner({ type: 'ok', text: `${alert.alert_code} marked as RESOLVED.` });
    } catch (err: any) {
      setStatusBanner({ type: 'err', text: err.message });
    }
  };

  const handleSaveThresholds = async () => {
    if (!ensureOperatorAuth()) return;
    try {
      await backendApi.saveThresholds(thresholds);
      await loadAlertCentreData();
      setStatusBanner({
        type: 'ok',
        text: 'Flood & Earthquake alert thresholds saved to SQLite audit log.',
      });
    } catch (err: any) {
      setStatusBanner({ type: 'err', text: err.message });
    }
  };

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await backendApi.createSubscription({
        subscriber_label: subLabel.trim() || 'Karnataka Resident',
        channel: subChannel,
        contact: subContact,
        districts: subDistricts,
        categories: subCategories,
        opt_in_confirmed: subOptIn,
      });
      setSubContact('');
      setSubLabel('');
      setSubOptIn(false);
      await loadAlertCentreData();
      setStatusBanner({
        type: 'ok',
        text: 'District subscription saved with PII contact masking enabled.',
      });
    } catch (err: any) {
      setStatusBanner({ type: 'err', text: err.message });
    }
  };

  const handleRemoveSubscription = async (id: number) => {
    if (!ensureOperatorAuth()) return;
    try {
      await backendApi.removeSubscription(id);
      await loadAlertCentreData();
    } catch (err: any) {
      setStatusBanner({ type: 'err', text: err.message });
    }
  };

  const handleAddAuthority = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureOperatorAuth()) return;
    try {
      await backendApi.createAuthority({
        agency_name: authAgency,
        role_title: authRoleTitle,
        district: authDist,
        channel: authChan,
        contact: authContact,
      });
      setAuthAgency('');
      setAuthContact('');
      await loadAlertCentreData();
      setStatusBanner({ type: 'ok', text: 'Authorized institutional recipient added.' });
    } catch (err: any) {
      setStatusBanner({ type: 'err', text: err.message });
    }
  };

  const handleRemoveAuthority = async (id: number) => {
    if (!ensureOperatorAuth()) return;
    try {
      await backendApi.removeAuthority(id);
      await loadAlertCentreData();
    } catch (err: any) {
      setStatusBanner({ type: 'err', text: err.message });
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header Banner */}
      <section className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium tracking-[0.18em] text-[#5eead4]">
              SMART ALERT &amp; PUBLIC NOTIFICATION SYSTEM
            </div>
            <h1 className="font-display text-2xl font-bold text-white tracking-tight mt-1">
              Karnataka Alert Centre &amp; Verification Workflow
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-3xl mt-1">
              Evaluates verified Flood and Earthquake observations with human-in-the-loop officer approval, duplicate alert suppression, freshness screening, and district-wise notification governance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={loadAlertCentreData}
              className="px-3 py-2 rounded-xl bg-[#07131e] border border-cyan-500/20 text-xs font-semibold text-slate-200 hover:text-white flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#5eead4] ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              onClick={() => (hasJwt ? (setStoredJwtToken(null), setHasJwt(false)) : setShowAuthModal(true))}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer border ${
                hasJwt
                  ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-300'
                  : 'bg-amber-500/10 border-amber-400/35 text-amber-200 hover:bg-amber-500/20'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{hasJwt ? 'Officer JWT Active (Sign Out)' : 'Authorize Officer Session'}</span>
            </button>
          </div>
        </div>

        {/* Demo Mode Sandbox Separation Notice */}
        {demoSimulation?.active && (
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong className="text-amber-300">Demo Mode Isolation Active ({demoSimulation.district}):</strong>{' '}
              Simulated presentation alerts remain sandboxed in Demo Mode and do not write to production SQLite alert tables or trigger external notifications.
            </div>
            <span className="font-mono text-[11px] text-amber-300">SANDBOX ISOLATED</span>
          </div>
        )}

        {/* Status / Feedback Toast */}
        {statusBanner && (
          <div
            className={`p-3 rounded-xl text-xs border flex items-center justify-between gap-3 ${
              statusBanner.type === 'ok'
                ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
                : statusBanner.type === 'warn'
                ? 'bg-amber-500/10 border-amber-400/30 text-amber-200'
                : 'bg-red-500/10 border-red-400/35 text-red-200'
            }`}
          >
            <span>{statusBanner.text}</span>
            <button
              onClick={() => setStatusBanner(null)}
              className="text-[11px] underline opacity-80 hover:opacity-100 cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Sub-navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/[0.08]">
          {[
            { id: 'centre', label: 'Alert Centre', icon: Bell },
            { id: 'engines', label: 'Flood & Seismic Engines', icon: Sliders },
            { id: 'subscriptions', label: 'District Subscriptions & Providers', icon: Users },
            { id: 'history', label: 'Alert History & Audit Log', icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = viewTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setViewTab(tab.id as CentreViewTab)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-cyan-500 text-slate-950 font-bold'
                    : 'bg-[#07131e] text-slate-300 hover:text-white border border-cyan-500/15'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 7-Stage Notification Workflow Pipeline */}
      <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        {workflowStages.map((wf) => (
          <div key={wf.step} className="glass-panel rounded-xl p-3 space-y-1">
            <div className="text-[11px] font-mono text-[#5eead4]">{wf.step}</div>
            <div className="text-xs font-bold text-white leading-tight">{wf.title}</div>
            <div className="text-[11px] text-slate-400 tabular-nums">{wf.stat}</div>
          </div>
        ))}
      </section>

      {/* TAB 1: ALERT CENTRE */}
      {viewTab === 'centre' && (
        <div className="space-y-6">
          {/* Summary KPI Strip + Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 grid grid-cols-2 gap-3">
              {[
                { label: 'Active Alerts', val: counts.active, color: 'text-red-400' },
                { label: 'Recent Alerts', val: counts.recent, color: 'text-amber-300' },
                { label: 'Resolved Alerts', val: counts.resolved, color: 'text-[#5eead4]' },
                { label: 'Awaiting Officer Review', val: counts.pendingReview, color: 'text-sky-300' },
              ].map((kpi) => (
                <div key={kpi.label} className="glass-panel rounded-2xl p-4 flex flex-col justify-between">
                  <div className="text-xs text-slate-400">{kpi.label}</div>
                  <div className={`text-3xl font-mono font-bold tabular-nums mt-2 ${kpi.color}`}>
                    {kpi.val}
                  </div>
                </div>
              ))}
            </div>

            <div className="lg:col-span-7 glass-panel rounded-2xl p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-white">Alert Volume by Hazard &amp; Lifecycle</h2>
                  <p className="text-xs text-slate-400">Stored SQLite records across Flood, Earthquake, and Weather engines</p>
                </div>
                <button
                  onClick={handleScanEnginesAndQueue}
                  className="px-3 py-1.5 rounded-lg bg-[#6ee7b7] hover:bg-[#5eead4] text-[#031214] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>Evaluate Feeds &amp; Queue</span>
                </button>
              </div>
              <div className="h-[150px] mt-3">
                <Bar
                  data={alertChartData}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                      legend: { labels: { color: '#cbd5e1', font: { size: 11 } } },
                    },
                    scales: {
                      x: { ticks: { color: '#94a3b8', font: { size: 11 } }, grid: { color: 'rgba(148,163,184,0.08)' } },
                      y: { beginAtZero: true, ticks: { color: '#94a3b8', stepSize: 1 }, grid: { color: 'rgba(148,163,184,0.08)' } },
                    },
                  }}
                />
              </div>
            </div>
          </div>

          {/* Filters */}
          <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', 'ACTIVE', 'RECENT', 'RESOLVED'] as LifecycleFilter[]).map((st) => (
                <button
                  key={st}
                  onClick={() => setLifecycleFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    lifecycleFilter === st
                      ? 'bg-cyan-500 text-slate-950 font-bold'
                      : 'bg-[#07131e] text-slate-300 border border-white/10'
                  }`}
                >
                  {st}
                </button>
              ))}
              <span className="text-slate-600 mx-1">|</span>
              {(['ALL', 'Flood', 'Earthquake', 'Meteorological'] as const).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-white/15 text-white border border-[#5eead4]/50'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter district, code, condition..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#06101c] border border-white/10 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#5eead4]"
              />
            </div>
          </div>

          {/* Alert List */}
          <div className="space-y-3">
            {filteredAlerts.length === 0 ? (
              <div className="glass-panel rounded-2xl p-8 text-center text-xs text-slate-400">
                No alert records match the selected filter. Run &ldquo;Evaluate Feeds &amp; Queue&rdquo; or create a dry-run test event in the Engines tab.
              </div>
            ) : (
              filteredAlerts.map((alert) => {
                const isExpanded = expandedAlertId === alert.id;
                const sevColor =
                  alert.severity === 'Critical'
                    ? 'text-red-400'
                    : alert.severity === 'Warning'
                    ? 'text-amber-300'
                    : alert.severity === 'Advisory'
                    ? 'text-[#5eead4]'
                    : 'text-sky-300';

                return (
                  <div key={alert.id} className="glass-panel rounded-2xl p-5 space-y-3">
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-white">{alert.alert_code}</span>
                          <span className="text-slate-500">·</span>
                          <span className="font-semibold text-[#5eead4]">{alert.category}</span>
                          <span className="text-slate-500">·</span>
                          <span className={`font-mono font-bold ${sevColor}`}>{alert.severity.toUpperCase()}</span>
                          <span className="text-slate-500">·</span>
                          <span className="font-mono text-slate-300">{alert.state}</span>
                          {alert.is_simulated_test && (
                            <span className="font-mono text-[11px] text-amber-300">
                              [DRY-RUN SIMULATION]
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-bold text-white">
                          {alert.district} — {alert.location}
                        </h3>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          <strong className="text-slate-200">Triggered Condition:</strong> {alert.triggering_condition}
                        </p>
                      </div>

                      <div className="text-left lg:text-right text-[11px] font-mono space-y-1 shrink-0">
                        <div className="text-slate-300">
                          Freshness:{' '}
                          <span
                            className={
                              alert.freshness_status === 'LIVE'
                                ? 'text-emerald-300 font-bold'
                                : 'text-amber-300 font-bold'
                            }
                          >
                            {alert.freshness_status}
                          </span>
                        </div>
                        <div className="text-slate-300">
                          Verification:{' '}
                          <span
                            className={
                              alert.verification_status === 'VERIFIED_APPROVED'
                                ? 'text-emerald-300 font-bold'
                                : alert.verification_status === 'REJECTED'
                                ? 'text-red-400 font-bold'
                                : 'text-amber-300 font-bold'
                            }
                          >
                            {alert.verification_status}
                          </span>
                        </div>
                        <div className="text-slate-400">
                          Delivery: <span className="text-cyan-300">{alert.delivery_status}</span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-2 border-t border-white/[0.06] text-[11px] text-slate-400">
                      <div>
                        <span className="text-slate-500">Data Source:</span>{' '}
                        <span className="text-slate-200">{alert.data_source}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Event Time:</span>{' '}
                        <span className="text-slate-200 tabular-nums">{alert.event_timestamp}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Verified By:</span>{' '}
                        <span className="text-slate-200">{alert.verified_by || 'Pending Officer Review'}</span>
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                      <div className="flex flex-wrap items-center gap-2">
                        {alert.verification_status !== 'VERIFIED_APPROVED' &&
                          alert.verification_status !== 'REJECTED' && (
                            <>
                              <button
                                onClick={() => handleVerify(alert, 'APPROVE')}
                                className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Verify &amp; Approve</span>
                              </button>
                              <button
                                onClick={() => handleVerify(alert, 'REJECT')}
                                className="px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-400/30 text-red-300 text-xs font-semibold cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}

                        {alert.verification_status === 'VERIFIED_APPROVED' && alert.state !== 'RESOLVED' && (
                          <>
                            <button
                              onClick={() => handleDispatch(alert, true)}
                              className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <FlaskConical className="w-3.5 h-3.5" />
                              <span>Run Simulated Dry-Run</span>
                            </button>
                            {!alert.is_simulated_test && (
                              <button
                                onClick={() => handleDispatch(alert, false)}
                                className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>Dispatch to Configured Provider</span>
                              </button>
                            )}
                          </>
                        )}

                        {alert.state !== 'RESOLVED' && (
                          <button
                            onClick={() => handleResolve(alert)}
                            className="px-3 py-1.5 rounded-lg bg-[#07131e] hover:bg-white/10 border border-white/15 text-slate-300 text-xs font-medium cursor-pointer"
                          >
                            Mark Resolved
                          </button>
                        )}
                      </div>

                      <button
                        onClick={() => setExpandedAlertId(isExpanded ? null : alert.id)}
                        className="text-xs text-[#5eead4] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>{isExpanded ? 'Hide Structured Packet' : 'Inspect Structured Message Packet'}</span>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    {/* Structured 8-field Public Alert Message Packet */}
                    {isExpanded && (
                      <div className="mt-2 p-4 rounded-xl bg-[#050d17] border border-cyan-500/20 text-xs space-y-2">
                        <div className="font-bold text-[#5eead4] uppercase tracking-wider text-[11px]">
                          Structured CAP Alert Message Packet
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          <div><span className="text-slate-400">Alert Type:</span> <span className="text-white">{alert.category} — {alert.severity}</span></div>
                          <div><span className="text-slate-400">District &amp; Location:</span> <span className="text-white">{alert.district} ({alert.location})</span></div>
                          <div className="md:col-span-2"><span className="text-slate-400">Observation:</span> <span className="text-slate-200">{alert.observation_summary}</span></div>
                          <div className="md:col-span-2"><span className="text-slate-400">Reason for Alert:</span> <span className="text-slate-200">{alert.triggering_condition}</span></div>
                          <div><span className="text-slate-400">Timestamp:</span> <span className="text-slate-200">{alert.event_timestamp}</span></div>
                          <div><span className="text-slate-400">Source:</span> <span className="text-slate-200">{alert.data_source}</span></div>
                          <div className="md:col-span-2"><span className="text-slate-400">Recommended Safety Information:</span> <span className="text-emerald-200">{alert.safety_guidance}</span></div>
                          <div className="md:col-span-2 flex flex-wrap items-center gap-1.5">
                            <span className="text-slate-400">Official Reference:</span>
                            {alert.official_ref && alert.official_ref.startsWith('http') ? (
                              <a
                                href={alert.official_ref}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#5eead4] hover:underline inline-flex items-center gap-1"
                              >
                                <span>{alert.official_ref}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ) : (
                              <span className="text-slate-300">{alert.official_ref || 'IMD / CWC / USGS Catalog'}</span>
                            )}
                          </div>
                        </div>
                        {alert.data_quality_notes && (
                          <div className="pt-2 border-t border-white/[0.06] text-[11px] text-amber-200">
                            Quality &amp; Freshness Note: {alert.data_quality_notes}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: FLOOD & EARTHQUAKE ALERT ENGINES */}
      {viewTab === 'engines' && (
        <div className="space-y-6">
          {/* Diagnostic Telemetry Quality Checks */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Flood Engine Validation Summary */}
            <div className="glass-panel rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Waves className="w-4 h-4 text-[#5eead4]" />
                  <span>Flood Alert Engine — Quality &amp; Threshold Scan</span>
                </div>
                <span className="font-mono text-xs text-amber-300">{floodEvaluation.checks.freshness}</span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#050d17] border border-white/10">
                  <div className="text-slate-400">Data Freshness</div>
                  <div className="font-mono font-bold text-white mt-0.5">
                    {floodEvaluation.checks.freshness}
                    {floodEvaluation.checks.ageHours !== null ? ` (${floodEvaluation.checks.ageHours}h)` : ''}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#050d17] border border-white/10">
                  <div className="text-slate-400">Missing Observations</div>
                  <div className="font-mono font-bold text-amber-300 mt-0.5 tabular-nums">
                    {floodEvaluation.checks.missingObservationsCount} streams
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#050d17] border border-white/10">
                  <div className="text-slate-400">Sudden Discharge Surges</div>
                  <div className="font-mono font-bold text-[#5eead4] mt-0.5 tabular-nums">
                    {floodEvaluation.checks.suddenChangesDetected} stations
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#050d17] border border-white/10">
                  <div className="text-slate-400">Threshold Breaches</div>
                  <div className="font-mono font-bold text-red-400 mt-0.5 tabular-nums">
                    {floodEvaluation.breachedCount} districts
                  </div>
                </div>
              </div>

              {floodEvaluation.checks.qualityNotes.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/25 text-[11px] text-amber-100 space-y-1">
                  {floodEvaluation.checks.qualityNotes.map((note, idx) => (
                    <div key={idx}>• {note}</div>
                  ))}
                </div>
              )}

              <button
                onClick={handleScanEnginesAndQueue}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#6ee7b7] to-[#2dd4bf] text-[#031214] font-bold text-xs cursor-pointer"
              >
                Queue Deduplicated Flood &amp; Seismic Candidates for Review ({floodEvaluation.candidates.length + earthquakeEvaluation.candidates.length})
              </button>
            </div>

            {/* Earthquake Alert Engine + Dry-Run Test Generator */}
            <div className="glass-panel rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Activity className="w-4 h-4 text-[#5eead4]" />
                  <span>Earthquake Alert Engine (USGS / NCS Feed)</span>
                </div>
                <span className="font-mono text-xs text-[#5eead4]">POST-EVENT ONLY</span>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Monitors verified seismic events ({earthquakes.length} catalog records loaded). Displays magnitude, epicentre, depth, event time, source, and processing status. <strong className="text-white">Does not claim earthquake prediction.</strong>
              </p>

              <div className="p-3 rounded-xl bg-[#050d17] border border-white/10 text-xs flex justify-between">
                <span className="text-slate-400">Recent Events Meeting M{thresholds.earthquake.minAdvisoryMagnitude.toFixed(1)}+ / {thresholds.earthquake.maxDistanceKm} km:</span>
                <span className="font-mono font-bold text-[#5eead4] tabular-nums">{earthquakeEvaluation.candidates.length}</span>
              </div>

              {/* Safe Simulated Dry-Run Event Creator */}
              <div className="pt-3 border-t border-white/[0.08] space-y-3">
                <div className="text-xs font-bold text-white flex items-center gap-1.5">
                  <FlaskConical className="w-3.5 h-3.5 text-amber-300" />
                  <span>Create Simulated Dry-Run Test Alert (Safe Pipeline Verification)</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={simDistrict}
                    onChange={(e) => setSimDistrict(e.target.value)}
                    className="px-2.5 py-2 rounded-lg bg-[#06101c] border border-white/15 text-xs text-white"
                  >
                    {KARNATAKA_DISTRICTS.map((d) => (
                      <option key={d.id} value={d.name}>{d.name}</option>
                    ))}
                  </select>
                  <select
                    value={simHazard}
                    onChange={(e) => setSimHazard(e.target.value as 'Flood' | 'Earthquake')}
                    className="px-2.5 py-2 rounded-lg bg-[#06101c] border border-white/15 text-xs text-white"
                  >
                    <option value="Flood">Flood Test</option>
                    <option value="Earthquake">Earthquake Test</option>
                  </select>
                  <select
                    value={simSeverity}
                    onChange={(e) => setSimSeverity(e.target.value as 'Advisory' | 'Warning' | 'Critical')}
                    className="px-2.5 py-2 rounded-lg bg-[#06101c] border border-white/15 text-xs text-white"
                  >
                    <option value="Advisory">Advisory</option>
                    <option value="Warning">Warning</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
                <button
                  onClick={handleCreateSimulatedTest}
                  className="w-full py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 text-xs font-semibold cursor-pointer"
                >
                  Generate Simulated Dry-Run Event
                </button>
              </div>
            </div>
          </div>

          {/* Configurable Grounded Threshold Rules */}
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-white">Configurable Source-Grounded Thresholds</h2>
                <p className="text-xs text-slate-400">
                  Anchored to IMD 24-hour rainfall classifications (64.5 / 115.5 / 204.4 mm), station-specific CWC river warning levels, and USGS magnitude scales.
                </p>
              </div>
              <button
                onClick={handleSaveThresholds}
                className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Save Thresholds (JWT Protected)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400 block">1h Rain Warning (mm/h)</span>
                <input
                  type="number"
                  step="0.5"
                  value={thresholds.flood.rainfall1hWarningMm}
                  onChange={(e) =>
                    setThresholds((p) => ({ ...p, flood: { ...p.flood, rainfall1hWarningMm: Number(e.target.value) } }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#06101c] border border-white/15 text-white font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 block">24h IMD Warning (mm)</span>
                <input
                  type="number"
                  step="0.5"
                  value={thresholds.flood.rainfall24hWarningMm}
                  onChange={(e) =>
                    setThresholds((p) => ({ ...p, flood: { ...p.flood, rainfall24hWarningMm: Number(e.target.value) } }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#06101c] border border-white/15 text-white font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 block">Discharge Surge Rate (%)</span>
                <input
                  type="number"
                  step="1"
                  value={thresholds.flood.dischargeSurgeRatePct}
                  onChange={(e) =>
                    setThresholds((p) => ({ ...p, flood: { ...p.flood, dischargeSurgeRatePct: Number(e.target.value) } }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#06101c] border border-white/15 text-white font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 block">Seismic Warning Mag (M)</span>
                <input
                  type="number"
                  step="0.1"
                  value={thresholds.earthquake.minWarningMagnitude}
                  onChange={(e) =>
                    setThresholds((p) => ({
                      ...p,
                      earthquake: { ...p.earthquake, minWarningMagnitude: Number(e.target.value) },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#06101c] border border-white/15 text-white font-mono"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DISTRICT SUBSCRIPTIONS, AUTHORITY RECIPIENTS & PROVIDERS */}
      {viewTab === 'subscriptions' && (
        <div className="space-y-6">
          {/* Delivery Provider Readiness Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { key: 'email' as const, icon: Mail, info: providers?.email },
              { key: 'sms' as const, icon: MessageSquare, info: providers?.sms },
              { key: 'webhook' as const, icon: Webhook, info: providers?.webhook },
            ].map((item) => {
              const Icon = item.icon;
              const configured = Boolean(item.info?.configured);
              return (
                <div key={item.key} className="glass-panel rounded-2xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-bold text-white">
                      <Icon className="w-4 h-4 text-[#5eead4]" />
                      <span>{item.info?.label || item.key.toUpperCase()}</span>
                    </div>
                    <span
                      className={`font-mono text-[11px] font-bold ${
                        configured ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {configured ? 'CONFIGURED' : 'NOT CONFIGURED'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    {item.info?.detail || 'Server environment credentials not yet configured.'}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Opt-In Public District Subscription Form */}
            <form onSubmit={handleSubscribe} className="lg:col-span-5 glass-panel rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Users className="w-4 h-4 text-[#5eead4]" />
                <span>Public Opt-In District Notifications</span>
              </div>

              <div className="space-y-2">
                <label className="text-xs text-slate-300 block">Subscriber Name / Label</label>
                <input
                  type="text"
                  value={subLabel}
                  onChange={(e) => setSubLabel(e.target.value)}
                  placeholder="e.g. Mangaluru Coastal Resident"
                  className="w-full px-3 py-2 rounded-lg bg-[#06101c] border border-white/15 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSubChannel('email')}
                  className={`py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                    subChannel === 'email' ? 'bg-cyan-500/20 border-[#5eead4] text-white' : 'bg-[#06101c] border-white/10 text-slate-400'
                  }`}
                >
                  Email Alerts
                </button>
                <button
                  type="button"
                  onClick={() => setSubChannel('sms')}
                  className={`py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                    subChannel === 'sms' ? 'bg-cyan-500/20 border-[#5eead4] text-white' : 'bg-[#06101c] border-white/10 text-slate-400'
                  }`}
                >
                  SMS Alerts
                </button>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300 block">
                  {subChannel === 'email' ? 'Email Address (Stored Masked + Hashed)' : 'Mobile Number (Stored Masked + Hashed)'}
                </label>
                <input
                  type={subChannel === 'email' ? 'email' : 'tel'}
                  value={subContact}
                  onChange={(e) => setSubContact(e.target.value)}
                  placeholder={subChannel === 'email' ? 'resident@example.com' : '+919876543210'}
                  required
                  className="w-full px-3 py-2 rounded-lg bg-[#06101c] border border-white/15 text-xs text-white"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Select Karnataka Districts ({subDistricts.length})</span>
                  <button
                    type="button"
                    onClick={() => setSubDistricts([...COASTAL_DISTRICTS])}
                    className="text-[11px] text-[#5eead4] hover:underline cursor-pointer"
                  >
                    Coastal 3 Quick-Select
                  </button>
                </div>
                <div className="max-h-36 overflow-y-auto grid grid-cols-2 gap-1 p-2 rounded-lg bg-[#06101c] border border-white/10 text-[11px]">
                  {KARNATAKA_DISTRICTS.map((d) => {
                    const checked = subDistricts.includes(d.name);
                    return (
                      <label key={d.id} className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSubDistricts((prev) =>
                              checked ? prev.filter((x) => x !== d.name) : [...prev, d.name]
                            )
                          }
                        />
                        <span>{d.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-4 text-xs text-slate-300">
                {['Flood', 'Earthquake', 'Meteorological'].map((cat) => (
                  <label key={cat} className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={subCategories.includes(cat)}
                      onChange={() =>
                        setSubCategories((prev) =>
                          prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
                        )
                      }
                    />
                    <span>{cat}</span>
                  </label>
                ))}
              </div>

              <label className="flex items-start gap-2 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={subOptIn}
                  onChange={(e) => setSubOptIn(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I explicitly opt in to receive verified disaster intelligence alerts for the selected Karnataka districts.
                </span>
              </label>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#6ee7b7] to-[#2dd4bf] text-[#031214] font-bold text-xs cursor-pointer"
              >
                Save District Subscription
              </button>
            </form>

            {/* Active Masked Subscriptions + Authorized Authorities */}
            <div className="lg:col-span-7 space-y-5">
              <div className="glass-panel rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">Opt-In Subscriber Directory (PII Masked)</h3>
                  <span className="font-mono text-xs text-[#5eead4]">{subscriptions.length} active</span>
                </div>
                {subscriptions.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[#050d17] text-xs text-slate-400">
                    No public subscribers enrolled yet. Subscriptions store only masked identifiers and SHA-256 contact hashes.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-white/10 rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#06101c] text-slate-400 border-b border-white/10">
                        <tr>
                          <th className="py-2 px-3">Subscriber</th>
                          <th className="py-2 px-3">Masked Contact</th>
                          <th className="py-2 px-3">Districts</th>
                          <th className="py-2 px-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {subscriptions.map((s) => (
                          <tr key={s.id}>
                            <td className="py-2 px-3 text-white font-medium">{s.subscriber_label}</td>
                            <td className="py-2 px-3 font-mono text-slate-300">
                              {s.channel.toUpperCase()}: {s.masked_contact}
                            </td>
                            <td className="py-2 px-3 text-slate-300">{s.districts.join(', ')}</td>
                            <td className="py-2 px-3 text-right">
                              <button
                                onClick={() => handleRemoveSubscription(s.id)}
                                className="text-red-400 hover:text-red-300 cursor-pointer"
                                title="Remove subscription (Officer JWT required)"
                              >
                                <Trash2 className="w-3.5 h-3.5 inline" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Separate Authority Recipient Desk Configuration */}
              <div className="glass-panel rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Building2 className="w-4 h-4 text-[#5eead4]" />
                    <span>Authorized Authority Desks (KSDMA / DDMA)</span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400">{authorities.length} desks</span>
                </div>

                <div className="overflow-x-auto border border-white/10 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#06101c] text-slate-400 border-b border-white/10">
                      <tr>
                        <th className="py-2 px-3">Agency / Role</th>
                        <th className="py-2 px-3">District Scope</th>
                        <th className="py-2 px-3">Channel Routing</th>
                        <th className="py-2 px-3 text-right">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {authorities.map((auth) => (
                        <tr key={auth.id}>
                          <td className="py-2 px-3">
                            <div className="text-white font-medium">{auth.agency_name}</div>
                            <div className="text-[11px] text-slate-400">{auth.role_title}</div>
                          </td>
                          <td className="py-2 px-3 text-slate-300">{auth.district}</td>
                          <td className="py-2 px-3 font-mono text-[11px] text-[#5eead4]">
                            {auth.channel.toUpperCase()} · {auth.masked_contact}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              onClick={() => handleRemoveAuthority(auth.id)}
                              className="text-red-400 hover:text-red-300 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <form onSubmit={handleAddAuthority} className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2">
                  <input
                    type="text"
                    value={authAgency}
                    onChange={(e) => setAuthAgency(e.target.value)}
                    placeholder="Agency / DDMA Desk"
                    required
                    className="px-2.5 py-2 rounded-lg bg-[#06101c] border border-white/15 text-xs text-white"
                  />
                  <select
                    value={authDist}
                    onChange={(e) => setAuthDist(e.target.value)}
                    className="px-2.5 py-2 rounded-lg bg-[#06101c] border border-white/15 text-xs text-white"
                  >
                    <option value="All districts">All districts</option>
                    {KARNATAKA_DISTRICTS.map((d) => (
                      <option key={d.id} value={d.name}>{d.name}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={authContact}
                    onChange={(e) => setAuthContact(e.target.value)}
                    placeholder="Desk Email / Webhook Ref"
                    required
                    className="px-2.5 py-2 rounded-lg bg-[#06101c] border border-white/15 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-xs font-semibold cursor-pointer"
                  >
                    Add Authority Desk
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ALERT HISTORY & AUDIT LOG */}
      {viewTab === 'history' && (
        <div className="space-y-6">
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <FileCheck2 className="w-4 h-4 text-[#5eead4]" />
                <span>Persistent SQLite Alert History ({alerts.length})</span>
              </div>
            </div>

            <div className="overflow-x-auto border border-white/10 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#06101c] text-slate-400 border-b border-white/10">
                  <tr>
                    <th className="py-2.5 px-3">Alert ID</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Location</th>
                    <th className="py-2.5 px-3">Severity</th>
                    <th className="py-2.5 px-3">Triggering Observation</th>
                    <th className="py-2.5 px-3">Created</th>
                    <th className="py-2.5 px-3">Verification</th>
                    <th className="py-2.5 px-3">Delivery</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {alerts.map((a) => (
                    <tr key={a.id} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-3 font-mono font-bold text-white">{a.alert_code}</td>
                      <td className="py-2.5 px-3 text-[#5eead4]">{a.category}</td>
                      <td className="py-2.5 px-3 text-slate-200">{a.district} · {a.location}</td>
                      <td className="py-2.5 px-3 font-mono text-amber-300">{a.severity}</td>
                      <td className="py-2.5 px-3 text-slate-300 max-w-xs">{a.observation_summary}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-400 tabular-nums">{a.created_at}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-200">{a.verification_status}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-cyan-300">{a.delivery_status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Action Audit Trail ({auditLogs.length})</h3>
            <div className="max-h-72 overflow-y-auto space-y-2">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-xl bg-[#050d17] border border-white/[0.08] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-mono font-bold text-[#5eead4]">{log.action}</span>
                    {log.alert_code && (
                      <span className="font-mono text-slate-400 ml-2">[{log.alert_code}]</span>
                    )}
                    <span className="text-slate-200 ml-2">{log.details}</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 shrink-0">
                    {log.actor} · {log.created_at}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Officer JWT Authorization Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleJwtLogin}
            className="glass-panel rounded-2xl p-6 max-w-md w-full space-y-4 border border-[#5eead4]/30"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <ShieldCheck className="w-4 h-4 text-[#5eead4]" />
                <span>Authorize Officer Session (JWT)</span>
              </div>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Sign in against the SQLite operator directory to verify, resolve, configure thresholds, or dispatch alert packets.
            </p>
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Officer Email</label>
                <input
                  type="email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg bg-[#06101c] border border-white/15 text-white"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Password</label>
                <input
                  type="password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Enter control-room password"
                  required
                  className="w-full px-3 py-2 rounded-lg bg-[#06101c] border border-white/15 text-white"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={authBusy}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#6ee7b7] to-[#2dd4bf] text-[#031214] font-bold text-xs cursor-pointer"
            >
              {authBusy ? 'Verifying Credentials...' : 'Authenticate & Issue Session Token'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
