import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MapPin,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Trash2,
  RefreshCw,
  Info,
  Navigation,
} from 'lucide-react';
import {
  AuthUser,
  SafeMapFeatureRecord,
  SafeMapFeatureType,
  VolunteerAlertMapContext,
} from '../types';
import { KARNATAKA_DISTRICTS } from '../data/karnatakaDistricts';
import { HospitalDirectoryResponse, opsApi, SafeMapResponse } from '../services/opsApi';
import { isOperatorAuthorizedRole } from './OpsAuthGate';
import { getStoredJwtToken } from '../services/backendApi';

interface KarnatakaSafeMapPageProps {
  currentUser: AuthUser;
  selectedDistrict?: string;
  lockedDistrict?: string | null;
  compactMode?: boolean;
  alertContext?: VolunteerAlertMapContext | null;
  focusHospitals?: boolean;
}

interface HospitalListing {
  id: string;
  name: string;
  location_detail: string;
  latitude: number;
  longitude: number;
  emergency_contact?: string | null;
  available_beds?: number | null;
  total_beds?: number | null;
  bed_data_source?: string | null;
  beds_verified_at?: string | null;
  source: 'Safe Map' | 'OpenStreetMap';
  sourceUrl?: string | null;
}

const FEATURE_LABELS: Record<SafeMapFeatureType, string> = {
  affected_area: 'Affected Area (Red)',
  flood_prone: 'Flood-Prone Location (Orange)',
  blocked_road: 'Blocked Road (Orange)',
  safe_route: 'Safe Evacuation Route (Green)',
  assembly_point: 'Safe Assembly Point (Green)',
  hospital: 'Hospital (Blue)',
  emergency_shelter: 'Emergency Shelter (Blue)',
  relief_camp: 'Relief Camp (Blue)',
  fire_emergency: 'Fire & Emergency Services (Blue)',
};

const COLOR_HEX: Record<'red' | 'orange' | 'green' | 'blue', string> = {
  red: '#ef4444',
  orange: '#f97316',
  green: '#22c55e',
  blue: '#3b82f6',
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(lat2 - lat1);
  const dLng = radians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function routeLengthKm(points: [number, number][]): number {
  return points.slice(1).reduce(
    (total, point, index) => total + distanceKm(points[index][0], points[index][1], point[0], point[1]),
    0
  );
}

function distanceToRouteKm(latitude: number, longitude: number, route: [number, number][]): number {
  let minimum = Number.POSITIVE_INFINITY;
  for (let index = 1; index < route.length; index += 1) {
    const start = route[index - 1];
    const end = route[index];
    const segmentLength = distanceKm(start[0], start[1], end[0], end[1]);
    const samples = Math.max(1, Math.ceil(segmentLength / 0.25));
    for (let sample = 0; sample <= samples; sample += 1) {
      const ratio = sample / samples;
      const sampleLat = start[0] + (end[0] - start[0]) * ratio;
      const sampleLng = start[1] + (end[1] - start[1]) * ratio;
      minimum = Math.min(minimum, distanceKm(latitude, longitude, sampleLat, sampleLng));
    }
  }
  return minimum;
}

export const KarnatakaSafeMapPage: React.FC<KarnatakaSafeMapPageProps> = ({
  currentUser,
  selectedDistrict = 'All districts',
  lockedDistrict = null,
  compactMode = false,
  alertContext = null,
  focusHospitals = false,
}) => {
  const isVolunteer = currentUser.role === 'District Volunteer';
  const effectiveLockedDistrict = lockedDistrict || (isVolunteer ? currentUser.assignedDistrict || null : null);
  const canManageMap = Boolean(getStoredJwtToken()) && isOperatorAuthorizedRole(currentUser.role) && !compactMode;

  const [districtFilter, setDistrictFilter] = useState<string>(
    effectiveLockedDistrict || (selectedDistrict !== 'Coastal Karnataka' ? selectedDistrict : 'All districts')
  );
  const [mapData, setMapData] = useState<SafeMapResponse>({
    features: [],
    volunteer_locations: [],
    viewer_role: currentUser.role,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Layer toggles
  const [showRed, setShowRed] = useState(true);
  const [showOrange, setShowOrange] = useState(true);
  const [showGreen, setShowGreen] = useState(true);
  const [showBlue, setShowBlue] = useState(true);
  const [showVolunteers, setShowVolunteers] = useState(true);
  const [verificationFilter, setVerificationFilter] = useState<'ALL' | 'VERIFIED' | 'UNVERIFIED_REPORT' | 'DEMO'>('ALL');

  // State Operator Editor State
  const [showEditor, setShowEditor] = useState(false);
  const [formDistrict, setFormDistrict] = useState<string>(effectiveLockedDistrict || 'Kodagu');
  const [formType, setFormType] = useState<SafeMapFeatureType>('affected_area');
  const [formName, setFormName] = useState('');
  const [formLocationDetail, setFormLocationDetail] = useState('');
  const [formLat, setFormLat] = useState('12.4244');
  const [formLng, setFormLng] = useState('75.7382');
  const [formRouteText, setFormRouteText] = useState('');
  const [formRoadStatus, setFormRoadStatus] = useState('Open');
  const [formNotes, setFormNotes] = useState('');
  const [formVerStatus, setFormVerStatus] = useState<'UNVERIFIED_REPORT' | 'VERIFIED' | 'DEMO'>('UNVERIFIED_REPORT');
  const [formAvailableBeds, setFormAvailableBeds] = useState('');
  const [formTotalBeds, setFormTotalBeds] = useState('');
  const [formBedDataSource, setFormBedDataSource] = useState('');
  const [formEmergencyContact, setFormEmergencyContact] = useState('');
  const [explicitVerifiedConfirm, setExplicitVerifiedConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hospitalMaxDistance, setHospitalMaxDistance] = useState('all');
  const [minimumAvailableBeds, setMinimumAvailableBeds] = useState('0');
  const [hospitalSort, setHospitalSort] = useState<'distance' | 'beds'>('distance');
  const [directoryHospitals, setDirectoryHospitals] = useState<HospitalDirectoryResponse['hospitals']>([]);
  const [hospitalLoading, setHospitalLoading] = useState(false);
  const [hospitalError, setHospitalError] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const hospitalPanelRef = useRef<HTMLDivElement | null>(null);

  const districtMeta = KARNATAKA_DISTRICTS.find((d) => d.name === (alertContext?.district || districtFilter));
  const hasExactOrigin =
    Number.isFinite(alertContext?.originLatitude) && Number.isFinite(alertContext?.originLongitude);
  const originLatitude = hasExactOrigin ? alertContext!.originLatitude! : districtMeta?.lat;
  const originLongitude = hasExactOrigin ? alertContext!.originLongitude! : districtMeta?.lng;

  useEffect(() => {
    if (effectiveLockedDistrict) {
      setDistrictFilter(effectiveLockedDistrict);
      setFormDistrict(effectiveLockedDistrict);
    }
  }, [effectiveLockedDistrict]);

  const loadMapData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const target = effectiveLockedDistrict || districtFilter;
      const res = await opsApi.getSafeMapFeatures(target);
      setMapData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load Karnataka Safe Map features.');
    } finally {
      setLoading(false);
    }
  }, [districtFilter, effectiveLockedDistrict]);

  useEffect(() => {
    loadMapData();
  }, [loadMapData]);

  const hospitalDistrict = alertContext?.district || districtFilter;
  useEffect(() => {
    let active = true;
    if (hospitalDistrict === 'All districts') {
      setDirectoryHospitals([]);
      setHospitalError(null);
      setHospitalLoading(false);
      return () => {
        active = false;
      };
    }

    setHospitalLoading(true);
    setHospitalError(null);
    setDirectoryHospitals([]);
    opsApi
      .getHospitals(hospitalDistrict, originLatitude, originLongitude)
      .then((response) => {
        if (active) setDirectoryHospitals(response.hospitals);
      })
      .catch((err: Error) => {
        if (!active) return;
        setDirectoryHospitals([]);
        setHospitalError(err.message || 'Hospital directory could not be loaded.');
      })
      .finally(() => {
        if (active) setHospitalLoading(false);
      });

    return () => {
      active = false;
    };
  }, [hospitalDistrict, originLatitude, originLongitude]);

  useEffect(() => {
    if (alertContext) {
      setDistrictFilter(alertContext.district);
      setVerificationFilter('ALL');
      setShowGreen(true);
      setShowRed(true);
      setShowOrange(true);
      setShowBlue(true);
    }
  }, [alertContext]);

  useEffect(() => {
    if (focusHospitals) {
      hospitalPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [focusHospitals, loading]);

  const districtFeatures = useMemo(
    () => (mapData.features || []).filter((feature) => feature.district === (alertContext?.district || districtFilter)),
    [mapData.features, alertContext?.district, districtFilter]
  );

  const dangerousFeatures = useMemo(
    () =>
      districtFeatures.filter(
        (feature) =>
          !feature.is_demo &&
          feature.verification_status !== 'DEMO' &&
          ['affected_area', 'flood_prone', 'blocked_road'].includes(feature.feature_type)
      ),
    [districtFeatures]
  );

  const recommendedRoute = useMemo(() => {
    if (!alertContext || !hasExactOrigin) return null;
    const candidates = districtFeatures.filter(
      (feature) =>
        feature.feature_type === 'safe_route' &&
        feature.verification_status === 'VERIFIED' &&
        !feature.is_demo &&
        (feature.road_status || '').toLowerCase() === 'open' &&
        feature.route_coords &&
        feature.route_coords.length >= 2 &&
        distanceKm(originLatitude!, originLongitude!, feature.route_coords[0][0], feature.route_coords[0][1]) <= 1
    );

    for (const route of candidates) {
      const points = route.route_coords!;
      const hasHazardConflict = dangerousFeatures.some((hazard) => {
        const radiusKm = hazard.feature_type === 'affected_area' ? 4.5 : 1;
        return distanceToRouteKm(hazard.latitude, hazard.longitude, points) <= radiusKm;
      });
      if (hasHazardConflict) continue;

      const destination = districtFeatures.find(
        (feature) =>
          ['assembly_point', 'emergency_shelter', 'relief_camp'].includes(feature.feature_type) &&
          feature.verification_status === 'VERIFIED' &&
          !feature.is_demo &&
          ['open', 'operational'].includes((feature.road_status || '').toLowerCase()) &&
          distanceKm(
            points[points.length - 1][0],
            points[points.length - 1][1],
            feature.latitude,
            feature.longitude
          ) <= 0.5
      );
      if (destination) {
        return {
          route,
          destination,
          distance: routeLengthKm(points),
        };
      }
    }
    return null;
  }, [
    alertContext,
    hasExactOrigin,
    originLatitude,
    originLongitude,
    districtFeatures,
    dangerousFeatures,
  ]);

  const allHospitals = useMemo(() => {
    const storedHospitals: HospitalListing[] = districtFeatures
      .filter(
        (feature) =>
          feature.feature_type === 'hospital' &&
          feature.verification_status === 'VERIFIED' &&
          !feature.is_demo
      )
      .map((feature) => ({
        id: `safe-map-${feature.id}`,
        name: feature.name,
        location_detail: feature.location_detail,
        latitude: feature.latitude,
        longitude: feature.longitude,
        emergency_contact: feature.emergency_contact,
        available_beds: feature.available_beds,
        total_beds: feature.total_beds,
        bed_data_source: feature.bed_data_source,
        beds_verified_at: feature.beds_verified_at,
        source: 'Safe Map',
        sourceUrl: null,
      }));
    const sourceHospitals: HospitalListing[] = directoryHospitals
      .filter(
        (hospital) =>
          !storedHospitals.some(
            (stored) =>
              stored.name.toLowerCase() === hospital.name.toLowerCase() &&
              distanceKm(stored.latitude, stored.longitude, hospital.latitude, hospital.longitude) < 0.1
          )
      )
      .map((hospital) => ({
        id: `osm-${hospital.id}`,
        name: hospital.name,
        location_detail: hospital.address || 'Address not listed',
        latitude: hospital.latitude,
        longitude: hospital.longitude,
        emergency_contact: null,
        available_beds: null,
        total_beds: null,
        bed_data_source: null,
        beds_verified_at: null,
        source: 'OpenStreetMap',
        sourceUrl: hospital.osm_url,
      }));
    return [...storedHospitals, ...sourceHospitals];
  }, [districtFeatures, directoryHospitals]);

  const nearbyHospitals = useMemo(() => {
    if (!Number.isFinite(originLatitude) || !Number.isFinite(originLongitude)) return [];
    const maximumDistance = hospitalMaxDistance === 'all' ? Number.POSITIVE_INFINITY : Number(hospitalMaxDistance);
    const minimumBeds = Number(minimumAvailableBeds);
    return allHospitals
      .map((hospital) => ({
        hospital,
        distance: distanceKm(originLatitude!, originLongitude!, hospital.latitude, hospital.longitude),
        availabilityVerified: hospital.available_beds != null && Boolean(hospital.bed_data_source && hospital.beds_verified_at),
        bedDataVerified:
          (hospital.available_beds != null || hospital.total_beds != null) &&
          Boolean(hospital.bed_data_source && hospital.beds_verified_at),
      }))
      .filter(
        ({ distance, hospital, availabilityVerified }) =>
          distance <= maximumDistance &&
          (minimumBeds === 0 || (availabilityVerified && hospital.available_beds! >= minimumBeds))
      )
      .sort((a, b) =>
        hospitalSort === 'beds'
          ? (b.hospital.available_beds ?? -1) - (a.hospital.available_beds ?? -1) || a.distance - b.distance
          : a.distance - b.distance
      );
  }, [
    originLatitude,
    originLongitude,
    allHospitals,
    hospitalMaxDistance,
    minimumAvailableBeds,
    hospitalSort,
  ]);

  const highestAvailableBeds = nearbyHospitals.reduce(
    (highest, item) =>
      item.availabilityVerified && item.hospital.available_beds != null
        ? Math.max(highest, item.hospital.available_beds)
        : highest,
    -1
  );

  const filteredFeatures = useMemo(() => {
    return (mapData.features || []).filter((f) => {
      if (f.color_category === 'red' && !showRed) return false;
      if (f.color_category === 'orange' && !showOrange) return false;
      if (f.color_category === 'green' && !showGreen) return false;
      if (f.color_category === 'blue' && !showBlue) return false;
      if (verificationFilter !== 'ALL' && f.verification_status !== verificationFilter) return false;
      if (alertContext) {
        if (f.is_demo || f.verification_status === 'DEMO') return false;
        if (f.feature_type === 'safe_route' && f.id !== recommendedRoute?.route.id) return false;
        if (
          ['assembly_point', 'emergency_shelter', 'relief_camp'].includes(f.feature_type) &&
          f.verification_status !== 'VERIFIED'
        ) return false;
      }
      return true;
    });
  }, [
    mapData.features,
    showRed,
    showOrange,
    showGreen,
    showBlue,
    verificationFilter,
    alertContext,
    recommendedRoute,
  ]);

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;
    const initialDist =
      districtFilter !== 'All districts'
        ? KARNATAKA_DISTRICTS.find((d) => d.name === districtFilter)
        : null;

    const map = L.map(mapContainerRef.current, {
      center: initialDist ? [initialDist.lat, initialDist.lng] : [14.52, 75.72],
      zoom: initialDist ? 10 : 7,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Re-center on the incident coordinate when available, otherwise use the district reference point.
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (alertContext && Number.isFinite(originLatitude) && Number.isFinite(originLongitude)) {
      map.setView([originLatitude!, originLongitude!], hasExactOrigin ? 13 : 10);
      return;
    }
    if (districtFilter === 'All districts') {
      map.setView([14.52, 75.72], 7);
    } else {
      const dist = KARNATAKA_DISTRICTS.find((d) => d.name === districtFilter);
      if (dist) {
        map.setView([dist.lat, dist.lng], 10);
      }
    }
  }, [districtFilter, alertContext, originLatitude, originLongitude, hasExactOrigin]);

  // Render Safe Map Markers & Routes
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    filteredFeatures.forEach((f) => {
      const hex = COLOR_HEX[f.color_category] || '#38bdf8';
      const statusBadge =
        f.verification_status === 'VERIFIED'
          ? '<span style="color:#15803d;font-weight:700;">VERIFIED</span>'
          : f.verification_status === 'DEMO'
          ? '<span style="color:#b45309;font-weight:700;">DEMO DATA</span>'
          : '<span style="color:#c2410c;font-weight:700;">UNVERIFIED REPORT</span>';

      const popupHtml = `
        <div style="font-family:'Plus Jakarta Sans',sans-serif;min-width:210px;color:#0f172a;">
          <div style="font-size:11px;margin-bottom:4px;">${statusBadge} · ${escapeHtml(f.district)}</div>
          <div style="font-weight:700;font-size:13px;margin-bottom:2px;">${escapeHtml(f.name)}</div>
          <div style="font-size:11px;color:#334155;margin-bottom:4px;">${escapeHtml(FEATURE_LABELS[f.feature_type] || f.feature_type)}</div>
          <div style="font-size:11px;color:#475569;">${escapeHtml(f.location_detail)}</div>
          ${f.road_status ? `<div style="font-size:11px;margin-top:4px;"><strong>Status:</strong> ${escapeHtml(f.road_status)}</div>` : ''}
          ${f.capacity_or_notes ? `<div style="font-size:11px;color:#475569;margin-top:4px;">${escapeHtml(f.capacity_or_notes)}</div>` : ''}
          ${f.feature_type === 'hospital' ? '<div style="font-size:11px;margin-top:4px;"><strong>Available beds:</strong> LIVE BED AVAILABILITY UNAVAILABLE</div>' : ''}
          ${f.feature_type === 'hospital' && f.emergency_contact ? `<div style="font-size:11px;margin-top:4px;"><strong>Emergency contact:</strong> ${escapeHtml(f.emergency_contact)}</div>` : ''}
          <div style="font-size:10px;color:#64748b;margin-top:5px;">${f.latitude.toFixed(4)}°N, ${f.longitude.toFixed(4)}°E</div>
        </div>
      `;

      if (f.feature_type === 'affected_area') {
        L.circle([f.latitude, f.longitude], {
          radius: 4500,
          color: hex,
          weight: 2,
          fillColor: hex,
          fillOpacity: 0.2,
          dashArray: f.verification_status === 'VERIFIED' ? undefined : '5 5',
        })
          .bindPopup(popupHtml)
          .addTo(group);
      }

      if (f.route_coords && f.route_coords.length >= 2) {
        L.polyline(f.route_coords, {
          color: hex,
          weight: 4,
          opacity: 0.9,
          dashArray: f.verification_status === 'VERIFIED' ? undefined : '8 6',
        })
          .bindPopup(popupHtml)
          .addTo(group);
      }

      L.circleMarker([f.latitude, f.longitude], {
        radius: 8,
        color: '#ffffff',
        weight: 1.5,
        fillColor: hex,
        fillOpacity: 0.92,
      })
        .bindPopup(popupHtml)
        .addTo(group);
    });

    if (showBlue) {
      directoryHospitals.forEach((hospital) => {
        const popupHtml = `
          <div style="font-family:'Plus Jakarta Sans',sans-serif;min-width:210px;color:#0f172a;">
            <div style="font-size:11px;color:#1d4ed8;font-weight:700;">OPENSTREETMAP LISTING · NOT OFFICIALLY VERIFIED</div>
            <div style="font-weight:700;font-size:13px;margin:3px 0;">${escapeHtml(hospital.name)}</div>
            <div style="font-size:11px;color:#475569;">${escapeHtml(hospital.address || 'Address not listed')}</div>
            <div style="font-size:11px;margin-top:4px;"><strong>Bed availability:</strong> LIVE BED AVAILABILITY UNAVAILABLE</div>
          </div>
        `;
        L.circleMarker([hospital.latitude, hospital.longitude], {
          radius: 7,
          color: '#ffffff',
          weight: 1.5,
          fillColor: COLOR_HEX.blue,
          fillOpacity: 0.92,
        })
          .bindPopup(popupHtml)
          .addTo(group);
      });
    }

    if (showVolunteers && (mapData.volunteer_locations || []).length > 0) {
      mapData.volunteer_locations.forEach((v) => {
        L.circleMarker([v.shared_lat, v.shared_lng], {
          radius: 7,
          color: '#0f172a',
          weight: 2,
          fillColor: '#2dd4bf',
          fillOpacity: 0.95,
        })
          .bindPopup(`
            <div style="font-family:'Plus Jakarta Sans',sans-serif;min-width:185px;color:#0f172a;">
              <div style="font-size:11px;color:#0f766e;font-weight:700;">VOLUNTEER LOCATION SHARED</div>
              <div style="font-weight:700;font-size:13px;">${escapeHtml(v.full_name)}</div>
              <div style="font-size:11px;color:#475569;">${escapeHtml(v.district)} · ${escapeHtml(v.assigned_area)}</div>
              <div style="font-size:11px;margin-top:3px;">Availability: ${escapeHtml(v.availability_status)}</div>
            </div>
          `)
          .addTo(group);
      });
    }
    if (alertContext && Number.isFinite(originLatitude) && Number.isFinite(originLongitude)) {
      L.circleMarker([originLatitude!, originLongitude!], {
        radius: hasExactOrigin ? 10 : 7,
        color: '#ffffff',
        weight: 2,
        fillColor: hasExactOrigin ? '#dc2626' : '#64748b',
        fillOpacity: 0.95,
      })
        .bindPopup(`
          <div style="font-family:'Plus Jakarta Sans',sans-serif;min-width:190px;color:#0f172a;">
            <div style="font-weight:700;font-size:12px;">${hasExactOrigin && alertContext.isDemo ? 'DEMO DATA · AFFECTED LOCATION' : hasExactOrigin ? 'ALERT ORIGIN COORDINATE' : 'DISTRICT REFERENCE POINT'}</div>
            <div style="font-size:11px;">${escapeHtml(alertContext.district)} · ${escapeHtml(alertContext.disasterType)}</div>
            ${!hasExactOrigin ? '<div style="font-size:10px;color:#b45309;margin-top:3px;">Not the affected incident location.</div>' : ''}
          </div>
        `)
        .addTo(group);
    }
  }, [
    filteredFeatures,
    showVolunteers,
    showBlue,
    directoryHospitals,
    mapData.volunteer_locations,
    alertContext,
    originLatitude,
    originLongitude,
    hasExactOrigin,
  ]);

  const handleDistrictChangeInForm = (distName: string) => {
    setFormDistrict(distName);
    const meta = KARNATAKA_DISTRICTS.find((d) => d.name === distName);
    if (meta) {
      setFormLat(String(meta.lat));
      setFormLng(String(meta.lng));
    }
  };

  const handleAddFeature = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (formVerStatus === 'VERIFIED' && !explicitVerifiedConfirm) {
      setError('You must check the explicit verification confirmation box before labeling any route, shelter, or location as VERIFIED.');
      return;
    }

    let parsedRoute: [number, number][] | null = null;
    if (formRouteText.trim()) {
      const pairs = formRouteText
        .split(';')
        .map((seg) => seg.split(',').map((n) => Number(n.trim())))
        .filter((arr) => arr.length === 2 && !Number.isNaN(arr[0]) && !Number.isNaN(arr[1])) as [number, number][];
      if (pairs.length >= 2) {
        parsedRoute = pairs;
      }
    }

    setSaving(true);
    try {
      await opsApi.createSafeMapFeature({
        district: formDistrict,
        feature_type: formType,
        name: formName.trim(),
        location_detail: formLocationDetail.trim(),
        latitude: Number(formLat) || undefined,
        longitude: Number(formLng) || undefined,
        route_coords: parsedRoute,
        verification_status: formVerStatus,
        explicit_verified: formVerStatus === 'VERIFIED' ? explicitVerifiedConfirm : false,
        road_status: formRoadStatus,
        capacity_or_notes: formNotes.trim(),
        is_demo: formVerStatus === 'DEMO',
        available_beds: formAvailableBeds === '' ? undefined : Number(formAvailableBeds),
        total_beds: formTotalBeds === '' ? undefined : Number(formTotalBeds),
        bed_data_source: formBedDataSource.trim() || undefined,
        emergency_contact: formEmergencyContact.trim() || undefined,
      });
      setNotice(`Saved "${formName.trim()}" as ${formVerStatus}.`);
      setFormName('');
      setFormLocationDetail('');
      setFormNotes('');
      setFormRouteText('');
      setFormAvailableBeds('');
      setFormTotalBeds('');
      setFormBedDataSource('');
      setFormEmergencyContact('');
      setExplicitVerifiedConfirm(false);
      setShowEditor(false);
      await loadMapData();
    } catch (err: any) {
      setError(err.message || 'Unable to save Safe Map feature.');
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyFeature = async (feature: SafeMapFeatureRecord) => {
    setError(null);
    try {
      await opsApi.updateSafeMapFeature(feature.id, {
        verification_status: 'VERIFIED',
        explicit_verified: true,
      });
      setNotice(`Verified "${feature.name}" and published to public safety layer.`);
      await loadMapData();
    } catch (err: any) {
      setError(err.message || 'Verification update failed.');
    }
  };

  const handleDeleteFeature = async (id: number) => {
    setError(null);
    try {
      await opsApi.deleteSafeMapFeature(id);
      setNotice('Safe Map entry removed.');
      await loadMapData();
    } catch (err: any) {
      setError(err.message || 'Delete failed.');
    }
  };

  return (
    <div className="space-y-5 text-slate-100">
      {/* Header */}
      {!compactMode && (
        <header className="rounded-xl bg-[#071426] border border-white/10 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-[#5eead4]">
              <Navigation className="w-4 h-4" />
              <span>Karnataka Emergency Evacuation &amp; Safe Infrastructure Layer</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-white tracking-tight">
              Karnataka Safe Map
            </h1>
            <p className="text-xs text-slate-300 max-w-2xl">
              Displays affected zones, flood-prone pockets, blocked roads, verified safe evacuation routes, hospitals, shelters, relief camps, and opt-in volunteer locations. Unverified reports and DEMO markers are always distinguished from verified locations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <select
              aria-label="Filter Safe Map by district"
              value={districtFilter}
              disabled={Boolean(effectiveLockedDistrict)}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#5eead4] disabled:opacity-75"
            >
              {!effectiveLockedDistrict && <option value="All districts">All 31 Karnataka Districts</option>}
              {KARNATAKA_DISTRICTS.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={loadMapData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0d1f36] hover:bg-[#142d4f] border border-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#5eead4] ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            {canManageMap && (
              <button
                type="button"
                onClick={() => setShowEditor(!showEditor)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0f4c5c] hover:bg-[#146478] border border-[#5eead4]/40 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#5eead4]" />
                <span>{showEditor ? 'Close Editor' : 'Add / Update Safe Map Data'}</span>
              </button>
            )}
          </div>
        </header>
      )}

      {alertContext && (
        <section className="rounded-xl bg-[#071426] border border-red-500/30 p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-semibold tracking-wide text-red-300">
                {alertContext.isDemo ? 'SIMULATED DISASTER ALERT' : 'DISASTER ALERT'}
              </div>
              <h2 className="mt-1 text-base font-bold text-white">Evacuation Information · {alertContext.district}</h2>
            </div>
            <span className="rounded-md border border-red-400/30 bg-red-950/40 px-2.5 py-1 text-xs font-bold text-red-200">
              {alertContext.riskLevel}{alertContext.riskScore ? ` · ${alertContext.riskScore}` : ''}
            </span>
          </div>
          <div className="grid gap-2 text-xs text-slate-300 sm:grid-cols-2">
            <div>Disaster: <strong className="text-white">{alertContext.disasterType}</strong></div>
            <div>Affected location: <strong className="text-white">{alertContext.affectedLocation || 'Not specified'}</strong></div>
            <div className="sm:col-span-2">{alertContext.safetyMessage || 'Follow district authority instructions and verify conditions before moving.'}</div>
          </div>

          <div className="grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-3 text-xs">
            <div>
              <div className="text-slate-400">Starting location</div>
              <div className="mt-1 font-semibold text-white">
                {alertContext.affectedLocation || `${alertContext.district} district reference point`}
              </div>
              {!hasExactOrigin && (
                <div className="mt-1 text-amber-200">No precise alert coordinates; the map pin is only a district reference point.</div>
              )}
            </div>
            <div>
              <div className="text-slate-400">Recommended safe destination</div>
              <div className="mt-1 font-semibold text-white">
                {recommendedRoute ? recommendedRoute.destination.name : 'No verified destination available'}
              </div>
              {recommendedRoute && (
                <div className="mt-1 text-slate-400">{recommendedRoute.destination.location_detail}</div>
              )}
            </div>
            <div>
              <div className="text-slate-400">Suggested route</div>
              {recommendedRoute ? (
                <>
                  <div className="mt-1 font-semibold text-emerald-300">{recommendedRoute.route.name}</div>
                  <div className="mt-1 text-slate-400">
                    {recommendedRoute.distance.toFixed(1)} km · Status {recommendedRoute.route.road_status} · Verified{' '}
                    {recommendedRoute.route.verified_by || 'by district operator'}
                  </div>
                </>
              ) : (
                <div className="mt-1 font-semibold text-amber-200">
                  No safe route can be verified from this alert. Do not use DEMO or unverified routes for evacuation.
                </div>
              )}
            </div>
          </div>
          <p className="text-[11px] text-slate-400">
            Route checks use only recorded verified open routes and destinations and exclude known mapped danger areas. Map data may be incomplete or change; confirm current conditions with district authorities.
          </p>
        </section>
      )}

      {/* Safety Notice */}
      <div className="rounded-lg bg-[#08172b] border border-amber-500/30 px-4 py-3 text-xs text-slate-200 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
        <div>
          <strong className="text-white">Verification Policy:</strong> No road, route, or shelter is marked safe automatically. Always check the status label (<strong className="text-emerald-300">VERIFIED</strong>, <strong className="text-orange-300">UNVERIFIED REPORT</strong>, or <strong className="text-amber-300">DEMO</strong>) before acting. Only volunteers with explicit location sharing enabled appear on the map.
        </div>
      </div>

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

      {/* State Operator Safe Map Editor Form */}
      {canManageMap && showEditor && (
        <form onSubmit={handleAddFeature} className="rounded-xl bg-[#071426] border border-cyan-500/30 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="text-sm font-bold text-white">Add Safe Evacuation Route, Shelter, Affected Area or Road Closure</h2>
            <span className="text-[11px] text-slate-400">State Operator Only</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-slate-300 font-medium mb-1">District</label>
              <select
                value={formDistrict}
                onChange={(e) => handleDistrictChangeInForm(e.target.value)}
                className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white"
              >
                {KARNATAKA_DISTRICTS.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Map Feature Category</label>
              <select
                value={formType}
                onChange={(e) => setFormType(e.target.value as SafeMapFeatureType)}
                className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white"
              >
                {Object.entries(FEATURE_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Verification Classification</label>
              <select
                value={formVerStatus}
                onChange={(e) => {
                  const val = e.target.value as 'UNVERIFIED_REPORT' | 'VERIFIED' | 'DEMO';
                  setFormVerStatus(val);
                  if (val !== 'VERIFIED') setExplicitVerifiedConfirm(false);
                }}
                className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white"
              >
                <option value="UNVERIFIED_REPORT">Unverified Field Report</option>
                <option value="VERIFIED">Verified Safe / Official Entry</option>
                <option value="DEMO">DEMO Training Marker</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Place / Route Title</label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g., Shiradi Alternate Corridor"
                className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Location / Landmark Details</label>
              <input
                type="text"
                required
                value={formLocationDetail}
                onChange={(e) => setFormLocationDetail(e.target.value)}
                placeholder="Taluk, ward, road section, or landmark"
                className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Road / Facility Status</label>
              <select
                value={formRoadStatus}
                onChange={(e) => setFormRoadStatus(e.target.value)}
                className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white"
              >
                <option value="Open">Open / Accessible</option>
                <option value="Restricted">Restricted / High-Risk</option>
                <option value="Blocked">Blocked / Impassable</option>
                <option value="Operational">Shelter / Hospital Operational</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Latitude</label>
              <input
                type="number"
                step="0.0001"
                value={formLat}
                onChange={(e) => setFormLat(e.target.value)}
                className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Longitude</label>
              <input
                type="number"
                step="0.0001"
                value={formLng}
                onChange={(e) => setFormLng(e.target.value)}
                className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Route Waypoints (Optional)</label>
              <input
                type="text"
                value={formRouteText}
                onChange={(e) => setFormRouteText(e.target.value)}
                placeholder="12.40,75.64; 12.42,75.73"
                className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white font-mono"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-slate-300 font-medium mb-1">Capacity / Verification Notes</label>
              <input
                type="text"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="Shelter capacity, ambulance access, blockage cause, or verification source"
                className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white"
              />
            </div>

            {formType === 'hospital' && (
              <>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Available Beds (only if verified)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={formAvailableBeds}
                    onChange={(e) => setFormAvailableBeds(e.target.value)}
                    className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Total Beds (only if verified)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={formTotalBeds}
                    onChange={(e) => setFormTotalBeds(e.target.value)}
                    className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Bed Availability Source</label>
                  <input
                    type="text"
                    value={formBedDataSource}
                    onChange={(e) => setFormBedDataSource(e.target.value)}
                    placeholder="Official source and date checked"
                    className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Emergency Contact</label>
                  <input
                    type="tel"
                    value={formEmergencyContact}
                    onChange={(e) => setFormEmergencyContact(e.target.value)}
                    placeholder="Verified hospital contact number"
                    className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-3 rounded-lg border border-amber-500/30 bg-amber-950/20 px-3 py-2 text-[11px] text-amber-100">
                  Hospital entries and bed counts are not supplied automatically. Add only known locations and cite a reliable source for bed counts; otherwise leave counts blank.
                </div>
              </>
            )}
          </div>

          {formVerStatus === 'VERIFIED' && (
            <label className="flex items-center gap-2.5 text-xs text-emerald-200 bg-emerald-950/30 border border-emerald-500/30 rounded-lg p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={explicitVerifiedConfirm}
                onChange={(e) => setExplicitVerifiedConfirm(e.target.checked)}
                className="w-4 h-4 rounded"
              />
              <span>
                I explicitly confirm this location, shelter, or evacuation route has been verified by district authorities and is safe to publish.
              </span>
            </label>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowEditor(false)}
              className="px-4 py-2 rounded-lg bg-[#0d1f36] text-xs font-medium text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-xs font-semibold text-white cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save to Safe Map'}
            </button>
          </div>
        </form>
      )}

      {/* Map Legend + Layer Filters */}
      <div className="rounded-xl bg-[#071426] border border-white/10 p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={showRed} onChange={(e) => setShowRed(e.target.checked)} className="cursor-pointer" />
            <span className="w-3 h-3 rounded-sm bg-red-500 inline-block" />
            <span className="text-slate-200 font-medium">Red: Danger / Affected Area</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={showOrange} onChange={(e) => setShowOrange(e.target.checked)} className="cursor-pointer" />
            <span className="w-3 h-3 rounded-sm bg-orange-500 inline-block" />
            <span className="text-slate-200 font-medium">Orange: Blocked Road / High-Risk</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={showGreen} onChange={(e) => setShowGreen(e.target.checked)} className="cursor-pointer" />
            <span className="w-3 h-3 rounded-sm bg-green-500 inline-block" />
            <span className="text-slate-200 font-medium">Green: Verified Safe Route / Assembly</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={showBlue} onChange={(e) => setShowBlue(e.target.checked)} className="cursor-pointer" />
            <span className="w-3 h-3 rounded-sm bg-blue-500 inline-block" />
            <span className="text-slate-200 font-medium">Blue: Shelter / Hospital / Fire</span>
          </label>
          {(isOperatorAuthorizedRole(currentUser.role) || isVolunteer) && (
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={showVolunteers} onChange={(e) => setShowVolunteers(e.target.checked)} className="cursor-pointer" />
              <span className="w-3 h-3 rounded-full bg-teal-400 inline-block" />
              <span className="text-slate-200 font-medium">Volunteers (Opt-in Only)</span>
            </label>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#050e1c] border border-white/10 text-xs shrink-0">
          {(['ALL', 'VERIFIED', 'UNVERIFIED_REPORT', 'DEMO'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setVerificationFilter(status)}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                verificationFilter === status ? 'bg-[#0f4c5c] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {status === 'ALL' ? 'All' : status === 'UNVERIFIED_REPORT' ? 'Unverified' : status}
            </button>
          ))}
        </div>
      </div>

      {/* Main Map Viewport + Feature Inventory Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 rounded-xl overflow-hidden border border-white/10 bg-[#050e1c] min-h-[430px] relative">
          <div ref={mapContainerRef} className="w-full h-full min-h-[430px] z-0" />
        </div>

        <div className="lg:col-span-4 rounded-xl bg-[#071426] border border-white/10 p-4 flex flex-col max-h-[500px]">
          <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-3">
            <h2 className="text-sm font-bold text-white">Safety Locations &amp; Corridors</h2>
            <span className="font-mono tabular-nums text-xs text-[#5eead4]">{filteredFeatures.length} items</span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
            {filteredFeatures.length === 0 ? (
              <div className="text-xs text-slate-400 py-8 text-center">
                No map items match the selected district and verification filter.
              </div>
            ) : (
              filteredFeatures.map((f) => (
                <div
                  key={f.id}
                  className="rounded-lg bg-[#050e1c] border border-white/10 p-3 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white truncate">{f.name}</span>
                    <span
                      className={`font-mono text-[10px] font-semibold shrink-0 ${
                        f.verification_status === 'VERIFIED'
                          ? 'text-emerald-400'
                          : f.verification_status === 'DEMO'
                          ? 'text-amber-300'
                          : 'text-orange-300'
                      }`}
                    >
                      {f.verification_status === 'UNVERIFIED_REPORT' ? 'UNVERIFIED' : f.verification_status}
                    </span>
                  </div>

                  <div className="text-[11px] text-slate-300">
                    {f.district} · {FEATURE_LABELS[f.feature_type] || f.feature_type}
                  </div>
                  <div className="text-[11px] text-slate-400">{f.location_detail}</div>
                  {f.capacity_or_notes && (
                    <div className="text-[11px] text-slate-400">{f.capacity_or_notes}</div>
                  )}

                  {canManageMap && (
                    <div className="flex items-center justify-end gap-2 pt-1.5 border-t border-white/[0.06]">
                      {f.verification_status !== 'VERIFIED' && (
                        <button
                          type="button"
                          onClick={() => handleVerifyFeature(f)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-800/60 hover:bg-emerald-700 text-[11px] text-emerald-100 cursor-pointer"
                        >
                          <ShieldCheck className="w-3 h-3" />
                          <span>Verify Safe</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteFeature(f.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-red-950/60 hover:bg-red-900 text-[11px] text-red-200 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <section
        ref={hospitalPanelRef}
        className="scroll-mt-6 rounded-xl bg-[#071426] border border-white/10 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Nearby Hospitals</h2>
            <p className="mt-1 text-xs text-slate-400">
              {hasExactOrigin
                ? `Straight-line distances are estimated from the alert coordinates in ${alertContext?.district || districtFilter}; they are not road travel distances.`
                : districtMeta
                ? `Straight-line distances are estimated from the ${districtFilter} district reference point, not the affected incident location or a road route.`
                : 'Select a district or open this map from a district alert to calculate distances.'}
            </p>
          </div>
          <span className="text-[11px] font-semibold text-amber-200">
            LIVE BED AVAILABILITY UNAVAILABLE
          </span>
        </div>
        <p className="text-[11px] text-slate-400">
          Directory listings come from OpenStreetMap community data and are not officially verified. Confirm the
          hospital name, location, and operating status before dispatch. Bed counts and live availability are not
          provided by this source. Source attribution: <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
            className="text-cyan-200 underline"
          >
            © OpenStreetMap contributors (ODbL)
          </a>
          .
        </p>
        {hospitalError && (
          <div role="alert" className="rounded-lg border border-red-500/30 bg-red-950/20 px-4 py-3 text-xs text-red-200">
            Hospital directory is temporarily unavailable: {hospitalError}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 text-xs">
          <label className="space-y-1">
            <span className="block text-slate-300">Maximum distance</span>
            <select
              aria-label="Filter hospitals by maximum distance"
              value={hospitalMaxDistance}
              onChange={(event) => setHospitalMaxDistance(event.target.value)}
              className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white"
            >
              <option value="all">Any distance</option>
              <option value="5">Within 5 km</option>
              <option value="10">Within 10 km</option>
              <option value="25">Within 25 km</option>
              <option value="50">Within 50 km</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="block text-slate-300">Minimum source-recorded beds</span>
            <select
              aria-label="Filter hospitals by minimum available beds"
              value={minimumAvailableBeds}
              onChange={(event) => setMinimumAvailableBeds(event.target.value)}
              className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white"
            >
              <option value="0">Any / no source count</option>
              <option value="10">At least 10 source-recorded beds</option>
              <option value="25">At least 25 source-recorded beds</option>
              <option value="50">At least 50 source-recorded beds</option>
            </select>
          </label>
        </div>
        <label className="block max-w-sm space-y-1 text-xs">
          <span className="text-slate-300">Sort hospitals</span>
          <select
            aria-label="Sort hospitals"
            value={hospitalSort}
            onChange={(event) => setHospitalSort(event.target.value as 'distance' | 'beds')}
            className="w-full bg-[#050e1c] border border-white/15 rounded-lg px-3 py-2 text-white"
          >
            <option value="distance">Nearest first</option>
            <option value="beds">Highest source-recorded beds first</option>
          </select>
          <span className="block text-[10px] text-slate-500">
            Bed ordering uses stored source records only; it is not live availability.
          </span>
        </label>

        {hospitalLoading ? (
          <div role="status" className="rounded-lg border border-white/10 bg-[#050e1c] px-4 py-4 text-xs text-slate-300">
            Loading hospital listings for {hospitalDistrict}…
          </div>
        ) : nearbyHospitals.length === 0 ? (
          <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 px-4 py-4 text-xs text-amber-100">
            {hospitalError
              ? 'Listings could not be retrieved from the external directory.'
              : allHospitals.length === 0
              ? `No hospital listings were returned for ${hospitalDistrict}.`
              : 'No hospitals match the selected distance and bed filters.'}
            {' '}OpenStreetMap does not verify operating status, emergency contacts, or bed availability. Do not rely on
            DEMO or unverified records for emergency decisions.
          </div>
        ) : (
          <div className="space-y-3">
            {nearbyHospitals.map(({ hospital, distance, availabilityVerified, bedDataVerified }) => {
              const isHighestBedAvailability =
                availabilityVerified &&
                hospital.available_beds != null &&
                hospital.available_beds === highestAvailableBeds;
              const phoneLink = hospital.emergency_contact?.replace(/[^\d+]/g, '');
              const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${hospital.latitude},${hospital.longitude}`;
              return (
                <article
                  key={hospital.id}
                  className={`rounded-lg border p-4 text-xs ${
                    isHighestBedAvailability
                      ? 'border-emerald-500/50 bg-emerald-950/20'
                      : 'border-white/10 bg-[#050e1c]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-white">{hospital.name}</h3>
                      <div className="mt-1 text-slate-400">
                        {hospital.location_detail} · {distance.toFixed(1)} km
                      </div>
                      <div className="mt-1 text-[10px] text-cyan-200">
                        {hospital.source === 'OpenStreetMap' ? (
                          hospital.sourceUrl ? (
                            <a href={hospital.sourceUrl} target="_blank" rel="noreferrer" className="underline">
                              OpenStreetMap listing · not officially verified
                            </a>
                          ) : (
                            'OpenStreetMap listing · not officially verified'
                          )
                        ) : (
                          'Verified Safe Map record'
                        )}
                      </div>
                    </div>
                    {isHighestBedAvailability && (
                      <span className="rounded border border-emerald-500/30 bg-emerald-900/30 px-2 py-1 text-[10px] font-semibold text-emerald-200">
                        Highest source-recorded count · not live
                      </span>
                    )}
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    <div>
                      <span className="text-slate-400">Available beds</span>
                      <div className={`mt-0.5 font-semibold ${availabilityVerified ? 'text-emerald-300' : 'text-amber-200'}`}>
                        LIVE BED AVAILABILITY UNAVAILABLE
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400">Total beds</span>
                      <div className="mt-0.5 font-semibold text-white">
                        {bedDataVerified && hospital.total_beds != null ? hospital.total_beds : 'Not verified'}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400">Emergency contact</span>
                      <div className="mt-0.5 font-semibold text-white">
                        {phoneLink ? (
                          <a className="text-cyan-200 underline" href={`tel:${phoneLink}`}>
                            {hospital.emergency_contact}
                          </a>
                        ) : (
                          'Not verified'
                        )}
                      </div>
                    </div>
                  </div>
                  {bedDataVerified && hospital.bed_data_source && (
                    <div className="mt-2 text-[10px] text-slate-400">
                      Source: {hospital.bed_data_source} · Checked: {hospital.beds_verified_at}
                    </div>
                  )}
                  <a
                    href={googleMapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-1.5 rounded border border-white/15 px-2.5 py-1.5 text-[11px] font-medium text-cyan-200 hover:bg-white/5"
                  >
                    <MapPin className="h-3 w-3" />
                    Open location in Maps
                  </a>
                  <div className="mt-1 text-[10px] text-slate-500">
                    Opens the hospital location only; a safe road route has not been verified.
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
