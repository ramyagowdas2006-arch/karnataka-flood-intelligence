export type RiskLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'INSUFFICIENT DATA' | 'UNAVAILABLE';

export interface DistrictInfo {
  id: string;
  name: string;
  kannadaName?: string;
  division: 'Belagavi' | 'Kalaburagi' | 'Bengaluru' | 'Mysuru' | 'Coastal';
  basin: 'Krishna' | 'Cauvery' | 'West Flowing' | 'Pennar' | 'Godavari' | 'Tungabhadra';
  lat: number;
  lng: number;
  headquarters: string;
  vulnerabilityIndex: number; // 0 to 1
  warningStatus: RiskLevel;
  pathD?: string; // SVG path coordinate representation
}

export interface RainfallStation {
  station: string;
  district: string;
  latitude: number;
  longitude: number;
  rainfall_1h_mm: number | null;
  rainfall_6h_mm: number | null;
  rainfall_24h_mm: number | null;
  datetime: string;
  status: 'ACTIVE' | 'OFFLINE' | 'INSUFFICIENT_DATA';
  elevation_m?: number;
  basin?: string;
}

export interface RiverStation {
  station: string;
  district: string;
  river: string;
  basin: string;
  latitude: number;
  longitude: number;
  discharge_m3s: number | null;
  previous_discharge_m3s: number | null;
  warning_level_m3s: number;
  danger_level_m3s: number;
  water_level_m?: number;
  datetime: string;
  trend: 'RISING' | 'FALLING' | 'STEADY' | 'DATA_UNAVAILABLE';
}

export interface RiskAssessmentResult {
  risk_level: RiskLevel;
  risk_score: number | null;
  rainfall_1h_score?: number;
  rainfall_6h_score?: number;
  rainfall_24h_score?: number;
  river_score?: number;
  surge_penalty?: number;
  factors_available: {
    rainfall_1h: boolean;
    rainfall_6h: boolean;
    rainfall_24h: boolean;
    river_discharge: boolean;
  };
  recommended_action: string;
  explanation: string[];
}

export interface HistoricalEvent {
  id: string;
  title: string;
  year: number;
  dateRange: string;
  affectedDistricts: string[];
  primaryBasin: string;
  peakDischarge_cusecs: string;
  peakRainfall_mm: string;
  impactSummary: string;
  casualties: number;
  displacedCount: string;
  keyFactors: string[];
}

export interface WeatherBulletin {
  district: string;
  date: string;
  alertColor: 'GREEN' | 'YELLOW' | 'ORANGE' | 'RED';
  forecastSummary: string;
  expectedRainfall_mm: string;
  windSpeed_kmh: number;
  humidity_percent: number;
}

export interface SatelliteObservation {
  id: string;
  satellite: 'Sentinel-1A' | 'Sentinel-1B' | 'NISAR' | 'RISAT-1A';
  sensor: string;
  passDate: string;
  orbitDirection: 'Ascending' | 'Descending';
  polarization: 'VV + VH' | 'HH + HV';
  resolution_m: number;
  coveredDistricts: string[];
  inundationArea_sqkm: number;
  status: 'PROTOTYPE_SIMULATION' | 'OPERATIONAL_PIPELINE';
}

export type DataSourceStatusType = 'LIVE' | 'DELAYED' | 'HISTORICAL' | 'UNAVAILABLE' | 'DEMO';

export interface DataSourceAudit {
  sourceId: string;
  sourceName: string;
  category: 'Rainfall' | 'River' | 'Forecast' | 'Historical' | 'Satellite' | 'Official Warnings' | 'Seismic / Earthquakes';
  status: DataSourceStatusType;
  endpointOrFile: string;
  requiresAuth: boolean;
  latestObservationTimestamp: string;
  lastSuccessfulFetchTimestamp: string;
  dataAgeDescription: string;
  observationCount: number;
  missingOrOfflineCount: number;
  updateFrequency: string;
  verificationEvidence: string;
  technicalPrerequisites?: string;
}

export type UserRole =
  | 'Administrator'
  | 'Monitoring operator'
  | 'State Operator'
  | 'District Volunteer'
  | 'Viewer';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  agency: string;
  avatarInitials: string;
  assignedDistrict?: string | null;
  isDemo?: boolean;
}

export type DistrictOpsStatus =
  | 'Normal'
  | 'Alert'
  | 'Emergency'
  | 'Response in Progress'
  | 'Resolved';

export interface DistrictOpsSummary {
  district: string;
  id: string;
  division: string;
  headquarters: string;
  lat: number;
  lng: number;
  status: DistrictOpsStatus;
  needs_additional_volunteers: boolean;
  additional_volunteers_needed: number;
  notes: string;
  updated_by: string;
  updated_at: string;
  volunteer_count: number;
  available_volunteers: number;
  deployed_volunteers: number;
  active_incident_count: number;
  total_incident_count: number;
  pending_task_count: number;
}

export interface VolunteerRecord {
  id: number;
  volunteer_code: string;
  full_name: string;
  district: string;
  assigned_area: string;
  phone: string;
  emergency_contact: string;
  skills_training: string;
  availability_status: 'Available' | 'Deployed' | 'On Standby' | 'Off Duty' | 'Inactive';
  current_assignment: string;
  is_active: boolean;
  is_demo: boolean;
  location_sharing_enabled: boolean;
  shared_lat: number | null;
  shared_lng: number | null;
  user_email: string | null;
  created_at: string;
  updated_at: string;
}

export interface IncidentUpdateRecord {
  id: number;
  incident_id: number;
  workflow_step: number;
  action: string;
  status_snapshot: string;
  actor_name: string;
  actor_role: string;
  notes: string;
  created_at: string;
}

export interface EmergencyIncidentRecord {
  id: number;
  incident_code: string;
  disaster_type: string;
  district: string;
  location_detail: string;
  latitude: number | null;
  longitude: number | null;
  occurred_at: string;
  description: string;
  severity: 'Low' | 'Moderate' | 'High' | 'Severe';
  reported_by: string;
  reporter_role: string;
  verification_status: 'Pending Verification' | 'Verified' | 'Unverified Report' | 'Rejected';
  verified_by: string | null;
  assigned_volunteer_ids: number[];
  people_needing_assistance: number | null;
  people_assistance_verified: boolean;
  response_status:
    | 'Reported'
    | 'Verified'
    | 'Volunteers Assigned'
    | 'Assessment Underway'
    | 'Evacuation & Relief'
    | 'Resolved';
  workflow_step: number;
  photo_data_url?: string | null;
  photo_caption?: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  updates?: IncidentUpdateRecord[];
}

export interface VolunteerTaskRecord {
  id: number;
  task_code: string;
  district: string;
  incident_id: number | null;
  assigned_volunteer_id: number | null;
  title: string;
  description: string;
  priority: 'Normal' | 'High' | 'Urgent';
  status: 'Pending' | 'In Progress' | 'Completed';
  completion_notes: string | null;
  assigned_by: string;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface OperationsMessageRecord {
  id: number;
  district: string;
  sender_name: string;
  sender_role: string;
  recipient_scope: string;
  message_type: string;
  subject: string;
  body: string;
  incident_id: number | null;
  delivery_confirmed: boolean;
  delivery_status: string;
  read_at: string | null;
  acknowledged_at: string | null;
  acknowledged_by: string | null;
  created_at: string;
}

export type SafeMapFeatureType =
  | 'affected_area'
  | 'flood_prone'
  | 'blocked_road'
  | 'safe_route'
  | 'hospital'
  | 'emergency_shelter'
  | 'relief_camp'
  | 'fire_emergency'
  | 'assembly_point';

export interface SafeMapFeatureRecord {
  id: number;
  district: string;
  feature_type: SafeMapFeatureType;
  name: string;
  location_detail: string;
  latitude: number;
  longitude: number;
  route_coords: [number, number][] | null;
  color_category: 'red' | 'orange' | 'green' | 'blue';
  verification_status: 'VERIFIED' | 'UNVERIFIED_REPORT' | 'DEMO';
  capacity_or_notes: string | null;
  road_status: string | null;
  verified_by: string | null;
  is_demo: boolean;
  available_beds?: number | null;
  total_beds?: number | null;
  beds_verified_at?: string | null;
  bed_data_source?: string | null;
  emergency_contact?: string | null;
  created_at: string;
  updated_at: string;
}

export interface VolunteerAlertMapContext {
  disasterType: string;
  district: string;
  riskLevel: string;
  riskScore?: string;
  affectedLocation: string;
  safetyMessage?: string;
  isDemo: boolean;
  originLatitude?: number;
  originLongitude?: number;
}

export interface RecoveryReportRecord {
  id: number;
  report_code: string;
  district: string;
  incident_id: number | null;
  title: string;
  verified_affected_locations: string;
  relief_shelter_summary: string;
  pending_assistance_requests: string;
  road_infrastructure_status: string;
  recovery_activities: string;
  lessons_learned: string;
  generated_by: string;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export type EarthquakeMagnitudeCategory = 'Micro' | 'Minor' | 'Light' | 'Moderate' | 'Strong' | 'Major';

export interface EarthquakeEvent {
  id: string;
  magnitude: number;
  magType: string;
  category: EarthquakeMagnitudeCategory;
  place: string;
  nearestTown: string;
  stateOrRegion: string;
  timeUtc: string;
  timeIst: string;
  epochMs: number;
  depthKm: number;
  latitude: number;
  longitude: number;
  distanceKm: number;
  isInsideKarnataka: boolean;
  nearestKarnatakaBorder: string;
  source: 'USGS' | 'NCS' | 'KSNDMC';
  status: 'REVIEWED' | 'CONFIRMED' | 'HISTORICAL' | 'AUTOMATIC';
  url: string;
  feltReports: number | null;
  tsunami?: number;
  significance?: number;
}

export interface EarthquakeFilterState {
  radiusKm: number;
  minMagnitude: number;
  timeWindow: '7d' | '30d' | '90d' | '1y' | 'all';
  sourceFilter: 'ALL' | 'USGS' | 'NCS' | 'KSNDMC';
  searchQuery: string;
  selectedEventId: string | null;
}

export interface DemoSimulationState {
  active: boolean;
  mode: 'flood' | 'earthquake';
  thresholdCrossed: boolean;
  district: string;
  headline: string;
  reason: string;
  rainfall1hMm?: number;
  rainfall6hMm?: number;
  rainfall24hMm?: number;
  waterLevelM?: number;
  dischargeM3s?: number;
  floodRiskLevel?: RiskLevel;
  floodRiskScore?: number | null;
  magnitude?: number;
  depthKm?: number;
  locationLabel?: string;
  authorityAlert: {
    agency: string;
    severity: string;
    message: string;
  };
  publicNotification: {
    channel: string;
    headline: string;
    message: string;
  };
  simulatedAt: string;
}




