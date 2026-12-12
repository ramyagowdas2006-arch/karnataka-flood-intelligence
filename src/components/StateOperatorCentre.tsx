import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Users,
  AlertTriangle,
  CheckCircle2,
  Send,
  Plus,
  RefreshCw,
  ClipboardList,
  MapPin,
  Search,
  Edit3,
  UserX,
  UserCheck,
  MessageSquare,
  ExternalLink,
  Layers,
  Clock,
} from 'lucide-react';
import {
  AuthUser,
  DistrictOpsStatus,
  DistrictOpsSummary,
  EmergencyIncidentRecord,
  VolunteerRecord,
} from '../types';
import { KARNATAKA_DISTRICTS } from '../data/karnatakaDistricts';
import { opsApi, OpsOverviewResponse } from '../services/opsApi';
import { getStoredJwtToken } from '../services/backendApi';
import { OpsAuthGate, isOperatorAuthorizedRole } from './OpsAuthGate';

interface StateOperatorCentreProps {
  currentUser: AuthUser;
  onAuthenticated: (user: AuthUser) => void;
  onNavigateTab: (tab: string) => void;
  onInspectDistrictVolunteer?: (district: string) => void;
}

type OperatorTab = 'districts' | 'volunteers' | 'incidents' | 'tasks' | 'comms';

const WORKFLOW_STEPS = [
  { step: 1, label: '1. Emergency Detected / Reported' },
  { step: 2, label: '2. Operator Verifies Information' },
  { step: 3, label: '3. Select Affected District' },
  { step: 4, label: '4. Assign Available Volunteers' },
  { step: 5, label: '5. Volunteers Receive Instructions' },
  { step: 6, label: '6. Field Check & Assistance Count' },
  { step: 7, label: '7. Verified Safe Routes & Shelters' },
  { step: 8, label: '8. Evacuation & Relief Support' },
  { step: 9, label: '9. Response Updates Logged' },
  { step: 10, label: '10. Verified & Marked Resolved' },
];

const STATUS_BADGE_STYLES: Record<DistrictOpsStatus, string> = {
  Normal: 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40',
  Alert: 'bg-amber-950/60 text-amber-300 border-amber-500/40',
  Emergency: 'bg-red-950/70 text-red-200 border-red-500/50',
  'Response in Progress': 'bg-cyan-950/70 text-cyan-200 border-cyan-500/50',
  Resolved: 'bg-slate-800/80 text-slate-200 border-slate-500/40',
};

export const StateOperatorCentre: React.FC<StateOperatorCentreProps> = ({
  currentUser,
  onAuthenticated,
  onNavigateTab,
  onInspectDistrictVolunteer,
}) => {
  const hasToken = Boolean(getStoredJwtToken());
  const isAuthorized = hasToken && isOperatorAuthorizedRole(currentUser.role);

  const [activeTab, setActiveTab] = useState<OperatorTab>('districts');
  const [overview, setOverview] = useState<OpsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // District Filter & Inline Edit
  const [distSearch, setDistSearch] = useState('');
  const [distStatusFilter, setDistStatusFilter] = useState<string>('ALL');
  const [editingDistrict, setEditingDistrict] = useState<DistrictOpsSummary | null>(null);
  const [editDistStatus, setEditDistStatus] = useState<DistrictOpsStatus>('Normal');
  const [editNeedsVols, setEditNeedsVols] = useState(false);
  const [editNeededCount, setEditNeededCount] = useState(0);
  const [editDistNotes, setEditDistNotes] = useState('');

  // Volunteer Form & Filters
  const [volDistrictFilter, setVolDistrictFilter] = useState<string>('ALL');
  const [showAddVol, setShowAddVol] = useState(false);
  const [editingVol, setEditingVol] = useState<VolunteerRecord | null>(null);
  const [vName, setVName] = useState('');
  const [vDistrict, setVDistrict] = useState('Bengaluru Urban');
  const [vArea, setVArea] = useState('');
  const [vPhone, setVPhone] = useState('');
  const [vEmergencyContact, setVEmergencyContact] = useState('');
  const [vSkills, setVSkills] = useState('');
  const [vAvailability, setVAvailability] = useState<'Available' | 'Deployed' | 'On Standby' | 'Off Duty'>('Available');
  const [vAssignment, setVAssignment] = useState('');
  const [vIsDemo, setVIsDemo] = useState(false);

  // Incident Workspace
  const [selectedIncidentId, setSelectedIncidentId] = useState<number | null>(null);
  const [showNewIncident, setShowNewIncident] = useState(false);
  const [incDistrict, setIncDistrict] = useState('Kodagu');
  const [incType, setIncType] = useState('Flood');
  const [incLocation, setIncLocation] = useState('');
  const [incSeverity, setIncSeverity] = useState<'Low' | 'Moderate' | 'High' | 'Severe'>('Moderate');
  const [incDesc, setIncDesc] = useState('');
  const [incPeople, setIncPeople] = useState('');
  const [incNoteInput, setIncNoteInput] = useState('');
  const [assignVolIds, setAssignVolIds] = useState<number[]>([]);

  // Task Form
  const [taskDistrict, setTaskDistrict] = useState('Kodagu');
  const [taskIncidentId, setTaskIncidentId] = useState<string>('');
  const [taskVolId, setTaskVolId] = useState<string>('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskPriority, setTaskPriority] = useState<'Normal' | 'High' | 'Urgent'>('High');

  // Communications Form
  const [msgDistrict, setMsgDistrict] = useState('Kodagu');
  const [msgType, setMsgType] = useState('Emergency Instruction');
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');

  const loadOverview = useCallback(async () => {
    if (!isAuthorized) return;
    setLoading(true);
    setError(null);
    try {
      const data = await opsApi.getOverview();
      setOverview(data);
      if (data.incidents.length > 0 && selectedIncidentId === null) {
        setSelectedIncidentId(data.incidents[0].id);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load State Operator Control Centre data.');
    } finally {
      setLoading(false);
    }
  }, [isAuthorized, selectedIncidentId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const filteredDistricts = useMemo(() => {
    if (!overview) return [];
    return overview.districts.filter((d) => {
      if (distStatusFilter === 'NEEDS_VOLS' && !d.needs_additional_volunteers) return false;
      if (
        distStatusFilter !== 'ALL' &&
        distStatusFilter !== 'NEEDS_VOLS' &&
        d.status !== distStatusFilter
      ) {
        return false;
      }
      if (distSearch.trim()) {
        const q = distSearch.trim().toLowerCase();
        if (!d.district.toLowerCase().includes(q) && !d.division.toLowerCase().includes(q) && !d.headquarters.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [overview, distStatusFilter, distSearch]);

  const filteredVolunteers = useMemo(() => {
    if (!overview) return [];
    if (volDistrictFilter === 'ALL') return overview.volunteers;
    return overview.volunteers.filter((v) => v.district === volDistrictFilter);
  }, [overview, volDistrictFilter]);

  const selectedIncident: EmergencyIncidentRecord | null = useMemo(() => {
    if (!overview) return null;
    return overview.incidents.find((i) => i.id === selectedIncidentId) || overview.incidents[0] || null;
  }, [overview, selectedIncidentId]);

  useEffect(() => {
    if (selectedIncident) {
      setAssignVolIds(selectedIncident.assigned_volunteer_ids || []);
    }
  }, [selectedIncident]);

  if (!isAuthorized) {
    return (
      <OpsAuthGate
        currentUser={currentUser}
        allowedRoles={['State Operator', 'Administrator', 'Monitoring operator']}
        title="State Operator Control Centre Sign-In"
        subtitle="Sign in with State Operator credentials to coordinate all 31 Karnataka districts, assign volunteers, verify incidents, manage the Safe Map, and review recovery reports."
        onAuthenticated={onAuthenticated}
      />
    );
  }

  const openDistrictEditor = (d: DistrictOpsSummary) => {
    setEditingDistrict(d);
    setEditDistStatus(d.status);
    setEditNeedsVols(d.needs_additional_volunteers);
    setEditNeededCount(d.additional_volunteers_needed);
    setEditDistNotes(d.notes);
  };

  const handleSaveDistrictStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDistrict) return;
    setError(null);
    try {
      await opsApi.updateDistrictStatus(editingDistrict.district, {
        status: editDistStatus,
        needs_additional_volunteers: editNeedsVols,
        additional_volunteers_needed: editNeededCount,
        notes: editDistNotes,
      });
      setNotice(`Updated operational status for ${editingDistrict.district} to ${editDistStatus}.`);
      setEditingDistrict(null);
      await loadOverview();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSaveVolunteer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (editingVol) {
        await opsApi.updateVolunteer(editingVol.id, {
          full_name: vName,
          district: vDistrict,
          assigned_area: vArea,
          phone: vPhone,
          emergency_contact: vEmergencyContact,
          skills_training: vSkills,
          availability_status: vAvailability,
          current_assignment: vAssignment,
        });
        setNotice(`Updated volunteer ${vName} (${vDistrict}).`);
      } else {
        await opsApi.createVolunteer({
          full_name: vName,
          district: vDistrict,
          assigned_area: vArea,
          phone: vPhone,
          emergency_contact: vEmergencyContact,
          skills_training: vSkills,
          availability_status: vAvailability,
          current_assignment: vAssignment || `Assigned to ${vDistrict} EOC`,
          is_demo: vIsDemo,
        });
        setNotice(`Registered and assigned volunteer ${vName} to ${vDistrict}.`);
      }
      setShowAddVol(false);
      setEditingVol(null);
      setVName('');
      setVArea('');
      setVPhone('');
      setVEmergencyContact('');
      setVSkills('');
      setVAssignment('');
      await loadOverview();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleToggleVolunteerActive = async (v: VolunteerRecord) => {
    setError(null);
    try {
      await opsApi.updateVolunteer(v.id, {
        is_active: !v.is_active,
        availability_status: !v.is_active ? 'Available' : 'Inactive',
      });
      setNotice(`${v.full_name} marked ${!v.is_active ? 'Active' : 'Deactivated'}.`);
      await loadOverview();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const startEditVolunteer = (v: VolunteerRecord) => {
    setEditingVol(v);
    setVName(v.full_name);
    setVDistrict(v.district);
    setVArea(v.assigned_area);
    setVPhone(v.phone);
    setVEmergencyContact(v.emergency_contact);
    setVSkills(v.skills_training);
    setVAvailability(v.availability_status === 'Inactive' ? 'Available' : v.availability_status);
    setVAssignment(v.current_assignment);
    setVIsDemo(v.is_demo);
    setShowAddVol(true);
  };

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await opsApi.createIncident({
        district: incDistrict,
        disaster_type: incType,
        location_detail: incLocation,
        severity: incSeverity,
        description: incDesc,
        people_needing_assistance: incPeople ? Number(incPeople) : null,
      });
      setNotice(`Incident ${res.incident.incident_code} logged for ${incDistrict}.`);
      setShowNewIncident(false);
      setIncLocation('');
      setIncDesc('');
      setIncPeople('');
      setSelectedIncidentId(res.incident.id);
      await loadOverview();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleIncidentWorkflowUpdate = async (
    inc: EmergencyIncidentRecord,
    updates: {
      verification_status?: string;
      response_status?: string;
      workflow_step?: number;
      assigned_volunteer_ids?: number[];
      people_assistance_verified?: boolean;
      action?: string;
      defaultNote: string;
    }
  ) => {
    setError(null);
    try {
      await opsApi.updateIncident(inc.id, {
        verification_status: updates.verification_status,
        response_status: updates.response_status,
        workflow_step: updates.workflow_step,
        assigned_volunteer_ids: updates.assigned_volunteer_ids,
        people_assistance_verified: updates.people_assistance_verified,
        action: updates.action,
        note: incNoteInput.trim() || updates.defaultNote,
      });
      setIncNoteInput('');
      setNotice(`Updated ${inc.incident_code} (${inc.district}) to Step ${updates.workflow_step || inc.workflow_step}.`);
      await loadOverview();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await opsApi.createTask({
        district: taskDistrict,
        incident_id: taskIncidentId ? Number(taskIncidentId) : null,
        assigned_volunteer_id: taskVolId ? Number(taskVolId) : null,
        title: taskTitle,
        description: taskDesc,
        priority: taskPriority,
      });
      setNotice(`Dispatched task to ${taskDistrict} volunteers.`);
      setTaskTitle('');
      setTaskDesc('');
      await loadOverview();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await opsApi.sendMessage({
        district: msgDistrict,
        recipient_scope: msgDistrict === 'All Districts' ? 'All Districts Broadcast' : 'District Volunteers',
        message_type: msgType,
        subject: msgSubject,
        body: msgBody,
      });
      setNotice(`Instruction logged and confirmed in Operations DB for ${msgDistrict}.`);
      setMsgSubject('');
      setMsgBody('');
      await loadOverview();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const totals = overview?.totals;

  return (
    <div className="space-y-5 text-slate-100">
      {/* Header */}
      <header className="rounded-xl bg-[#071426] border border-white/10 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-[#5eead4]">
              <ShieldCheck className="w-4 h-4" />
              <span>Karnataka State Emergency Operations Centre · {currentUser.name}</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-white tracking-tight">
              State Operator Control Centre
            </h1>
            <p className="text-xs text-slate-300">
              Coordinate disaster response across all 31 districts, assign district volunteers, verify field incidents, and dispatch safety instructions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab('safemap')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0d1f36] hover:bg-[#142d4f] border border-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-[#5eead4]" />
              <span>Karnataka Safe Map</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('recovery')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0d1f36] hover:bg-[#142d4f] border border-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-amber-300" />
              <span>After-Disaster Recovery</span>
            </button>
            <button
              type="button"
              onClick={loadOverview}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0f4c5c] hover:bg-[#146478] border border-[#5eead4]/40 text-xs font-semibold text-white cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#5eead4] ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Summary Metric Strip */}
        {totals && (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 pt-3 border-t border-white/10 text-xs">
            <div className="rounded-lg bg-[#050e1c] border border-white/10 px-3.5 py-2.5">
              <div className="text-[11px] text-slate-400">Monitored Districts</div>
              <div className="font-mono tabular-nums text-lg font-bold text-white">{totals.total_districts}</div>
            </div>
            <div className="rounded-lg bg-[#050e1c] border border-white/10 px-3.5 py-2.5">
              <div className="text-[11px] text-slate-400">Active Emergencies / Response</div>
              <div className="font-mono tabular-nums text-lg font-bold text-red-300">{totals.emergency_districts}</div>
            </div>
            <div className="rounded-lg bg-[#050e1c] border border-white/10 px-3.5 py-2.5">
              <div className="text-[11px] text-slate-400">Districts on Alert</div>
              <div className="font-mono tabular-nums text-lg font-bold text-amber-300">{totals.alert_districts}</div>
            </div>
            <div className="rounded-lg bg-[#050e1c] border border-white/10 px-3.5 py-2.5">
              <div className="text-[11px] text-slate-400">Need Extra Volunteers</div>
              <div className="font-mono tabular-nums text-lg font-bold text-orange-300">{totals.needing_volunteers_districts}</div>
            </div>
            <div className="rounded-lg bg-[#050e1c] border border-white/10 px-3.5 py-2.5">
              <div className="text-[11px] text-slate-400">Active Volunteers</div>
              <div className="font-mono tabular-nums text-lg font-bold text-[#5eead4]">{totals.active_volunteers}</div>
            </div>
            <div className="rounded-lg bg-[#050e1c] border border-white/10 px-3.5 py-2.5">
              <div className="text-[11px] text-slate-400">Active / Resolved Incidents</div>
              <div className="font-mono tabular-nums text-lg font-bold text-white">
                {totals.active_incidents} / {totals.resolved_incidents}
              </div>
            </div>
          </div>
        )}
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

      {/* Navigation Tabs (One section visible at a time) */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-[#071426] border border-white/10 text-xs">
        {[
          { id: 'districts', label: '31 Districts Overview' },
          { id: 'volunteers', label: 'Volunteers & Assignment' },
          { id: 'incidents', label: 'Incidents & 10-Step Workflow' },
          { id: 'tasks', label: 'Volunteer Tasks' },
          { id: 'comms', label: 'Operator Communications' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as OperatorTab)}
            className={`px-3.5 py-2 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-[#0f4c5c] text-white border border-[#5eead4]/40'
                : 'text-slate-300 hover:text-white hover:bg-[#0d1f36]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: 31 DISTRICTS OVERVIEW */}
      {activeTab === 'districts' && overview && (
        <section className="rounded-xl bg-[#071426] border border-white/10 p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">Karnataka 31-District Operational Status</h2>
              <p className="text-xs text-slate-400">
                Inspect district readiness, active emergencies, volunteer coverage, and additional staffing requests.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={distSearch}
                  onChange={(e) => setDistSearch(e.target.value)}
                  placeholder="Search district or HQ..."
                  className="bg-[#050e1c] border border-white/15 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#5eead4]"
                />
              </div>

              <select
                value={distStatusFilter}
                onChange={(e) => setDistStatusFilter(e.target.value)}
                className="bg-[#050e1c] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="Emergency">Emergency</option>
                <option value="Response in Progress">Response in Progress</option>
                <option value="Alert">Alert</option>
                <option value="NEEDS_VOLS">Needs Additional Volunteers</option>
                <option value="Normal">Normal</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>
          </div>

          {editingDistrict && (
            <form onSubmit={handleSaveDistrictStatus} className="rounded-lg bg-[#050e1c] border border-cyan-500/35 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">Update District Status: {editingDistrict.district}</span>
                <button type="button" onClick={() => setEditingDistrict(null)} className="text-slate-400 hover:text-white cursor-pointer">
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">Operational Status</label>
                  <select
                    value={editDistStatus}
                    onChange={(e) => setEditDistStatus(e.target.value as DistrictOpsStatus)}
                    className="w-full bg-[#071426] border border-white/15 rounded-lg px-3 py-2 text-white"
                  >
                    <option value="Normal">Normal</option>
                    <option value="Alert">Alert</option>
                    <option value="Emergency">Emergency</option>
                    <option value="Response in Progress">Response in Progress</option>
                    <option value="Resolved">Resolved</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Additional Volunteers Needed</label>
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      checked={editNeedsVols}
                      onChange={(e) => setEditNeedsVols(e.target.checked)}
                      className="w-4 h-4"
                    />
                    <span className="text-slate-200">Flag Need</span>
                    {editNeedsVols && (
                      <input
                        type="number"
                        min={1}
                        value={editNeededCount}
                        onChange={(e) => setEditNeededCount(Number(e.target.value))}
                        className="w-20 bg-[#071426] border border-white/15 rounded px-2 py-1 text-white font-mono"
                      />
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Situation Notes</label>
                  <input
                    type="text"
                    value={editDistNotes}
                    onChange={(e) => setEditDistNotes(e.target.value)}
                    className="w-full bg-[#071426] border border-white/15 rounded-lg px-3 py-2 text-white"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-[#0f4c5c] hover:bg-[#146478] text-white font-semibold cursor-pointer">
                  Save District Status
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#050e1c] text-slate-400 font-mono text-[11px] uppercase border-b border-white/10">
                <tr>
                  <th className="py-3 px-3">District</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Volunteers</th>
                  <th className="py-3 px-3">Incidents / Tasks</th>
                  <th className="py-3 px-3">Staffing Need</th>
                  <th className="py-3 px-3">Notes</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07]">
                {filteredDistricts.map((d) => (
                  <tr key={d.id} className="hover:bg-[#0b1c34] transition-colors">
                    <td className="py-3 px-3">
                      <div className="font-semibold text-white">{d.district}</div>
                      <div className="text-[11px] text-slate-400">
                        {d.division} Division · HQ: {d.headquarters}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={`inline-block px-2.5 py-1 rounded border text-[11px] font-semibold ${STATUS_BADGE_STYLES[d.status]}`}>
                        {d.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                      <span className="text-white font-semibold">{d.volunteer_count}</span>
                      <span className="text-slate-400 text-[11px]">
                        {' '}
                        ({d.available_volunteers} avail · {d.deployed_volunteers} deployed)
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                      <span className={d.active_incident_count > 0 ? 'text-amber-300 font-semibold' : 'text-slate-300'}>
                        {d.active_incident_count} active
                      </span>
                      <span className="text-slate-500"> · {d.pending_task_count} tasks</span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {d.needs_additional_volunteers ? (
                        <span className="text-orange-300 font-semibold">
                          Needs +{d.additional_volunteers_needed || 1} volunteers
                        </span>
                      ) : (
                        <span className="text-slate-400">Adequate</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-300 max-w-xs truncate" title={d.notes}>
                      {d.notes || '—'}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openDistrictEditor(d)}
                        className="px-2.5 py-1 rounded bg-[#0d1f36] hover:bg-[#142d4f] border border-white/15 text-[11px] text-white cursor-pointer"
                      >
                        Status
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setVDistrict(d.district);
                          setShowAddVol(true);
                          setActiveTab('volunteers');
                        }}
                        className="px-2.5 py-1 rounded bg-[#0f4c5c] hover:bg-[#146478] text-[11px] text-white cursor-pointer"
                      >
                        Assign Vol
                      </button>
                      {onInspectDistrictVolunteer && (
                        <button
                          type="button"
                          onClick={() => onInspectDistrictVolunteer(d.district)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0d1f36] hover:bg-[#142d4f] border border-cyan-500/30 text-[11px] text-[#5eead4] cursor-pointer"
                        >
                          <span>Dashboard</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 2: VOLUNTEERS & ASSIGNMENT */}
      {activeTab === 'volunteers' && overview && (
        <section className="rounded-xl bg-[#071426] border border-white/10 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">District Volunteer Assignment &amp; Roster</h2>
              <p className="text-xs text-slate-400">
                Add, edit, reassign, or deactivate volunteers. Seeded starter desks are explicitly labeled DEMO.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={volDistrictFilter}
                onChange={(e) => setVolDistrictFilter(e.target.value)}
                className="bg-[#050e1c] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white"
              >
                <option value="ALL">All 31 Districts</option>
                {KARNATAKA_DISTRICTS.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  setEditingVol(null);
                  setVName('');
                  setVArea('');
                  setVPhone('');
                  setVEmergencyContact('');
                  setVSkills('');
                  setVAssignment('');
                  setShowAddVol(!showAddVol);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0f4c5c] hover:bg-[#146478] border border-[#5eead4]/40 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#5eead4]" />
                <span>{showAddVol ? 'Close Form' : 'Add / Assign Volunteer'}</span>
              </button>
            </div>
          </div>

          {showAddVol && (
            <form onSubmit={handleSaveVolunteer} className="rounded-lg bg-[#050e1c] border border-cyan-500/35 p-4 space-y-3 text-xs">
              <div className="font-bold text-white">
                {editingVol ? `Edit / Reassign Volunteer (${editingVol.volunteer_code})` : 'Register & Assign District Volunteer'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">Full Name</label>
                  <input required value={vName} onChange={(e) => setVName(e.target.value)} placeholder="Volunteer full name" className="w-full bg-[#071426] border border-white/15 rounded-lg px-3 py-2 text-white" />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Assigned District</label>
                  <select value={vDistrict} onChange={(e) => setVDistrict(e.target.value)} className="w-full bg-[#071426] border border-white/15 rounded-lg px-3 py-2 text-white">
                    {KARNATAKA_DISTRICTS.map((d) => (
                      <option key={d.id} value={d.name}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Taluk / Assigned Area</label>
                  <input required value={vArea} onChange={(e) => setVArea(e.target.value)} placeholder="e.g., Yelahanka Taluk / Zone 2" className="w-full bg-[#071426] border border-white/15 rounded-lg px-3 py-2 text-white" />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Phone Number</label>
                  <input required value={vPhone} onChange={(e) => setVPhone(e.target.value)} placeholder="Official or verified contact number" className="w-full bg-[#071426] border border-white/15 rounded-lg px-3 py-2 text-white" />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Emergency Contact</label>
                  <input required value={vEmergencyContact} onChange={(e) => setVEmergencyContact(e.target.value)} placeholder="Next of kin / EOC contact" className="w-full bg-[#071426] border border-white/15 rounded-lg px-3 py-2 text-white" />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Availability Status</label>
                  <select value={vAvailability} onChange={(e) => setVAvailability(e.target.value as any)} className="w-full bg-[#071426] border border-white/15 rounded-lg px-3 py-2 text-white">
                    <option value="Available">Available</option>
                    <option value="On Standby">On Standby</option>
                    <option value="Deployed">Deployed</option>
                    <option value="Off Duty">Off Duty</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-300 mb-1">Skills &amp; Training</label>
                  <input required value={vSkills} onChange={(e) => setVSkills(e.target.value)} placeholder="First Aid, Boat Logistics, Flood Evacuation, Shelter Support" className="w-full bg-[#071426] border border-white/15 rounded-lg px-3 py-2 text-white" />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Current Assignment</label>
                  <input value={vAssignment} onChange={(e) => setVAssignment(e.target.value)} placeholder="Standby / Incident ID / Shelter duty" className="w-full bg-[#071426] border border-white/15 rounded-lg px-3 py-2 text-white" />
                </div>
              </div>
              {!editingVol && (
                <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input type="checkbox" checked={vIsDemo} onChange={(e) => setVIsDemo(e.target.checked)} />
                  <span>Mark this volunteer entry as a DEMO training record</span>
                </label>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowAddVol(false)} className="px-4 py-1.5 rounded-lg bg-[#0d1f36] text-slate-300 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-[#0f4c5c] hover:bg-[#146478] text-white font-semibold cursor-pointer">
                  {editingVol ? 'Save Changes' : 'Save Volunteer'}
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#050e1c] text-slate-400 font-mono text-[11px] uppercase border-b border-white/10">
                <tr>
                  <th className="py-3 px-3">Volunteer ID &amp; Name</th>
                  <th className="py-3 px-3">District &amp; Area</th>
                  <th className="py-3 px-3">Contacts</th>
                  <th className="py-3 px-3">Skills &amp; Training</th>
                  <th className="py-3 px-3">Availability</th>
                  <th className="py-3 px-3">Current Assignment</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07]">
                {filteredVolunteers.map((v) => (
                  <tr key={v.id} className={`hover:bg-[#0b1c34] ${!v.is_active ? 'opacity-55' : ''}`}>
                    <td className="py-3 px-3">
                      <div className="font-mono text-[11px] text-[#5eead4]">
                        {v.volunteer_code} {v.is_demo ? '· DEMO' : ''}
                      </div>
                      <div className="font-semibold text-white">{v.full_name}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-white">{v.district}</div>
                      <div className="text-[11px] text-slate-400">{v.assigned_area}</div>
                    </td>
                    <td className="py-3 px-3 text-[11px]">
                      <div className="text-slate-200">{v.phone}</div>
                      <div className="text-slate-400">Emerg: {v.emergency_contact}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-300 max-w-xs">{v.skills_training}</td>
                    <td className="py-3 px-3 whitespace-nowrap font-semibold">
                      <span
                        className={
                          !v.is_active
                            ? 'text-slate-500'
                            : v.availability_status === 'Available'
                            ? 'text-emerald-400'
                            : v.availability_status === 'Deployed'
                            ? 'text-amber-300'
                            : 'text-cyan-300'
                        }
                      >
                        {v.is_active ? v.availability_status : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-300 max-w-xs">{v.current_assignment}</td>
                    <td className="py-3 px-3 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => startEditVolunteer(v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0d1f36] hover:bg-[#142d4f] border border-white/15 text-[11px] text-white cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit / Reassign</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleVolunteerActive(v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0d1f36] hover:bg-[#142d4f] border border-white/15 text-[11px] text-amber-200 cursor-pointer"
                      >
                        {v.is_active ? <UserX className="w-3 h-3" /> : <UserCheck className="w-3 h-3" />}
                        <span>{v.is_active ? 'Deactivate' : 'Activate'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: INCIDENTS & 10-STEP WORKFLOW */}
      {activeTab === 'incidents' && overview && (
        <section className="space-y-4">
          <div className="rounded-xl bg-[#071426] border border-white/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">Emergency Incident Management &amp; 10-Step Workflow</h2>
              <p className="text-xs text-slate-400">
                Verify citizen/volunteer reports, assign district volunteers, coordinate safe routes/shelters, and close verified incidents.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewIncident(!showNewIncident)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0f4c5c] hover:bg-[#146478] border border-[#5eead4]/40 text-xs font-semibold text-white cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-[#5eead4]" />
              <span>{showNewIncident ? 'Close Form' : 'Log New Incident'}</span>
            </button>
          </div>

          {showNewIncident && (
            <form onSubmit={handleCreateIncident} className="rounded-xl bg-[#071426] border border-cyan-500/35 p-5 space-y-3 text-xs">
              <div className="font-bold text-white">Report / Log Verified Incident</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">District</label>
                  <select value={incDistrict} onChange={(e) => setIncDistrict(e.target.value)} className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white">
                    {KARNATAKA_DISTRICTS.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Disaster Type</label>
                  <select value={incType} onChange={(e) => setIncType(e.target.value)} className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white">
                    <option value="Flood">Flood</option>
                    <option value="Landslide">Landslide</option>
                    <option value="Earthquake">Earthquake</option>
                    <option value="Cyclone / Storm">Cyclone / Storm</option>
                    <option value="Infrastructure Collapse">Infrastructure Collapse</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Severity</label>
                  <select value={incSeverity} onChange={(e) => setIncSeverity(e.target.value as any)} className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white">
                    <option value="Low">Low</option>
                    <option value="Moderate">Moderate</option>
                    <option value="High">High</option>
                    <option value="Severe">Severe</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">People Needing Assistance (Optional)</label>
                  <input type="number" min={0} value={incPeople} onChange={(e) => setIncPeople(e.target.value)} placeholder="Count if known" className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white font-mono" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-300 mb-1">Specific Location</label>
                  <input required value={incLocation} onChange={(e) => setIncLocation(e.target.value)} placeholder="Village, taluk, bridge, or landmark" className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-300 mb-1">Incident Description</label>
                  <input required value={incDesc} onChange={(e) => setIncDesc(e.target.value)} placeholder="Observed conditions, impact, and verification source" className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white" />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowNewIncident(false)} className="px-4 py-1.5 rounded-lg bg-[#0d1f36] text-slate-300 cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-[#0f4c5c] hover:bg-[#146478] text-white font-semibold cursor-pointer">Submit Incident</button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Incident List */}
            <div className="lg:col-span-5 rounded-xl bg-[#071426] border border-white/10 p-4 space-y-2.5 max-h-[650px] overflow-y-auto">
              {overview.incidents.map((inc) => (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => setSelectedIncidentId(inc.id)}
                  className={`w-full text-left rounded-lg border p-3.5 transition-colors cursor-pointer space-y-1.5 ${
                    selectedIncident?.id === inc.id
                      ? 'bg-[#0e2644] border-[#5eead4]/60'
                      : 'bg-[#050e1c] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-[#5eead4]">
                      {inc.incident_code} {inc.is_demo ? '· DEMO' : ''}
                    </span>
                    <span className={inc.response_status === 'Resolved' ? 'text-emerald-400' : 'text-amber-300'}>
                      Step {inc.workflow_step}/10 · {inc.response_status}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-white">
                    {inc.district} — {inc.disaster_type} ({inc.severity})
                  </div>
                  <div className="text-xs text-slate-300 truncate">{inc.location_detail}</div>
                  <div className="text-[11px] text-slate-400">
                    Verification: {inc.verification_status} · Reported by {inc.reported_by}
                  </div>
                </button>
              ))}
            </div>

            {/* Selected Incident Detail & 10-Step Workflow Controls */}
            <div className="lg:col-span-7 rounded-xl bg-[#071426] border border-white/10 p-5 space-y-5">
              {!selectedIncident ? (
                <div className="text-xs text-slate-400 py-10 text-center">Select an incident to inspect its workflow.</div>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                    <div className="space-y-1">
                      <div className="font-mono text-xs text-[#5eead4]">
                        {selectedIncident.incident_code} · {selectedIncident.district} · {selectedIncident.occurred_at}
                        {selectedIncident.is_demo ? ' · DEMO RECORD' : ''}
                      </div>
                      <h3 className="text-lg font-bold text-white">
                        {selectedIncident.disaster_type} — {selectedIncident.location_detail}
                      </h3>
                      <p className="text-xs text-slate-300 leading-relaxed">{selectedIncident.description}</p>
                    </div>
                    <div className="text-right text-xs space-y-1">
                      <div className="font-semibold text-amber-300">Severity: {selectedIncident.severity}</div>
                      <div className="text-slate-300">Status: {selectedIncident.response_status}</div>
                      <div className={selectedIncident.verification_status === 'Verified' ? 'text-emerald-400' : 'text-orange-300'}>
                        {selectedIncident.verification_status}
                      </div>
                    </div>
                  </div>

                  {/* Key Metrics */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="rounded-lg bg-[#050e1c] border border-white/10 p-3">
                      <div className="text-slate-400">Reported By</div>
                      <div className="font-semibold text-white mt-0.5">{selectedIncident.reported_by}</div>
                      <div className="text-[11px] text-slate-400">{selectedIncident.reporter_role}</div>
                    </div>
                    <div className="rounded-lg bg-[#050e1c] border border-white/10 p-3">
                      <div className="text-slate-400">People Needing Assistance</div>
                      <div className="font-mono tabular-nums font-bold text-white mt-0.5">
                        {selectedIncident.people_needing_assistance !== null
                          ? `${selectedIncident.people_needing_assistance} (${selectedIncident.people_assistance_verified ? 'Verified' : 'Pending Verification'})`
                          : 'Not yet assessed'}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#050e1c] border border-white/10 p-3">
                      <div className="text-slate-400">Assigned Volunteers</div>
                      <div className="font-mono tabular-nums font-bold text-[#5eead4] mt-0.5">
                        {selectedIncident.assigned_volunteer_ids.length} assigned
                      </div>
                    </div>
                  </div>

                  {selectedIncident.photo_data_url && (
                    <div className="rounded-lg bg-[#050e1c] border border-white/10 p-3 space-y-2">
                      <div className="text-xs font-semibold text-slate-200">Uploaded Field Photograph</div>
                      <img
                        src={selectedIncident.photo_data_url}
                        alt={selectedIncident.photo_caption || 'Incident field photograph'}
                        className="max-h-56 rounded-lg object-contain border border-white/10"
                      />
                      {selectedIncident.photo_caption && (
                        <div className="text-[11px] text-slate-400">{selectedIncident.photo_caption}</div>
                      )}
                    </div>
                  )}

                  {/* 10-Step Workflow Progress Bar */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-white">10-Step Disaster Response Workflow</div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-[11px]">
                      {WORKFLOW_STEPS.map((ws) => {
                        const done = selectedIncident.workflow_step >= ws.step;
                        return (
                          <div
                            key={ws.step}
                            className={`rounded-md px-2 py-1.5 border ${
                              done
                                ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200 font-medium'
                                : 'bg-[#050e1c] border-white/10 text-slate-400'
                            }`}
                          >
                            {ws.label}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Operator Workflow Controls */}
                  <div className="rounded-lg bg-[#050e1c] border border-white/10 p-4 space-y-3 text-xs">
                    <div className="font-semibold text-white">Operator Workflow Actions</div>

                    <div>
                      <label className="block text-slate-400 mb-1">
                        Assign District Volunteers ({selectedIncident.district})
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {overview.volunteers
                          .filter((v) => v.is_active && v.district === selectedIncident.district)
                          .map((v) => {
                            const checked = assignVolIds.includes(v.id);
                            return (
                              <label
                                key={v.id}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border cursor-pointer ${
                                  checked ? 'bg-[#0f4c5c] border-[#5eead4]/50 text-white' : 'bg-[#071426] border-white/10 text-slate-300'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setAssignVolIds((prev) =>
                                      prev.includes(v.id) ? prev.filter((id) => id !== v.id) : [...prev, v.id]
                                    )
                                  }
                                />
                                <span>{v.full_name} ({v.availability_status})</span>
                              </label>
                            );
                          })}
                        {overview.volunteers.filter((v) => v.is_active && v.district === selectedIncident.district).length === 0 && (
                          <span className="text-slate-400">No active volunteers in {selectedIncident.district} yet. Assign one in the Volunteers tab.</span>
                        )}
                      </div>
                    </div>

                    <input
                      type="text"
                      value={incNoteInput}
                      onChange={(e) => setIncNoteInput(e.target.value)}
                      placeholder="Optional operator verification / dispatch note for the audit log..."
                      className="w-full bg-[#071426] border border-white/15 rounded-lg px-3 py-2 text-white"
                    />

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleIncidentWorkflowUpdate(selectedIncident, {
                            verification_status: 'Verified',
                            response_status: 'Verified',
                            workflow_step: Math.max(2, selectedIncident.workflow_step),
                            action: 'OPERATOR_VERIFIED',
                            defaultNote: 'Step 2: State Operator verified incident telemetry and location report.',
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                      >
                        Step 2: Verify Incident
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleIncidentWorkflowUpdate(selectedIncident, {
                            verification_status: 'Verified',
                            response_status: 'Volunteers Assigned',
                            workflow_step: Math.max(4, selectedIncident.workflow_step),
                            assigned_volunteer_ids: assignVolIds,
                            action: 'VOLUNTEERS_ASSIGNED',
                            defaultNote: `Steps 3–5: Assigned ${assignVolIds.length} district volunteer(s) to ${selectedIncident.district}.`,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#0f4c5c] hover:bg-[#146478] text-white font-semibold cursor-pointer"
                      >
                        Steps 4–5: Assign Selected Volunteers
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleIncidentWorkflowUpdate(selectedIncident, {
                            people_assistance_verified: true,
                            response_status: 'Evacuation & Relief',
                            workflow_step: Math.max(7, selectedIncident.workflow_step),
                            action: 'SAFE_ROUTES_PROVIDED',
                            defaultNote: 'Steps 7–8: Verified safe routes/shelters coordinated and assistance count confirmed.',
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-blue-800 hover:bg-blue-700 text-white font-semibold cursor-pointer"
                      >
                        Steps 7–8: Confirm Safe Routes &amp; Assistance
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleIncidentWorkflowUpdate(selectedIncident, {
                            verification_status: 'Verified',
                            response_status: 'Resolved',
                            workflow_step: 10,
                            action: 'INCIDENT_RESOLVED',
                            defaultNote: 'Step 10: Operator reviewed field completion reports and marked incident Resolved.',
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white font-semibold cursor-pointer"
                      >
                        Step 10: Mark Resolved
                      </button>
                    </div>
                  </div>

                  {/* Activity History */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-white">Updates &amp; Activity History</div>
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {(selectedIncident.updates || []).map((u) => (
                        <div key={u.id} className="rounded-lg bg-[#050e1c] border border-white/[0.08] p-2.5 text-xs">
                          <div className="flex items-center justify-between text-[11px] text-slate-400">
                            <span>
                              Step {u.workflow_step} · {u.actor_name} ({u.actor_role})
                            </span>
                            <span className="font-mono">{u.created_at}</span>
                          </div>
                          <div className="text-slate-200 mt-1">{u.notes}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>
      )}

      {/* TAB 4: VOLUNTEER TASKS */}
      {activeTab === 'tasks' && overview && (
        <section className="rounded-xl bg-[#071426] border border-white/10 p-5 space-y-5">
          <div>
            <h2 className="text-base font-bold text-white">Assign Emergency Tasks to District Volunteers</h2>
            <p className="text-xs text-slate-400">
              Dispatch specific field tasks and track real-time completion updates from each district dashboard.
            </p>
          </div>

          <form onSubmit={handleCreateTask} className="rounded-lg bg-[#050e1c] border border-white/10 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-slate-300 mb-1">District</label>
              <select value={taskDistrict} onChange={(e) => setTaskDistrict(e.target.value)} className="w-full bg-[#071426] border border-white/15 rounded-lg px-3 py-2 text-white">
                {KARNATAKA_DISTRICTS.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Related Incident (Optional)</label>
              <select value={taskIncidentId} onChange={(e) => setTaskIncidentId(e.target.value)} className="w-full bg-[#071426] border border-white/15 rounded-lg px-3 py-2 text-white">
                <option value="">General District Task</option>
                {overview.incidents.filter((i) => i.district === taskDistrict).map((i) => (
                  <option key={i.id} value={String(i.id)}>{i.incident_code} — {i.disaster_type}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Assign Volunteer (Optional)</label>
              <select value={taskVolId} onChange={(e) => setTaskVolId(e.target.value)} className="w-full bg-[#071426] border border-white/15 rounded-lg px-3 py-2 text-white">
                <option value="">All District Volunteers</option>
                {overview.volunteers.filter((v) => v.is_active && v.district === taskDistrict).map((v) => (
                  <option key={v.id} value={String(v.id)}>{v.full_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Priority</label>
              <select value={taskPriority} onChange={(e) => setTaskPriority(e.target.value as any)} className="w-full bg-[#071426] border border-white/15 rounded-lg px-3 py-2 text-white">
                <option value="Normal">Normal</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-slate-300 mb-1">Task Title</label>
              <input required value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="e.g., Check relief camp bedding & drinking water readiness" className="w-full bg-[#071426] border border-white/15 rounded-lg px-3 py-2 text-white" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-slate-300 mb-1">Detailed Instructions</label>
              <div className="flex gap-2">
                <input required value={taskDesc} onChange={(e) => setTaskDesc(e.target.value)} placeholder="Step-by-step field guidance within volunteer safety scope" className="flex-1 bg-[#071426] border border-white/15 rounded-lg px-3 py-2 text-white" />
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#0f4c5c] hover:bg-[#146478] text-white font-semibold cursor-pointer shrink-0">
                  Dispatch Task
                </button>
              </div>
            </div>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#050e1c] text-slate-400 font-mono text-[11px] uppercase border-b border-white/10">
                <tr>
                  <th className="py-3 px-3">Task Code</th>
                  <th className="py-3 px-3">District</th>
                  <th className="py-3 px-3">Task &amp; Instructions</th>
                  <th className="py-3 px-3">Priority</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Field Completion Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07]">
                {overview.tasks.map((t) => (
                  <tr key={t.id} className="hover:bg-[#0b1c34]">
                    <td className="py-3 px-3 font-mono text-[#5eead4] whitespace-nowrap">{t.task_code}</td>
                    <td className="py-3 px-3 font-semibold text-white whitespace-nowrap">{t.district}</td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-white">{t.title}</div>
                      <div className="text-[11px] text-slate-400">{t.description}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={t.priority === 'Urgent' ? 'text-red-300 font-bold' : t.priority === 'High' ? 'text-amber-300' : 'text-slate-300'}>
                        {t.priority}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap font-semibold">
                      <span className={t.status === 'Completed' ? 'text-emerald-400' : t.status === 'In Progress' ? 'text-cyan-300' : 'text-amber-300'}>
                        {t.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-300">{t.completion_notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 5: INTERNAL COMMUNICATIONS */}
      {activeTab === 'comms' && overview && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form onSubmit={handleSendMessage} className="lg:col-span-5 rounded-xl bg-[#071426] border border-white/10 p-5 space-y-3 text-xs">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#5eead4]" />
              <span>Send Operator Instruction</span>
            </h2>
            <p className="text-[11px] text-slate-400">
              Messages are stored persistently in the Operations Database with delivery and read/acknowledgement timestamps.
            </p>
            <div>
              <label className="block text-slate-300 mb-1">Target District</label>
              <select value={msgDistrict} onChange={(e) => setMsgDistrict(e.target.value)} className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white">
                <option value="All Districts">All 31 Districts Broadcast</option>
                {KARNATAKA_DISTRICTS.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Communication Type</label>
              <select value={msgType} onChange={(e) => setMsgType(e.target.value)} className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white">
                <option value="Emergency Instruction">Emergency Instruction</option>
                <option value="District Announcement">District Announcement</option>
                <option value="Task Assignment">Task Assignment</option>
                <option value="Incident Update">Incident Update</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Subject</label>
              <input required value={msgSubject} onChange={(e) => setMsgSubject(e.target.value)} placeholder="Clear operational instruction subject" className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white" />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Instruction Details</label>
              <textarea required rows={4} value={msgBody} onChange={(e) => setMsgBody(e.target.value)} placeholder="Write instructions, safety boundaries, or verified routing updates..." className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white" />
            </div>
            <button type="submit" className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#0f4c5c] hover:bg-[#146478] text-white font-semibold cursor-pointer">
              <Send className="w-3.5 h-3.5 text-[#5eead4]" />
              <span>Send &amp; Record in Operations DB</span>
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl bg-[#071426] border border-white/10 p-5 space-y-3">
            <h2 className="text-base font-bold text-white">Operations Communication Log (Instructions &amp; Volunteer Requests)</h2>
            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
              {overview.messages.map((m) => (
                <div key={m.id} className="rounded-lg bg-[#050e1c] border border-white/10 p-3.5 text-xs space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[#5eead4]">
                      {m.message_type} · {m.district} ({m.recipient_scope})
                    </span>
                    <span className="font-mono text-slate-400">{m.created_at}</span>
                  </div>
                  <div className="text-sm font-bold text-white">{m.subject}</div>
                  <p className="text-slate-300 leading-relaxed">{m.body}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-[11px] text-slate-400">
                    <span>From: {m.sender_name} ({m.sender_role}) · {m.delivery_status}</span>
                    {m.acknowledged_at ? (
                      <span className="text-emerald-400 font-semibold">
                        Acknowledged by {m.acknowledged_by} ({m.acknowledged_at})
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          await opsApi.ackMessage(m.id, 'ack');
                          await loadOverview();
                        }}
                        className="px-2.5 py-1 rounded bg-[#0d1f36] hover:bg-[#142d4f] text-white cursor-pointer"
                      >
                        Mark Acknowledged
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
