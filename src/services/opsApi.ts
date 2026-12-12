import {
  DistrictOpsStatus,
  DistrictOpsSummary,
  EmergencyIncidentRecord,
  OperationsMessageRecord,
  RecoveryReportRecord,
  SafeMapFeatureRecord,
  SafeMapFeatureType,
  VolunteerRecord,
  VolunteerTaskRecord,
} from '../types';
import { getStoredJwtToken } from './backendApi';

async function opsFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredJwtToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || data.error || `HTTP ${res.status}`);
  }
  return data as T;
}

export interface OpsOverviewResponse {
  districts: DistrictOpsSummary[];
  totals: {
    total_districts: number;
    emergency_districts: number;
    alert_districts: number;
    needing_volunteers_districts: number;
    active_volunteers: number;
    active_incidents: number;
    resolved_incidents: number;
    open_tasks: number;
  };
  volunteers: VolunteerRecord[];
  incidents: EmergencyIncidentRecord[];
  tasks: VolunteerTaskRecord[];
  messages: OperationsMessageRecord[];
}

export interface VolunteerDashboardResponse {
  district: string;
  district_meta: { id: string; name: string; division: string; hq: string; lat: number; lng: number };
  district_status: {
    district: string;
    status: DistrictOpsStatus;
    needs_additional_volunteers: number | boolean;
    additional_volunteers_needed: number;
    notes: string;
    updated_at: string;
  };
  volunteers: VolunteerRecord[];
  incidents: EmergencyIncidentRecord[];
  tasks: VolunteerTaskRecord[];
  messages: OperationsMessageRecord[];
  alerts: Array<{
    id: number;
    alert_code: string;
    category: string;
    district: string;
    location: string;
    severity: string;
    state: string;
    observation_summary: string;
    safety_guidance: string;
    verification_status: string;
    event_timestamp: string;
  }>;
  safe_features: SafeMapFeatureRecord[];
}

export interface SafeMapResponse {
  features: SafeMapFeatureRecord[];
  volunteer_locations: Array<{
    id: number;
    volunteer_code: string;
    full_name: string;
    district: string;
    assigned_area: string;
    availability_status: string;
    shared_lat: number;
    shared_lng: number;
    is_demo: number | boolean;
  }>;
  viewer_role: string;
}

export interface HospitalDirectoryResponse {
  district: string;
  source: string;
  attribution: string;
  fetched_at: string;
  hospitals: Array<{
    id: string;
    name: string;
    address: string;
    latitude: number;
    longitude: number;
    osm_url: string | null;
  }>;
}

export interface RecoveryResponse {
  reports: RecoveryReportRecord[];
  resolved_incidents: EmergencyIncidentRecord[];
  completed_tasks: VolunteerTaskRecord[];
  infrastructure_and_shelters: SafeMapFeatureRecord[];
}

export const opsApi = {
  getOverview: () => opsFetch<OpsOverviewResponse>('/api/ops/overview'),

  updateDistrictStatus: (
    district: string,
    payload: {
      status: DistrictOpsStatus;
      needs_additional_volunteers: boolean;
      additional_volunteers_needed: number;
      notes: string;
    }
  ) =>
    opsFetch<{ district_status: any }>(`/api/ops/districts/${encodeURIComponent(district)}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getVolunteers: (district?: string) =>
    opsFetch<{ volunteers: VolunteerRecord[]; assignments: any[] }>(
      district ? `/api/ops/volunteers?district=${encodeURIComponent(district)}` : '/api/ops/volunteers'
    ),

  createVolunteer: (payload: {
    full_name: string;
    district: string;
    assigned_area: string;
    phone: string;
    emergency_contact: string;
    skills_training: string;
    availability_status: string;
    current_assignment: string;
    is_demo?: boolean;
  }) =>
    opsFetch<{ volunteer: VolunteerRecord }>('/api/ops/volunteers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateVolunteer: (id: number, payload: Partial<VolunteerRecord>) =>
    opsFetch<{ volunteer: VolunteerRecord }>(`/api/ops/volunteers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getVolunteerDashboard: (district: string) =>
    opsFetch<VolunteerDashboardResponse>(`/api/ops/volunteer/dashboard/${encodeURIComponent(district)}`),

  getIncidents: (district?: string) =>
    opsFetch<{ incidents: EmergencyIncidentRecord[] }>(
      district ? `/api/ops/incidents?district=${encodeURIComponent(district)}` : '/api/ops/incidents'
    ),

  createIncident: (payload: {
    disaster_type: string;
    district: string;
    location_detail: string;
    latitude?: number | null;
    longitude?: number | null;
    description: string;
    severity: 'Low' | 'Moderate' | 'High' | 'Severe';
    people_needing_assistance?: number | null;
    photo_data_url?: string | null;
    photo_caption?: string | null;
    is_demo?: boolean;
  }) =>
    opsFetch<{ incident: EmergencyIncidentRecord }>('/api/ops/incidents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateIncident: (
    id: number,
    payload: {
      verification_status?: string;
      response_status?: string;
      workflow_step?: number;
      severity?: string;
      assigned_volunteer_ids?: number[];
      people_needing_assistance?: number | null;
      people_assistance_verified?: boolean;
      note?: string;
      action?: string;
    }
  ) =>
    opsFetch<{ incident: EmergencyIncidentRecord }>(`/api/ops/incidents/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  createTask: (payload: {
    district: string;
    incident_id?: number | null;
    assigned_volunteer_id?: number | null;
    title: string;
    description: string;
    priority: 'Normal' | 'High' | 'Urgent';
  }) =>
    opsFetch<{ task: VolunteerTaskRecord }>('/api/ops/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTask: (id: number, payload: { status: 'Pending' | 'In Progress' | 'Completed'; completion_notes?: string }) =>
    opsFetch<{ task: VolunteerTaskRecord }>(`/api/ops/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getMessages: (district?: string) =>
    opsFetch<{ messages: OperationsMessageRecord[] }>(
      district ? `/api/ops/messages?district=${encodeURIComponent(district)}` : '/api/ops/messages'
    ),

  sendMessage: (payload: {
    district: string;
    recipient_scope: string;
    message_type: string;
    subject: string;
    body: string;
    incident_id?: number | null;
  }) =>
    opsFetch<{ message: OperationsMessageRecord }>('/api/ops/messages', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  ackMessage: (id: number, action: 'read' | 'ack' = 'ack') =>
    opsFetch<{ message: OperationsMessageRecord }>(`/api/ops/messages/${id}/ack`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),

  getSafeMapFeatures: (district?: string) =>
    opsFetch<SafeMapResponse>(
      district && district !== 'All districts'
        ? `/api/safe-map/features?district=${encodeURIComponent(district)}`
        : '/api/safe-map/features'
    ),

  getHospitals: (district: string, latitude?: number, longitude?: number) => {
    const params = new URLSearchParams({ district });
    if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
      params.set('latitude', String(latitude));
      params.set('longitude', String(longitude));
    }
    return opsFetch<HospitalDirectoryResponse>(`/api/hospitals?${params.toString()}`);
  },

  createSafeMapFeature: (payload: {
    district: string;
    feature_type: SafeMapFeatureType;
    name: string;
    location_detail: string;
    latitude?: number | null;
    longitude?: number | null;
    route_coords?: [number, number][] | null;
    verification_status: 'VERIFIED' | 'UNVERIFIED_REPORT' | 'DEMO';
    explicit_verified: boolean;
    capacity_or_notes?: string;
    road_status?: string;
    is_demo?: boolean;
    available_beds?: number | null;
    total_beds?: number | null;
    bed_data_source?: string | null;
    emergency_contact?: string | null;
  }) =>
    opsFetch<{ feature: SafeMapFeatureRecord }>('/api/safe-map/features', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateSafeMapFeature: (
    id: number,
    payload: {
      verification_status?: 'VERIFIED' | 'UNVERIFIED_REPORT' | 'DEMO';
      explicit_verified?: boolean;
      road_status?: string;
      capacity_or_notes?: string;
      available_beds?: number | null;
      total_beds?: number | null;
      bed_data_source?: string | null;
      emergency_contact?: string | null;
    }
  ) =>
    opsFetch<{ feature: SafeMapFeatureRecord }>(`/api/safe-map/features/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteSafeMapFeature: (id: number) =>
    opsFetch<{ deleted: boolean; id: number }>(`/api/safe-map/features/${id}`, {
      method: 'DELETE',
    }),

  getRecovery: (district?: string) =>
    opsFetch<RecoveryResponse>(
      district && district !== 'All districts'
        ? `/api/ops/recovery?district=${encodeURIComponent(district)}`
        : '/api/ops/recovery'
    ),

  createRecoveryReport: (payload: {
    district: string;
    incident_id?: number | null;
    title: string;
    verified_affected_locations: string;
    relief_shelter_summary: string;
    pending_assistance_requests: string;
    road_infrastructure_status: string;
    recovery_activities: string;
    lessons_learned: string;
    is_demo?: boolean;
  }) =>
    opsFetch<{ report: RecoveryReportRecord }>('/api/ops/recovery', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
