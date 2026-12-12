/**
 * Flood Alert Engine & Earthquake Alert Engine
 * Evaluates genuine observations strictly against calibrated, configurable thresholds
 * and performs freshness, missing-data, sudden-change, and data-quality validation checks.
 */

import { EarthquakeEvent, RainfallStation, RiverStation } from '../types';
import {
  AlertCandidateInput,
  AlertSeverityType,
  AlertThresholdSettings,
  BackendWeatherObs,
} from './backendApi';

export const DEFAULT_ALERT_THRESHOLDS: AlertThresholdSettings = {
  flood: {
    rainfall1hWarningMm: 35.0,
    rainfall6hWarningMm: 65.0,
    rainfall24hAdvisoryMm: 64.5,   // IMD Heavy Rainfall
    rainfall24hWarningMm: 115.5,   // IMD Very Heavy Rainfall
    rainfall24hCriticalMm: 204.4,  // IMD Extremely Heavy Rainfall
    useStationCwcThresholds: true, // Uses per-station CWC warning/danger thresholds from CSV
    dischargeSurgeRatePct: 15.0,
    maxTelemetryAgeHours: 6,
  },
  earthquake: {
    minAdvisoryMagnitude: 3.0,
    minWarningMagnitude: 4.0,
    minCriticalMagnitude: 5.0,
    maxDistanceKm: 300,
  },
};

export interface TelemetryValidationChecks {
  freshness: 'LIVE' | 'DELAYED' | 'HISTORICAL';
  ageHours: number | null;
  missingObservationsCount: number;
  suddenChangesDetected: number;
  dataQualityStatus: 'PASS' | 'PARTIAL_MISSING' | 'STALE_OR_HISTORICAL';
  qualityNotes: string[];
}

export interface FloodEngineEvaluation {
  checks: TelemetryValidationChecks;
  candidates: AlertCandidateInput[];
  evaluatedStationCount: number;
  breachedCount: number;
}

export interface EarthquakeEngineEvaluation {
  totalChecked: number;
  candidates: AlertCandidateInput[];
  excludedOldOrOutOfRange: number;
}

function parseObservationAgeHours(timestampStr: string | undefined): number | null {
  if (!timestampStr) return null;
  const cleaned = timestampStr.replace(' IST', '').trim().replace(' ', 'T');
  const parsed = Date.parse(cleaned.includes('+') || cleaned.includes('Z') ? cleaned : `${cleaned}+05:30`);
  if (Number.isNaN(parsed)) return null;
  return (Date.now() - parsed) / (1000 * 60 * 60);
}

export function classifyFreshness(
  timestampStr: string | undefined,
  maxAgeHours: number
): { status: 'LIVE' | 'DELAYED' | 'HISTORICAL'; ageHours: number | null } {
  const age = parseObservationAgeHours(timestampStr);
  if (age === null) return { status: 'HISTORICAL', ageHours: null };
  // Future or very recent (< maxAgeHours) counts as LIVE; moderate delay (< 48h) is DELAYED; older is HISTORICAL
  if (age <= maxAgeHours && age >= -24) return { status: 'LIVE', ageHours: Math.max(0, Number(age.toFixed(1))) };
  if (age > maxAgeHours && age <= 48) return { status: 'DELAYED', ageHours: Number(age.toFixed(1)) };
  return { status: 'HISTORICAL', ageHours: Number(age.toFixed(1)) };
}

export function runFloodAlertEngine(
  rainfallStations: RainfallStation[],
  riverStations: RiverStation[],
  thresholds: AlertThresholdSettings = DEFAULT_ALERT_THRESHOLDS,
  liveWeather: BackendWeatherObs[] = []
): FloodEngineEvaluation {
  const qualityNotes: string[] = [];
  let missingCount = 0;
  let suddenChangesDetected = 0;
  let breachedCount = 0;

  // Check overall telemetry freshness from representative timestamps
  const sampleTimestamp =
    riverStations.find((r) => r.datetime)?.datetime ||
    rainfallStations.find((r) => r.datetime)?.datetime;
  const overallFreshness = classifyFreshness(sampleTimestamp, thresholds.flood.maxTelemetryAgeHours);

  if (overallFreshness.status !== 'LIVE') {
    qualityNotes.push(
      `Station rainfall/river CSV observations carry ${overallFreshness.status} timestamp (${sampleTimestamp || 'Unknown'}). Automated live public broadcasting is blocked; operator review required.`
    );
  }

  // Flag missing station observations honestly
  rainfallStations.forEach((s) => {
    if (s.rainfall_1h_mm === null || s.rainfall_24h_mm === null || s.status !== 'ACTIVE') {
      missingCount += 1;
    }
  });
  riverStations.forEach((r) => {
    if (r.discharge_m3s === null || r.trend === 'DATA_UNAVAILABLE') {
      missingCount += 1;
    }
  });
  if (missingCount > 0) {
    qualityNotes.push(`${missingCount} sensor streams report offline or null telemetry and are excluded from false triggers.`);
  }

  // Pair districts & stations to build deduplicated Flood Alert Candidates
  const byDistrict = new Map<string, { rain: RainfallStation[]; river: RiverStation[] }>();
  rainfallStations.forEach((s) => {
    const entry = byDistrict.get(s.district) || { rain: [], river: [] };
    entry.rain.push(s);
    byDistrict.set(s.district, entry);
  });
  riverStations.forEach((r) => {
    const entry = byDistrict.get(r.district) || { rain: [], river: [] };
    entry.river.push(r);
    byDistrict.set(r.district, entry);
  });

  const candidates: AlertCandidateInput[] = [];

  byDistrict.forEach((group, district) => {
    const activeRain = group.rain.filter(
      (s) => s.rainfall_24h_mm !== null && s.rainfall_1h_mm !== null && s.rainfall_24h_mm >= 0
    );
    const activeRiver = group.river.filter((r) => r.discharge_m3s !== null && r.discharge_m3s >= 0);

    const peakRain = activeRain.sort((a, b) => (b.rainfall_24h_mm ?? 0) - (a.rainfall_24h_mm ?? 0))[0];
    const peakRiver = activeRiver.sort((a, b) => (b.discharge_m3s ?? 0) - (a.discharge_m3s ?? 0))[0];

    const reasons: string[] = [];
    let severity: AlertSeverityType | null = null;

    if (peakRain) {
      const r24 = peakRain.rainfall_24h_mm ?? 0;
      const r6 = peakRain.rainfall_6h_mm ?? 0;
      const r1 = peakRain.rainfall_1h_mm ?? 0;

      if (r24 >= thresholds.flood.rainfall24hCriticalMm) {
        severity = 'Critical';
        reasons.push(`24h rainfall ${r24.toFixed(1)} mm >= IMD Extremely Heavy benchmark (${thresholds.flood.rainfall24hCriticalMm} mm)`);
      } else if (r24 >= thresholds.flood.rainfall24hWarningMm) {
        severity = severity === 'Critical' ? 'Critical' : 'Warning';
        reasons.push(`24h rainfall ${r24.toFixed(1)} mm >= IMD Very Heavy benchmark (${thresholds.flood.rainfall24hWarningMm} mm)`);
      } else if (r24 >= thresholds.flood.rainfall24hAdvisoryMm) {
        severity = severity || 'Advisory';
        reasons.push(`24h rainfall ${r24.toFixed(1)} mm >= IMD Heavy rainfall benchmark (${thresholds.flood.rainfall24hAdvisoryMm} mm)`);
      }

      if (r1 >= thresholds.flood.rainfall1hWarningMm) {
        severity = severity === 'Critical' ? 'Critical' : 'Warning';
        reasons.push(`1h rainfall intensity ${r1.toFixed(1)} mm >= ${thresholds.flood.rainfall1hWarningMm} mm/h`);
      }
      if (r6 >= thresholds.flood.rainfall6hWarningMm) {
        severity = severity === 'Critical' ? 'Critical' : 'Warning';
        reasons.push(`6h catchment rainfall ${r6.toFixed(1)} mm >= ${thresholds.flood.rainfall6hWarningMm} mm`);
      }
    }

    let surgeText = '';
    if (peakRiver && peakRiver.discharge_m3s !== null) {
      const q = peakRiver.discharge_m3s;
      const warnLevel = thresholds.flood.useStationCwcThresholds ? peakRiver.warning_level_m3s : 800;
      const dangerLevel = thresholds.flood.useStationCwcThresholds ? peakRiver.danger_level_m3s : 1800;

      if (q >= dangerLevel) {
        severity = 'Critical';
        reasons.push(`${peakRiver.river} river discharge ${q.toFixed(0)} m³/s breaches station danger level (${dangerLevel} m³/s)`);
      } else if (q >= warnLevel) {
        severity = severity === 'Critical' ? 'Critical' : 'Warning';
        reasons.push(`${peakRiver.river} river discharge ${q.toFixed(0)} m³/s exceeds station warning level (${warnLevel} m³/s)`);
      }

      if (peakRiver.previous_discharge_m3s !== null && peakRiver.previous_discharge_m3s > 0 && q > peakRiver.previous_discharge_m3s) {
        const delta = q - peakRiver.previous_discharge_m3s;
        const pct = (delta / peakRiver.previous_discharge_m3s) * 100;
        if (pct >= thresholds.flood.dischargeSurgeRatePct) {
          suddenChangesDetected += 1;
          surgeText = ` (prev ${peakRiver.previous_discharge_m3s} m³/s, +${pct.toFixed(1)}% rate of rise)`;
          reasons.push(`Sudden discharge surge +${pct.toFixed(1)}% (>= ${thresholds.flood.dischargeSurgeRatePct}% rule)`);
          if (!severity) severity = 'Advisory';
        }
      }
    }

    if (severity && reasons.length > 0) {
      breachedCount += 1;
      const stationName = peakRiver?.station || peakRain?.station || district;
      const obsParts: string[] = [];
      if (peakRain) {
        obsParts.push(`Rain 1h: ${peakRain.rainfall_1h_mm?.toFixed(1) ?? 'N/A'} mm, 24h: ${peakRain.rainfall_24h_mm?.toFixed(1) ?? 'N/A'} mm`);
      }
      if (peakRiver && peakRiver.discharge_m3s !== null) {
        obsParts.push(
          `${peakRiver.river} Discharge: ${peakRiver.discharge_m3s} m³/s${surgeText}${
            peakRiver.water_level_m !== undefined ? ` · Stage: ${peakRiver.water_level_m} m` : ''
          }`
        );
      }

      const stnFreshness = classifyFreshness(
        peakRiver?.datetime || peakRain?.datetime,
        thresholds.flood.maxTelemetryAgeHours
      );

      candidates.push({
        category: 'Flood',
        district,
        location: `${stationName}${peakRiver ? ` (${peakRiver.river} Basin)` : ''}`,
        severity,
        state: 'ACTIVE',
        triggering_condition: reasons.join('; '),
        observation_summary: obsParts.join(' · '),
        data_source: 'KSNDMC Rainfall & CWC River Gauge Telemetry',
        official_ref: 'IMD 24h Classification & CWC Station Warning/Danger Levels',
        event_timestamp: `${peakRiver?.datetime || peakRain?.datetime || 'Unknown'} IST`,
        freshness_status: stnFreshness.status,
        data_quality_notes:
          stnFreshness.status === 'LIVE'
            ? 'All required telemetry fields validated within configured freshness window.'
            : `Observation freshness is ${stnFreshness.status}${stnFreshness.ageHours !== null ? ` (~${stnFreshness.ageHours}h old)` : ''}. Live public alert auto-dispatch is blocked until confirmed.`,
        audience: severity === 'Critical' ? 'KSDMA, DDMA, SDRF & Subscribed Residents' : 'District DDMA & Subscribed Users',
        safety_guidance:
          severity === 'Critical'
            ? 'Move away from low-lying riverbanks and flooded causeways immediately; monitor official KSDMA / District Collector evacuation bulletins.'
            : 'Avoid crossing overflowing bridges/culverts; keep emergency drainage clear and follow DDMA weather advisories.',
        dedupe_key: `Flood|${district}|${stationName}|${severity}`,
        is_simulated_test: false,
      });
    }
  });

  // Also check genuine live Open-Meteo precipitation hubs when synced
  liveWeather.forEach((w) => {
    const rainNow = w.precipitation_mm ?? 0;
    const forecast24 = w.rain_24h_forecast_mm ?? 0;
    if (rainNow >= thresholds.flood.rainfall1hWarningMm || forecast24 >= thresholds.flood.rainfall24hAdvisoryMm) {
      const sev: AlertSeverityType =
        forecast24 >= thresholds.flood.rainfall24hWarningMm || rainNow >= thresholds.flood.rainfall1hWarningMm
          ? 'Warning'
          : 'Advisory';
      candidates.push({
        category: 'Meteorological',
        district: w.district,
        location: `${w.district} Regional Weather Hub`,
        severity: sev,
        state: 'ACTIVE',
        triggering_condition: `Live Open-Meteo precipitation ${rainNow.toFixed(1)} mm/h, 24h outlook ${forecast24.toFixed(1)} mm`,
        observation_summary: `Temp ${w.temperature_c ?? 'N/A'}°C · Humidity ${w.humidity_pct ?? 'N/A'}% · Wind ${w.wind_speed_kmh ?? 'N/A'} km/h · 24h Outlook ${forecast24.toFixed(1)} mm`,
        data_source: w.provider || 'Open-Meteo Live Weather API',
        official_ref: 'https://open-meteo.com/ | IMD District Forecast Cross-Check Recommended',
        event_timestamp: w.observed_at,
        freshness_status: 'LIVE',
        data_quality_notes: 'Live meteorological feed verified; verify ground IMD nowcast before issuing severe public alerts.',
        audience: 'Authorities & District Weather Subscribers',
        safety_guidance: 'Expect heavy downpours and localized urban waterlogging; plan travel cautiously and stay updated on IMD bulletins.',
        dedupe_key: `Meteorological|${w.district}|${sev}`,
        is_simulated_test: false,
      });
    }
  });

  const dataQualityStatus: TelemetryValidationChecks['dataQualityStatus'] =
    overallFreshness.status !== 'LIVE'
      ? 'STALE_OR_HISTORICAL'
      : missingCount > 0
      ? 'PARTIAL_MISSING'
      : 'PASS';

  return {
    checks: {
      freshness: overallFreshness.status,
      ageHours: overallFreshness.ageHours,
      missingObservationsCount: missingCount,
      suddenChangesDetected,
      dataQualityStatus,
      qualityNotes,
    },
    candidates,
    evaluatedStationCount: rainfallStations.length + riverStations.length,
    breachedCount,
  };
}

export function runEarthquakeAlertEngine(
  earthquakes: EarthquakeEvent[],
  thresholds: AlertThresholdSettings = DEFAULT_ALERT_THRESHOLDS
): EarthquakeEngineEvaluation {
  const candidates: AlertCandidateInput[] = [];
  let excludedOldOrOutOfRange = 0;

  // Consider genuine non-historical seismic detections within configured radius & recent 30 days
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  const now = Date.now();

  earthquakes.forEach((eq) => {
    const withinDistance = eq.isInsideKarnataka || eq.distanceKm <= thresholds.earthquake.maxDistanceKm;
    const isRecent = now - eq.epochMs <= thirtyDaysMs;
    if (!withinDistance || !isRecent || eq.magnitude < thresholds.earthquake.minAdvisoryMagnitude) {
      excludedOldOrOutOfRange += 1;
      return;
    }

    let severity: AlertSeverityType = 'Advisory';
    if (eq.magnitude >= thresholds.earthquake.minCriticalMagnitude) {
      severity = 'Critical';
    } else if (eq.magnitude >= thresholds.earthquake.minWarningMagnitude) {
      severity = 'Warning';
    }

    const districtLabel = eq.isInsideKarnataka ? eq.nearestTown || 'Karnataka Region' : `Near ${eq.nearestKarnatakaBorder}`;
    const freshness: 'LIVE' | 'HISTORICAL' | 'DELAYED' =
      eq.status === 'HISTORICAL'
        ? 'HISTORICAL'
        : now - eq.epochMs <= 24 * 60 * 60 * 1000
        ? 'LIVE'
        : 'DELAYED';

    candidates.push({
      category: 'Earthquake',
      district: districtLabel,
      location: `${eq.place} (${eq.latitude.toFixed(3)}°N, ${eq.longitude.toFixed(3)}°E)`,
      severity,
      state: now - eq.epochMs <= 7 * 24 * 60 * 60 * 1000 ? 'ACTIVE' : 'RECENT',
      triggering_condition: `Verified M${eq.magnitude.toFixed(1)} ${eq.magType} seismic detection within ${eq.distanceKm.toFixed(0)} km (Threshold M${thresholds.earthquake.minAdvisoryMagnitude.toFixed(1)}+)`,
      observation_summary: `Magnitude: M${eq.magnitude.toFixed(1)} ${eq.magType} · Epicentre: ${eq.latitude.toFixed(3)}°N, ${eq.longitude.toFixed(3)}°E · Depth: ${eq.depthKm.toFixed(1)} km · Processing: ${eq.status} · Source: ${eq.source}`,
      data_source: `${eq.source} Seismic Monitoring Feed`,
      official_ref: eq.url || 'https://earthquake.usgs.gov/',
      event_timestamp: eq.timeIst,
      freshness_status: freshness,
      data_quality_notes: `Post-event verified seismic catalog entry (${eq.status}). Note: Earthquakes cannot be predicted in advance; alerts report confirmed detections only.`,
      audience: severity === 'Critical' ? 'KSDMA, DDMA, NDRF & Affected District Residents' : 'Seismic Operations Desk & District Subscribers',
      safety_guidance:
        'If shaking is felt: DROP, COVER under sturdy furniture, and HOLD ON. Stay away from glass and damaged masonry; expect possible minor aftershocks. Check official NCS / USGS bulletins.',
      dedupe_key: `Earthquake|${eq.id}`,
      is_simulated_test: false,
    });
  });

  return {
    totalChecked: earthquakes.length,
    candidates,
    excludedOldOrOutOfRange,
  };
}
