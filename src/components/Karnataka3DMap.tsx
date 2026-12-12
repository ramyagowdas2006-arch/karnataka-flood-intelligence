import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Compass,
  CloudRain,
  Waves,
  Activity,
  Layers,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  MapPin,
  X,
  Maximize2,
} from 'lucide-react';
import {
  DistrictInfo,
  RainfallStation,
  RiverStation,
  EarthquakeEvent,
} from '../types';
import {
  KARNATAKA_DISTRICTS,
  MAJOR_RIVERS,
  COASTAL_DISTRICTS,
  matchesDistrictFilter,
} from '../data/karnatakaDistricts';
import {
  geoToWorldXZ,
  getKarnatakaDistrictPolygons,
  getKarnatakaOutline2D,
  getKarnatakaTerrainElevation,
} from '../utils/karnatakaGeometry';
import { fetchLiveDistrictWeather, BackendWeatherObs } from '../services/backendApi';

interface Karnataka3DMapProps {
  rainfallStations: RainfallStation[];
  riverStations: RiverStation[];
  earthquakes: EarthquakeEvent[];
  selectedDistrict: string;
  onSelectDistrict: (district: string) => void;
  variant?: 'hero' | 'full';
  onOpenFullMap?: () => void;
  onNavigateTab?: (tab: string) => void;
}

type CameraPresetKey = 'state' | 'coastal' | 'north' | 'south';

interface CameraPreset {
  pos: [number, number, number];
  target: [number, number, number];
}

const CAMERA_PRESETS: Record<CameraPresetKey, CameraPreset> = {
  state: { pos: [0.6, 13.8, 12.8], target: [0.0, 0.2, 0.3] },
  coastal: { pos: [-7.4, 7.6, 8.2], target: [-3.4, 0.25, 2.2] },
  north: { pos: [1.8, 8.6, 4.2], target: [-0.2, 0.25, -4.4] },
  south: { pos: [3.2, 8.2, 11.4], target: [1.0, 0.25, 4.5] },
};

// Reusable module-scope math helpers (Zero GC inside render loop)
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();

let cachedMapSoftwareGl: boolean | null = null;
function detectMapSoftwareWebGL(): boolean {
  if (cachedMapSoftwareGl !== null) return cachedMapSoftwareGl;
  try {
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) {
      cachedMapSoftwareGl = true;
      return true;
    }
    const ext = probe.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
    const gpu = String(probe.getParameter(param));
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    cachedMapSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedMapSoftwareGl;
  } catch {
    cachedMapSoftwareGl = true;
    return true;
  }
}

type SelectedEntity =
  | { kind: 'district'; district: DistrictInfo }
  | { kind: 'rain'; station: RainfallStation }
  | { kind: 'river'; station: RiverStation }
  | { kind: 'earthquake'; eq: EarthquakeEvent };

interface HoveredTip {
  title: string;
  subtitle: string;
  badge: string;
  x: number;
  y: number;
}

function createGeospatialFloorTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Deep obsidian-navy ocean & surrounding peninsular floor
    const rad = ctx.createRadialGradient(size / 2, size / 2, 40, size / 2, size / 2, size * 0.56);
    rad.addColorStop(0, '#0a1c33');
    rad.addColorStop(0.55, '#061120');
    rad.addColorStop(1, '#040811');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, size, size);

    // Subtle lat/lng grid lines
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.10)';
    ctx.lineWidth = 1;
    const step = 32;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }

    // Major graticule crosshairs
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= size; i += step * 4) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }

    // Concentric geospatial range rings
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.11)';
    ctx.setLineDash([6, 8]);
    [160, 290, 420].forEach((r) => {
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.setLineDash([]);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.65, 'rgba(2, 6, 14, 0.34)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const Karnataka3DMap: React.FC<Karnataka3DMapProps> = ({
  rainfallStations,
  riverStations,
  earthquakes,
  selectedDistrict,
  onSelectDistrict,
  variant = 'full',
  onOpenFullMap,
  onNavigateTab,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  // Independent Map Layer Toggles (Rainfall, Rivers, Earthquakes)
  const [showRainfall, setShowRainfall] = useState(true);
  const [showRivers, setShowRivers] = useState(true);
  const [showEarthquakes, setShowEarthquakes] = useState(true);
  const [autoOrbit, setAutoOrbit] = useState(variant === 'hero');
  const [activePreset, setActivePreset] = useState<CameraPresetKey>('state');

  const [selectedEntity, setSelectedEntity] = useState<SelectedEntity | null>(null);
  const [clickedDistrictWeather, setClickedDistrictWeather] = useState<BackendWeatherObs | null>(null);
  const [hoveredTip, setHoveredTip] = useState<HoveredTip | null>(null);

  // Mutable refs accessed inside Three.js animation loop without tearing down WebGL
  const onSelectDistrictRef = useRef(onSelectDistrict);
  onSelectDistrictRef.current = onSelectDistrict;

  const selectedDistrictRef = useRef(selectedDistrict);
  selectedDistrictRef.current = selectedDistrict;

  const layerStateRef = useRef({
    showRainfall,
    showRivers,
    showEarthquakes,
    autoOrbit,
  });
  layerStateRef.current = { showRainfall, showRivers, showEarthquakes, autoOrbit };

  const cameraTransitionRef = useRef<{
    active: boolean;
    pos: [number, number, number];
    target: [number, number, number];
  }>({
    active: false,
    pos: CAMERA_PRESETS.state.pos,
    target: CAMERA_PRESETS.state.target,
  });

  // Dynamic group refs for prop updates & separate layer toggling
  const rainfallGroupRef = useRef<THREE.Group | null>(null);
  const riverGaugesGroupRef = useRef<THREE.Group | null>(null);
  const earthquakesGroupRef = useRef<THREE.Group | null>(null);
  const riversGroupRef = useRef<THREE.Group | null>(null);
  const districtMeshesRef = useRef<
    Array<{
      district: DistrictInfo;
      mesh: THREE.Mesh;
      edges: THREE.LineSegments;
      baseColor: THREE.Color;
      baseEmissive: THREE.Color;
    }>
  >([]);
  const interactablesRef = useRef<THREE.Object3D[]>([]);
  const pulseRingsRef = useRef<Array<{ mesh: THREE.Mesh; phase: number; maxScale: number }>>([]);

  // Filter earthquakes to Karnataka + surrounding peninsular border zone
  const regionalEarthquakes = useMemo(() => {
    return earthquakes.filter(
      (eq) =>
        eq.latitude >= 10.5 &&
        eq.latitude <= 19.6 &&
        eq.longitude >= 72.2 &&
        eq.longitude <= 80.2
    );
  }, [earthquakes]);

  // Trigger camera preset fly-to
  const flyToPreset = (presetKey: CameraPresetKey) => {
    setActivePreset(presetKey);
    const p = CAMERA_PRESETS[presetKey];
    cameraTransitionRef.current = {
      active: true,
      pos: p.pos,
      target: p.target,
    };
  };

  // Focus camera gently & open district inspector when selectedDistrict changes
  useEffect(() => {
    if (!selectedDistrict || selectedDistrict === 'All districts') {
      return;
    }
    if (selectedDistrict === 'Coastal Karnataka') {
      cameraTransitionRef.current = {
        active: true,
        pos: CAMERA_PRESETS.coastal.pos,
        target: CAMERA_PRESETS.coastal.target,
      };
      return;
    }
    const found = KARNATAKA_DISTRICTS.find(
      (d) => d.name.toLowerCase() === selectedDistrict.toLowerCase()
    );
    if (found) {
      const xz = geoToWorldXZ(found.lat, found.lng);
      cameraTransitionRef.current = {
        active: true,
        pos: [xz.x + 1.4, 7.2, xz.z + 5.6],
        target: [xz.x, 0.25, xz.z],
      };
    }
  }, [selectedDistrict]);

  // Fetch real-time Open-Meteo conditions when inspecting a district on the 3D map
  useEffect(() => {
    const targetDist =
      selectedEntity?.kind === 'district'
        ? selectedEntity.district
        : selectedDistrict && selectedDistrict !== 'All districts' && selectedDistrict !== 'Coastal Karnataka'
        ? KARNATAKA_DISTRICTS.find((d) => d.name.toLowerCase() === selectedDistrict.toLowerCase()) || null
        : null;

    if (!targetDist) {
      setClickedDistrictWeather(null);
      return;
    }

    let mounted = true;
    fetchLiveDistrictWeather(targetDist.name, targetDist.lat, targetDist.lng)
      .then((obs) => {
        if (mounted) setClickedDistrictWeather(obs);
      })
      .catch(() => {
        if (mounted) setClickedDistrictWeather(null);
      });
    return () => {
      mounted = false;
    };
  }, [selectedEntity, selectedDistrict]);

  // Sync keyboard shortcut 'H' for collapsible dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        (e.key === 'h' || e.key === 'H') &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Main Three.js Scene Initialization (runs once)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 540;

    // Software WebGL guard
    const isSoftwareGl = detectMapSoftwareWebGL();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglError('WebGL 3D context could not be initialized on this display.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setWebglError('3D WebGL context paused — switching to resilience view.');
    };
    const onContextRestored = () => {
      setWebglError(null);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x040914);
    scene.fog = new THREE.FogExp2(0x040914, 0.0155);

    // Mandatory studio environment map for crisp metallic/glass highlights
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 140);
    camera.position.set(...CAMERA_PRESETS.state.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.state.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.44;
    controls.minPolarAngle = 0.18;
    controls.minDistance = 4.2;
    controls.maxDistance = 30;
    controls.enablePan = true;
    controls.autoRotate = layerStateRef.current.autoOrbit && !isSoftwareGl;
    controls.autoRotateSpeed = 0.45;

    const cancelTransition = () => {
      cameraTransitionRef.current.active = false;
    };
    controls.addEventListener('start', cancelTransition);

    // 3-Point Warm/Cool Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x050b16, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.85);
    keyLight.position.set(10, 16, 9);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -14;
    keyLight.shadow.camera.right = 14;
    keyLight.shadow.camera.top = 14;
    keyLight.shadow.camera.bottom = -14;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x06b6d4, 1.25);
    rimLight.position.set(-12, 8, -12);
    scene.add(rimLight);

    const disposables: Array<{ dispose: () => void }> = [envTarget];

    // 1. Geospatial Floor Plane & Contact Grounding Shadow
    const floorTex = createGeospatialFloorTexture();
    floorTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    disposables.push(floorTex);

    const floorGeo = new THREE.PlaneGeometry(68, 68);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.85,
      metalness: 0.15,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.22;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);
    disposables.push(floorGeo, floorMat);

    const shadowTex = createContactShadowTexture();
    disposables.push(shadowTex);
    const contactGeo = new THREE.PlaneGeometry(18, 22);
    const contactMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });
    const contactPlane = new THREE.Mesh(contactGeo, contactMat);
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = -0.19;
    scene.add(contactPlane);
    disposables.push(contactGeo, contactMat);

    // 2. Stepped Karnataka Continental Shelf Pedestal
    const outline2D = getKarnatakaOutline2D();
    const stateShape = new THREE.Shape();
    outline2D.forEach((pt, idx) => {
      if (idx === 0) stateShape.moveTo(pt.x, pt.y);
      else stateShape.lineTo(pt.x, pt.y);
    });
    stateShape.closePath();

    const baseGeo = new THREE.ExtrudeGeometry(stateShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.08,
      bevelSegments: 2,
    });
    baseGeo.rotateX(-Math.PI / 2);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x071324,
      roughness: 0.6,
      metalness: 0.45,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = -0.18;
    baseMesh.receiveShadow = true;
    baseMesh.castShadow = !isSoftwareGl;
    scene.add(baseMesh);
    disposables.push(baseGeo, baseMat);

    // Glowing Cyan Outer Perimeter Line for Karnataka
    const borderPoints = outline2D.map((pt) => new THREE.Vector3(pt.x, 0.14, -pt.y));
    const borderGeo = new THREE.BufferGeometry().setFromPoints(borderPoints);
    const borderMat = new THREE.LineBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.85,
    });
    const borderLoop = new THREE.LineLoop(borderGeo, borderMat);
    scene.add(borderLoop);
    disposables.push(borderGeo, borderMat);

    // 3. 31 Authentic Clipped District Prisms
    const districtGroup = new THREE.Group();
    scene.add(districtGroup);
    const districtRecords = getKarnatakaDistrictPolygons();
    districtMeshesRef.current = [];
    const clickableObjects: THREE.Object3D[] = [];

    districtRecords.forEach(({ district, polygon, baseElevation }) => {
      const shape = new THREE.Shape();
      polygon.forEach((pt, idx) => {
        if (idx === 0) shape.moveTo(pt.x, pt.y);
        else shape.lineTo(pt.x, pt.y);
      });
      shape.closePath();

      const depth =
        0.18 +
        baseElevation * 0.45 +
        (district.warningStatus === 'HIGH' ? 0.16 : district.warningStatus === 'MODERATE' ? 0.08 : 0.02);

      const geom = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.018,
        bevelSegments: 2,
      });
      geom.rotateX(-Math.PI / 2);

      let hexColor = 0x0e2440;
      let hexEmissive = 0x061529;
      let edgeColor = 0x22d3ee;
      const isCoastal = COASTAL_DISTRICTS.includes(district.name);

      if (district.warningStatus === 'HIGH') {
        hexColor = isCoastal ? 0x4f1a2c : 0x5c1926;
        hexEmissive = 0x360a12;
        edgeColor = isCoastal ? 0x2dd4bf : 0xf87171;
      } else if (district.warningStatus === 'MODERATE') {
        hexColor = 0x4d3012;
        hexEmissive = 0x291704;
        edgeColor = 0xfbbf24;
      } else if (isCoastal) {
        hexColor = 0x103652;
        hexEmissive = 0x082336;
        edgeColor = 0x2dd4bf;
      }

      const baseColor = new THREE.Color(hexColor);
      const baseEmissive = new THREE.Color(hexEmissive);

      const mat = new THREE.MeshStandardMaterial({
        color: baseColor.clone(),
        emissive: baseEmissive.clone(),
        emissiveIntensity: 0.75,
        roughness: 0.42,
        metalness: 0.28,
      });

      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.y = 0.08;
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = true;
      mesh.userData = {
        entity: { kind: 'district', district } as SelectedEntity,
        topY: 0.08 + depth,
      };
      districtGroup.add(mesh);
      clickableObjects.push(mesh);

      const edgeGeo = new THREE.EdgesGeometry(geom, 24);
      const edgeMat = new THREE.LineBasicMaterial({
        color: edgeColor,
        transparent: true,
        opacity: isCoastal ? 0.85 : district.warningStatus === 'HIGH' ? 0.78 : 0.42,
      });
      const edges = new THREE.LineSegments(edgeGeo, edgeMat);
      edges.position.copy(mesh.position);
      districtGroup.add(edges);

      districtMeshesRef.current.push({
        district,
        mesh,
        edges,
        baseColor,
        baseEmissive,
      });

      disposables.push(geom, mat, edgeGeo, edgeMat);
    });

    // 4. River Networks Group (TubeGeometry splines)
    const riversGroup = new THREE.Group();
    riversGroupRef.current = riversGroup;
    scene.add(riversGroup);

    MAJOR_RIVERS.forEach((river) => {
      const pts = river.points.map(([lng, lat]) => {
        const xz = geoToWorldXZ(lat, lng);
        const y = 0.29 + getKarnatakaTerrainElevation(lat, lng) * 0.45;
        return new THREE.Vector3(xz.x, y, xz.z);
      });
      if (pts.length < 2) return;
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.032, 6, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(river.color),
        emissive: new THREE.Color(river.color),
        emissiveIntensity: 0.75,
        roughness: 0.18,
        metalness: 0.2,
      });
      const riverMesh = new THREE.Mesh(tubeGeo, tubeMat);
      riversGroup.add(riverMesh);
      disposables.push(tubeGeo, tubeMat);
    });

    // 5. Dynamic Rainfall, River Gauge & Earthquakes Groups (Independent Layers)
    const rainfallGroup = new THREE.Group();
    rainfallGroupRef.current = rainfallGroup;
    scene.add(rainfallGroup);

    const riverGaugesGroup = new THREE.Group();
    riverGaugesGroupRef.current = riverGaugesGroup;
    scene.add(riverGaugesGroup);

    const earthquakesGroup = new THREE.Group();
    earthquakesGroupRef.current = earthquakesGroup;
    scene.add(earthquakesGroup);

    interactablesRef.current = clickableObjects;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting Handlers (hover throttled + click inspection)
    let lastHoverTs = 0;
    let pointerDownPos = { x: 0, y: 0 };

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      return {
        localX: ev.clientX - rect.left,
        localY: ev.clientY - rect.top,
      };
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };

    const onPointerUp = (ev: PointerEvent) => {
      // Distinguish click from camera drag
      const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (dist > 6) return;

      updatePointer(ev);
      _raycaster.setFromCamera(_pointer, camera);
      const hits = _raycaster.intersectObjects(interactablesRef.current, false);
      if (hits.length > 0) {
        const entity = hits[0].object.userData?.entity as SelectedEntity | undefined;
        if (entity) {
          setSelectedEntity(entity);
          if (entity.kind === 'district') {
            onSelectDistrictRef.current(entity.district.name);
          } else if (entity.kind === 'rain' || entity.kind === 'river') {
            onSelectDistrictRef.current(entity.station.district);
          }
        }
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverTs < 45) return;
      lastHoverTs = now;

      const coords = updatePointer(ev);
      _raycaster.setFromCamera(_pointer, camera);
      const hits = _raycaster.intersectObjects(interactablesRef.current, false);

      if (hits.length > 0) {
        const entity = hits[0].object.userData?.entity as SelectedEntity | undefined;
        if (entity) {
          renderer.domElement.style.cursor = 'pointer';
          if (entity.kind === 'district') {
            setHoveredTip({
              title: `${entity.district.name} District`,
              subtitle: `${entity.district.basin} Basin · HQ: ${entity.district.headquarters}`,
              badge: entity.district.warningStatus,
              x: coords.localX,
              y: coords.localY,
            });
          } else if (entity.kind === 'rain') {
            setHoveredTip({
              title: `${entity.station.station} Rain Station`,
              subtitle:
                entity.station.rainfall_24h_mm !== null
                  ? `24h: ${entity.station.rainfall_24h_mm} mm · 1h: ${entity.station.rainfall_1h_mm} mm`
                  : 'Observation unavailable',
              badge: entity.station.status,
              x: coords.localX,
              y: coords.localY,
            });
          } else if (entity.kind === 'river') {
            setHoveredTip({
              title: `${entity.station.station} River Gauge`,
              subtitle:
                entity.station.discharge_m3s !== null
                  ? `${entity.station.river} · ${entity.station.discharge_m3s} m³/s`
                  : `${entity.station.river} · Unavailable`,
              badge: entity.station.trend,
              x: coords.localX,
              y: coords.localY,
            });
          } else if (entity.kind === 'earthquake') {
            setHoveredTip({
              title: `M ${entity.eq.magnitude.toFixed(1)} ${entity.eq.magType} Earthquake`,
              subtitle: `${entity.eq.nearestTown} · Depth ${entity.eq.depthKm} km`,
              badge: entity.eq.source,
              x: coords.localX,
              y: coords.localY,
            });
          }
          return;
        }
      }
      renderer.domElement.style.cursor = 'grab';
      setHoveredTip(null);
    };

    const onPointerLeave = () => {
      setHoveredTip(null);
      renderer.domElement.style.cursor = 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

    // Resize Observer
    const onResize = () => {
      if (!mountRef.current) return;
      const w = mountRef.current.clientWidth || 960;
      const h = mountRef.current.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    // Animation Loop with Software-WebGL Pacing
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      // Separate Map Layer visibility sync
      const layers = layerStateRef.current;
      if (rainfallGroupRef.current) rainfallGroupRef.current.visible = layers.showRainfall;
      if (riverGaugesGroupRef.current) riverGaugesGroupRef.current.visible = layers.showRivers;
      if (riversGroupRef.current) riversGroupRef.current.visible = layers.showRivers;
      if (earthquakesGroupRef.current) earthquakesGroupRef.current.visible = layers.showEarthquakes;
      controls.autoRotate = layers.autoOrbit && !isSoftwareGl && !cameraTransitionRef.current.active;

      // Smooth exponential damping for selected district lift & highlight
      const activeDist = selectedDistrictRef.current;
      for (let i = 0; i < districtMeshesRef.current.length; i++) {
        const rec = districtMeshesRef.current[i];
        const isMatched =
          activeDist !== 'All districts' && matchesDistrictFilter(rec.district.name, activeDist);
        const targetY = isMatched ? 0.24 : 0.08;
        rec.mesh.position.y = THREE.MathUtils.damp(rec.mesh.position.y, targetY, 8, delta);
        rec.edges.position.y = rec.mesh.position.y;

        const mat = rec.mesh.material as THREE.MeshStandardMaterial;
        const targetIntensity = isMatched ? 1.55 : 0.72;
        mat.emissiveIntensity = THREE.MathUtils.damp(
          mat.emissiveIntensity,
          targetIntensity,
          8,
          delta
        );
      }

      // Smooth damped camera preset transitions
      if (cameraTransitionRef.current.active) {
        const tr = cameraTransitionRef.current;
        _targetPos.set(tr.pos[0], tr.pos[1], tr.pos[2]);
        _targetLook.set(tr.target[0], tr.target[1], tr.target[2]);

        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, 5.5, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, 5.5, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, 5.5, delta);

        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, 5.5, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, 5.5, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, 5.5, delta);

        if (
          camera.position.distanceTo(_targetPos) < 0.06 &&
          controls.target.distanceTo(_targetLook) < 0.06
        ) {
          cameraTransitionRef.current.active = false;
        }
      }

      // Animate expanding seismic wave rings (compositor-light transform/opacity)
      for (let i = 0; i < pulseRingsRef.current.length; i++) {
        const ring = pulseRingsRef.current[i];
        const cycle = (elapsed * 0.55 + ring.phase) % 1;
        const sc = 0.6 + cycle * ring.maxScale;
        ring.mesh.scale.set(sc, sc, 1);
        const rMat = ring.mesh.material as THREE.MeshBasicMaterial;
        rMat.opacity = (1 - cycle) * 0.75;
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
      resizeObserver.disconnect();
      controls.removeEventListener('start', cancelTransition);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, []);

  // Populate / Refresh Rainfall, River Gauge & Seismic Beacons whenever datasets change
  useEffect(() => {
    const rainfallGroup = rainfallGroupRef.current;
    const riverGaugesGroup = riverGaugesGroupRef.current;
    const eqGroup = earthquakesGroupRef.current;
    if (!rainfallGroup || !riverGaugesGroup || !eqGroup) return;

    // Clear previous dynamic children and dispose geometries/materials cleanly
    const disposeGroup = (grp: THREE.Group) => {
      while (grp.children.length > 0) {
        const child = grp.children[0];
        grp.remove(child);
        child.traverse((obj) => {
          if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
          const m = (obj as THREE.Mesh).material;
          if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
          else if (m) m.dispose();
        });
      }
    };

    disposeGroup(rainfallGroup);
    disposeGroup(riverGaugesGroup);
    disposeGroup(eqGroup);
    pulseRingsRef.current = [];

    // Rebuild base clickable list with districts + new dynamic sensors
    const nextInteractables: THREE.Object3D[] = districtMeshesRef.current.map((d) => d.mesh);

    // 1. Rainfall Monitoring Beacons (Composite 3-part tower)
    const pedestalGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.05, 12);
    const capGeo = new THREE.SphereGeometry(0.055, 10, 10);

    rainfallStations.forEach((stn) => {
      const xz = geoToWorldXZ(stn.latitude, stn.longitude);
      const baseY = 0.28 + getKarnatakaTerrainElevation(stn.latitude, stn.longitude) * 0.5;
      const r24 = stn.rainfall_24h_mm ?? 0;
      const r1 = stn.rainfall_1h_mm ?? 0;

      let color = 0x10b981;
      if (stn.status !== 'ACTIVE' || stn.rainfall_1h_mm === null) color = 0x64748b;
      else if (r1 >= 35 || r24 >= 115.5) color = 0xef4444;
      else if (r1 >= 15 || r24 >= 64.5) color = 0xf59e0b;

      const colHeight = stn.rainfall_24h_mm !== null ? Math.max(0.14, Math.min(0.85, r24 / 260)) : 0.12;

      const beaconGroup = new THREE.Group();
      beaconGroup.position.set(xz.x, baseY, xz.z);

      const baseMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.7,
        metalness: 0.4,
      });
      const baseMesh = new THREE.Mesh(pedestalGeo.clone(), baseMat);
      baseMesh.position.y = 0.025;
      beaconGroup.add(baseMesh);

      const colGeo = new THREE.CylinderGeometry(0.042, 0.048, colHeight, 10);
      const colMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.65,
        roughness: 0.25,
        metalness: 0.3,
      });
      const colMesh = new THREE.Mesh(colGeo, colMat);
      colMesh.position.y = 0.05 + colHeight / 2;
      colMesh.userData = { entity: { kind: 'rain', station: stn } as SelectedEntity };
      beaconGroup.add(colMesh);
      nextInteractables.push(colMesh);

      const capMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: color,
        emissiveIntensity: 0.9,
        roughness: 0.15,
        metalness: 0.5,
      });
      const capMesh = new THREE.Mesh(capGeo.clone(), capMat);
      capMesh.position.y = 0.06 + colHeight;
      capMesh.userData = { entity: { kind: 'rain', station: stn } as SelectedEntity };
      beaconGroup.add(capMesh);
      nextInteractables.push(capMesh);

      rainfallGroup.add(beaconGroup);
    });
    pedestalGeo.dispose();
    capGeo.dispose();

    // 2. River Discharge & Stage Gauges (Composite Octahedron + Collar Ring in riverGaugesGroup)
    const diamondGeo = new THREE.OctahedronGeometry(0.11, 0);
    const collarGeo = new THREE.TorusGeometry(0.12, 0.02, 8, 20);

    riverStations.forEach((riv) => {
      const xz = geoToWorldXZ(riv.latitude, riv.longitude);
      const baseY = 0.42 + getKarnatakaTerrainElevation(riv.latitude, riv.longitude) * 0.5;

      let color = 0x38bdf8;
      if (riv.trend === 'DATA_UNAVAILABLE' || riv.discharge_m3s === null) color = 0x64748b;
      else if (riv.discharge_m3s >= riv.danger_level_m3s) color = 0xef4444;
      else if (riv.discharge_m3s >= riv.warning_level_m3s) color = 0xf59e0b;

      const gaugeGrp = new THREE.Group();
      gaugeGrp.position.set(xz.x + 0.14, baseY, xz.z + 0.08);

      const dMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.75,
        roughness: 0.2,
        metalness: 0.65,
      });
      const dMesh = new THREE.Mesh(diamondGeo.clone(), dMat);
      dMesh.position.y = 0.14;
      dMesh.userData = { entity: { kind: 'river', station: riv } as SelectedEntity };
      gaugeGrp.add(dMesh);
      nextInteractables.push(dMesh);

      const cMat = new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        roughness: 0.4,
        metalness: 0.7,
      });
      const cMesh = new THREE.Mesh(collarGeo.clone(), cMat);
      cMesh.rotation.x = Math.PI / 2;
      cMesh.position.y = 0.04;
      gaugeGrp.add(cMesh);

      riverGaugesGroup.add(gaugeGrp);
    });
    diamondGeo.dispose();
    collarGeo.dispose();

    // 3. Regional Earthquake Epicentre Beacons & Expanding Shockwave Rings
    const ringGeo = new THREE.RingGeometry(0.16, 0.21, 28);
    regionalEarthquakes.forEach((eq, idx) => {
      const xz = geoToWorldXZ(eq.latitude, eq.longitude);
      const terrainElev = eq.isInsideKarnataka
        ? 0.28 + getKarnatakaTerrainElevation(eq.latitude, eq.longitude) * 0.5
        : 0.04;

      let color = 0x22d3ee;
      if (eq.magnitude >= 5.0) color = 0xef4444;
      else if (eq.magnitude >= 4.0) color = 0xf97316;
      else if (eq.magnitude >= 3.0) color = 0xfbbf24;

      const eqGrp = new THREE.Group();
      eqGrp.position.set(xz.x, terrainElev, xz.z);

      const coreRadius = Math.max(0.08, Math.min(0.24, eq.magnitude * 0.04));
      const coreGeo = new THREE.SphereGeometry(coreRadius, 14, 14);
      const coreMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 1.0,
        roughness: 0.2,
        metalness: 0.4,
      });
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      coreMesh.position.y = coreRadius + 0.06;
      coreMesh.userData = { entity: { kind: 'earthquake', eq } as SelectedEntity };
      eqGrp.add(coreMesh);
      nextInteractables.push(coreMesh);

      // Animated wave ring on ground plane
      const rMat = new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(ringGeo.clone(), rMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = 0.03;
      eqGrp.add(ringMesh);
      pulseRingsRef.current.push({
        mesh: ringMesh,
        phase: (idx * 0.23) % 1,
        maxScale: Math.max(1.5, eq.magnitude * 0.75),
      });

      eqGroup.add(eqGrp);
    });
    ringGeo.dispose();

    interactablesRef.current = nextInteractables;
  }, [rainfallStations, riverStations, regionalEarthquakes]);

  const containerHeightClass =
    variant === 'hero' ? 'h-[430px] sm:h-[500px] lg:h-[540px]' : 'h-[600px] lg:h-[700px]';

  return (
    <div
      className={`relative w-full ${containerHeightClass} rounded-2xl overflow-hidden border border-cyan-500/20 bg-[#040914] shadow-2xl select-none`}
    >
      {/* Dedicated Empty WebGL Canvas Container (100% isolated from React HUD) */}
      {!webglError ? (
        <div ref={mountRef} className="w-full h-full" />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#06101e]">
          <Compass className="w-10 h-10 text-cyan-400 mb-3" />
          <div className="text-sm font-bold text-white">3D Terrain Renderer Standby</div>
          <p className="text-xs text-slate-400 mt-1 max-w-md">{webglError}</p>
        </div>
      )}

      {/* Minimal Top-Left Geospatial Identification Strip (no backdrop-filter over WebGL) */}
      <div
        className="pointer-events-none absolute top-3.5 left-3.5 z-10 flex items-center gap-2.5 px-3 py-1.5 rounded-lg border border-cyan-500/20"
        style={{ backgroundColor: 'rgba(6, 13, 24, 0.88)' }}
      >
        <Compass className="w-4 h-4 text-cyan-400 shrink-0" />
        <div className="text-xs leading-tight">
          <span className="font-semibold text-white">Karnataka 3D Relief</span>
          <span className="text-slate-400 mx-1.5">·</span>
          <span className="text-cyan-300 tabular-nums">31 Districts</span>
          <span className="text-slate-400 mx-1.5 hidden sm:inline">·</span>
          <span className="text-slate-300 hidden sm:inline">Drag to orbit · Scroll to zoom</span>
        </div>
      </div>

      {/* Top-Right: Expand to Full 3D Map button in Hero Mode OR Selected District/Station Inspector */}
      <div className="absolute top-3.5 right-3.5 z-20 flex flex-col items-end gap-2 max-w-[330px]">
        {variant === 'hero' && onOpenFullMap && !selectedEntity && (
          <button
            onClick={onOpenFullMap}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyan-400/35 text-xs font-semibold text-cyan-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: 'rgba(8, 22, 42, 0.9)' }}
          >
            <Maximize2 className="w-3.5 h-3.5 text-cyan-400" />
            <span>Open Full 3D Map</span>
          </button>
        )}

        {selectedEntity && (
          <div
            className="w-80 rounded-xl border border-cyan-500/30 p-3.5 text-xs shadow-2xl max-h-[470px] overflow-y-auto"
            style={{ backgroundColor: 'rgba(6, 13, 24, 0.96)' }}
          >
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-800">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-[#5eead4] flex items-center gap-1.5">
                  <span>
                    {selectedEntity.kind === 'district'
                      ? 'Karnataka District'
                      : selectedEntity.kind === 'rain'
                      ? 'Rainfall Station'
                      : selectedEntity.kind === 'river'
                      ? 'River Monitoring Gauge'
                      : 'Seismic Epicentre'}
                  </span>
                  {selectedEntity.kind === 'district' &&
                    COASTAL_DISTRICTS.includes(selectedEntity.district.name) && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#2dd4bf]/15 text-[#5eead4]">
                        COASTAL FOCUS
                      </span>
                    )}
                </div>
                <div className="text-sm font-bold text-white truncate">
                  {selectedEntity.kind === 'district'
                    ? selectedEntity.district.name
                    : selectedEntity.kind === 'rain' || selectedEntity.kind === 'river'
                    ? selectedEntity.station.station
                    : `M ${selectedEntity.eq.magnitude.toFixed(1)} ${selectedEntity.eq.magType}`}
                </div>
              </div>
              <button
                onClick={() => setSelectedEntity(null)}
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                aria-label="Close inspector"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {selectedEntity.kind === 'district' && (() => {
              const dist = selectedEntity.district;
              const dRain = rainfallStations
                .filter((s) => s.district.toLowerCase() === dist.name.toLowerCase() && s.rainfall_24h_mm !== null)
                .sort((a, b) => (b.rainfall_24h_mm ?? 0) - (a.rainfall_24h_mm ?? 0))[0];
              const dRiv = riverStations
                .filter((r) => r.district.toLowerCase() === dist.name.toLowerCase() && r.discharge_m3s !== null)
                .sort((a, b) => (b.discharge_m3s ?? 0) - (a.discharge_m3s ?? 0))[0];
              const dEq = regionalEarthquakes
                .filter((eq) => {
                  const dLat = (eq.latitude - dist.lat) * 111;
                  const dLng = (eq.longitude - dist.lng) * 106;
                  return Math.hypot(dLat, dLng) <= 180;
                })
                .sort((a, b) => b.epochMs - a.epochMs)[0];

              return (
                <div className="mt-2.5 space-y-2.5 text-slate-300">
                  <div className="space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-400">HQ · Basin</span>
                      <span className="text-white font-medium">
                        {dist.headquarters} · {dist.basin}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Coordinates</span>
                      <span className="font-mono tabular-nums text-slate-200">
                        {dist.lat.toFixed(2)}°N, {dist.lng.toFixed(2)}°E
                      </span>
                    </div>
                  </div>

                  {/* Live Weather for clicked district */}
                  <div className="pt-2 border-t border-slate-800/80 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-[#5eead4]">WEATHER (OPEN-METEO)</span>
                      <span className={clickedDistrictWeather ? 'text-[#6ee7b7]' : 'text-slate-500'}>
                        {clickedDistrictWeather ? 'LIVE' : 'UNAVAILABLE'}
                      </span>
                    </div>
                    {clickedDistrictWeather ? (
                      <div className="flex justify-between text-[11px] font-mono tabular-nums">
                        <span className="text-white">
                          {clickedDistrictWeather.temperature_c?.toFixed(1) ?? '—'} °C
                        </span>
                        <span className="text-sky-300">
                          RH {clickedDistrictWeather.humidity_pct ?? '—'}%
                        </span>
                        <span className="text-slate-300">
                          {clickedDistrictWeather.wind_speed_kmh?.toFixed(0) ?? '—'} km/h
                        </span>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400">Weather observation unavailable</div>
                    )}
                  </div>

                  {/* District Rainfall Station */}
                  <div className="pt-2 border-t border-slate-800/80 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-cyan-300">RAINFALL STATION</span>
                      <span className={dRain ? 'text-amber-300' : 'text-slate-500'}>
                        {dRain ? 'HISTORICAL' : 'UNAVAILABLE'}
                      </span>
                    </div>
                    {dRain ? (
                      <>
                        <div className="flex justify-between">
                          <span className="text-slate-400">{dRain.station} (1h / 24h)</span>
                          <span className="font-mono tabular-nums text-white font-semibold">
                            {dRain.rainfall_1h_mm ?? '—'} / {dRain.rainfall_24h_mm ?? '—'} mm
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-500">
                          Updated: {dRain.datetime}
                        </div>
                      </>
                    ) : (
                      <div className="text-[11px] text-slate-400">No active CSV station in district</div>
                    )}
                  </div>

                  {/* District River Station */}
                  <div className="pt-2 border-t border-slate-800/80 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-sky-300">RIVER GAUGE</span>
                      <span className={dRiv ? 'text-amber-300' : 'text-slate-500'}>
                        {dRiv ? 'HISTORICAL' : 'UNAVAILABLE'}
                      </span>
                    </div>
                    {dRiv ? (
                      <>
                        <div className="flex justify-between">
                          <span className="text-slate-400">{dRiv.river} Level / Flow</span>
                          <span className="font-mono tabular-nums text-sky-300 font-semibold">
                            {dRiv.water_level_m !== undefined ? `${dRiv.water_level_m.toFixed(1)} m` : '—'} ·{' '}
                            {dRiv.discharge_m3s} m³/s
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-500">
                          Source: CWC / KSNDMC · {dRiv.datetime}
                        </div>
                      </>
                    ) : (
                      <div className="text-[11px] text-slate-400">No river monitoring gauge in district</div>
                    )}
                  </div>

                  {/* Nearby Verified Earthquake */}
                  <div className="pt-2 border-t border-slate-800/80 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-amber-300">NEARBY SEISMIC (&le;180 km)</span>
                      <span className={dEq ? 'text-[#6ee7b7]' : 'text-slate-500'}>
                        {dEq ? dEq.source : 'NONE'}
                      </span>
                    </div>
                    {dEq ? (
                      <div className="text-[11px] text-slate-200">
                        <span className="font-mono font-bold text-amber-300">M {dEq.magnitude.toFixed(1)}</span> ·{' '}
                        {dEq.nearestTown} ({dEq.depthKm} km deep)
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400">No nearby verified seismic events</div>
                    )}
                  </div>
                </div>
              );
            })()}

            {selectedEntity.kind === 'rain' && (
              <div className="mt-2.5 space-y-1.5 text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-400">District</span>
                  <span className="text-white font-medium">{selectedEntity.station.district}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">1h / 24h Rainfall</span>
                  <span className="font-mono tabular-nums text-cyan-300 font-semibold">
                    {selectedEntity.station.rainfall_1h_mm ?? '—'} /{' '}
                    {selectedEntity.station.rainfall_24h_mm ?? '—'} mm
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Timestamp · Status</span>
                  <span className="font-mono text-amber-300">
                    HISTORICAL · {selectedEntity.station.status}
                  </span>
                </div>
              </div>
            )}

            {selectedEntity.kind === 'river' && (
              <div className="mt-2.5 space-y-1.5 text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-400">River / District</span>
                  <span className="text-white font-medium">
                    {selectedEntity.station.river} · {selectedEntity.station.district}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Water Level (Stage)</span>
                  <span className="font-mono tabular-nums text-[#5eead4] font-semibold">
                    {selectedEntity.station.water_level_m !== undefined &&
                    selectedEntity.station.water_level_m !== null
                      ? `${selectedEntity.station.water_level_m.toFixed(2)} m`
                      : 'Unavailable'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Discharge Flow</span>
                  <span className="font-mono tabular-nums text-sky-300 font-semibold">
                    {selectedEntity.station.discharge_m3s !== null
                      ? `${selectedEntity.station.discharge_m3s} m³/s`
                      : 'Unavailable'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Warning / Danger</span>
                  <span className="font-mono tabular-nums text-amber-300">
                    {selectedEntity.station.warning_level_m3s} / {selectedEntity.station.danger_level_m3s} m³/s
                  </span>
                </div>
              </div>
            )}

            {selectedEntity.kind === 'earthquake' && (
              <div className="mt-2.5 space-y-1.5 text-slate-300">
                <div className="text-white font-medium leading-snug">
                  {selectedEntity.eq.nearestTown}
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Time (IST)</span>
                  <span className="font-mono tabular-nums text-cyan-300">{selectedEntity.eq.timeIst}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Depth / Distance</span>
                  <span className="font-mono tabular-nums text-white">
                    {selectedEntity.eq.depthKm} km ·{' '}
                    {selectedEntity.eq.distanceKm === 0
                      ? 'Inside State'
                      : `${selectedEntity.eq.distanceKm} km`}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Source</span>
                  <span className="font-mono text-amber-300">
                    {selectedEntity.eq.source} · {selectedEntity.eq.status}
                  </span>
                </div>
              </div>
            )}

            {onNavigateTab && (
              <div className="mt-3 pt-2.5 border-t border-slate-800">
                <button
                  onClick={() =>
                    onNavigateTab(selectedEntity.kind === 'earthquake' ? 'earthquake' : 'flood')
                  }
                  className="w-full py-1.5 px-2.5 rounded-lg bg-[#2dd4bf]/15 hover:bg-[#2dd4bf]/25 border border-[#2dd4bf]/40 text-[11px] font-semibold text-[#5eead4] transition-colors cursor-pointer"
                >
                  {selectedEntity.kind === 'earthquake'
                    ? 'Open Earthquake Monitoring'
                    : 'Inspect in Flood Monitoring'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Hover Raycast Tooltip (no backdrop-filter over WebGL) */}
      {hoveredTip && (
        <div
          className="pointer-events-none absolute z-30 px-2.5 py-2 rounded-lg border border-cyan-400/30 shadow-xl max-w-[230px]"
          style={{
            backgroundColor: 'rgba(6, 13, 24, 0.94)',
            left: `min(calc(100% - 240px), max(12px, ${hoveredTip.x + 14}px))`,
            top: `min(calc(100% - 90px), max(12px, ${hoveredTip.y - 44}px))`,
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-white truncate">{hoveredTip.title}</span>
            <span className="text-[10px] font-mono text-cyan-300 shrink-0">{hoveredTip.badge}</span>
          </div>
          <div className="text-[11px] text-slate-300 mt-0.5 truncate">{hoveredTip.subtitle}</div>
        </div>
      )}

      {/* Ergonomic Collapsible Bottom Control Dock (Zero Center Occlusion) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center w-[min(900px,94%)] pointer-events-none">
        <button
          onClick={() => setDockCollapsed((p) => !p)}
          className="pointer-events-auto flex items-center gap-1.5 px-3 py-1 rounded-t-lg border border-b-0 border-cyan-500/25 text-[11px] font-medium text-cyan-200 hover:text-white cursor-pointer"
          style={{ backgroundColor: 'rgba(7, 15, 29, 0.92)' }}
          title="Toggle 3D Control Dock (Shortcut: H)"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show 3D Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div
            className="pointer-events-auto w-full rounded-xl border border-cyan-500/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-2xl"
            style={{ backgroundColor: 'rgba(7, 15, 29, 0.92)' }}
          >
            {/* Camera Presets */}
            <div className="flex items-center gap-1 flex-wrap">
              {(
                [
                  { id: 'state', label: 'All Karnataka' },
                  { id: 'coastal', label: 'Coastal Belt' },
                  { id: 'north', label: 'Krishna North' },
                  { id: 'south', label: 'Cauvery South' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => flyToPreset(preset.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activePreset === preset.id
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70 border border-transparent'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Separate Map Layers: Rainfall, Rivers, Earthquakes + Orbit/Reset */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                onClick={() => setShowRainfall((v) => !v)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showRainfall
                    ? 'bg-[#2dd4bf]/20 border-[#2dd4bf]/45 text-[#5eead4]'
                    : 'bg-slate-900/60 border-slate-700 text-slate-400'
                }`}
              >
                <CloudRain className="w-3 h-3" />
                <span>Rainfall ({rainfallStations.length})</span>
              </button>

              <button
                onClick={() => setShowRivers((v) => !v)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showRivers
                    ? 'bg-sky-500/20 border-sky-400/45 text-sky-200'
                    : 'bg-slate-900/60 border-slate-700 text-slate-400'
                }`}
              >
                <Waves className="w-3 h-3" />
                <span>Rivers ({riverStations.length})</span>
              </button>

              <button
                onClick={() => setShowEarthquakes((v) => !v)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showEarthquakes
                    ? 'bg-amber-500/20 border-amber-400/45 text-amber-200'
                    : 'bg-slate-900/60 border-slate-700 text-slate-400'
                }`}
              >
                <Activity className="w-3 h-3" />
                <span>Earthquakes ({regionalEarthquakes.length})</span>
              </button>

              <button
                onClick={() => setAutoOrbit((v) => !v)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  autoOrbit
                    ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                    : 'bg-slate-900/60 border-slate-700 text-slate-400'
                }`}
              >
                <Layers className="w-3 h-3" />
                <span>Orbit</span>
              </button>

              <button
                onClick={() => {
                  onSelectDistrict('All districts');
                  setSelectedEntity(null);
                  flyToPreset('state');
                }}
                className="p-1.5 rounded-lg border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                title="Reset 3D View"
                aria-label="Reset 3D View"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Clear Map Legend */}
            <div className="w-full pt-2 border-t border-slate-800/90 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-300">
              <div className="flex flex-wrap items-center gap-3.5">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm border border-[#2dd4bf] bg-[#103652] inline-block" />
                  <span>Coastal Priority District</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-sm bg-red-500 inline-block" />
                  <span>High Risk / Heavy Rain</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-sm bg-emerald-400 inline-block" />
                  <span>Rainfall Tower</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rotate-45 bg-sky-400 inline-block" />
                  <span>River Gauge (Stage &amp; Flow)</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full border border-amber-400 inline-block" />
                  <span>Earthquake Epicentre</span>
                </span>
              </div>
              <span className="font-mono text-slate-500 hidden sm:inline">Shortcut: H to toggle dock</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
