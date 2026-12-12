import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { feature } from 'topojson-client';
import land50m from 'world-atlas/land-50m.json';
import countries110m from 'world-atlas/countries-110m.json';
import { Plus, Minus, RotateCcw } from 'lucide-react';
import { HIGHRES_KARNATAKA_BOUNDARY } from '../utils/karnatakaGeometry';

interface EarthGlobe3DProps {
  onSelectKarnataka?: () => void;
}

const _sunDir = new THREE.Vector3(-0.74, 0.34, 0.58).normalize();
const _camDir = new THREE.Vector3();
const _defaultCamPos = new THREE.Vector3(0, 0.55, 8.85);
const DEFAULT_EARTH_ROT_Y = Math.PI + ((90 - 76.25) * Math.PI) / 180;
const DEFAULT_EARTH_ROT_X = 0.20;
const MIN_ZOOM_DIST = 5.4;
const MAX_ZOOM_DIST = 11.8;

let cachedIsSoftwareGl: boolean | null = null;
function detectSoftwareWebGL(): boolean {
  if (cachedIsSoftwareGl !== null) return cachedIsSoftwareGl;
  try {
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) {
      cachedIsSoftwareGl = true;
      return true;
    }
    const ext = probe.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
    const gpu = String(probe.getParameter(param));
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    cachedIsSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedIsSoftwareGl;
  } catch {
    cachedIsSoftwareGl = true;
    return true;
  }
}

// Real urban clusters for Earth's shadow-side city lights & Karnataka subtle glow
const NIGHT_CITIES: Array<{ lng: number; lat: number; radius: number; intensity: number; cyan?: boolean }> = [
  { lng: 77.59, lat: 12.97, radius: 1.4, intensity: 0.95, cyan: true }, // Bengaluru
  { lng: 74.85, lat: 12.91, radius: 0.9, intensity: 0.78, cyan: true }, // Mangaluru
  { lng: 74.13, lat: 14.81, radius: 0.75, intensity: 0.65, cyan: true }, // Karwar
  { lng: 75.12, lat: 15.36, radius: 0.9, intensity: 0.72, cyan: true }, // Hubballi
  { lng: 76.64, lat: 12.30, radius: 0.8, intensity: 0.70, cyan: true }, // Mysuru
  { lng: 72.88, lat: 19.07, radius: 1.5, intensity: 0.92 }, // Mumbai
  { lng: 78.48, lat: 17.38, radius: 1.25, intensity: 0.85 }, // Hyderabad
  { lng: 80.27, lat: 13.08, radius: 1.25, intensity: 0.85 }, // Chennai
  { lng: 77.21, lat: 28.61, radius: 1.65, intensity: 0.94 }, // Delhi
  { lng: 88.36, lat: 22.57, radius: 1.3, intensity: 0.82 }, // Kolkata
  { lng: 72.57, lat: 23.02, radius: 1.1, intensity: 0.78 }, // Ahmedabad
  { lng: 73.85, lat: 18.52, radius: 1.1, intensity: 0.80 }, // Pune
  { lng: 76.27, lat: 9.93, radius: 0.85, intensity: 0.72 }, // Kochi
  { lng: 79.86, lat: 6.92, radius: 0.85, intensity: 0.68 }, // Colombo
  { lng: 55.27, lat: 25.20, radius: 1.35, intensity: 0.88 }, // Dubai
  { lng: 46.67, lat: 24.71, radius: 1.2, intensity: 0.78 }, // Riyadh
  { lng: 31.23, lat: 30.04, radius: 1.35, intensity: 0.84 }, // Cairo
  { lng: 103.82, lat: 1.35, radius: 1.15, intensity: 0.85 }, // Singapore
  { lng: 100.50, lat: 13.75, radius: 1.15, intensity: 0.80 }, // Bangkok
  { lng: 121.47, lat: 31.23, radius: 1.45, intensity: 0.88 }, // Shanghai
  { lng: 139.69, lat: 35.69, radius: 1.45, intensity: 0.88 }, // Tokyo
  { lng: -0.12, lat: 51.50, radius: 1.35, intensity: 0.82 }, // London
  { lng: 2.35, lat: 48.85, radius: 1.25, intensity: 0.80 }, // Paris
];

// Deterministic multi-octave spherical-safe noise
function hash2(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function vnoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * vnoise(x * freq, y * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return val;
}

function lngLatToCanvas(lng: number, lat: number, w: number, h: number): [number, number] {
  return [((lng + 180) / 360) * w, ((90 - lat) / 180) * h];
}

/**
 * Draws GeoJSON Polygon / MultiPolygon coordinates onto equirectangular 2D canvas,
 * automatically splitting segments crossing the +/-180 antimeridian.
 */
function traceGeoJsonRing(
  ctx: CanvasRenderingContext2D,
  ring: number[][],
  w: number,
  h: number
) {
  if (!ring || ring.length < 2) return;
  let prevLng = ring[0][0];
  const [sx, sy] = lngLatToCanvas(ring[0][0], ring[0][1], w, h);
  ctx.moveTo(sx, sy);
  for (let i = 1; i < ring.length; i++) {
    const lng = ring[i][0];
    const lat = ring[i][1];
    const [x, y] = lngLatToCanvas(lng, lat, w, h);
    if (Math.abs(lng - prevLng) > 180) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
    prevLng = lng;
  }
}

function drawGeoJsonFeature(
  ctx: CanvasRenderingContext2D,
  geom: any,
  w: number,
  h: number,
  mode: 'fill' | 'stroke'
) {
  if (!geom) return;
  const drawPoly = (coords: number[][][]) => {
    ctx.beginPath();
    for (const ring of coords) {
      traceGeoJsonRing(ctx, ring, w, h);
      if (mode === 'fill') ctx.closePath();
    }
    if (mode === 'fill') ctx.fill('evenodd');
    else ctx.stroke();
  };

  if (geom.type === 'Polygon') {
    drawPoly(geom.coordinates);
  } else if (geom.type === 'MultiPolygon') {
    for (const poly of geom.coordinates) {
      drawPoly(poly);
    }
  } else if (geom.type === 'GeometryCollection' && Array.isArray(geom.geometries)) {
    for (const child of geom.geometries) {
      drawGeoJsonFeature(ctx, child, w, h, mode);
    }
  }
}

function drawKarnatakaPath(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.beginPath();
  HIGHRES_KARNATAKA_BOUNDARY.forEach(([lat, lng], idx) => {
    const [x, y] = lngLatToCanvas(lng, lat, w, h);
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

/**
 * Geographic mountain massif relief field (0..1) for real global mountain belts,
 * including Western Ghats, Himalayas/Tibet, Zagros, Ethiopian Highlands, Alps, Rockies, Andes.
 */
function getMountainRelief(lat: number, lng: number): number {
  let m = 0;
  // Himalayas & Tibetan Plateau
  if (lat > 25 && lat < 41 && lng > 68 && lng < 105) {
    const himalaya = Math.exp(-((lat - 32.5) ** 2 / 18 + (lng - 85.0) ** 2 / 160));
    m = Math.max(m, himalaya * 0.95);
  }
  // Western Ghats Escarpment (Sahyadri spine from Gujarat to Kanyakumari)
  if (lat > 8.2 && lat < 20.8 && lng > 72.5 && lng < 77.6) {
    const ridgeLng = 75.75 - (lat - 11.5) * 0.36;
    const ghats = Math.exp(-((lng - ridgeLng) ** 2) / 0.45);
    m = Math.max(m, ghats * 0.56);
  }
  // Zagros & Iranian Plateau
  if (lat > 26 && lat < 40 && lng > 44 && lng < 66) {
    m = Math.max(m, Math.exp(-((lat - 33.0) ** 2 / 22 + (lng - 54.0) ** 2 / 75)) * 0.62);
  }
  // Ethiopian Highlands & East African Rift
  if (lat > 2 && lat < 15 && lng > 34 && lng < 44) {
    m = Math.max(m, Math.exp(-((lat - 9.0) ** 2 / 24 + (lng - 39.0) ** 2 / 18)) * 0.58);
  }
  // European Alps
  if (lat > 43 && lat < 49 && lng > 5 && lng < 17) {
    m = Math.max(m, Math.exp(-((lat - 46.5) ** 2 / 4 + (lng - 10.5) ** 2 / 18)) * 0.65);
  }
  // Andes
  if (lat > -52 && lat < 10 && lng > -80 && lng < -64) {
    const ridgeLng = -70.0 - Math.max(0, (lat + 18) * 0.14);
    m = Math.max(m, Math.exp(-((lng - ridgeLng) ** 2) / 6.5) * 0.78);
  }
  // North American Rockies
  if (lat > 30 && lat < 62 && lng > -128 && lng < -103) {
    const ridgeLng = -114.0 - Math.max(0, (lat - 42) * 0.35);
    m = Math.max(m, Math.exp(-((lng - ridgeLng) ** 2) / 14.0) * 0.65);
  }
  return Math.min(1, m);
}

/**
 * Geographic aridity mask (0 = lush/forest, 1 = desert/arid) reflecting real Sahara,
 * Arabian, Thar, Central Asian, Outback, and Southwestern deserts.
 */
function getAridityFactor(lat: number, lng: number): number {
  let a = 0;
  // Sahara + Arabian Peninsula + Iranian + Central Asian Desert Belt
  if (lat > 12 && lat < 42 && lng > -17 && lng < 66) {
    const sahara = Math.exp(-((lat - 23.5) ** 2 / 65 + (lng - 14.0) ** 2 / 680));
    const arabia = Math.exp(-((lat - 23.0) ** 2 / 42 + (lng - 46.5) ** 2 / 110));
    a = Math.max(a, sahara * 0.96, arabia * 0.98);
  }
  // Thar Desert & Sindh
  if (lat > 23 && lat < 31 && lng > 66 && lng < 75.5) {
    a = Math.max(a, Math.exp(-((lat - 26.8) ** 2 / 10 + (lng - 70.5) ** 2 / 18)) * 0.85);
  }
  // Deccan Interior rain-shadow subtle dry savanna warmth
  if (lat > 12.5 && lat < 21 && lng > 75.2 && lng < 79.8) {
    a = Math.max(a, Math.exp(-((lat - 16.5) ** 2 / 16 + (lng - 77.2) ** 2 / 8)) * 0.42);
  }
  // Gobi / Taklamakan
  if (lat > 36 && lat < 46 && lng > 76 && lng < 112) {
    a = Math.max(a, Math.exp(-((lat - 40.5) ** 2 / 16 + (lng - 94.0) ** 2 / 190)) * 0.86);
  }
  // Australian Outback
  if (lat > -31 && lat < -18 && lng > 115 && lng < 143) {
    a = Math.max(a, Math.exp(-((lat + 24.5) ** 2 / 36 + (lng - 129.0) ** 2 / 140)) * 0.90);
  }
  // Namib / Kalahari
  if (lat > -29 && lat < -16 && lng > 12 && lng < 26) {
    a = Math.max(a, Math.exp(-((lat + 23.0) ** 2 / 25 + (lng - 19.0) ** 2 / 35)) * 0.78);
  }
  return Math.min(1, a);
}

function generatePhotorealisticEarthTextures(): {
  colorMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  nightMap: THREE.CanvasTexture;
  cloudMap: THREE.CanvasTexture;
} {
  const W = 2048;
  const H = 1024;

  // 1. Authentic Natural Earth 50m Land Mask
  const landGeo = feature(land50m as any, (land50m as any).objects.land) as any;
  const countriesGeo = feature(countries110m as any, (countries110m as any).objects.countries) as any;

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = W;
  maskCanvas.height = H;
  const mctx = maskCanvas.getContext('2d')!;
  mctx.fillStyle = '#000000';
  mctx.fillRect(0, 0, W, H);
  mctx.fillStyle = '#ffffff';
  if (landGeo?.type === 'FeatureCollection') {
    for (const feat of landGeo.features) {
      drawGeoJsonFeature(mctx, feat.geometry, W, H, 'fill');
    }
  } else if (landGeo?.geometry) {
    drawGeoJsonFeature(mctx, landGeo.geometry, W, H, 'fill');
  }
  const maskPixels = mctx.getImageData(0, 0, W, H).data;

  // 2. Soft Coastal Shelf Bathymetry Mask (blurred land mask)
  const shelfCanvas = document.createElement('canvas');
  shelfCanvas.width = 512;
  shelfCanvas.height = 256;
  const sctx = shelfCanvas.getContext('2d')!;
  sctx.filter = 'blur(5px)';
  sctx.drawImage(maskCanvas, 0, 0, 512, 256);
  const shelfPixels = sctx.getImageData(0, 0, 512, 256).data;

  // 3. Pixel-wise Albedo, Roughness, and Elevation Heightfield synthesis
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = W;
  colorCanvas.height = H;
  const cctx = colorCanvas.getContext('2d')!;
  const colorImg = cctx.createImageData(W, H);
  const cData = colorImg.data;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = W;
  roughCanvas.height = H;
  const rctx = roughCanvas.getContext('2d')!;
  const roughImg = rctx.createImageData(W, H);
  const rData = roughImg.data;

  const heightField = new Float32Array(W * H);

  for (let py = 0; py < H; py++) {
    const lat = 90 - (py / H) * 180;
    const absLat = Math.abs(lat);
    const latRad = (lat * Math.PI) / 180;
    const cosLat = Math.max(0.15, Math.cos(latRad));
    const sy = Math.min(255, Math.floor((py / H) * 256));

    for (let px = 0; px < W; px++) {
      const pIdx = py * W + px;
      const idx = pIdx * 4;
      const lng = (px / W) * 360 - 180;
      const lngRad = (lng * Math.PI) / 180;
      const sx = Math.min(511, Math.floor((px / W) * 512));
      const sIdx = (sy * 512 + sx) * 4;

      const isLand = maskPixels[idx] > 120;
      const shelf = shelfPixels[sIdx] / 255;

      // Spherical-continuous noise fields (zero seam at +/-180 longitude)
      const sx3 = Math.cos(lngRad) * cosLat;
      const sz3 = Math.sin(lngRad) * cosLat;
      const sy3 = Math.sin(latRad);
      const nLow = fbm(sx3 * 3.8 + sy3 * 1.9 + 5.0, sz3 * 3.8 - sy3 * 1.4 + 5.0, 4);
      const nFine = fbm(sx3 * 16.0 + sy3 * 9.0 + 17.0, sz3 * 16.0 - sy3 * 8.0 + 17.0, 3);
      const terrain = nLow * 0.65 + nFine * 0.35;

      if (!isLand) {
        // Deep Abyssal Ocean + Realistic Arabian Sea / Indian Ocean Continental Shelf
        const bathy = Math.pow(shelf, 1.5);
        const oceanWave = (nLow - 0.5) * 12;
        const polarSeaIce = absLat > 78 ? Math.min(1, (absLat - 78) / 9 + (terrain - 0.45) * 0.7) : 0;

        let r = 4 + bathy * 14 + oceanWave * 0.35;
        let g = 18 + bathy * 44 + oceanWave * 0.55;
        let b = 38 + bathy * 56 + oceanWave * 0.9;

        if (polarSeaIce > 0.15) {
          const iceMix = Math.min(0.88, polarSeaIce);
          r = r * (1 - iceMix) + 205 * iceMix;
          g = g * (1 - iceMix) + 220 * iceMix;
          b = b * (1 - iceMix) + 232 * iceMix;
        }

        cData[idx] = Math.max(0, Math.min(255, r));
        cData[idx + 1] = Math.max(0, Math.min(255, g));
        cData[idx + 2] = Math.max(0, Math.min(255, b));
        cData[idx + 3] = 255;

        const oceanRough = Math.round(42 + nFine * 18 + polarSeaIce * 120);
        rData[idx] = oceanRough;
        rData[idx + 1] = oceanRough;
        rData[idx + 2] = oceanRough;
        rData[idx + 3] = 255;

        heightField[pIdx] = 0.05;
      } else {
        // Real Land Biome Color + Mountain Relief + Polar Ice
        const mtn = getMountainRelief(lat, lng);
        const arid = getAridityFactor(lat, lng);

        // Base climate vegetation vs boreal vs equatorial rainforest
        const equatorialLush = Math.exp(-((absLat - 5) ** 2) / 360);
        const monsoonSouthAsia =
          lat > 6 && lat < 27 && lng > 72.5 && lng < 98 ? 0.45 : 0;

        let r = 34 + terrain * 32;
        let g = 58 + terrain * 42 + equatorialLush * 12 + monsoonSouthAsia * 10;
        let b = 36 + terrain * 22;

        // Tropical forest darkening & rich chlorophyll depth
        if (equatorialLush + monsoonSouthAsia > 0.55 && arid < 0.35) {
          r -= 10;
          g -= 6;
          b -= 6;
        }

        // Arid desert sand & rock blend
        if (arid > 0.05) {
          const dr = 118 + terrain * 46;
          const dg = 98 + terrain * 36;
          const db = 69 + terrain * 24;
          r = r * (1 - arid) + dr * arid;
          g = g * (1 - arid) + dg * arid;
          b = b * (1 - arid) + db * arid;
        }

        // High altitude mountain rock + snow peaks
        const peakElev = mtn * (0.65 + nFine * 0.7);
        if (peakElev > 0.36) {
          const rockMix = Math.min(1, (peakElev - 0.36) * 2.2);
          r = r * (1 - rockMix) + (98 + terrain * 30) * rockMix;
          g = g * (1 - rockMix) + (96 + terrain * 28) * rockMix;
          b = b * (1 - rockMix) + (94 + terrain * 30) * rockMix;
        }
        if (peakElev > 0.72 || absLat > 65) {
          const snowMix =
            absLat > 65
              ? Math.min(0.95, (absLat - 65) / 14 + (terrain - 0.4) * 0.35)
              : Math.min(0.92, (peakElev - 0.72) * 3.2);
          r = r * (1 - snowMix) + 216 * snowMix;
          g = g * (1 - snowMix) + 225 * snowMix;
          b = b * (1 - snowMix) + 234 * snowMix;
        }

        // Subtle coastal darkening right near beaches for sharp coastline legibility
        const edgeDark = 0.88 + Math.min(0.12, shelf * 0.12);
        cData[idx] = Math.max(0, Math.min(255, r * edgeDark));
        cData[idx + 1] = Math.max(0, Math.min(255, g * edgeDark));
        cData[idx + 2] = Math.max(0, Math.min(255, b * edgeDark));
        cData[idx + 3] = 255;

        const landRough = Math.round(202 + nFine * 42);
        rData[idx] = landRough;
        rData[idx + 1] = landRough;
        rData[idx + 2] = landRough;
        rData[idx + 3] = 255;

        heightField[pIdx] = 0.24 + terrain * 0.22 + mtn * 0.55;
      }
    }
  }

  cctx.putImageData(colorImg, 0, 0);
  rctx.putImageData(roughImg, 0, 0);

  // Subtle Country Borders (very low opacity so only authentic cartographic separation shows)
  cctx.save();
  cctx.strokeStyle = 'rgba(203, 213, 225, 0.14)';
  cctx.lineWidth = 0.75;
  if (countriesGeo?.type === 'FeatureCollection') {
    for (const feat of countriesGeo.features) {
      drawGeoJsonFeature(cctx, feat.geometry, W, H, 'stroke');
    }
  }
  cctx.restore();

  // Subtle Cyan Territorial Highlight for Karnataka (refined translucent glow, NOT an opaque polygon)
  cctx.save();
  drawKarnatakaPath(cctx, W, H);
  cctx.fillStyle = 'rgba(45, 212, 191, 0.13)';
  cctx.fill();
  cctx.shadowColor = 'rgba(45, 212, 191, 0.85)';
  cctx.shadowBlur = 6;
  cctx.strokeStyle = 'rgba(110, 247, 228, 0.78)';
  cctx.lineWidth = 1.4;
  cctx.stroke();
  cctx.restore();

  // 4. Compute Real Tangent-Space Normal Map from Heightfield (sculpts Western Ghats & Himalayas!)
  const normCanvas = document.createElement('canvas');
  normCanvas.width = W;
  normCanvas.height = H;
  const nmCtx = normCanvas.getContext('2d')!;
  const normImg = nmCtx.createImageData(W, H);
  const nData = normImg.data;
  const strength = 5.2;

  for (let py = 0; py < H; py++) {
    const pyUp = Math.max(0, py - 1);
    const pyDn = Math.min(H - 1, py + 1);
    for (let px = 0; px < W; px++) {
      const pxL = (px - 1 + W) % W;
      const pxR = (px + 1) % W;
      const dhdx = (heightField[py * W + pxR] - heightField[py * W + pxL]) * strength;
      const dhdy = (heightField[pyDn * W + px] - heightField[pyUp * W + px]) * strength;
      const invLen = 1 / Math.sqrt(dhdx * dhdx + dhdy * dhdy + 1);
      const nx = -dhdx * invLen;
      const ny = dhdy * invLen;
      const nz = invLen;
      const idx = (py * W + px) * 4;
      nData[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      nData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nData[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nData[idx + 3] = 255;
    }
  }
  nmCtx.putImageData(normImg, 0, 0);

  // 5. Night Lights & Subtle Karnataka Glow (1024x512)
  const NW = 1024;
  const NH = 512;
  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = NW;
  nightCanvas.height = NH;
  const nctx = nightCanvas.getContext('2d')!;
  nctx.fillStyle = '#000000';
  nctx.fillRect(0, 0, NW, NH);

  nctx.save();
  drawKarnatakaPath(nctx, NW, NH);
  nctx.fillStyle = 'rgba(45, 212, 191, 0.12)';
  nctx.fill();
  nctx.strokeStyle = 'rgba(94, 234, 212, 0.45)';
  nctx.lineWidth = 1.2;
  nctx.stroke();
  nctx.restore();

  for (const city of NIGHT_CITIES) {
    const [cx, cy] = lngLatToCanvas(city.lng, city.lat, NW, NH);
    const rad = city.radius * 4.6;
    const g = nctx.createRadialGradient(cx, cy, 0.3, cx, cy, rad);
    if (city.cyan) {
      g.addColorStop(0, `rgba(140, 255, 240, ${city.intensity})`);
      g.addColorStop(0.45, `rgba(45, 212, 191, ${city.intensity * 0.4})`);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      g.addColorStop(0, `rgba(255, 222, 160, ${city.intensity})`);
      g.addColorStop(0.45, `rgba(245, 166, 75, ${city.intensity * 0.32})`);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    }
    nctx.fillStyle = g;
    nctx.beginPath();
    nctx.arc(cx, cy, rad, 0, Math.PI * 2);
    nctx.fill();
  }

  // 6. Realistic Domain-Warped Monsoon & Weather Cloud Layer (1024x512)
  const CW = 1024;
  const CH = 512;
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = CW;
  cloudCanvas.height = CH;
  const clCtx = cloudCanvas.getContext('2d')!;
  const cloudImg = clCtx.createImageData(CW, CH);
  const clData = cloudImg.data;

  for (let py = 0; py < CH; py++) {
    const lat = 90 - (py / CH) * 180;
    const latRad = (lat * Math.PI) / 180;
    const cosLat = Math.max(0.15, Math.cos(latRad));
    const sy3 = Math.sin(latRad);
    const polarFade = Math.max(0.25, 1 - Math.pow(Math.abs(lat) / 94, 2));

    for (let px = 0; px < CW; px++) {
      const idx = (py * CW + px) * 4;
      const lng = (px / CW) * 360 - 180;
      const lngRad = (lng * Math.PI) / 180;
      const sx3 = Math.cos(lngRad) * cosLat;
      const sz3 = Math.sin(lngRad) * cosLat;

      const warp = fbm(sx3 * 2.8 + sy3 * 1.3 + 9.0, sz3 * 2.8 - sy3 * 1.1 + 9.0, 3);
      const swirl = fbm(sx3 * 5.4 + warp * 2.4 + sy3 * 2.1, sz3 * 5.4 - warp * 1.9 + sy3 * 1.6, 4);

      // Keep Karnataka & Western Indian coast clearly legible through subtle wispy cloud breaks
      const distKarnataka = Math.hypot(lng - 76.25, lat - 14.85);
      const clearWindow = Math.min(1, Math.max(0.35, distKarnataka / 11));
      const density = Math.max(0, (swirl - 0.51) * 2.55) * polarFade * clearWindow;
      const alpha = Math.min(225, Math.round(density * 235));

      clData[idx] = 236;
      clData[idx + 1] = 245;
      clData[idx + 2] = 252;
      clData[idx + 3] = alpha;
    }
  }
  clCtx.putImageData(cloudImg, 0, 0);

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.needsUpdate = true;

  const normalMap = new THREE.CanvasTexture(normCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.needsUpdate = true;

  const nightMap = new THREE.CanvasTexture(nightCanvas);
  nightMap.colorSpace = THREE.SRGBColorSpace;
  nightMap.wrapS = THREE.RepeatWrapping;
  nightMap.needsUpdate = true;

  const cloudMap = new THREE.CanvasTexture(cloudCanvas);
  cloudMap.colorSpace = THREE.SRGBColorSpace;
  cloudMap.wrapS = THREE.RepeatWrapping;
  cloudMap.needsUpdate = true;

  return { colorMap, roughnessMap, normalMap, nightMap, cloudMap };
}

function latLngToCartesian(lat: number, lng: number, radius: number): THREE.Vector3 {
  const latRad = (lat * Math.PI) / 180;
  const lngRad = (lng * Math.PI) / 180;
  return new THREE.Vector3(
    radius * Math.cos(latRad) * Math.cos(lngRad),
    radius * Math.sin(latRad),
    -radius * Math.cos(latRad) * Math.sin(lngRad)
  );
}

export const EarthGlobe3D: React.FC<EarthGlobe3DProps> = ({ onSelectKarnataka }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [renderEpoch, setRenderEpoch] = useState(0);
  const actionRef = useRef<{ zoomBy: (delta: number) => void; resetView: () => void } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isSoftwareGl = detectSoftwareWebGL();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 680;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setWebglUnavailable(true);
    };
    const onContextRestored = () => {
      setWebglUnavailable(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.22;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.copy(_defaultCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableZoom = true;
    controls.zoomSpeed = 0.7;
    controls.minDistance = MIN_ZOOM_DIST;
    controls.maxDistance = MAX_ZOOM_DIST;
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.05;
    controls.rotateSpeed = 0.48;
    controls.minPolarAngle = Math.PI * 0.22;
    controls.maxPolarAngle = Math.PI * 0.78;

    // Warm Sunlight Key + Cool Atmospheric Fill + Subtle Back Rim
    const sunLight = new THREE.DirectionalLight('#fff4e3', 3.5);
    sunLight.position.copy(_sunDir).multiplyScalar(15);
    scene.add(sunLight);

    const hemiFill = new THREE.HemisphereLight('#38bdf8', '#02060d', 0.36);
    scene.add(hemiFill);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 1.45);
    rimLight.position.set(8, 2.5, -7);
    scene.add(rimLight);

    // Subtle deep-space background starfield
    const starCount = 460;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 18 + Math.random() * 24;
      const theta = Math.acos(2 * Math.random() - 1);
      const phi = Math.random() * Math.PI * 2;
      starPos[i * 3] = r * Math.sin(theta) * Math.cos(phi);
      starPos[i * 3 + 1] = r * Math.cos(theta);
      starPos[i * 3 + 2] = r * Math.sin(theta) * Math.sin(phi);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: '#cbd5e1',
      size: 0.055,
      transparent: true,
      opacity: 0.42,
      sizeAttenuation: true,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    const EARTH_RADIUS = 3.18;
    const earthRoot = new THREE.Group();
    // Face Indian Subcontinent, Arabian Sea & Karnataka cleanly toward viewer
    earthRoot.rotation.y = DEFAULT_EARTH_ROT_Y;
    earthRoot.rotation.x = DEFAULT_EARTH_ROT_X;
    scene.add(earthRoot);

    const { colorMap, roughnessMap, normalMap, nightMap, cloudMap } = generatePhotorealisticEarthTextures();
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    colorMap.anisotropy = maxAniso;
    roughnessMap.anisotropy = maxAniso;
    normalMap.anisotropy = maxAniso;
    nightMap.anisotropy = maxAniso;
    cloudMap.anisotropy = maxAniso;

    const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS, 96, 64);
    const earthMat = new THREE.MeshStandardMaterial({
      map: colorMap,
      roughnessMap,
      roughness: 1.0,
      metalness: 0.05,
      normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: nightMap,
      emissiveIntensity: 0.88,
    });

    earthMat.onBeforeCompile = (shader) => {
      shader.uniforms.uSunDir = { value: _sunDir };
      shader.vertexShader =
        'varying vec3 vGlobeWorldNormal;\n' +
        shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          `
          #include <worldpos_vertex>
          vGlobeWorldNormal = normalize(mat3(modelMatrix) * normal);
          `
        );
      shader.fragmentShader =
        'uniform vec3 uSunDir;\nvarying vec3 vGlobeWorldNormal;\n' +
        shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `
          #include <emissivemap_fragment>
          float sunFacing = dot(normalize(vGlobeWorldNormal), normalize(uSunDir));
          float nightMask = smoothstep(0.10, -0.28, sunFacing);
          totalEmissiveRadiance *= (0.02 + 0.98 * nightMask);
          `
        );
    };

    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    earthRoot.add(earthMesh);

    // Volumetric Cloud Layer
    const cloudGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.012, 72, 48);
    const cloudMat = new THREE.MeshStandardMaterial({
      map: cloudMap,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      roughness: 0.92,
      metalness: 0.0,
    });
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    earthRoot.add(cloudMesh);

    // Rayleigh Atmospheric Outer Glow Shell
    const atmosOuterGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.095, 72, 48);
    const atmosOuterMat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: _sunDir },
        uColorDay: { value: new THREE.Color('#38bdf8') },
        uColorMint: { value: new THREE.Color('#2dd4bf') },
      },
      vertexShader: `
        varying vec3 vNormalWorld;
        varying vec3 vViewDir;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vNormalWorld = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform vec3 uColorDay;
        uniform vec3 uColorMint;
        varying vec3 vNormalWorld;
        varying vec3 vViewDir;
        void main() {
          float rim = pow(clamp(0.68 - dot(vNormalWorld, vViewDir), 0.0, 1.0), 3.1);
          float sunSide = smoothstep(-0.45, 0.65, dot(vNormalWorld, normalize(uSunDir)));
          vec3 col = mix(uColorDay, uColorMint, 0.28 * (1.0 - sunSide * 0.5));
          float alpha = rim * (0.12 + 0.85 * sunSide);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const atmosOuterMesh = new THREE.Mesh(atmosOuterGeo, atmosOuterMat);
    scene.add(atmosOuterMesh);

    // Inner Atmospheric Horizon Haze
    const atmosInnerGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.005, 64, 48);
    const atmosInnerMat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: _sunDir },
        uColorHorizon: { value: new THREE.Color('#7dd3fc') },
      },
      vertexShader: `
        varying vec3 vNormalWorld;
        varying vec3 vViewDir;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vNormalWorld = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform vec3 uColorHorizon;
        varying vec3 vNormalWorld;
        varying vec3 vViewDir;
        void main() {
          float fresnel = pow(1.0 - max(0.0, dot(vNormalWorld, vViewDir)), 4.4);
          float sunSide = smoothstep(-0.3, 0.7, dot(vNormalWorld, normalize(uSunDir)));
          gl_FragColor = vec4(uColorHorizon, fresnel * (0.10 + 0.42 * sunSide));
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const atmosInnerMesh = new THREE.Mesh(atmosInnerGeo, atmosInnerMat);
    scene.add(atmosInnerMesh);

    // Delicate surface pinpoints on Karnataka monitoring hubs
    const beaconStations = [
      { lat: 14.81, lng: 74.13, scale: 0.9 },  // Karwar
      { lat: 12.91, lng: 74.85, scale: 1.0 },  // Mangaluru
      { lat: 12.97, lng: 77.59, scale: 1.1 },  // Bengaluru
      { lat: 15.85, lng: 74.50, scale: 0.85 }, // Belagavi
    ];
    const beaconGeo = new THREE.SphereGeometry(0.018, 10, 10);
    const beaconMat = new THREE.MeshBasicMaterial({ color: '#6ef7e4' });
    const beaconsGroup = new THREE.Group();
    beaconStations.forEach((st) => {
      const pos = latLngToCartesian(st.lat, st.lng, EARTH_RADIUS * 1.006);
      const dot = new THREE.Mesh(beaconGeo, beaconMat);
      dot.position.copy(pos);
      dot.scale.setScalar(st.scale);
      beaconsGroup.add(dot);
    });
    earthRoot.add(beaconsGroup);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 680;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    let isDragging = false;
    let targetDist: number | null = null;
    let resettingOrientation = false;

    const onControlStart = () => {
      isDragging = true;
      targetDist = null;
      resettingOrientation = false;
    };
    const onControlEnd = () => {
      isDragging = false;
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('end', onControlEnd);

    actionRef.current = {
      zoomBy: (delta: number) => {
        const currentDist = targetDist ?? camera.position.length();
        targetDist = Math.max(MIN_ZOOM_DIST, Math.min(MAX_ZOOM_DIST, currentDist + delta));
      },
      resetView: () => {
        targetDist = _defaultCamPos.length();
        resettingOrientation = true;
      },
    };

    let frameId = 0;
    let lastTime = performance.now();
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (sync && state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      if (resettingOrientation) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _defaultCamPos.x, 5.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _defaultCamPos.y, 5.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _defaultCamPos.z, 5.5, dt);
        earthRoot.rotation.x = THREE.MathUtils.damp(earthRoot.rotation.x, DEFAULT_EARTH_ROT_X, 5.5, dt);
        const rotDiff = Math.atan2(
          Math.sin(DEFAULT_EARTH_ROT_Y - earthRoot.rotation.y),
          Math.cos(DEFAULT_EARTH_ROT_Y - earthRoot.rotation.y)
        );
        earthRoot.rotation.y += rotDiff * (1 - Math.exp(-5.5 * dt));
        if (Math.abs(rotDiff) < 0.005 && camera.position.distanceTo(_defaultCamPos) < 0.02) {
          resettingOrientation = false;
          targetDist = null;
        }
      } else {
        if (targetDist !== null) {
          const curLen = camera.position.length();
          const nextLen = THREE.MathUtils.damp(curLen, targetDist, 6.5, dt);
          _camDir.copy(camera.position).normalize();
          camera.position.copy(_camDir).multiplyScalar(nextLen);
          if (Math.abs(nextLen - targetDist) < 0.015) {
            targetDist = null;
          }
        }
        if (!prefersReducedMotion) {
          if (!isDragging) {
            earthRoot.rotation.y += dt * 0.013;
          }
          cloudMesh.rotation.y += dt * 0.007;
          stars.rotation.y -= dt * 0.0018;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('end', onControlEnd);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      earthGeo.dispose();
      earthMat.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      atmosOuterGeo.dispose();
      atmosOuterMat.dispose();
      atmosInnerGeo.dispose();
      atmosInnerMat.dispose();
      beaconGeo.dispose();
      beaconMat.dispose();
      starGeo.dispose();
      starMat.dispose();

      colorMap.dispose();
      roughnessMap.dispose();
      normalMap.dispose();
      nightMap.dispose();
      cloudMap.dispose();
      envTex.dispose();

      renderer.dispose();
    };
  }, [renderEpoch]);

  if (webglUnavailable) {
    return (
      <div className="w-full h-full flex items-center justify-center relative select-none">
        <div
          onClick={onSelectKarnataka}
          className="w-[340px] h-[340px] sm:w-[480px] sm:h-[480px] rounded-full relative overflow-hidden border border-cyan-400/35 flex items-center justify-center cursor-pointer"
          style={{
            background:
              'radial-gradient(circle at 32% 30%, rgba(94, 234, 212, 0.34) 0%, rgba(14, 116, 144, 0.36) 28%, rgba(7, 32, 48, 0.92) 64%, rgba(2, 8, 16, 0.98) 100%)',
            boxShadow: 'inset -32px -28px 70px rgba(0, 0, 0, 0.85), 0 0 95px rgba(45, 212, 191, 0.24)',
          }}
        >
          <div className="text-center px-8 space-y-3">
            <div className="text-xs tracking-[0.22em] text-teal-300 font-medium">
              INDIAN SUBCONTINENT · 14.85° N, 76.25° E
            </div>
            <div className="text-lg font-display font-semibold text-white">
              Karnataka Geospatial 3D Sphere
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setWebglUnavailable(false);
                setRenderEpoch((v) => v + 1);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#2dd4bf]/20 hover:bg-[#2dd4bf]/30 border border-[#5eead4]/50 text-xs font-semibold text-[#5eead4] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Restore Interactive 3D Globe</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full">
      <div
        ref={mountRef}
        onDoubleClick={onSelectKarnataka}
        className="w-full h-full cursor-grab active:cursor-grabbing select-none"
        aria-label="Interactive photorealistic 3D Earth globe focused on the Indian subcontinent, Arabian Sea, and Karnataka"
      />

      {/* Quiet interactive camera controls over the corner without obstructing Earth */}
      <div className="absolute bottom-5 right-5 lg:right-[16%] z-10 flex items-center gap-1.5 p-1 rounded-full bg-[#07111e]/90 border border-white/10 shadow-lg pointer-events-auto">
        <button
          type="button"
          onClick={() => actionRef.current?.zoomBy(-1.1)}
          className="w-7 h-7 rounded-full flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          aria-label="Zoom in on Earth"
          title="Zoom in"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => actionRef.current?.zoomBy(1.1)}
          className="w-7 h-7 rounded-full flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          aria-label="Zoom out from Earth"
          title="Zoom out"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => actionRef.current?.resetView()}
          className="px-2.5 h-7 rounded-full flex items-center gap-1 text-[11px] font-medium text-[#5eead4] hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          aria-label="Center view on Karnataka"
          title="Focus on Karnataka"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Karnataka</span>
        </button>
      </div>
    </div>
  );
};
