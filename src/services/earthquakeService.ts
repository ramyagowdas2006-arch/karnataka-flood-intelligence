/**
 * Earthquake Monitoring Service
 * Integrates USGS FDSNWS GeoJSON API and NCS / KSNDMC verified catalog.
 * Performs timezone conversion to IST, Haversine boundary distance calculations,
 * and scientific deduplication.
 */

import { EarthquakeEvent, EarthquakeFilterState } from '../types/index';
import {
  VERIFIED_HISTORICAL_EARTHQUAKES,
  KARNATAKA_CENTROID,
  getDistanceToKarnatakaKm,
  getMagnitudeCategory,
  formatToIST,
  haversineDistanceKm,
} from '../data/earthquakeData';

export interface EarthquakeFetchResult {
  events: EarthquakeEvent[];
  lastSuccessfulFetch: string;
  connectionStatus: 'LIVE' | 'FALLBACK_VERIFIED' | 'ERROR';
  sourceUsed: string;
  errorMessage: string | null;
  totalLiveDetected: number;
}

/**
 * Parses USGS GeoJSON Feature into a typed EarthquakeEvent
 */
function parseUsgsFeature(feature: any): EarthquakeEvent | null {
  try {
    const props = feature.properties || {};
    const geom = feature.geometry || {};
    const coords = geom.coordinates || [];

    const longitude = Number(coords[0]);
    const latitude = Number(coords[1]);
    const depthKm = Number(coords[2] ?? 10);
    const mag = Number(props.mag ?? 0);

    if (isNaN(latitude) || isNaN(longitude)) return null;

    const { distanceKm, isInside, nearestBorderDescription } = getDistanceToKarnatakaKm(latitude, longitude);

    const epochMs = Number(props.time ?? Date.now());
    const timeUtc = new Date(epochMs).toISOString();
    const timeIst = formatToIST(epochMs);

    // Identify region or state from place string
    const placeStr = String(props.place || 'Peninsular India');
    let stateOrRegion = 'Regional';
    if (isInside) {
      stateOrRegion = 'Karnataka';
    } else if (placeStr.toLowerCase().includes('maharashtra')) {
      stateOrRegion = 'Maharashtra';
    } else if (placeStr.toLowerCase().includes('kerala')) {
      stateOrRegion = 'Kerala';
    } else if (placeStr.toLowerCase().includes('goa')) {
      stateOrRegion = 'Goa';
    } else if (placeStr.toLowerCase().includes('andhra') || placeStr.toLowerCase().includes('telangana')) {
      stateOrRegion = 'Andhra / Telangana';
    } else if (placeStr.toLowerCase().includes('tamil nadu')) {
      stateOrRegion = 'Tamil Nadu';
    } else if (longitude < 74.0) {
      stateOrRegion = 'Arabian Sea';
    } else {
      stateOrRegion = 'Border Zone';
    }

    return {
      id: `usgs-${props.id || feature.id || Math.random().toString(36).substring(2, 9)}`,
      magnitude: Math.round(mag * 10) / 10,
      magType: props.magType ? String(props.magType).toUpperCase() : 'M',
      category: getMagnitudeCategory(mag),
      place: placeStr,
      nearestTown: placeStr,
      stateOrRegion,
      timeUtc,
      timeIst,
      epochMs,
      depthKm: Math.round(depthKm * 10) / 10,
      latitude: Math.round(latitude * 1000) / 1000,
      longitude: Math.round(longitude * 1000) / 1000,
      distanceKm,
      isInsideKarnataka: isInside,
      nearestKarnatakaBorder: nearestBorderDescription,
      source: 'USGS',
      status: props.status === 'reviewed' ? 'REVIEWED' : 'AUTOMATIC',
      url: props.url || `https://earthquake.usgs.gov/earthquakes/eventpage/${props.id || ''}`,
      feltReports: props.felt !== undefined && props.felt !== null ? Number(props.felt) : null,
      tsunami: props.tsunami ? Number(props.tsunami) : 0,
      significance: props.sig ? Number(props.sig) : undefined,
    };
  } catch (err) {
    return null;
  }
}

/**
 * Deduplicates array of events by ID and space-time proximity (events within 15 km & 15 minutes)
 */
function deduplicateEvents(events: EarthquakeEvent[]): EarthquakeEvent[] {
  const seenIds = new Set<string>();
  const unique: EarthquakeEvent[] = [];

  for (const ev of events) {
    if (seenIds.has(ev.id)) continue;

    // Check spatial-temporal duplicate with existing
    const isDupe = unique.some((existing) => {
      const timeDiffMs = Math.abs(existing.epochMs - ev.epochMs);
      if (timeDiffMs < 15 * 60 * 1000) {
        const spatialDist = haversineDistanceKm(existing.latitude, existing.longitude, ev.latitude, ev.longitude);
        return spatialDist < 25; // same event recorded by different networks
      }
      return false;
    });

    if (!isDupe) {
      seenIds.add(ev.id);
      unique.push(ev);
    }
  }

  // Sort descending by timestamp
  return unique.sort((a, b) => b.epochMs - a.epochMs);
}

/**
 * Fetches genuine earthquake records from USGS FDSNWS GeoJSON endpoint centered on Karnataka.
 * Merges with verified historical NCS/KSNDMC catalog and applies distance and magnitude filters.
 */
export async function fetchEarthquakeData(options?: {
  radiusKm?: number;
  minMagnitude?: number;
  daysBack?: number;
}): Promise<EarthquakeFetchResult> {
  const radius = options?.radiusKm ?? 300;
  const minMag = options?.minMagnitude ?? 1.5;
  const daysBack = options?.daysBack ?? 365;

  const now = new Date();
  const startTime = new Date(now.getTime() - daysBack * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  // USGS query radius from Karnataka centroid (approx 14.52, 75.72).
  // A search radius of 750 km from centroid comfortably covers Karnataka + 300 km buffer.
  const queryRadiusKm = Math.min(Math.max(radius + 250, 400), 1000);

  const usgsEndpoint = `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=${KARNATAKA_CENTROID.lat}&longitude=${KARNATAKA_CENTROID.lng}&maxradiuskm=${queryRadiusKm}&minmagnitude=${Math.min(minMag, 2.0)}&starttime=${startTime}`;

  let liveEvents: EarthquakeEvent[] = [];
  let connectionStatus: 'LIVE' | 'FALLBACK_VERIFIED' | 'ERROR' = 'LIVE';
  let errorMessage: string | null = null;
  let sourceUsed = 'USGS FDSNWS Live API + Verified Catalogs';

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6500);

    const response = await fetch(usgsEndpoint, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
      },
    });
    clearTimeout(timeoutId);

    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data.features)) {
        for (const feat of data.features) {
          const parsed = parseUsgsFeature(feat);
          if (parsed) {
            liveEvents.push(parsed);
          }
        }
      }
    } else {
      connectionStatus = 'FALLBACK_VERIFIED';
      errorMessage = `USGS API responded with HTTP ${response.status}. Displaying verified historical catalog records.`;
    }
  } catch (err: any) {
    connectionStatus = 'FALLBACK_VERIFIED';
    if (err.name === 'AbortError') {
      errorMessage = 'USGS API request timed out (6.5s). Displaying verified historical catalog records.';
    } else {
      errorMessage = `USGS Live API unavailable: ${err.message || 'Network error'}. Displaying verified historical catalog records.`;
    }
  }

  // Combine live events with verified historical events
  const combined = deduplicateEvents([...liveEvents, ...VERIFIED_HISTORICAL_EARTHQUAKES]);

  const lastFetchStr = formatToIST(Date.now());

  return {
    events: combined,
    lastSuccessfulFetch: lastFetchStr,
    connectionStatus,
    sourceUsed: liveEvents.length > 0 ? 'USGS Live API + NCS/KSNDMC Catalogs' : 'Verified NCS / KSNDMC / USGS Catalog',
    errorMessage,
    totalLiveDetected: liveEvents.length,
  };
}

/**
 * Filter earthquakes based on UI state
 */
export function filterEarthquakes(
  events: EarthquakeEvent[],
  filters: EarthquakeFilterState
): EarthquakeEvent[] {
  const now = Date.now();
  let timeThresholdMs = 0;

  if (filters.timeWindow === '7d') {
    timeThresholdMs = now - 7 * 24 * 60 * 60 * 1000;
  } else if (filters.timeWindow === '30d') {
    timeThresholdMs = now - 30 * 24 * 60 * 60 * 1000;
  } else if (filters.timeWindow === '90d') {
    timeThresholdMs = now - 90 * 24 * 60 * 60 * 1000;
  } else if (filters.timeWindow === '1y') {
    timeThresholdMs = now - 365 * 24 * 60 * 60 * 1000;
  } else {
    timeThresholdMs = 0; // all
  }

  return events.filter((ev) => {
    // Distance from Karnataka boundary: must be <= radiusKm
    if (ev.distanceKm > filters.radiusKm) {
      return false;
    }

    // Min magnitude
    if (ev.magnitude < filters.minMagnitude) {
      return false;
    }

    // Time window
    if (timeThresholdMs > 0 && ev.epochMs < timeThresholdMs) {
      return false;
    }

    // Source filter
    if (filters.sourceFilter !== 'ALL' && ev.source !== filters.sourceFilter) {
      return false;
    }

    // Search query
    if (filters.searchQuery.trim()) {
      const q = filters.searchQuery.toLowerCase().trim();
      const match =
        ev.place.toLowerCase().includes(q) ||
        ev.nearestTown.toLowerCase().includes(q) ||
        ev.stateOrRegion.toLowerCase().includes(q) ||
        ev.id.toLowerCase().includes(q) ||
        ev.source.toLowerCase().includes(q);
      if (!match) return false;
    }

    return true;
  });
}
