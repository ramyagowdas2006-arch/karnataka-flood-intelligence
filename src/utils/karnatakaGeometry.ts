/**
 * Authentic Karnataka 3D Geospatial Projection, High-Resolution Perimeter & Physiographic Relief Helpers
 * Strictly derived from verified Karnataka geographical coordinates and 31 district headquarters.
 */

import { KARNATAKA_DISTRICTS, COASTAL_DISTRICTS } from '../data/karnatakaDistricts';
import { DistrictInfo } from '../types';

export interface Point2D {
  x: number;
  y: number;
}

// Reference origin centered in central Karnataka (Chitradurga-Davanagere axis)
export const GEO_ORIGIN = {
  lat: 14.85,
  lng: 76.25,
};

const LAT_TO_WORLD = 2.55;
const LNG_TO_WORLD = 2.45; // cos(14.85 deg) ~ 0.966

/**
 * High-resolution authentic Karnataka territorial perimeter [lat, lng] (counter-clockwise)
 * Captures Karwar, Honnavar, Udupi, Mangaluru coast, Kodagu bulge, Chamarajanagar Moyar valley,
 * Kolar eastern horn, Pavagada neck, Ballari, Raichur Doab, and Bidar's northern crown.
 */
export const HIGHRES_KARNATAKA_BOUNDARY: [number, number][] = [
  // Bidar northern crown -> Eastern Telangana/AP border (going south)
  [18.46, 77.32], // Aurad / Bidar North apex
  [18.25, 77.62], // Bidar NE
  [17.85, 77.65], // Humnabad East
  [17.55, 77.52], // Chincholi / Kalaburagi NE
  [17.12, 77.48], // Sedam East
  [16.82, 77.38], // Yadgir East
  [16.40, 77.45], // Raichur North (Krishna confluence)
  [16.12, 77.56], // Raichur East Doab
  [15.88, 77.12], // Tungabhadra South-West bend
  [15.48, 76.98], // Siruguppa / Ballari NE
  [15.12, 77.10], // Ballari East
  [14.78, 76.88], // Molakalmuru
  [14.32, 76.82], // Hiriyur / Challakere East
  [14.18, 77.26], // Pavagada East projection
  [13.92, 77.32], // Madhugiri / Gauribidanur North
  [13.84, 77.96], // Bagepalli / Chikkaballapura NE
  [13.52, 78.38], // Srinivaspur
  [13.16, 78.58], // Mulbagal / Kolar East
  [12.82, 78.36], // KGF / Bangarapet SE
  [12.68, 77.82], // Anekal / Hosur border
  [12.26, 77.72], // Kollegal / Cauvery East gorge
  [11.86, 77.42], // Hanur / Male Mahadeshwara Hills
  [11.58, 77.08], // Chamarajanagar Moyar South
  [11.66, 76.54], // Bandipur / Gundlupet South
  [11.96, 76.12], // Nagarhole / H.D. Kote
  [12.14, 75.88], // Virajpet / Brahmagiri South
  [12.36, 75.46], // Sampaje / Sullia border
  [12.76, 74.88], // Mangaluru South (Talapady coast)
  // Western Arabian Sea Coastline (Coastal Karnataka / Karavali going north)
  [12.92, 74.82], // Mangaluru Port / Netravati mouth
  [13.22, 74.74], // Mulki / Kaup coast
  [13.38, 74.70], // Udupi / Malpe coast
  [13.64, 74.67], // Kundapura / Coondapur coast
  [13.98, 74.54], // Baindur / Bhatkal coast
  [14.28, 74.43], // Honnavar / Sharavathi estuary
  [14.44, 74.38], // Kumta coast
  [14.62, 74.26], // Gokarna / Tadadi
  [14.82, 74.12], // Karwar / Kali estuary
  [14.96, 74.06], // Majali / Goa coast border
  // Goa & Maharashtra Western Ghats -> North Interior border (going NE)
  [15.26, 74.36], // Anmod / Dandeli Ghat
  [15.62, 74.24], // Khanapur West (Western Ghats)
  [15.96, 74.14], // Belagavi West (Chorla / Amboli axis)
  [16.36, 74.38], // Sankeshwar / Nipani West
  [16.68, 74.52], // Nippani North tip
  [16.72, 74.98], // Athani / Kagwad
  [17.08, 75.46], // Indi / Vijayapura NW
  [17.34, 75.98], // Afzalpur West (Bhima river)
  [17.64, 76.48], // Aland West
  [18.02, 76.94], // Bhalki / Aurad NW
  [18.46, 77.32], // Close back to Bidar North
];

/**
 * Geographic bounding box of Karnataka in degrees
 */
export const KARNATAKA_BOUNDS = {
  minLat: 11.55,
  maxLat: 18.50,
  minLng: 74.02,
  maxLng: 78.62,
};

/**
 * Projects (lat, lng) into Three.js 2D Shape coordinates (x, y).
 */
export function geoToMap2D(lat: number, lng: number): Point2D {
  return {
    x: (lng - GEO_ORIGIN.lng) * LNG_TO_WORLD,
    y: (lat - GEO_ORIGIN.lat) * LAT_TO_WORLD,
  };
}

/**
 * Projects (lat, lng) into Three.js XZ world coordinates.
 * World +X = East, World -Z = North, World +Y = Up.
 */
export function geoToWorldXZ(lat: number, lng: number): { x: number; z: number } {
  const p = geoToMap2D(lat, lng);
  return {
    x: p.x,
    z: -p.y,
  };
}

/**
 * Converts world (x, z) back into approximate (lat, lng) for gridded DEM sampling.
 */
export function worldXZToGeo(x: number, z: number): { lat: number; lng: number } {
  return {
    lng: x / LNG_TO_WORLD + GEO_ORIGIN.lng,
    lat: -z / LAT_TO_WORLD + GEO_ORIGIN.lat,
  };
}

/**
 * Smooth coastline longitude as a function of latitude for Coastal Karnataka highlighting & Arabian Sea edge.
 */
export function getCoastalShorelineLng(lat: number): number {
  if (lat <= 12.76) return 74.88;
  if (lat <= 13.40) return 74.82 - ((lat - 12.76) / 0.64) * 0.14;
  if (lat <= 14.30) return 74.68 - ((lat - 13.40) / 0.90) * 0.25;
  return 74.43 - ((lat - 14.30) / 0.70) * 0.37;
}

/**
 * Checks whether coordinates lie inside the Coastal Karnataka (Karavali) belt:
 * Uttara Kannada, Udupi, Dakshina Kannada (~12.45°N to 15.10°N, west of Western Ghats crest).
 */
export function isCoastalKarnatakaZone(lat: number, lng: number): boolean {
  if (lat < 12.45 || lat > 15.18) return false;
  const ghatCrestLng = 75.48 - (lat - 12.45) * 0.38;
  return lng <= ghatCrestLng;
}

/**
 * Computes realistic physiographic elevation (in Three.js world Y units above sea level y=0)
 * representing Karnataka's four real terrain zones:
 * - Karavali Coastal Lowlands (0.08 - 0.22)
 * - Western Ghats / Malnad Escarpment (0.70 - 1.32) — Pushpagiri, Mullayanagiri, Kudremukh, Kodachadri
 * - Southern Maidan Uplands (0.38 - 0.65)
 * - Northern Deccan / Krishna-Bhima Plateau (0.26 - 0.46)
 */
export function getKarnatakaTerrainElevation(lat: number, lng: number): number {
  const shoreLng = getCoastalShorelineLng(lat);

  // Western Ghats spine runs NNW from Kodagu (12.3°N, 75.65°E) to Khanapur (15.8°N, 74.35°E)
  const ghatCrestLng = 75.72 - (lat - 12.1) * 0.37;
  const dGhat = lng - ghatCrestLng;

  // Asymmetric escarpment: steep drop west toward Arabian Sea, gentler slope east to Deccan
  const ghatSigma = dGhat < 0 ? 0.085 : 0.28;
  const ghatActive = lat >= 11.75 && lat <= 16.4 ? 1.0 : Math.max(0.2, 1.0 - Math.abs(lat - 14.0) * 0.15);
  const ghatRidge = Math.exp(-(dGhat * dGhat) / ghatSigma) * 0.72 * ghatActive;

  // Prominent real massifs: Kodagu/Pushpagiri (12.5, 75.6), Baba Budan/Mullayanagiri (13.4, 75.7), Kodachadri (13.85, 74.88)
  const peakKodagu =
    Math.exp(-((lat - 12.45) ** 2 / 0.18 + (lng - 75.65) ** 2 / 0.12)) * 0.38;
  const peakChikkamagaluru =
    Math.exp(-((lat - 13.42) ** 2 / 0.22 + (lng - 75.62) ** 2 / 0.14)) * 0.42;
  const peakShimogaGhats =
    Math.exp(-((lat - 13.95) ** 2 / 0.20 + (lng - 75.05) ** 2 / 0.12)) * 0.28;
  const peakMMHills =
    Math.exp(-((lat - 11.95) ** 2 / 0.16 + (lng - 77.35) ** 2 / 0.16)) * 0.24;

  // Base plateau height (higher in southern Mysuru-Bengaluru dome ~750-920m than northern Krishna plain ~400-550m)
  const coastalWidth = Math.max(0.05, lng - shoreLng);
  const isWestOfCrest = lng < ghatCrestLng - 0.12;
  let plateau = 0.28;
  if (isWestOfCrest) {
    // Coastal plain sloping from sea level near shore up toward foothills
    plateau = 0.09 + Math.min(0.24, coastalWidth * 0.35);
  } else {
    const southernDome = Math.max(0, (14.4 - lat) / 2.8) * 0.22;
    const northernBasinDrop = lat > 15.8 ? -((lat - 15.8) * 0.04) : 0;
    plateau = 0.34 + southernDome + northernBasinDrop;
  }

  // Subtle multi-octave natural terrain micro-undulation
  const micro =
    Math.sin(lat * 4.5 + lng * 3.1) * 0.025 +
    Math.cos(lat * 9.2 - lng * 7.6) * 0.014;

  // Gentle depression along major river valleys (Krishna & Cauvery)
  const krishnaValley =
    Math.exp(-((lat - (16.45 - (lng - 75.0) * 0.12)) ** 2) / 0.08) * -0.07;
  const cauveryValley =
    Math.exp(-((lat - 12.35) ** 2 / 0.06 + (lng - 76.8) ** 2 / 0.85)) * -0.06;

  return Math.max(
    0.07,
    plateau + ghatRidge + peakKodagu + peakChikkamagaluru + peakShimogaGhats + peakMMHills + micro + krishnaValley + cauveryValley
  );
}

/**
 * Ray-casting point-in-polygon check against the high-resolution Karnataka perimeter.
 */
export function isInsideHighResKarnataka(lat: number, lng: number): boolean {
  let inside = false;
  const poly = HIGHRES_KARNATAKA_BOUNDARY;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect =
      yi > lng !== yj > lng && lat < ((xj - xi) * (lng - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Sutherland-Hodgman polygon clipping against Voronoi bisector half-plane.
 */
function clipPolygonByHalfPlane(
  polygon: Point2D[],
  ax: number,
  ay: number,
  bx: number,
  by: number
): Point2D[] {
  if (polygon.length < 3) return [];

  const mx = (ax + bx) * 0.5;
  const my = (ay + by) * 0.5;
  const nx = bx - ax;
  const ny = by - ay;

  const isInside = (p: Point2D) => (p.x - mx) * nx + (p.y - my) * ny <= 1e-6;

  const intersect = (p1: Point2D, p2: Point2D): Point2D => {
    const d1 = (p1.x - mx) * nx + (p1.y - my) * ny;
    const d2 = (p2.x - mx) * nx + (p2.y - my) * ny;
    const denom = d1 - d2;
    if (Math.abs(denom) < 1e-9) return p1;
    const t = d1 / denom;
    return {
      x: p1.x + t * (p2.x - p1.x),
      y: p1.y + t * (p2.y - p1.y),
    };
  };

  const output: Point2D[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const curr = polygon[i];
    const prev = polygon[(i + polygon.length - 1) % polygon.length];
    const currIn = isInside(curr);
    const prevIn = isInside(prev);

    if (currIn) {
      if (!prevIn) output.push(intersect(prev, curr));
      output.push(curr);
    } else if (prevIn) {
      output.push(intersect(prev, curr));
    }
  }

  const cleaned: Point2D[] = [];
  for (let i = 0; i < output.length; i++) {
    const p = output[i];
    const prev = cleaned[cleaned.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 0.008) {
      cleaned.push(p);
    }
  }
  if (
    cleaned.length > 2 &&
    Math.hypot(cleaned[0].x - cleaned[cleaned.length - 1].x, cleaned[0].y - cleaned[cleaned.length - 1].y) <= 0.008
  ) {
    cleaned.pop();
  }
  return cleaned;
}

export interface DistrictPolygon3D {
  district: DistrictInfo;
  polygon: Point2D[];
  centroid2D: Point2D;
  centroidWorld: { x: number; z: number };
  baseElevation: number;
  isCoastal: boolean;
}

let cachedOutline: Point2D[] | null = null;
let cachedDistrictPolygons: DistrictPolygon3D[] | null = null;

export function getKarnatakaOutline2D(): Point2D[] {
  if (cachedOutline) return cachedOutline;
  cachedOutline = HIGHRES_KARNATAKA_BOUNDARY.slice(0, -1).map(([lat, lng]) =>
    geoToMap2D(lat, lng)
  );
  return cachedOutline;
}

export function getKarnatakaDistrictPolygons(): DistrictPolygon3D[] {
  if (cachedDistrictPolygons) return cachedDistrictPolygons;

  const outline = getKarnatakaOutline2D();
  const projected = KARNATAKA_DISTRICTS.map((d) => ({
    district: d,
    p: geoToMap2D(d.lat, d.lng),
  }));

  cachedDistrictPolygons = projected.map((item, idx) => {
    let poly = [...outline];
    for (let j = 0; j < projected.length; j++) {
      if (idx === j) continue;
      poly = clipPolygonByHalfPlane(poly, item.p.x, item.p.y, projected[j].p.x, projected[j].p.y);
      if (poly.length < 3) break;
    }

    if (poly.length < 3) {
      poly = Array.from({ length: 6 }, (_, k) => {
        const angle = (k / 6) * Math.PI * 2;
        return {
          x: item.p.x + Math.cos(angle) * 0.35,
          y: item.p.y + Math.sin(angle) * 0.35,
        };
      });
    }

    return {
      district: item.district,
      polygon: poly,
      centroid2D: item.p,
      centroidWorld: { x: item.p.x, z: -item.p.y },
      baseElevation: getKarnatakaTerrainElevation(item.district.lat, item.district.lng),
      isCoastal: COASTAL_DISTRICTS.some(
        (cd) => cd.toLowerCase() === item.district.name.toLowerCase()
      ),
    };
  });

  return cachedDistrictPolygons;
}
