import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { AuthUser, OperationsMessageRecord } from '../types';
import { KARNATAKA_DISTRICTS } from '../data/karnatakaDistricts';
import { getStoredJwtToken, setStoredJwtToken } from '../services/backendApi';
import { opsApi } from '../services/opsApi';
import { OpsAuthGate, isOperatorAuthorizedRole } from './OpsAuthGate';

type DisasterType = 'Flood' | 'Landslide' | 'Earthquake' | 'Combined Disaster';
type RiskLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'SEVERE';
type ConditionKey =
  | 'rainfall'
  | 'temperature'
  | 'humidity'
  | 'riverLevel'
  | 'slopeSaturation'
  | 'slopeAngle'
  | 'magnitude'
  | 'distance';

type Conditions = Record<ConditionKey, number>;
type DemoStep = 'start' | 'disaster' | 'district' | 'location' | 'configure' | 'results';

const PILOT_DISTRICTS = ['Belagavi', 'Chitradurga', 'Dharwad', 'Davanagere', 'Haveri'];
const DEMO_DISTRICTS = PILOT_DISTRICTS
  .map((name) => KARNATAKA_DISTRICTS.find((item) => item.name === name))
  .filter((district): district is (typeof KARNATAKA_DISTRICTS)[number] => Boolean(district));

function isKarnatakaCoordinate(latitude: number, longitude: number): boolean {
  return latitude >= 11 && latitude <= 18.5 && longitude >= 73.5 && longitude <= 78.8;
}

interface DemoWorkflowPageProps {
  currentUser: AuthUser | null;
  onAuthenticated: (user: AuthUser) => void;
}

interface SliderSpec {
  key: ConditionKey;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}

const INITIAL_CONDITIONS: Conditions = {
  rainfall: 20,
  temperature: 25,
  humidity: 50,
  riverLevel: 1,
  slopeSaturation: 25,
  slopeAngle: 30,
  magnitude: 2.5,
  distance: 250,
};

const OPERATOR_FALLBACK: AuthUser = {
  id: '',
  name: 'Signed-out user',
  email: '',
  role: 'Viewer',
  agency: '',
  avatarInitials: '',
};

const SLIDERS: Record<DisasterType, SliderSpec[]> = {
  Flood: [
    { key: 'rainfall', label: 'Rainfall', min: 0, max: 300, step: 5, unit: 'mm' },
    { key: 'temperature', label: 'Temperature', min: 0, max: 45, step: 1, unit: '°C' },
    { key: 'humidity', label: 'Humidity', min: 0, max: 100, step: 1, unit: '%' },
    { key: 'riverLevel', label: 'River water level', min: 0, max: 15, step: 0.1, unit: 'm' },
  ],
  Landslide: [
    { key: 'rainfall', label: 'Rainfall', min: 0, max: 300, step: 5, unit: 'mm' },
    { key: 'humidity', label: 'Humidity', min: 0, max: 100, step: 1, unit: '%' },
    { key: 'slopeSaturation', label: 'Ground saturation', min: 0, max: 100, step: 1, unit: '%' },
    { key: 'slopeAngle', label: 'Slope steepness', min: 0, max: 60, step: 1, unit: '°' },
  ],
  Earthquake: [
    { key: 'magnitude', label: 'Earthquake magnitude', min: 0, max: 9.5, step: 0.1, unit: 'M' },
    { key: 'distance', label: 'Distance from district centre', min: 0, max: 300, step: 1, unit: 'km' },
  ],
  'Combined Disaster': [
    { key: 'rainfall', label: 'Rainfall', min: 0, max: 300, step: 5, unit: 'mm' },
    { key: 'riverLevel', label: 'River water level', min: 0, max: 15, step: 0.1, unit: 'm' },
    { key: 'slopeSaturation', label: 'Ground saturation', min: 0, max: 100, step: 1, unit: '%' },
    { key: 'magnitude', label: 'Earthquake magnitude', min: 0, max: 9.5, step: 0.1, unit: 'M' },
  ],
};

const DISASTERS: DisasterType[] = ['Flood', 'Landslide', 'Earthquake', 'Combined Disaster'];

function calculateRisk(disaster: DisasterType, conditions: Conditions): number {
  let score = 0;
  if (disaster === 'Flood') {
    score =
      (conditions.rainfall / 300) * 45 +
      (conditions.riverLevel / 15) * 40 +
      (conditions.humidity / 100) * 10 +
      (conditions.temperature / 45) * 5;
  } else if (disaster === 'Landslide') {
    score =
      (conditions.rainfall / 300) * 35 +
      (conditions.humidity / 100) * 15 +
      (conditions.slopeSaturation / 100) * 40 +
      (conditions.slopeAngle / 60) * 10;
  } else if (disaster === 'Earthquake') {
    score = (conditions.magnitude / 9.5) * 80 + ((300 - conditions.distance) / 300) * 20;
  } else {
    score =
      (conditions.rainfall / 300) * 30 +
      (conditions.riverLevel / 15) * 25 +
      (conditions.slopeSaturation / 100) * 20 +
      (conditions.magnitude / 9.5) * 25;
  }
  return Math.max(0, Math.min(100, Math.round(score)));
}

function getRiskLevel(score: number): RiskLevel {
  if (score >= 75) return 'SEVERE';
  if (score >= 50) return 'HIGH';
  if (score >= 25) return 'MODERATE';
  return 'LOW';
}

function getRiskExplanation(disaster: DisasterType, conditions: Conditions): string {
  if (disaster === 'Flood') {
    if (conditions.rainfall >= 180 && conditions.riverLevel >= 8) {
      return 'Heavy rainfall and a rising river level are increasing the simulated flood risk.';
    }
    return conditions.rainfall / 300 >= conditions.riverLevel / 15
      ? 'Rainfall is the main factor increasing the simulated flood risk.'
      : 'River water level is the main factor increasing the simulated flood risk.';
  }
  if (disaster === 'Landslide') {
    return conditions.rainfall >= 150 && conditions.slopeSaturation >= 65
      ? 'Heavy rainfall and saturated ground are increasing the simulated slope risk.'
      : conditions.slopeSaturation >= conditions.rainfall / 3
        ? 'Ground saturation is the main factor increasing the simulated landslide risk.'
        : 'Rainfall is the main factor increasing the simulated landslide risk.';
  }
  if (disaster === 'Earthquake') {
    return conditions.magnitude >= 5
      ? 'The simulated earthquake magnitude is the main factor driving the risk.'
      : 'The simulated event distance and magnitude determine the district risk score.';
  }
  return 'The score combines simulated rainfall, river level, ground saturation and earthquake magnitude.';
}

function getSafetyMessage(disaster: DisasterType, district: string, level: RiskLevel): string {
  if (disaster === 'Flood') {
    return `Heavy rainfall and rising river levels have increased flood risk in ${district}. Please check the affected area and coordinate safety measures.`;
  }
  if (disaster === 'Landslide') {
    return `Rainfall and saturated slopes have increased landslide risk in ${district}. Please check unstable slopes and affected roads.`;
  }
  if (disaster === 'Earthquake') {
    return `A simulated earthquake scenario shows ${level.toLowerCase()} risk in ${district}. Please check for damage, avoid unstable structures, and follow official guidance.`;
  }
  return `A simulated combined-disaster scenario shows ${level.toLowerCase()} risk in ${district}. Please check local hazards and coordinate protective actions.`;
}

function getSafetyActions(disaster: DisasterType): string[] {
  if (disaster === 'Flood') {
    return ['Move people away from rising water and low-lying areas.', 'Do not cross flooded roads or bridges.', 'Follow local authority instructions.'];
  }
  if (disaster === 'Landslide') {
    return ['Keep clear of unstable slopes and retaining walls.', 'Avoid blocked or damaged hill roads.', 'Report new cracks, falling rocks or ground movement.'];
  }
  if (disaster === 'Earthquake') {
    return ['Move away from damaged buildings and exposed power lines.', 'Check for injuries and report urgent needs.', 'Follow official safety instructions and aftershock guidance.'];
  }
  return ['Check for flooding, slope movement and structural damage.', 'Keep people away from unsafe roads and buildings.', 'Coordinate with local authorities and follow official guidance.'];
}

function getAlertField(body: string, field: string): string {
  const prefix = `${field}:`;
  return body.split('\n').find((line) => line.startsWith(prefix))?.slice(prefix.length).trim() || '';
}

export const DemoWorkflowPage: React.FC<DemoWorkflowPageProps> = ({ currentUser, onAuthenticated }) => {
  const [step, setStep] = useState<DemoStep>('start');
  const [showLogin, setShowLogin] = useState(false);
  const [checkingOperator, setCheckingOperator] = useState(false);
  const [disaster, setDisaster] = useState<DisasterType | null>(null);
  const [district, setDistrict] = useState('');
  const [affectedLocation, setAffectedLocation] = useState('');
  const [affectedLatitude, setAffectedLatitude] = useState('');
  const [affectedLongitude, setAffectedLongitude] = useState('');
  const [conditions, setConditions] = useState<Conditions>(INITIAL_CONDITIONS);
  const [sentAlerts, setSentAlerts] = useState<OperationsMessageRecord[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const locationMapContainerRef = useRef<HTMLDivElement | null>(null);
  const locationMapRef = useRef<L.Map | null>(null);
  const locationMarkerRef = useRef<L.CircleMarker | null>(null);

  const riskScore = useMemo(
    () => (disaster ? calculateRisk(disaster, conditions) : 0),
    [disaster, conditions]
  );
  const riskLevel = getRiskLevel(riskScore);
  const selectedDistrict = KARNATAKA_DISTRICTS.find((item) => item.name === district);
  const parsedLatitude = Number(affectedLatitude);
  const parsedLongitude = Number(affectedLongitude);
  const hasValidAffectedCoordinate =
    affectedLatitude !== '' &&
    affectedLongitude !== '' &&
    Number.isFinite(parsedLatitude) &&
    Number.isFinite(parsedLongitude) &&
    isKarnatakaCoordinate(parsedLatitude, parsedLongitude);
  const sentAlertIds = sentAlerts.map((message) => message.id).join(',');
  const authorizedOperator =
    Boolean(getStoredJwtToken()) && isOperatorAuthorizedRole(currentUser?.role);

  useEffect(() => {
    if (step !== 'location' || !selectedDistrict || !locationMapContainerRef.current) return;

    const map = L.map(locationMapContainerRef.current, {
      center: [selectedDistrict.lat, selectedDistrict.lng],
      zoom: 10,
      zoomControl: true,
    });
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 18,
    }).addTo(map);
    const initialLatitude = Number(affectedLatitude);
    const initialLongitude = Number(affectedLongitude);
    if (
      affectedLatitude &&
      affectedLongitude &&
      isKarnatakaCoordinate(initialLatitude, initialLongitude)
    ) {
      locationMarkerRef.current = L.circleMarker([initialLatitude, initialLongitude], {
        radius: 9,
        color: '#ffffff',
        weight: 2,
        fillColor: '#dc2626',
        fillOpacity: 0.95,
      })
        .bindPopup('DEMO DATA · Selected affected location')
        .addTo(map);
      map.setView([initialLatitude, initialLongitude], 13);
    } else {
      locationMarkerRef.current = null;
    }

    const selectMapLocation = (event: L.LeafletMouseEvent) => {
      const { lat, lng } = event.latlng;
      setAffectedLatitude(lat.toFixed(5));
      setAffectedLongitude(lng.toFixed(5));
      setAffectedLocation((current) => current.trim() || 'Selected map location');
      if (locationMarkerRef.current) {
        locationMarkerRef.current.setLatLng(event.latlng);
      } else {
        locationMarkerRef.current = L.circleMarker(event.latlng, {
          radius: 9,
          color: '#ffffff',
          weight: 2,
          fillColor: '#dc2626',
          fillOpacity: 0.95,
        })
          .bindPopup('DEMO DATA · Selected affected location')
          .addTo(map);
      }
    };
    map.on('click', selectMapLocation);
    locationMapRef.current = map;

    return () => {
      map.off('click', selectMapLocation);
      map.remove();
      locationMapRef.current = null;
      locationMarkerRef.current = null;
    };
  }, [step, district, selectedDistrict]);

  useEffect(() => {
    const map = locationMapRef.current;
    if (!map) return;
    if (hasValidAffectedCoordinate) {
      const location = L.latLng(parsedLatitude, parsedLongitude);
      if (locationMarkerRef.current) {
        locationMarkerRef.current.setLatLng(location);
      } else {
        locationMarkerRef.current = L.circleMarker(location, {
          radius: 9,
          color: '#ffffff',
          weight: 2,
          fillColor: '#dc2626',
          fillOpacity: 0.95,
        })
          .bindPopup('DEMO DATA · Selected affected location')
          .addTo(map);
      }
      map.setView(location, 13);
    } else if (locationMarkerRef.current) {
      locationMarkerRef.current.remove();
      locationMarkerRef.current = null;
    }
  }, [hasValidAffectedCoordinate, parsedLatitude, parsedLongitude]);

  useEffect(() => {
    if (step !== 'results' || !district || sentAlerts.length === 0) return;
    let active = true;
    const sentIds = new Set(sentAlertIds.split(',').filter(Boolean).map(Number));
    const refreshAcknowledgements = async () => {
      try {
        const result = await opsApi.getMessages(district);
        if (active) {
          setSentAlerts((current) =>
            current.map((message) =>
              sentIds.has(message.id)
                ? result.messages.find((item) => item.id === message.id) || message
                : message
            )
          );
        }
      } catch (requestError) {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : 'Could not refresh volunteer responses.');
        }
      }
    };
    const timer = window.setInterval(refreshAcknowledgements, 3000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [step, district, sentAlertIds]);

  const startDemonstration = async () => {
    setError(null);
    if (!authorizedOperator) {
      setShowLogin(true);
      return;
    }
    setCheckingOperator(true);
    try {
      await opsApi.getMessages();
      setStep('disaster');
    } catch (accessError) {
      const message = accessError instanceof Error ? accessError.message : 'Unknown server error.';
      if (message.includes('Invalid or expired JWT token') || message.includes('HTTP 401')) {
        setStoredJwtToken(null);
        setError('Your operator session has expired. Sign in again.');
        setShowLogin(true);
      } else {
        setError(`Could not verify operator access: ${message}`);
      }
    } finally {
      setCheckingOperator(false);
    }
  };

  const handleAuthenticated = (user: AuthUser) => {
    if (!isOperatorAuthorizedRole(user.role)) {
      setError('This demonstration requires a State Operator, Administrator or Monitoring operator account.');
      setShowLogin(false);
      return;
    }
    setError(null);
    onAuthenticated(user);
    setShowLogin(false);
    setStep('disaster');
  };

  const updateCondition = (key: ConditionKey, value: number) => {
    setConditions((current) => ({ ...current, [key]: value }));
  };

  const sendAlert = async () => {
    if (!disaster || !district || !affectedLocation.trim() || !hasValidAffectedCoordinate || riskScore < 50 || sending) return;
    setSending(true);
    setError(null);
    setNotice(null);
    const message = getSafetyMessage(disaster, district, riskLevel);
    const body = [
      'DISASTER ALERT (SIMULATED)',
      `Disaster: ${disaster}`,
      `District: ${district}`,
      `Affected Location: ${affectedLocation.trim()}`,
      `Affected Latitude: ${parsedLatitude.toFixed(5)}`,
      `Affected Longitude: ${parsedLongitude.toFixed(5)}`,
      `Risk Level: ${riskLevel}`,
      `Risk Score: ${riskScore}/100`,
      `Message: ${message}`,
      `Safety Actions: ${getSafetyActions(disaster).join(' ')}`,
    ].join('\n');

    try {
      const result = await opsApi.sendMessage({
        district,
        recipient_scope: 'District Volunteers',
        message_type: 'SIMULATED DISASTER ALERT',
        subject: `SIMULATED ${disaster.toUpperCase()} ALERT - ${riskLevel} (${riskScore}/100)`,
        body,
      });
      setSentAlerts((current) => [result.message, ...current.filter((item) => item.id !== result.message.id)]);
      setNotice(`Alert is available in the ${district} Volunteer Dashboard. No SMS or WhatsApp was sent.`);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'The alert could not be saved.');
    } finally {
      setSending(false);
    }
  };

  if (showLogin) {
    return (
      <div className="space-y-4">
        {error && <div role="alert" className="mx-auto max-w-3xl rounded-lg border border-amber-500/30 bg-amber-950/30 p-3 text-sm text-amber-100">{error}</div>}
        <OpsAuthGate
          currentUser={currentUser || OPERATOR_FALLBACK}
          allowedRoles={['State Operator', 'Administrator', 'Monitoring operator']}
          title="Operator Sign-In"
          subtitle="Sign in with an operator account to run a simulation and send district alerts."
          onAuthenticated={handleAuthenticated}
        />
      </div>
    );
  }

  if (step === 'start') {
    return (
      <section className="mx-auto max-w-3xl rounded-xl border border-white/10 bg-[#071426] p-8 text-slate-100">
        <h1 className="text-2xl font-semibold text-white">Start Demo</h1>
        {error && <p role="alert" className="mt-4 text-sm text-red-200">{error}</p>}
        <button
          type="button"
          disabled={checkingOperator}
          onClick={startDemonstration}
          className="mt-6 rounded-lg bg-[#0f4c5c] px-5 py-3 text-sm font-semibold text-white hover:bg-[#146478] disabled:opacity-60"
        >
          Start Demonstration
        </button>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-4xl space-y-5 rounded-xl border border-white/10 bg-[#071426] p-5 text-slate-100 sm:p-7">
      <div>
        <div className="text-xs font-medium text-[#5eead4]">DEMO DATA · SIMULATED VALUES · NOT A FORECAST</div>
        <h1 className="mt-1 text-2xl font-semibold text-white">Disaster Demonstration</h1>
      </div>

      {step === 'disaster' && (
        <div className="space-y-4">
          <h2 className="text-lg font-medium text-white">Select disaster</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {DISASTERS.map((item) => (
              <button
                type="button"
                key={item}
                onClick={() => {
                  setDisaster(item);
                  setStep('district');
                }}
                className="rounded-lg border border-white/15 bg-[#050e1c] p-5 text-left text-base font-semibold text-white hover:border-[#5eead4]/60"
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 'district' && (
        <div className="max-w-xl space-y-4">
          <h2 className="text-lg font-medium text-white">Select district</h2>
          <label className="block space-y-2 text-sm text-slate-300">
            <span>District for the {disaster?.toLowerCase()} simulation</span>
            <select
              value={district}
              onChange={(event) => {
                setDistrict(event.target.value);
                setAffectedLocation('');
                setAffectedLatitude('');
                setAffectedLongitude('');
              }}
              className="w-full rounded-lg border border-white/15 bg-[#050e1c] px-3 py-3 text-white"
            >
              <option value="">Select a Karnataka district</option>
              {DEMO_DISTRICTS.map((item) => (
                <option key={item.id} value={item.name}>
                  {item.name === 'Davanagere' ? 'Davangere' : item.name}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-3">
            <button type="button" onClick={() => setStep('disaster')} className="rounded-lg border border-white/20 px-4 py-2 text-sm text-white">Back</button>
            <button
              type="button"
              disabled={!district}
              onClick={() => setStep('location')}
              className="rounded-lg bg-[#0f4c5c] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              Select affected location
            </button>
          </div>
        </div>
      )}

      {step === 'location' && selectedDistrict && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-medium text-white">Select affected location · {district}</h2>
            <p className="mt-1 text-sm text-slate-300">
              Click the map or enter coordinates. This is DEMO DATA; the selected point is not checked against district boundaries.
            </p>
          </div>
          <label className="block max-w-xl space-y-2 text-sm text-slate-300">
            <span>Affected location or landmark</span>
            <input
              value={affectedLocation}
              onChange={(event) => setAffectedLocation(event.target.value)}
              maxLength={180}
              required
              placeholder="Ward, village, road or river crossing"
              className="w-full rounded-lg border border-white/15 bg-[#050e1c] px-3 py-3 text-white"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm text-slate-300">
              <span>Latitude</span>
              <input
                type="number"
                step="0.00001"
                min="11"
                max="18.5"
                value={affectedLatitude}
                onChange={(event) => setAffectedLatitude(event.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#050e1c] px-3 py-2.5 font-mono text-white"
              />
            </label>
            <label className="space-y-1 text-sm text-slate-300">
              <span>Longitude</span>
              <input
                type="number"
                step="0.00001"
                min="73.5"
                max="78.8"
                value={affectedLongitude}
                onChange={(event) => setAffectedLongitude(event.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#050e1c] px-3 py-2.5 font-mono text-white"
              />
            </label>
          </div>
          <div
            ref={locationMapContainerRef}
            aria-label={`Select DEMO affected location in ${district} on map`}
            className="h-[320px] w-full overflow-hidden rounded-lg border border-white/10 bg-[#050e1c]"
          />
          <div className="text-xs text-slate-400">
            {hasValidAffectedCoordinate
              ? `Selected DEMO coordinates: ${parsedLatitude.toFixed(5)}, ${parsedLongitude.toFixed(5)}`
              : 'Select a point within the displayed Karnataka map or enter coordinates within the supported Karnataka bounds.'}
            {' '}District boundary validation is not available.
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => setStep('location')} className="rounded-lg border border-white/20 px-4 py-2 text-sm text-white">Back</button>
            <button
              type="button"
              disabled={!affectedLocation.trim() || !hasValidAffectedCoordinate}
              onClick={() => setStep('configure')}
              className="rounded-lg bg-[#0f4c5c] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              Continue to conditions
            </button>
          </div>
        </div>
      )}

      {step === 'configure' && disaster && (
        <div className="space-y-5">
          <div>
            <h2 className="text-lg font-medium text-white">Configure conditions</h2>
            <p className="mt-1 text-sm text-slate-300">
              {disaster} · {district} · {affectedLocation} · DEMO DATA
            </p>
          </div>
          <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
            {SLIDERS[disaster].map((slider) => (
              <label key={slider.key} className="space-y-2">
                <span className="flex justify-between gap-3 text-sm text-slate-200">
                  <span>{slider.label}</span>
                  <span className="font-semibold text-white">{conditions[slider.key]} {slider.unit}</span>
                </span>
                <input
                  type="range"
                  min={slider.min}
                  max={slider.max}
                  step={slider.step}
                  value={conditions[slider.key]}
                  onChange={(event) => updateCondition(slider.key, Number(event.target.value))}
                  className="w-full accent-[#5eead4]"
                />
              </label>
            ))}
          </div>
          <div className="rounded-lg border border-white/10 bg-[#050e1c] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm text-slate-300">Current simulated risk · DEMO DATA</div>
                <div className="mt-1 text-2xl font-bold text-white">{riskLevel}</div>
              </div>
              <div className="text-3xl font-semibold text-[#5eead4]">{riskScore}<span className="text-base text-slate-400">/100</span></div>
            </div>
            <p className="mt-2 text-sm text-slate-300">{getRiskExplanation(disaster, conditions)}</p>
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={() => setStep('location')} className="rounded-lg border border-white/20 px-4 py-2 text-sm text-white">Back</button>
            <button type="button" onClick={() => { setSentAlerts([]); setError(null); setNotice(null); setStep('results'); }} className="rounded-lg bg-[#0f4c5c] px-4 py-2 text-sm font-semibold text-white">
              Start Simulation
            </button>
          </div>
        </div>
      )}

      {step === 'results' && disaster && (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-white/10 bg-[#050e1c] p-4">
              <div className="text-sm text-slate-400">Selected disaster</div>
              <div className="mt-1 font-semibold text-white">{disaster} · SIMULATED</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#050e1c] p-4">
              <div className="text-sm text-slate-400">Selected district</div>
              <div className="mt-1 font-semibold text-white">{district}</div>
            </div>
          </div>

          <div className="rounded-lg border border-white/10 bg-[#050e1c] p-4">
            <h2 className="font-semibold text-white">Current conditions · DEMO DATA</h2>
            <div className="mt-3 grid gap-2 text-sm text-slate-300 sm:grid-cols-2">
              {SLIDERS[disaster].map((slider) => (
                <div key={slider.key}>{slider.label}: <span className="font-medium text-white">{conditions[slider.key]} {slider.unit}</span></div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-white/10 bg-[#050e1c] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm text-slate-400">Risk level · DEMO DATA</div>
                <div className="mt-1 text-2xl font-bold text-white">{riskLevel}</div>
              </div>
              <div className="text-3xl font-semibold text-[#5eead4]">{riskScore}<span className="text-base text-slate-400">/100</span></div>
            </div>
            <p className="mt-2 text-sm text-slate-300">{getRiskExplanation(disaster, conditions)}</p>
          </div>

          <div className="rounded-lg border border-white/10 bg-[#050e1c] p-4">
            <h2 className="font-semibold text-white">Affected area information · DEMO DATA</h2>
            <p className="mt-2 text-sm text-slate-300">
              Scenario location: {affectedLocation.trim()} in {district}. DEMO DATA coordinates: {parsedLatitude.toFixed(5)}, {parsedLongitude.toFixed(5)}. The selected point is not checked against district boundaries or field conditions.
            </p>
          </div>

          <div className="rounded-lg border border-white/10 bg-[#050e1c] p-4">
            <h2 className="font-semibold text-white">Recommended safety actions</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-300">
              {getSafetyActions(disaster).map((action) => <li key={action}>{action}</li>)}
            </ul>
          </div>

          {riskScore >= 50 && (
            <div className="rounded-lg border border-amber-400/40 bg-amber-950/30 p-4">
              <div className="font-semibold text-amber-200">High-risk simulated alert</div>
              <p className="mt-1 text-sm text-slate-200">{getSafetyMessage(disaster, district, riskLevel)}</p>
              <button
                type="button"
                disabled={sending}
                onClick={sendAlert}
                className="mt-4 rounded-lg bg-amber-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
              >
                {sending ? 'Saving alert...' : 'SEND ALERT TO VOLUNTEER'}
              </button>
              <p className="mt-2 text-xs text-slate-400">This saves a simulated alert to the website database. No SMS or WhatsApp message is sent.</p>
            </div>
          )}

          {notice && <div role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 p-3 text-sm text-emerald-200">{notice}</div>}
          {error && <div role="alert" className="rounded-lg border border-red-500/30 bg-red-950/30 p-3 text-sm text-red-200">{error}</div>}

          {sentAlerts.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-semibold text-white">Volunteer response status</h2>
              {sentAlerts.map((message) => (
                <div key={message.id} className="rounded-lg border border-white/10 bg-[#050e1c] p-4">
                  <div className="font-semibold text-white">{message.subject}</div>
                  <p className="mt-1 whitespace-pre-line text-sm text-slate-300">{message.body}</p>
                  <div className="mt-3 border-t border-white/10 pt-3 text-sm">
                    {message.acknowledged_at ? (
                      <span className="text-emerald-300">Acknowledged by {message.acknowledged_by} · {message.acknowledged_at}</span>
                    ) : (
                      <span className="text-amber-200">Awaiting volunteer acknowledgement · Created {message.created_at}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => setStep('configure')} className="rounded-lg border border-white/20 px-4 py-2 text-sm text-white">Adjust conditions</button>
            <button type="button" onClick={() => { setStep('start'); setDisaster(null); setDistrict(''); setAffectedLocation(''); setAffectedLatitude(''); setAffectedLongitude(''); setConditions(INITIAL_CONDITIONS); setSentAlerts([]); setNotice(null); setError(null); }} className="rounded-lg bg-[#0f4c5c] px-4 py-2 text-sm font-semibold text-white">
              Start New Demonstration
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export function getSimulatedAlertDetails(body: string) {
  const rawLatitude = getAlertField(body, 'Affected Latitude');
  const rawLongitude = getAlertField(body, 'Affected Longitude');
  const latitude = rawLatitude ? Number(rawLatitude) : Number.NaN;
  const longitude = rawLongitude ? Number(rawLongitude) : Number.NaN;
  const hasCoordinates =
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    isKarnatakaCoordinate(latitude, longitude);
  return {
    disaster: getAlertField(body, 'Disaster'),
    district: getAlertField(body, 'District'),
    affectedLocation: getAlertField(body, 'Affected Location'),
    originLatitude: hasCoordinates ? latitude : undefined,
    originLongitude: hasCoordinates ? longitude : undefined,
    riskLevel: getAlertField(body, 'Risk Level'),
    riskScore: getAlertField(body, 'Risk Score'),
    message: getAlertField(body, 'Message'),
  };
}
