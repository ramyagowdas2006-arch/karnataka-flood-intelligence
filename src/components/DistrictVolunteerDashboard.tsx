import React, { useCallback, useEffect, useState } from 'react';
import {
  UserCheck,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  ClipboardList,
  MessageSquare,
  Camera,
  Send,
  RefreshCw,
  ShieldAlert,
  Navigation,
  LifeBuoy,
} from 'lucide-react';
import { AuthUser, VolunteerAlertMapContext } from '../types';
import { KARNATAKA_DISTRICTS } from '../data/karnatakaDistricts';
import { opsApi, VolunteerDashboardResponse } from '../services/opsApi';
import { getStoredJwtToken } from '../services/backendApi';
import { OpsAuthGate, isOperatorAuthorizedRole } from './OpsAuthGate';
import { KarnatakaSafeMapPage } from './KarnatakaSafeMapPage';
import { getSimulatedAlertDetails } from './DemoWorkflowPage';

interface DistrictVolunteerDashboardProps {
  currentUser: AuthUser;
  requestedDistrict?: string | null;
  onSelectInspectDistrict?: (district: string) => void;
  onAuthenticated: (user: AuthUser) => void;
}

type VolunteerTab = 'overview' | 'incidents' | 'tasks' | 'safemap' | 'comms';

function resolveDistrictNameClient(raw?: string | null): string {
  if (!raw) return 'Bengaluru Urban';
  const cleaned = raw.trim().toLowerCase().replace(/[_-]+/g, ' ');
  const aliases: Record<string, string> = {
    davangere: 'Davanagere',
    'bangalore urban': 'Bengaluru Urban',
    'bangalore rural': 'Bengaluru Rural',
    mysore: 'Mysuru',
    belgaum: 'Belagavi',
    bellary: 'Ballari',
    bijapur: 'Vijayapura',
    gulbarga: 'Kalaburagi',
    shimoga: 'Shivamogga',
    tumkur: 'Tumakuru',
    chikmagalur: 'Chikkamagaluru',
    chickballapur: 'Chikkaballapura',
  };
  if (aliases[cleaned]) return aliases[cleaned];
  const matched = KARNATAKA_DISTRICTS.find(
    (d) => d.name.toLowerCase() === cleaned || d.id.replace(/_/g, ' ') === cleaned
  );
  return matched ? matched.name : 'Bengaluru Urban';
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      reject(new Error('Only PNG, JPEG, or WebP images are permitted.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxWidth = 800;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const DistrictVolunteerDashboard: React.FC<DistrictVolunteerDashboardProps> = ({
  currentUser,
  requestedDistrict,
  onSelectInspectDistrict,
  onAuthenticated,
}) => {
  const hasToken = Boolean(getStoredJwtToken());
  const isStateOp = isOperatorAuthorizedRole(currentUser.role);
  const isVolunteer = currentUser.role === 'District Volunteer';
  const hasAccess = hasToken && (isStateOp || isVolunteer);

  const activeDistrict = isVolunteer
    ? currentUser.assignedDistrict || 'Bengaluru Urban'
    : resolveDistrictNameClient(requestedDistrict || 'Bengaluru Urban');

  const requestedResolved = requestedDistrict ? resolveDistrictNameClient(requestedDistrict) : activeDistrict;
  const crossDistrictBlocked =
    isVolunteer &&
    Boolean(requestedDistrict) &&
    requestedResolved.toLowerCase() !== (currentUser.assignedDistrict || '').toLowerCase();

  const [activeTab, setActiveTab] = useState<VolunteerTab>('overview');
  const [dashboard, setDashboard] = useState<VolunteerDashboardResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [messagePollingEnabled, setMessagePollingEnabled] = useState(true);
  const [selectedAlertContext, setSelectedAlertContext] = useState<VolunteerAlertMapContext | null>(null);
  const [focusHospitals, setFocusHospitals] = useState(false);

  // Incident Report Form State
  const [incType, setIncType] = useState('Flood');
  const [incLocation, setIncLocation] = useState('');
  const [incLat, setIncLat] = useState('');
  const [incLng, setIncLng] = useState('');
  const [incSeverity, setIncSeverity] = useState<'Low' | 'Moderate' | 'High' | 'Severe'>('Moderate');
  const [incDesc, setIncDesc] = useState('');
  const [incPeople, setIncPeople] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoCaption, setPhotoCaption] = useState('');
  const [submittingInc, setSubmittingInc] = useState(false);

  // Field Assessment Update State
  const [fieldNoteById, setFieldNoteById] = useState<Record<number, string>>({});
  const [fieldPeopleById, setFieldPeopleById] = useState<Record<number, string>>({});

  // Task completion note map
  const [taskNotesById, setTaskNotesById] = useState<Record<number, string>>({});

  // Assistance Request to State Operator
  const [assistSubject, setAssistSubject] = useState('');
  const [assistBody, setAssistBody] = useState('');

  const loadDashboard = useCallback(async () => {
    if (!hasAccess || crossDistrictBlocked) return;
    setLoading(true);
    setError(null);
    try {
      const data = await opsApi.getVolunteerDashboard(activeDistrict);
      setDashboard(data);
      setMessagePollingEnabled(true);
    } catch (err: any) {
      setError(err.message || `Failed to load ${activeDistrict} Volunteer Dashboard.`);
    } finally {
      setLoading(false);
    }
  }, [hasAccess, crossDistrictBlocked, activeDistrict]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!hasAccess || crossDistrictBlocked || !messagePollingEnabled) return;
    const timer = window.setInterval(() => {
      opsApi.getMessages(activeDistrict)
        .then(({ messages }) => {
          setDashboard((current) => current ? { ...current, messages } : current);
        })
        .catch((err: Error) => {
          setError(err.message || `Failed to refresh ${activeDistrict} alerts.`);
          if (err.message.includes('Invalid or expired JWT token') || err.message.includes('HTTP 401')) {
            setMessagePollingEnabled(false);
          }
        });
    }, 3000);
    return () => window.clearInterval(timer);
  }, [hasAccess, crossDistrictBlocked, activeDistrict, messagePollingEnabled]);

  if (!hasAccess) {
    return (
      <OpsAuthGate
        currentUser={currentUser}
        allowedRoles={['District Volunteer', 'State Operator', 'Administrator', 'Monitoring operator']}
        title="District Volunteer Portal Sign-In"
        subtitle="Select your assigned Karnataka district volunteer account (all 31 districts supported individually) or sign in as State Operator to inspect district operations."
        defaultVolunteerDistrict={requestedResolved}
        onAuthenticated={onAuthenticated}
      />
    );
  }

  if (crossDistrictBlocked) {
    return (
      <div className="max-w-2xl mx-auto my-8 rounded-xl bg-[#071426] border border-red-500/40 p-6 text-slate-100 space-y-4">
        <div className="flex items-center gap-2.5 text-red-300 font-bold text-base">
          <ShieldAlert className="w-5 h-5" />
          <span>Access Restricted — District Isolation Enforced</span>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">
          Your District Volunteer account is strictly authorized only for <strong>{currentUser.assignedDistrict}</strong>. You cannot view private incident reports, volunteer contacts, or instructions for <strong>{requestedResolved}</strong>.
        </p>
        {onSelectInspectDistrict && currentUser.assignedDistrict && (
          <button
            type="button"
            onClick={() => onSelectInspectDistrict(currentUser.assignedDistrict!)}
            className="px-4 py-2 rounded-lg bg-[#0f4c5c] hover:bg-[#146478] text-xs font-semibold text-white cursor-pointer"
          >
            Return to {currentUser.assignedDistrict} Volunteer Dashboard
          </button>
        )}
      </div>
    );
  }

  const primaryVolunteer = dashboard?.volunteers[0] || null;
  const simulatedAlerts = dashboard?.messages.filter(
    (message) => message.message_type === 'SIMULATED DISASTER ALERT'
  ) || [];

  const openAlertMap = (
    alert: ReturnType<typeof getSimulatedAlertDetails>,
    showHospitals: boolean
  ) => {
    setSelectedAlertContext({
      disasterType: alert.disaster,
      district: resolveDistrictNameClient(alert.district || activeDistrict),
      riskLevel: alert.riskLevel.toUpperCase(),
      riskScore: alert.riskScore,
      affectedLocation: alert.affectedLocation,
      safetyMessage: alert.message,
      isDemo: true,
      originLatitude: alert.originLatitude,
      originLongitude: alert.originLongitude,
    });
    setFocusHospitals(showHospitals);
    setActiveTab('safemap');
  };

  const handleToggleLocationSharing = async () => {
    if (!primaryVolunteer || !dashboard) return;
    setError(null);
    try {
      const nextState = !primaryVolunteer.location_sharing_enabled;
      await opsApi.updateVolunteer(primaryVolunteer.id, {
        location_sharing_enabled: nextState,
        shared_lat: dashboard.district_meta.lat,
        shared_lng: dashboard.district_meta.lng,
      });
      setNotice(
        nextState
          ? `Location sharing enabled for ${primaryVolunteer.full_name} on the ${activeDistrict} Safe Map.`
          : 'Volunteer location sharing paused.'
      );
      await loadDashboard();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageToDataUrl(file);
      setPhotoDataUrl(compressed);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSubmitIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingInc(true);
    setError(null);
    try {
      await opsApi.createIncident({
        district: activeDistrict,
        disaster_type: incType,
        location_detail: incLocation,
        latitude: incLat ? Number(incLat) : undefined,
        longitude: incLng ? Number(incLng) : undefined,
        severity: incSeverity,
        description: incDesc,
        people_needing_assistance: incPeople ? Number(incPeople) : null,
        photo_data_url: photoDataUrl,
        photo_caption: photoCaption,
      });
      setNotice(`Incident report submitted for ${activeDistrict}. Awaiting State Operator verification (Step 2).`);
      setIncLocation('');
      setIncDesc('');
      setIncPeople('');
      setPhotoDataUrl(null);
      setPhotoCaption('');
      await loadDashboard();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmittingInc(false);
    }
  };

  const handleVolunteerFieldUpdate = async (incId: number, status: 'Assessment Underway' | 'Evacuation & Relief', step: number) => {
    setError(null);
    try {
      const peopleVal = fieldPeopleById[incId];
      await opsApi.updateIncident(incId, {
        response_status: status,
        workflow_step: step,
        people_needing_assistance: peopleVal !== undefined && peopleVal !== '' ? Number(peopleVal) : undefined,
        note:
          fieldNoteById[incId] ||
          `Field activity updated to ${status} (Step ${step}) by ${activeDistrict} volunteer unit.`,
      });
      setNotice(`Updated incident workflow to ${status} (Step ${step}).`);
      await loadDashboard();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleUpdateTaskStatus = async (taskId: number, status: 'Pending' | 'In Progress' | 'Completed') => {
    setError(null);
    try {
      await opsApi.updateTask(taskId, {
        status,
        completion_notes: taskNotesById[taskId] || `Updated to ${status} by ${activeDistrict} volunteer.`,
      });
      setNotice(`Task status updated to ${status}.`);
      await loadDashboard();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSendAssistanceRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await opsApi.sendMessage({
        district: activeDistrict,
        recipient_scope: 'State Operator',
        message_type: 'Assistance Request',
        subject: assistSubject,
        body: assistBody,
      });
      setNotice('Assistance request transmitted and recorded for State Operator review.');
      setAssistSubject('');
      setAssistBody('');
      await loadDashboard();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const sheltersAndHospitals = (dashboard?.safe_features || []).filter((f) =>
    ['emergency_shelter', 'relief_camp', 'hospital', 'fire_emergency', 'assembly_point', 'safe_route'].includes(
      f.feature_type
    )
  );

  return (
    <div className="space-y-5 text-slate-100">
      {/* District Volunteer Header */}
      <header className="rounded-xl bg-[#071426] border border-white/10 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-[#5eead4]">
            <UserCheck className="w-4 h-4" />
            <span>
              {currentUser.role} · {currentUser.name} {currentUser.isDemo ? '(DEMO)' : ''}
            </span>
          </div>
          <h1 className="font-display text-2xl font-bold text-white tracking-tight">
            {activeDistrict} Volunteer Dashboard
          </h1>
          <p className="text-xs text-slate-300">
            Assigned solely to {activeDistrict} District ({dashboard?.district_meta?.division || ''} Division · HQ:{' '}
            {dashboard?.district_meta?.hq || activeDistrict}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isStateOp && onSelectInspectDistrict && (
            <select
              aria-label="Inspect District Volunteer Dashboard"
              value={activeDistrict}
              onChange={(e) => onSelectInspectDistrict(e.target.value)}
              className="bg-[#050e1c] border border-cyan-500/30 rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
            >
              {KARNATAKA_DISTRICTS.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name} Volunteer Dashboard
                </option>
              ))}
            </select>
          )}

          {primaryVolunteer && (
            <button
              type="button"
              onClick={handleToggleLocationSharing}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                primaryVolunteer.location_sharing_enabled
                  ? 'bg-emerald-900/60 border-emerald-400/50 text-emerald-100'
                  : 'bg-[#0d1f36] border-white/15 text-slate-300'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 text-[#5eead4]" />
              <span>
                {primaryVolunteer.location_sharing_enabled ? 'Location Sharing: ON' : 'Location Sharing: OFF'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0f4c5c] hover:bg-[#146478] border border-[#5eead4]/40 text-xs font-semibold text-white cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#5eead4] ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {error && (
        <div className="rounded-lg bg-red-950/50 border border-red-500/40 px-4 py-3 text-xs text-red-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="rounded-lg bg-emerald-950/40 border border-emerald-500/40 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Clean Single-Screen Section Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-[#071426] border border-white/10 text-xs">
        {[
          { id: 'overview', label: '1. Profile, Alerts & Affected Zones' },
          { id: 'incidents', label: '2. Incidents & Report Submission' },
          { id: 'tasks', label: '3. Task List & Activities' },
          { id: 'safemap', label: '4. District Safe Map & Shelters' },
          { id: 'comms', label: '5. Operator Instructions & Help Request' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id as VolunteerTab)}
            className={`px-3.5 py-2 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === t.id
                ? 'bg-[#0f4c5c] text-white border border-[#5eead4]/40'
                : 'text-slate-300 hover:text-white hover:bg-[#0d1f36]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: PROFILE, CONTACT, ALERTS, AFFECTED LOCATIONS */}
      {activeTab === 'overview' && dashboard && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Volunteer Profile & Assigned Area */}
          <div className="lg:col-span-5 rounded-xl bg-[#071426] border border-white/10 p-5 space-y-4 text-xs">
            <h2 className="text-base font-bold text-white">Volunteer Profile &amp; District Assignment</h2>
            <div className="rounded-lg bg-[#050e1c] border border-white/10 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">{currentUser.name}</span>
                <span className="font-mono text-[#5eead4]">
                  Status: {dashboard.district_status.status}
                </span>
              </div>
              <div className="text-slate-300">{currentUser.email}</div>
              <div className="text-slate-400">{currentUser.agency}</div>
            </div>

            <div className="space-y-2.5">
              <div className="font-semibold text-slate-200">
                Registered Volunteers in {activeDistrict} ({dashboard.volunteers.length})
              </div>
              {dashboard.volunteers.length === 0 ? (
                <div className="rounded-lg bg-[#050e1c] border border-white/10 p-3 text-slate-400">
                  No field volunteer roster entries yet for {activeDistrict}. Contact the State Operator to assign personnel.
                </div>
              ) : (
                dashboard.volunteers.map((v) => (
                  <div key={v.id} className="rounded-lg bg-[#050e1c] border border-white/10 p-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">
                        {v.full_name} {v.is_demo ? '(DEMO)' : ''}
                      </span>
                      <span className="text-[#5eead4] font-semibold">{v.availability_status}</span>
                    </div>
                    <div className="text-slate-300">Assigned Area: {v.assigned_area}</div>
                    <div className="text-slate-400">
                      Contact: {v.phone} · Emerg: {v.emergency_contact}
                    </div>
                    <div className="text-slate-400">Skills: {v.skills_training}</div>
                    <div className="text-slate-300">Assignment: {v.current_assignment}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Current District Alerts + Affected Locations & Assistance Summary */}
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-xl bg-[#071426] border border-amber-500/30 p-5 space-y-3 text-xs">
              <h2 className="text-base font-bold text-white">
                New Alerts ({simulatedAlerts.filter((message) => !message.acknowledged_at).length})
              </h2>
              {simulatedAlerts.length === 0 ? (
                <div className="rounded-lg bg-[#050e1c] border border-white/10 p-4 text-slate-400">
                  No simulated alerts have been sent to {activeDistrict}.
                </div>
              ) : (
                <div className="space-y-3">
                  {simulatedAlerts.map((message) => {
                    const alert = getSimulatedAlertDetails(message.body);
                    return (
                      <div key={message.id} className="rounded-lg bg-[#050e1c] border border-white/10 p-4 space-y-2">
                        <div className="text-[11px] font-semibold text-amber-200">DISASTER ALERT · SIMULATED</div>
                        <div className="grid gap-1 text-slate-300 sm:grid-cols-2">
                          <div>Disaster Type: <span className="font-semibold text-white">{alert.disaster}</span></div>
                          <div>District: <span className="font-semibold text-white">{alert.district}</span></div>
                          <div>Affected Location: <span className="font-semibold text-white">{alert.affectedLocation || 'Not specified'}</span></div>
                          <div>Risk Level: <span className="font-semibold text-white">{alert.riskLevel}</span></div>
                          <div>Risk Score: <span className="font-semibold text-white">{alert.riskScore}</span></div>
                        </div>
                        <p className="text-slate-200">{alert.message}</p>
                        <div className="text-slate-400">Date and Time: {message.created_at}</div>
                        {['HIGH', 'SEVERE'].includes(alert.riskLevel.toUpperCase()) && (
                          <div className="flex flex-wrap gap-2 border-t border-white/[0.06] pt-2">
                            <button
                              type="button"
                              onClick={() => openAlertMap(alert, false)}
                              className="inline-flex items-center gap-1.5 rounded bg-[#0f4c5c] px-3 py-1.5 font-semibold text-white hover:bg-[#146478]"
                            >
                              <Navigation className="h-3.5 w-3.5" />
                              VIEW SAFE MAP
                            </button>
                            <button
                              type="button"
                              onClick={() => openAlertMap(alert, true)}
                              className="inline-flex items-center gap-1.5 rounded border border-cyan-400/30 bg-cyan-950/30 px-3 py-1.5 font-semibold text-cyan-100 hover:bg-cyan-900/40"
                            >
                              <MapPin className="h-3.5 w-3.5" />
                              NEARBY HOSPITALS
                            </button>
                          </div>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2">
                          {message.acknowledged_at ? (
                            <span className="font-semibold text-emerald-300">
                              Acknowledged · {message.acknowledged_by} · {message.acknowledged_at}
                            </span>
                          ) : (
                            <>
                              <span className="text-amber-200">Response Status: New · Awaiting assigned volunteer</span>
                              {isVolunteer && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await opsApi.ackMessage(message.id, 'ack');
                                      await loadDashboard();
                                    } catch (err: any) {
                                      setError(err.message || 'Could not acknowledge this alert.');
                                    }
                                  }}
                                  className="rounded bg-[#0f4c5c] px-3 py-1.5 font-semibold text-white hover:bg-[#146478]"
                                >
                                  Acknowledge Alert
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-[#071426] border border-white/10 p-5 space-y-3 text-xs">
              <h2 className="text-base font-bold text-white">Current Alerts in {activeDistrict}</h2>
              {dashboard.alerts.length === 0 ? (
                <div className="rounded-lg bg-[#050e1c] border border-white/10 p-4 text-slate-400">
                  No active threshold alerts queued for {activeDistrict}. Routine monitoring active.
                </div>
              ) : (
                dashboard.alerts.map((al) => (
                  <div key={al.id} className="rounded-lg bg-[#050e1c] border border-amber-500/30 p-3.5 space-y-1">
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className="text-amber-300 font-bold">
                        {al.alert_code} · {al.category} ({al.severity})
                      </span>
                      <span className="text-slate-400">{al.state}</span>
                    </div>
                    <div className="font-semibold text-white">{al.location}</div>
                    <div className="text-slate-300">{al.observation_summary}</div>
                    <div className="text-slate-400">Guidance: {al.safety_guidance}</div>
                  </div>
                ))
              )}
            </div>

            <div className="rounded-xl bg-[#071426] border border-white/10 p-5 space-y-3 text-xs">
              <h2 className="text-base font-bold text-white">
                Affected Locations &amp; People Needing Assistance ({activeDistrict})
              </h2>
              {dashboard.incidents.length === 0 ? (
                <div className="rounded-lg bg-[#050e1c] border border-white/10 p-4 text-slate-400">
                  No emergency incidents currently logged in {activeDistrict}.
                </div>
              ) : (
                dashboard.incidents.map((inc) => (
                  <div key={inc.id} className="rounded-lg bg-[#050e1c] border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="font-mono text-[11px] text-[#5eead4]">
                        {inc.incident_code} · {inc.disaster_type} ({inc.severity}) {inc.is_demo ? '· DEMO' : ''}
                      </div>
                      <div className="font-semibold text-white">{inc.location_detail}</div>
                      <div className="text-slate-400">{inc.response_status} (Step {inc.workflow_step}/10)</div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="font-bold text-white">
                        {inc.people_needing_assistance !== null ? `${inc.people_needing_assistance} people` : 'Pending count'}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {inc.people_assistance_verified ? 'Verified count' : 'Field estimate'}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INCIDENTS & REPORT SUBMISSION (WITH PHOTO UPLOAD) */}
      {activeTab === 'incidents' && dashboard && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Submit Report Form */}
          <form onSubmit={handleSubmitIncident} className="lg:col-span-5 rounded-xl bg-[#071426] border border-white/10 p-5 space-y-3 text-xs">
            <h2 className="text-base font-bold text-white">Report Incident in {activeDistrict}</h2>
            <p className="text-[11px] text-slate-400">
              Submitted reports go directly to the State Operator for verification (Step 2) before public or relief escalation.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 mb-1">Disaster Type</label>
                <select value={incType} onChange={(e) => setIncType(e.target.value)} className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white">
                  <option value="Flood">Flood</option>
                  <option value="Landslide">Landslide</option>
                  <option value="Earthquake">Earthquake</option>
                  <option value="Cyclone / Storm">Cyclone / Storm</option>
                  <option value="Road Blockage">Road Blockage</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Estimated Severity</label>
                <select value={incSeverity} onChange={(e) => setIncSeverity(e.target.value as any)} className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white">
                  <option value="Low">Low</option>
                  <option value="Moderate">Moderate</option>
                  <option value="High">High</option>
                  <option value="Severe">Severe</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-slate-300 mb-1">Exact Location Details ({activeDistrict})</label>
              <input required value={incLocation} onChange={(e) => setIncLocation(e.target.value)} placeholder="Taluk, village, street, bridge or landmark" className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white" />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-slate-300 mb-1">People Needing Help</label>
                <input type="number" min={0} value={incPeople} onChange={(e) => setIncPeople(e.target.value)} placeholder="Count" className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-2.5 py-2 text-white font-mono" />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Latitude (Opt)</label>
                <input type="number" step="0.0001" value={incLat} onChange={(e) => setIncLat(e.target.value)} placeholder={String(dashboard.district_meta.lat)} className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-2.5 py-2 text-white font-mono" />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Longitude (Opt)</label>
                <input type="number" step="0.0001" value={incLng} onChange={(e) => setIncLng(e.target.value)} placeholder={String(dashboard.district_meta.lng)} className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-2.5 py-2 text-white font-mono" />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 mb-1">Description &amp; Observed Conditions</label>
              <textarea required rows={3} value={incDesc} onChange={(e) => setIncDesc(e.target.value)} placeholder="Describe water depth, blockage, trapped residents, or urgent medical needs..." className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white" />
            </div>

            <div className="space-y-2">
              <label className="block text-slate-300">Upload Field Photograph (PNG / JPEG / WebP)</label>
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#050e1c] hover:bg-[#0b1c34] border border-white/15 text-slate-200 cursor-pointer">
                <Camera className="w-4 h-4 text-[#5eead4]" />
                <span>{photoDataUrl ? 'Change Photograph' : 'Select Photograph'}</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handlePhotoUpload} className="hidden" />
              </label>
              {photoDataUrl && (
                <div className="space-y-1.5 pt-1">
                  <img src={photoDataUrl} alt="Uploaded preview" className="max-h-36 rounded-lg border border-white/10" />
                  <input
                    type="text"
                    value={photoCaption}
                    onChange={(e) => setPhotoCaption(e.target.value)}
                    placeholder="Photo caption (optional)"
                    className="w-full bg-[#050e1c] border border-white/15 rounded px-2.5 py-1.5 text-white"
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submittingInc}
              className="w-full py-2.5 rounded-lg bg-[#0f4c5c] hover:bg-[#146478] text-white font-semibold cursor-pointer"
            >
              {submittingInc ? 'Submitting...' : `Submit Report for ${activeDistrict}`}
            </button>
          </form>

          {/* District Incidents + Field Progress Updates */}
          <div className="lg:col-span-7 rounded-xl bg-[#071426] border border-white/10 p-5 space-y-4 text-xs">
            <h2 className="text-base font-bold text-white">Reported &amp; Assigned Incidents ({activeDistrict})</h2>
            {dashboard.incidents.length === 0 ? (
              <div className="text-slate-400 py-8 text-center">No incidents recorded in {activeDistrict}.</div>
            ) : (
              dashboard.incidents.map((inc) => (
                <div key={inc.id} className="rounded-lg bg-[#050e1c] border border-white/10 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[#5eead4]">
                      {inc.incident_code} · {inc.disaster_type} ({inc.severity}) {inc.is_demo ? '· DEMO' : ''}
                    </span>
                    <span className="font-semibold text-amber-300">
                      Step {inc.workflow_step}/10 · {inc.response_status} ({inc.verification_status})
                    </span>
                  </div>
                  <div className="text-sm font-bold text-white">{inc.location_detail}</div>
                  <p className="text-slate-300">{inc.description}</p>
                  {inc.photo_data_url && (
                    <img src={inc.photo_data_url} alt={inc.photo_caption || 'Incident photo'} className="max-h-44 rounded-lg border border-white/10" />
                  )}

                  {inc.response_status !== 'Resolved' && (
                    <div className="pt-2 border-t border-white/[0.08] space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="number"
                          min={0}
                          placeholder="Verified people needing help"
                          value={fieldPeopleById[inc.id] ?? ''}
                          onChange={(e) => setFieldPeopleById((p) => ({ ...p, [inc.id]: e.target.value }))}
                          className="bg-[#071426] border border-white/15 rounded px-2.5 py-1.5 text-white font-mono"
                        />
                        <input
                          type="text"
                          placeholder="Field assessment / evacuation update note"
                          value={fieldNoteById[inc.id] ?? ''}
                          onChange={(e) => setFieldNoteById((p) => ({ ...p, [inc.id]: e.target.value }))}
                          className="sm:col-span-2 bg-[#071426] border border-white/15 rounded px-2.5 py-1.5 text-white"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleVolunteerFieldUpdate(inc.id, 'Assessment Underway', 6)}
                          className="px-3 py-1.5 rounded bg-[#0f4c5c] hover:bg-[#146478] text-white font-semibold cursor-pointer"
                        >
                          Step 6: Log Field Assessment
                        </button>
                        <button
                          type="button"
                          onClick={() => handleVolunteerFieldUpdate(inc.id, 'Evacuation & Relief', 9)}
                          className="px-3 py-1.5 rounded bg-blue-800 hover:bg-blue-700 text-white font-semibold cursor-pointer"
                        >
                          Steps 8–9: Update Evacuation &amp; Relief Status
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: TASKS & COMPLETED ACTIVITIES */}
      {activeTab === 'tasks' && dashboard && (
        <div className="rounded-xl bg-[#071426] border border-white/10 p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-white">{activeDistrict} Volunteer Task List &amp; Completed Activities</h2>
              <p className="text-slate-400">Update task progress and log verified completion details for State Operator review.</p>
            </div>
            <ClipboardList className="w-5 h-5 text-[#5eead4]" />
          </div>

          {dashboard.tasks.length === 0 ? (
            <div className="rounded-lg bg-[#050e1c] border border-white/10 p-6 text-center text-slate-400">
              No tasks currently assigned to {activeDistrict}.
            </div>
          ) : (
            <div className="space-y-3">
              {dashboard.tasks.map((t) => (
                <div key={t.id} className="rounded-lg bg-[#050e1c] border border-white/10 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[#5eead4]">
                      {t.task_code} · Priority: {t.priority}
                    </span>
                    <span className={`font-semibold ${t.status === 'Completed' ? 'text-emerald-400' : t.status === 'In Progress' ? 'text-cyan-300' : 'text-amber-300'}`}>
                      {t.status}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-white">{t.title}</div>
                  <p className="text-slate-300">{t.description}</p>
                  {t.completion_notes && (
                    <div className="text-emerald-300">Activity Note: {t.completion_notes}</div>
                  )}

                  {t.status !== 'Completed' && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-white/[0.06]">
                      <input
                        type="text"
                        value={taskNotesById[t.id] ?? ''}
                        onChange={(e) => setTaskNotesById((p) => ({ ...p, [t.id]: e.target.value }))}
                        placeholder="Add progress or completion notes..."
                        className="flex-1 bg-[#071426] border border-white/15 rounded px-3 py-1.5 text-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleUpdateTaskStatus(t.id, 'In Progress')}
                        className="px-3 py-1.5 rounded bg-[#0d1f36] hover:bg-[#142d4f] text-white font-semibold cursor-pointer"
                      >
                        Mark In Progress
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateTaskStatus(t.id, 'Completed')}
                        className="px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 text-white font-semibold cursor-pointer"
                      >
                        Mark Completed
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: DISTRICT SAFE EVACUATION MAP & NEARBY SHELTERS */}
      {activeTab === 'safemap' && dashboard && (
        <div className="space-y-5">
          <div className="rounded-xl bg-[#071426] border border-white/10 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-white">{activeDistrict} Safe Evacuation Map &amp; Relief Centres</h2>
                <p className="text-xs text-slate-400">
                  Strictly scoped to {activeDistrict}. Check verification tags before directing citizens to any shelter or corridor.
                </p>
              </div>
              <Navigation className="w-5 h-5 text-[#5eead4]" />
            </div>

            <KarnatakaSafeMapPage
              currentUser={currentUser}
              lockedDistrict={activeDistrict}
              compactMode={true}
              alertContext={selectedAlertContext}
              focusHospitals={focusHospitals}
            />
          </div>

          <div className="rounded-xl bg-[#071426] border border-white/10 p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-white">Shelters, Hospitals, Relief Centres &amp; Safe Routes ({activeDistrict})</h3>
            {sheltersAndHospitals.length === 0 ? (
              <div className="text-slate-400">No verified shelters or safe routes published for {activeDistrict} yet.</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {sheltersAndHospitals.map((s) => (
                  <div key={s.id} className="rounded-lg bg-[#050e1c] border border-white/10 p-3.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">{s.name}</span>
                      <span className={s.verification_status === 'VERIFIED' ? 'text-emerald-400 font-mono text-[10px]' : 'text-amber-300 font-mono text-[10px]'}>
                        {s.verification_status}
                      </span>
                    </div>
                    <div className="text-slate-300">{s.location_detail}</div>
                    {s.capacity_or_notes && <div className="text-slate-400">{s.capacity_or_notes}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: OPERATOR INSTRUCTIONS & ASSISTANCE REQUESTS */}
      {activeTab === 'comms' && dashboard && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start text-xs">
          <form onSubmit={handleSendAssistanceRequest} className="lg:col-span-5 rounded-xl bg-[#071426] border border-white/10 p-5 space-y-3">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <LifeBuoy className="w-4 h-4 text-amber-300" />
              <span>Request Additional Assistance</span>
            </h2>
            <p className="text-[11px] text-slate-400">
              Send an urgent staffing, medical, boat, or equipment assistance request to the State Operator.
            </p>
            <div>
              <label className="block text-slate-300 mb-1">Request Subject</label>
              <input required value={assistSubject} onChange={(e) => setAssistSubject(e.target.value)} placeholder="e.g., Request 2 additional volunteers & medical kit" className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white" />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Details &amp; Location</label>
              <textarea required rows={4} value={assistBody} onChange={(e) => setAssistBody(e.target.value)} placeholder="Specify location, number of residents impacted, and resources required..." className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white" />
            </div>
            <button type="submit" className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#0f4c5c] hover:bg-[#146478] text-white font-semibold cursor-pointer">
              <Send className="w-3.5 h-3.5 text-[#5eead4]" />
              <span>Send Assistance Request</span>
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl bg-[#071426] border border-white/10 p-5 space-y-3">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#5eead4]" />
              <span>Instructions &amp; Messages ({activeDistrict})</span>
            </h2>
            {dashboard.messages.length === 0 ? (
              <div className="text-slate-400 py-8 text-center">No instructions or messages recorded for {activeDistrict}.</div>
            ) : (
              <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                {dashboard.messages.map((m) => (
                  <div key={m.id} className="rounded-lg bg-[#050e1c] border border-white/10 p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[#5eead4]">{m.message_type}</span>
                      <span className="font-mono text-slate-400">{m.created_at}</span>
                    </div>
                    <div className="text-sm font-bold text-white">{m.subject}</div>
                    <p className="text-slate-300">{m.body}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-[11px] text-slate-400">
                      <span>From: {m.sender_name} ({m.sender_role})</span>
                      {m.acknowledged_at ? (
                        <span className="text-emerald-400 font-semibold">Acknowledged ({m.acknowledged_at})</span>
                      ) : m.message_type === 'SIMULATED DISASTER ALERT' && !isVolunteer ? (
                        <span className="text-amber-200 font-semibold">Awaiting assigned volunteer acknowledgement</span>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            await opsApi.ackMessage(m.id, 'ack');
                            await loadDashboard();
                          }}
                          className="px-2.5 py-1 rounded bg-[#0f4c5c] hover:bg-[#146478] text-white font-semibold cursor-pointer"
                        >
                          Acknowledge Receipt
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
