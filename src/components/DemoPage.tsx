import React, { useEffect, useMemo, useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  FlaskConical,
  Home,
  Layers,
  MapPin,
  Mountain,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import {
  DisasterType,
  FocusedAffectedAreaMap,
  PlaybackStatus,
  SeverityLevel,
  SimMetricsSnapshot,
  SimulationStageCanvas,
} from './demo/DisasterVisualizations';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend
);

interface DemoPageProps {
  onNavigateTab: (tab: string) => void;
}

interface ScenarioDefinition {
  id: DisasterType;
  name: string;
  tagline: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface HypotheticalZone {
  label: string;
  district: string;
  corridor: string;
  coords: string;
  feature: string;
  exposedAssets: string;
}

const TOTAL_SCREENS = 8;

const SCREEN_TITLES: Record<number, string> = {
  1: 'Welcome',
  2: 'Select Disaster',
  3: 'Configure Scenario',
  4: 'Start Simulation',
  5: 'Situation Assessment',
  6: 'Affected Area',
  7: 'Response',
  8: 'Final Report',
};

const SCENARIOS: ScenarioDefinition[] = [
  {
    id: 'flood',
    name: 'Flood',
    tagline: 'Monsoon rain runoff, spillway release, and rising river levels',
    description:
      'Simulates intense catchment rainfall feeding upstream inflow, river discharge rise, and floodplain expansion.',
    icon: CloudRain,
  },
  {
    id: 'landslide',
    name: 'Landslide',
    tagline: 'Antecedent moisture saturation and steep slope instability',
    description:
      'Simulates progressive rainwater infiltration weakening Western Ghats hillslope stability and ghat road safety.',
    icon: Mountain,
  },
  {
    id: 'earthquake',
    name: 'Earthquake',
    tagline: 'Post-event epicentre seismic waves and shaking assessment',
    description:
      'Simulates seismic wave propagation and ground shaking magnitude classification (post-event only; no prediction).',
    icon: Activity,
  },
  {
    id: 'combined',
    name: 'Combined Disaster',
    tagline: 'Simultaneous heavy rainfall, high river stage, and seismic shock',
    description:
      'Simulates multi-hazard stress combining monsoon flood surge, hillslope saturation, and a crustal tremor.',
    icon: Layers,
  },
];

const SCENARIO_ZONES: Record<DisasterType, HypotheticalZone[]> = {
  flood: [
    {
      label: 'Bantwal — Netravati Floodplain',
      district: 'Dakshina Kannada',
      corridor: 'Lower Netravati River Reach',
      coords: '12.89°N, 75.03°E',
      feature: 'Netravati River Basin',
      exposedAssets: 'Low-lying riverbanks, agricultural causeways, and pump houses',
    },
    {
      label: 'Honnavar — Sharavathi Estuary',
      district: 'Uttara Kannada',
      corridor: 'Coastal Tidal Confluence',
      coords: '14.28°N, 74.44°E',
      feature: 'Sharavathi Tidal Reach',
      exposedAssets: 'Estuarine fishing hamlets, NH-66 bridge approaches, and coastal lowlands',
    },
    {
      label: 'Bhagamandala — Upper Cauvery',
      district: 'Kodagu',
      corridor: 'Headwater Triveni Confluence',
      coords: '12.39°N, 75.53°E',
      feature: 'Cauvery Headwater Channel',
      exposedAssets: 'Valley approach roads, footbridges, and riverside settlements',
    },
  ],
  landslide: [
    {
      label: 'Madikeri — Galibeedu Ghats Slope',
      district: 'Kodagu',
      corridor: 'Steep Lateritic Escarpment',
      coords: '12.45°N, 75.71°E',
      feature: 'Saturated Western Ghats Hillside',
      exposedAssets: 'Hillside plantations, retaining walls, and feeder mountain roads',
    },
    {
      label: 'Shiradi Ghat Highway Corridor',
      district: 'Hassan / Dakshina Kannada',
      corridor: 'Western Ghats Freight Pass',
      coords: '12.82°N, 75.57°E',
      feature: 'Cut-Slope Highway Sector',
      exposedAssets: 'Two-lane highway carriageway, culverts, and hill-cut embankments',
    },
    {
      label: 'Charmadi Ghat — Mudigere Range',
      district: 'Chikkamagaluru',
      corridor: 'High-Gradient Forest Escarpment',
      coords: '13.08°N, 75.46°E',
      feature: 'Steep Forest Shear Zone',
      exposedAssets: 'Hairpin bends, hillside drainage channels, and transit traffic',
    },
  ],
  earthquake: [
    {
      label: 'Almatti — Vijayapura Crustal Sector',
      district: 'Vijayapura',
      corridor: 'Krishna Basin Fault Zone',
      coords: '16.33°N, 75.88°E',
      feature: 'Upper Krishna Crustal Belt',
      exposedAssets: 'Masonry buildings, reservoir inspection galleries, and rural substations',
    },
    {
      label: 'Chikkaballapura Micro-Seismic Zone',
      district: 'Chikkaballapura',
      corridor: 'Eastern Precambrian Shield',
      coords: '13.44°N, 77.73°E',
      feature: 'Shallow Granite Crustal Zone',
      exposedAssets: 'Village stone dwellings, overhead tanks, and district schools',
    },
    {
      label: 'Offshore Shelf near Mangaluru',
      district: 'Dakshina Kannada',
      corridor: 'Arabian Sea Coastal Margin',
      coords: '12.91°N, 74.65°E',
      feature: 'Coastal Continental Margin',
      exposedAssets: 'Port cranes, coastal masonry structures, and multi-storey apartment blocks',
    },
  ],
  combined: [
    {
      label: 'Kodagu — Netravati Upper Corridor',
      district: 'Kodagu / Dakshina Kannada',
      corridor: 'Ghat Headwaters & Foothill Basin',
      coords: '12.62°N, 75.48°E',
      feature: 'Compound Hydro-Geotechnical Basin',
      exposedAssets: 'Hillslope highways, valley bridges, and foothill river settlements',
    },
    {
      label: 'Uttara Kannada — Kali Valley Sector',
      district: 'Uttara Kannada',
      corridor: 'Reservoir & Ghats Escarpment',
      coords: '14.84°N, 74.38°E',
      feature: 'Kali Dam & Steep Escarpment Zone',
      exposedAssets: 'Downstream riverbanks, power substations, and steep forest passes',
    },
  ],
};

function computeSnapshot(
  disaster: DisasterType,
  progressPct: number,
  params: {
    initialWaterM: number;
    targetRainPct: number;
    reservoirReleasePct: number;
    initialMoisturePct: number;
    slopeAngleDeg: number;
    eqMag: number;
    eqDepthKm: number;
    soilAmp: number;
  }
): SimMetricsSnapshot {
  const p = Math.max(0, Math.min(1, progressPct / 100));
  const rainFactor = Math.max(0.15, Math.min(1, params.targetRainPct / 100));
  const spillFactor = Math.max(0.1, Math.min(1, params.reservoirReleasePct / 100));
  const combinedHydroScale = (rainFactor * 0.65 + spillFactor * 0.35) * p;

  // Flood telemetry
  const rain1hMm = Number((5 + 68 * rainFactor * p).toFixed(1));
  const rain24hMm = Number((18 + 235 * Math.pow(rainFactor * p, 0.92)).toFixed(1));
  const baseDischarge = Math.round(380 + (params.initialWaterM - 3.8) * 180);
  const dischargeM3s = Math.round(baseDischarge + 2350 * Math.pow(combinedHydroScale, 1.05));
  const waterLevelM = Number((params.initialWaterM + 6.4 * combinedHydroScale).toFixed(2));

  // Landslide telemetry
  const slopeFactor = Math.max(0.75, params.slopeAngleDeg / 34);
  const antecedentRainMm = Number((35 + 250 * rainFactor * p).toFixed(1));
  const soilSaturationPct = Math.min(
    99,
    Math.round(params.initialMoisturePct + (98 - params.initialMoisturePct) * Math.min(1, rainFactor * p * 1.05))
  );
  const rawSafety = 1.82 - ((soilSaturationPct - 45) / 55) * 0.85 * slopeFactor;
  const slopeStabilityIndex = Number(Math.max(0.68, rawSafety).toFixed(2));
  const slopeSlipMm =
    slopeStabilityIndex < 1.12
      ? Math.round((1.12 - slopeStabilityIndex) * 165 * Math.max(0.4, p))
      : 0;

  // Earthquake telemetry (triggered cleanly at 25% simulation timeline — never claims prediction)
  const eqOccurred = progressPct >= 25;
  const depthAtten = Math.max(0.4, 1 - params.eqDepthKm / 95);
  const fullPga =
    0.014 * Math.pow(2.08, params.eqMag - 2.5) * depthAtten * params.soilAmp;
  // Envelope grows swiftly after trigger then settles
  const waveEnvelope = eqOccurred ? Math.min(1, (progressPct - 20) / 30) : 0;
  const peakPgaG = Number((eqOccurred ? fullPga * waveEnvelope : 0.002).toFixed(3));
  const feltRadiusKm = eqOccurred
    ? Math.round(Math.max(10, (params.eqMag - 2.0) * 42 * (0.7 + 0.3 * waveEnvelope)))
    : 0;

  const timeStepHour = (p * 10).toFixed(1);
  const timeLabel = disaster === 'earthquake' ? `T+${Math.round(p * 100)}s` : `T+${timeStepHour}h`;

  return {
    progressPct,
    timeLabel,
    rain1hMm,
    rain24hMm,
    dischargeM3s,
    waterLevelM,
    antecedentRainMm,
    soilSaturationPct,
    slopeStabilityIndex,
    slopeSlipMm,
    eqOccurred,
    peakPgaG,
    feltRadiusKm,
  };
}

function evaluateSeverity(
  disaster: DisasterType,
  m: SimMetricsSnapshot,
  eqTargetMag: number,
  eqDepthKm: number,
  district: string
): { level: SeverityLevel; rationale: string; affectedRadiusKm: number } {
  if (disaster === 'flood') {
    if (m.dischargeM3s >= 2150 || m.waterLevelM >= 8.6 || m.rain24hMm >= 204) {
      return {
        level: 'SEVERE',
        rationale: `Simulated river discharge (${m.dischargeM3s.toLocaleString()} m³/s) and water stage (${m.waterLevelM.toFixed(2)} m) exceeded danger benchmarks alongside ${m.rain24hMm.toFixed(1)} mm 24h rain.`,
        affectedRadiusKm: 19,
      };
    }
    if (m.dischargeM3s >= 1450 || m.waterLevelM >= 7.1 || m.rain24hMm >= 135) {
      return {
        level: 'HIGH',
        rationale: `Simulated discharge (${m.dischargeM3s.toLocaleString()} m³/s) and river stage (${m.waterLevelM.toFixed(2)} m) crossed floodplain warning levels.`,
        affectedRadiusKm: 13,
      };
    }
    if (m.dischargeM3s >= 900 || m.waterLevelM >= 5.7 || m.rain24hMm >= 70) {
      return {
        level: 'MODERATE',
        rationale: `Simulated runoff (${m.rain24hMm.toFixed(1)} mm) elevated flow to ${m.dischargeM3s.toLocaleString()} m³/s, requiring active channel watch.`,
        affectedRadiusKm: 7,
      };
    }
    return {
      level: 'LOW',
      rationale: `Simulated flow (${m.dischargeM3s.toLocaleString()} m³/s) and stage (${m.waterLevelM.toFixed(2)} m) remain within normal bank capacity.`,
      affectedRadiusKm: 3,
    };
  }

  if (disaster === 'landslide') {
    if (m.soilSaturationPct >= 88 || m.slopeStabilityIndex <= 0.96) {
      return {
        level: 'SEVERE',
        rationale: `Simulated soil saturation (${m.soilSaturationPct}%) drove stability factor down to ${m.slopeStabilityIndex}, indicating critical slope slip (${m.slopeSlipMm} mm).`,
        affectedRadiusKm: 11,
      };
    }
    if (m.soilSaturationPct >= 78 || m.slopeStabilityIndex <= 1.14) {
      return {
        level: 'HIGH',
        rationale: `Simulated pore-water load (${m.soilSaturationPct}% saturation) lowered slope safety factor to ${m.slopeStabilityIndex}.`,
        affectedRadiusKm: 7,
      };
    }
    if (m.soilSaturationPct >= 66 || m.slopeStabilityIndex <= 1.32) {
      return {
        level: 'MODERATE',
        rationale: `Antecedent moisture (${m.soilSaturationPct}%) is increasing seepage pressure across steep hillslope cuts.`,
        affectedRadiusKm: 4,
      };
    }
    return {
      level: 'LOW',
      rationale: `Simulated saturation (${m.soilSaturationPct}%) and stability factor (${m.slopeStabilityIndex}) stay within safe margins.`,
      affectedRadiusKm: 2,
    };
  }

  if (disaster === 'earthquake') {
    if (!m.eqOccurred) {
      return {
        level: 'LOW',
        rationale: `Timeline (${m.timeLabel}) is in quiet ambient baseline before the hypothetical tremor trigger.`,
        affectedRadiusKm: 4,
      };
    }
    if (eqTargetMag >= 5.5) {
      return {
        level: 'SEVERE',
        rationale: `Simulated M ${eqTargetMag.toFixed(1)} event at ${eqDepthKm} km depth generated strong shaking (${m.peakPgaG} g peak acceleration).`,
        affectedRadiusKm: Math.max(45, m.feltRadiusKm),
      };
    }
    if (eqTargetMag >= 4.5) {
      return {
        level: 'HIGH',
        rationale: `Simulated M ${eqTargetMag.toFixed(1)} shallow event (${eqDepthKm} km) produced moderate-to-strong shaking near ${district}.`,
        affectedRadiusKm: Math.max(28, m.feltRadiusKm),
      };
    }
    if (eqTargetMag >= 3.5) {
      return {
        level: 'MODERATE',
        rationale: `Simulated M ${eqTargetMag.toFixed(1)} tremor was felt locally around ${district} with low structural demand.`,
        affectedRadiusKm: Math.max(16, m.feltRadiusKm),
      };
    }
    return {
      level: 'LOW',
      rationale: `Simulated M ${eqTargetMag.toFixed(1)} micro-tremor remained localized with ${m.peakPgaG} g peak motion.`,
      affectedRadiusKm: 9,
    };
  }

  // Combined disaster evaluation
  const riverHigh = m.dischargeM3s >= 1500;
  const slopeHigh = m.soilSaturationPct >= 80;
  const eqSignificant = m.eqOccurred && eqTargetMag >= 4.6;
  const elevatedCount = [riverHigh, slopeHigh, eqSignificant].filter(Boolean).length;

  if (elevatedCount >= 2 && (m.dischargeM3s >= 2000 || m.soilSaturationPct >= 88)) {
    return {
      level: 'SEVERE',
      rationale: `Compound peak: ${m.dischargeM3s.toLocaleString()} m³/s flow, ${m.soilSaturationPct}% soil saturation, and M ${eqTargetMag.toFixed(1)} shock triggered multi-hazard strain.`,
      affectedRadiusKm: 24,
    };
  }
  if (elevatedCount >= 1 || m.rain24hMm >= 130) {
    return {
      level: 'HIGH',
      rationale: `Elevated multi-hazard loading with ${m.rain24hMm.toFixed(1)} mm simulated rain, ${m.dischargeM3s.toLocaleString()} m³/s flow, and ${m.soilSaturationPct}% saturation.`,
      affectedRadiusKm: 15,
    };
  }
  if (m.rain24hMm >= 65 || m.eqOccurred) {
    return {
      level: 'MODERATE',
      rationale: `Developing compound scenario combining monsoon runoff and terrain stress in ${district}.`,
      affectedRadiusKm: 9,
    };
  }
  return {
    level: 'LOW',
    rationale: `All compound simulated indicators currently remain at low baseline load.`,
    affectedRadiusKm: 4,
  };
}

export const DemoPage: React.FC<DemoPageProps> = ({ onNavigateTab }) => {
  const [screen, setScreen] = useState<number>(1);
  const [disaster, setDisaster] = useState<DisasterType>('flood');
  const [zoneIdx, setZoneIdx] = useState<number>(0);

  // Scenario parameters (adjustable in Screen 3)
  const [initialWaterM, setInitialWaterM] = useState<number>(4.2);
  const [targetRainPct, setTargetRainPct] = useState<number>(65);
  const [reservoirReleasePct, setReservoirReleasePct] = useState<number>(55);
  const [initialMoisturePct, setInitialMoisturePct] = useState<number>(54);
  const [slopeAngleDeg, setSlopeAngleDeg] = useState<number>(34);
  const [eqTargetMag, setEqTargetMag] = useState<number>(4.3);
  const [eqDepthKm, setEqDepthKm] = useState<number>(12);
  const [soilAmp, setSoilAmp] = useState<number>(1.2);

  // Simulation playback & progression state (0 .. 100%)
  const [progressPct, setProgressPct] = useState<number>(0);
  const [playback, setPlayback] = useState<PlaybackStatus>('IDLE');
  const [maxSeverityReached, setMaxSeverityReached] = useState<SeverityLevel>('LOW');
  const [checkedActions, setCheckedActions] = useState<Record<number, boolean>>({});

  // Smooth timer progression ONLY while playback === 'RUNNING' on Screen 4
  useEffect(() => {
    if (screen !== 4 || playback !== 'RUNNING') return;
    const interval = window.setInterval(() => {
      setProgressPct((prev) => {
        if (prev >= 100) {
          setPlayback('FINISHED');
          return 100;
        }
        const next = Math.min(100, prev + 2.5);
        if (next >= 100) {
          setPlayback('FINISHED');
        }
        return next;
      });
    }, 220);
    return () => window.clearInterval(interval);
  }, [screen, playback]);

  // Pause safely if presenter clicks Previous/Next while simulation is playing
  useEffect(() => {
    if (screen !== 4 && playback === 'RUNNING') {
      setPlayback('PAUSED');
    }
  }, [screen, playback]);

  const scenarioDef = useMemo(
    () => SCENARIOS.find((s) => s.id === disaster) || SCENARIOS[0],
    [disaster]
  );
  const zones = SCENARIO_ZONES[disaster];
  const activeZone = zones[zoneIdx] || zones[0];

  const paramValues = useMemo(
    () => ({
      initialWaterM,
      targetRainPct,
      reservoirReleasePct,
      initialMoisturePct,
      slopeAngleDeg,
      eqMag: eqTargetMag,
      eqDepthKm,
      soilAmp,
    }),
    [
      initialWaterM,
      targetRainPct,
      reservoirReleasePct,
      initialMoisturePct,
      slopeAngleDeg,
      eqTargetMag,
      eqDepthKm,
      soilAmp,
    ]
  );

  const initialMetrics = useMemo(
    () => computeSnapshot(disaster, 0, paramValues),
    [disaster, paramValues]
  );

  const currentMetrics = useMemo(
    () => computeSnapshot(disaster, progressPct, paramValues),
    [disaster, progressPct, paramValues]
  );

  const severityAssessment = useMemo(
    () => evaluateSeverity(disaster, currentMetrics, eqTargetMag, eqDepthKm, activeZone.district),
    [disaster, currentMetrics, eqTargetMag, eqDepthKm, activeZone.district]
  );

  // Track peak severity reached during this simulation run
  useEffect(() => {
    const rank: Record<SeverityLevel, number> = { LOW: 1, MODERATE: 2, HIGH: 3, SEVERE: 4 };
    if (rank[severityAssessment.level] > rank[maxSeverityReached]) {
      setMaxSeverityReached(severityAssessment.level);
    }
  }, [severityAssessment.level, maxSeverityReached]);

  // Build progression curve points up to current progressPct
  const chartCurve = useMemo(() => {
    const steps = Math.max(2, Math.floor(progressPct / 10) + 1);
    const pts = Array.from({ length: steps }, (_, i) => {
      const pct = i === steps - 1 ? progressPct : i * 10;
      return computeSnapshot(disaster, pct, paramValues);
    });
    const labels = pts.map((p) => p.timeLabel);

    if (disaster === 'flood') {
      return {
        labels,
        datasets: [
          {
            label: 'SIMULATED Discharge (m³/s)',
            data: pts.map((p) => p.dischargeM3s),
            borderColor: '#5eead4',
            backgroundColor: 'rgba(94, 234, 212, 0.16)',
            fill: true,
            tension: 0.35,
          },
          {
            label: 'SIMULATED Water Level (m × 100)',
            data: pts.map((p) => Math.round(p.waterLevelM * 100)),
            borderColor: '#c9a64b',
            tension: 0.35,
          },
        ],
      };
    }

    if (disaster === 'landslide') {
      return {
        labels,
        datasets: [
          {
            label: 'SIMULATED Soil Saturation (%)',
            data: pts.map((p) => p.soilSaturationPct),
            borderColor: '#c9a64b',
            backgroundColor: 'rgba(201, 166, 75, 0.16)',
            fill: true,
            tension: 0.35,
          },
          {
            label: 'SIMULATED Stability Index (×50)',
            data: pts.map((p) => Math.round(p.slopeStabilityIndex * 50)),
            borderColor: '#5eead4',
            tension: 0.35,
          },
        ],
      };
    }

    if (disaster === 'earthquake') {
      return {
        labels,
        datasets: [
          {
            label: 'SIMULATED Ground Acceleration (×1000 g)',
            data: pts.map((p) => Math.round(p.peakPgaG * 1000)),
            borderColor: '#f59e0b',
            backgroundColor: 'rgba(245, 158, 11, 0.18)',
            fill: true,
            tension: 0.25,
          },
        ],
      };
    }

    return {
      labels,
      datasets: [
        {
          label: 'SIMULATED River Load (%)',
          data: pts.map((p) => Math.min(100, Math.round((p.dischargeM3s / 2200) * 100))),
          borderColor: '#5eead4',
          tension: 0.35,
        },
        {
          label: 'SIMULATED Soil Moisture (%)',
          data: pts.map((p) => p.soilSaturationPct),
          borderColor: '#c9a64b',
          tension: 0.35,
        },
      ],
    };
  }, [progressPct, disaster, paramValues]);

  const chartOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 150 },
      plugins: {
        legend: { labels: { color: '#d1d9d4', font: { size: 11 } } },
      },
      scales: {
        x: { ticks: { color: '#9eb0a7', font: { size: 10 } }, grid: { color: 'rgba(16, 65, 45, 0.35)' } },
        y: { ticks: { color: '#9eb0a7', font: { size: 10 } }, grid: { color: 'rgba(16, 65, 45, 0.35)' } },
      },
    }),
    []
  );

  // Recommendations tailored strictly to scenario & evaluated severity
  const recommendations = useMemo(() => {
    const sev = severityAssessment.level;
    if (disaster === 'flood') {
      if (sev === 'LOW') {
        return [
          'Continue routine basin telemetry logging at 1-hour intervals (SIMULATED).',
          'Confirm roadside stormwater culverts remain clear of monsoon silt.',
        ];
      }
      if (sev === 'MODERATE') {
        return [
          'Increase hypothetical river gauge checks to 30-minute cycles along low banks.',
          'Issue precautionary riverside watch for agricultural pump operators.',
          'Review upstream dam reservoir storage margin.',
        ];
      }
      if (sev === 'HIGH') {
        return [
          'Activate District EOC watch desk and stage inflatable rescue boats near crossings.',
          'Restrict traffic over submerged low-level causeways and vented dams.',
          'Coordinate controlled reservoir outflow advisories with downstream taluks.',
        ];
      }
      return [
        'Initiate simulated evacuation of vulnerable floodplain habitations to upland relief camps.',
        'Deploy SDRF flood rescue units and portable dewatering pumps.',
        'Suspend bridge crossings exceeding danger water stage (SIMULATED ONLY).',
      ];
    }

    if (disaster === 'landslide') {
      if (sev === 'LOW') {
        return [
          'Maintain routine pore-water moisture and rainfall threshold checks.',
          'Ensure slope catch-drains remain unobstructed along ghat cuttings.',
        ];
      }
      if (sev === 'MODERATE') {
        return [
          'Deploy field patrols to inspect seepage and tension cracks on steep bends.',
          'Install precautionary signage at known slip-prone ghat stretches.',
        ];
      }
      if (sev === 'HIGH') {
        return [
          'Restrict heavy freight transport along saturated ghat corridors during rainfall peaks.',
          'Pre-position earthmovers and tree-clearing crews near pass approaches.',
          'Monitor continuous inclinometer and saturation threshold alerts.',
        ];
      }
      return [
        'Close vulnerable ghat highway sector and divert traffic via alternate valley routes.',
        'Relocate residents from downslope debris-flow paths to safe shelters.',
        'Mobilize geotechnical inspection and emergency clearance units (SIMULATED ONLY).',
      ];
    }

    if (disaster === 'earthquake') {
      if (sev === 'LOW') {
        return [
          'Archive simulated micro-tremor waveform; no structural mobilization required.',
          'Maintain standard monitoring for minor aftershock clusters.',
        ];
      }
      if (sev === 'MODERATE') {
        return [
          'Conduct precautionary visual checks on unreinforced masonry walls and school blocks.',
          'Confirm backup power and communications readiness at taluk headquarters.',
        ];
      }
      if (sev === 'HIGH') {
        return [
          'Inspect dam inspection galleries, railway bridges, and hospital facilities within radius.',
          'Broadcast Drop, Cover, and Hold On guidance for potential aftershocks.',
          'Verify utility gas and electrical feeder lines before restoring full service.',
        ];
      }
      return [
        'Mobilize urban search and structural triage teams within primary shaking zone.',
        'Establish open-ground assembly areas away from compromised masonry buildings.',
        'Coordinate emergency medical trauma response and utility isolation (SIMULATED ONLY).',
      ];
    }

    // Combined Disaster
    if (sev === 'LOW') {
      return [
        'Maintain synchronized baseline monitoring across rain, river, and seismic channels.',
        'Verify inter-agency emergency radio channels remain operational.',
      ];
    }
    if (sev === 'MODERATE') {
      return [
        'Perform combined inspections of ghat highway drainage and rising river causeways.',
        'Verify dam reservoir telemetry stability following light seismic activity.',
      ];
    }
    if (sev === 'HIGH') {
      return [
        'Establish unified Flood + Geotechnical EOC coordination command.',
        'Pre-position boat rescue and earth-clearing units along valley corridors.',
        'Run immediate structural checks on dam walls after concurrent tremor pulses.',
      ];
    }
    return [
      'Execute multi-hazard evacuations across both floodplain zones and steep ghat toes.',
      'Close endangered passes, activate relief shelters, and safeguard hospital backup grids.',
      'Issue simulated multi-agency public emergency notice (SIMULATED ONLY).',
    ];
  }, [disaster, severityAssessment.level]);

  // Actions
  const handleSelectScenario = (nextType: DisasterType) => {
    setDisaster(nextType);
    setZoneIdx(0);
    setProgressPct(0);
    setPlayback('IDLE');
    setMaxSeverityReached('LOW');
    setCheckedActions({});
    setScreen(3); // Opens Screen 3 directly when scenario is clicked
  };

  const handleStartSimulation = () => {
    if (progressPct >= 100) {
      setProgressPct(0);
      setMaxSeverityReached('LOW');
    }
    setPlayback('RUNNING');
  };

  const handlePause = () => {
    if (playback === 'RUNNING') setPlayback('PAUSED');
  };

  const handleResume = () => {
    if (progressPct < 100) setPlayback('RUNNING');
  };

  const handleResetSimulationOnly = () => {
    setProgressPct(0);
    setPlayback('IDLE');
    setMaxSeverityReached('LOW');
    setCheckedActions({});
  };

  const handleRunAnotherSimulation = () => {
    handleResetSimulationOnly();
    setScreen(2);
  };

  const handleFullReset = () => {
    setDisaster('flood');
    setZoneIdx(0);
    setInitialWaterM(4.2);
    setTargetRainPct(65);
    setReservoirReleasePct(55);
    setInitialMoisturePct(54);
    setSlopeAngleDeg(34);
    setEqTargetMag(4.3);
    setEqDepthKm(12);
    setSoilAmp(1.2);
    handleResetSimulationOnly();
    setScreen(1);
  };

  const severityBadgeStyles: Record<SeverityLevel, string> = {
    LOW: 'bg-[#0b3324] text-[#5eead4] border-[#2dd4bf]/50',
    MODERATE: 'bg-[#33280b] text-[#f2d06b] border-[#c9a64b]/60',
    HIGH: 'bg-[#42250b] text-amber-300 border-amber-400/65',
    SEVERE: 'bg-[#4a1a12] text-amber-200 border-red-400/75',
  };

  const toggleActionCheck = (idx: number) => {
    setCheckedActions((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  return (
    <div className="max-w-5xl mx-auto rounded-2xl bg-[#04100b] border border-emerald-900/65 p-4 sm:p-6 lg:p-7 space-y-5 text-slate-100">
      {/* Control-Room Top Bar & 8-Step Progress Indicator */}
      <header className="rounded-xl bg-[#071710] border border-emerald-900/70 p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border border-[#c9a64b]/60 bg-[#241d09] text-[#e5c468] text-[10px] font-mono font-bold tracking-[0.15em] uppercase">
                <FlaskConical className="w-3.5 h-3.5 text-[#c9a64b]" />
                <span>DEMO MODE · SIMULATED</span>
              </span>
              <span className="text-[11px] font-mono text-[#9eb0a7]">
                Isolated Interactive Simulator
              </span>
            </div>
            <h1 className="font-display text-lg sm:text-xl font-bold text-white tracking-tight">
              Karnataka Disaster Simulation Control Room
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleFullReset}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#241d09] hover:bg-[#33280b] border border-[#c9a64b]/50 text-xs font-semibold text-[#f2d06b] cursor-pointer whitespace-nowrap transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset App</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('home')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#04100b] hover:bg-[#0c261b] border border-emerald-900/80 text-xs font-semibold text-[#d1d9d4] hover:text-white cursor-pointer whitespace-nowrap transition-colors"
            >
              <Home className="w-3.5 h-3.5 text-[#5eead4]" />
              <span>Return to Home</span>
            </button>
          </div>
        </div>

        {/* 8-Step Progress Bar */}
        <div className="pt-3 border-t border-emerald-900/60 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono font-bold text-[#c9a64b] tabular-nums">
              Screen {screen} of {TOTAL_SCREENS} — {SCREEN_TITLES[screen]}
            </span>
            {screen >= 3 && (
              <span className="font-mono text-[11px] text-[#9eb0a7]">
                {scenarioDef.name} · {activeZone.district} (SIMULATED)
              </span>
            )}
          </div>

          <div
            className="grid grid-cols-8 gap-1.5"
            role="progressbar"
            aria-valuenow={screen}
            aria-valuemin={1}
            aria-valuemax={TOTAL_SCREENS}
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((num) => (
              <div
                key={num}
                className={`h-1.5 rounded-full transition-colors duration-200 ${
                  num === screen
                    ? 'bg-[#c9a64b]'
                    : num < screen
                    ? 'bg-[#2dd4bf]/75'
                    : 'bg-[#10291f]'
                }`}
              />
            ))}
          </div>
        </div>
      </header>

      {/* ACTIVE SINGLE SCREEN CONTAINER */}
      <main
        key={screen}
        className="rounded-xl bg-[#071710] border border-emerald-900/70 p-5 sm:p-7 min-h-[430px] flex flex-col justify-between transition-opacity duration-200"
      >
        {/* SCREEN 1 – WELCOME */}
        {screen === 1 && (
          <div className="my-auto max-w-2xl mx-auto text-center space-y-6 py-8">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#04100b] border border-[#c9a64b]/50 text-xs font-mono text-[#e5c468]">
              <FlaskConical className="w-3.5 h-3.5" />
              <span>HYPOTHETICAL INTERACTIVE DEMONSTRATION</span>
            </div>

            <div className="space-y-3">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight text-balance">
                Interactive Disaster Simulation &amp; Response Sandbox
              </h2>
              <p className="text-sm text-[#c7d3cc] leading-relaxed">
                Operate a guided disaster-management scenario across Karnataka. Configure parameters, run live animated hazard simulations, inspect rule-based severity levels, review affected zones, and step through preparedness actions manually.
              </p>
            </div>

            <div className="text-xs font-mono text-[#9eb0a7] bg-[#04100b] border border-emerald-900/60 rounded-xl px-4 py-3">
              All measurements, alerts, and geographic impacts displayed inside this module are <strong className="text-amber-200">SIMULATED</strong> and isolated from production monitoring APIs, SQLite databases, and CSV telemetry.
            </div>

            <div>
              <button
                type="button"
                onClick={() => setScreen(2)}
                className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-[#c9a64b] hover:bg-[#d6b65e] text-[#04100b] font-bold text-sm cursor-pointer transition-colors"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Start Demonstration</span>
              </button>
            </div>
          </div>
        )}

        {/* SCREEN 2 – SELECT DISASTER */}
        {screen === 2 && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.15em] text-[#c9a64b]">
                  Screen 2 · Scenario Selection
                </div>
                <h2 className="font-display text-xl font-bold text-white mt-1">
                  Select a Disaster Scenario to Open Simulation
                </h2>
              </div>
              <span className="text-xs font-mono text-amber-200">SIMULATED ONLY</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {SCENARIOS.map((item) => {
                const Icon = item.icon;
                const isCurrent = disaster === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectScenario(item.id)}
                    className={`group text-left rounded-xl p-5 border transition-colors cursor-pointer space-y-2.5 ${
                      isCurrent
                        ? 'bg-[#0b261b] border-[#c9a64b]/80'
                        : 'bg-[#04100b] border-emerald-900/70 hover:bg-[#092017] hover:border-[#5eead4]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Icon className="w-6 h-6 text-[#5eead4]" />
                      <span className="text-[11px] font-mono text-[#c9a64b] group-hover:translate-x-0.5 transition-transform">
                        Open Scenario &rarr;
                      </span>
                    </div>
                    <div className="text-base font-bold text-white">{item.name}</div>
                    <div className="text-xs font-medium text-[#c9a64b]">{item.tagline}</div>
                    <p className="text-xs text-[#9eb0a7] leading-relaxed">{item.description}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* SCREEN 3 – CONFIGURE SCENARIO */}
        {screen === 3 && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.15em] text-[#c9a64b]">
                  Screen 3 · Configure Scenario ({scenarioDef.name})
                </div>
                <h2 className="font-display text-xl font-bold text-white mt-1">
                  Set Location, Initial Conditions &amp; Simulation Parameters
                </h2>
              </div>
              <span className="px-2.5 py-1 rounded border border-amber-400/50 bg-[#2d1f07] text-amber-200 text-[10px] font-mono font-bold">
                SIMULATED
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Location & Interactive Sliders */}
              <div className="lg:col-span-7 bg-[#04100b] border border-emerald-900/70 rounded-xl p-5 space-y-4">
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#5eead4]">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Hypothetical Karnataka Location (SIMULATED)</span>
                  </label>
                  <select
                    value={zoneIdx}
                    onChange={(e) => {
                      setZoneIdx(Number(e.target.value));
                      handleResetSimulationOnly();
                    }}
                    className="w-full bg-[#071710] border border-emerald-900/80 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#5eead4]"
                  >
                    {zones.map((z, idx) => (
                      <option key={z.label} value={idx} className="bg-[#061610]">
                        {z.label} — {z.district} ({z.coords})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pt-2 border-t border-emerald-900/50 space-y-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#e5c468]">
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Adjustable Simulation Parameters</span>
                  </div>

                  {(disaster === 'flood' || disaster === 'combined') && (
                    <>
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-[#d1d9d4]">Initial River Stage (Baseline)</span>
                          <span className="font-mono font-bold text-[#5eead4] tabular-nums">
                            {initialWaterM.toFixed(1)} m
                          </span>
                        </div>
                        <input
                          type="range"
                          min={3.8}
                          max={6.0}
                          step={0.1}
                          value={initialWaterM}
                          onChange={(e) => {
                            setInitialWaterM(Number(e.target.value));
                            handleResetSimulationOnly();
                          }}
                          className="w-full accent-[#5eead4] cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-[#d1d9d4]">Upstream Reservoir Release</span>
                          <span className="font-mono font-bold text-[#c9a64b] tabular-nums">
                            {reservoirReleasePct}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={100}
                          step={5}
                          value={reservoirReleasePct}
                          onChange={(e) => {
                            setReservoirReleasePct(Number(e.target.value));
                            handleResetSimulationOnly();
                          }}
                          className="w-full accent-[#c9a64b] cursor-pointer"
                        />
                      </div>
                    </>
                  )}

                  {disaster !== 'earthquake' && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-[#d1d9d4]">Target Monsoon Rain Intensity</span>
                        <span className="font-mono font-bold text-[#5eead4] tabular-nums">
                          {targetRainPct}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={20}
                        max={100}
                        step={5}
                        value={targetRainPct}
                        onChange={(e) => {
                          setTargetRainPct(Number(e.target.value));
                          handleResetSimulationOnly();
                        }}
                        className="w-full accent-[#5eead4] cursor-pointer"
                      />
                    </div>
                  )}

                  {(disaster === 'landslide' || disaster === 'combined') && (
                    <>
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-[#d1d9d4]">Initial Soil Moisture Saturation</span>
                          <span className="font-mono font-bold text-[#e5c468] tabular-nums">
                            {initialMoisturePct}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={45}
                          max={76}
                          step={2}
                          value={initialMoisturePct}
                          onChange={(e) => {
                            setInitialMoisturePct(Number(e.target.value));
                            handleResetSimulationOnly();
                          }}
                          className="w-full accent-[#c9a64b] cursor-pointer"
                        />
                      </div>

                      {disaster === 'landslide' && (
                        <div className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-[#d1d9d4]">Hillslope Gradient Angle</span>
                            <span className="font-mono font-bold text-white tabular-nums">
                              {slopeAngleDeg}°
                            </span>
                          </div>
                          <input
                            type="range"
                            min={24}
                            max={45}
                            step={1}
                            value={slopeAngleDeg}
                            onChange={(e) => {
                              setSlopeAngleDeg(Number(e.target.value));
                              handleResetSimulationOnly();
                            }}
                            className="w-full accent-[#5eead4] cursor-pointer"
                          />
                        </div>
                      )}
                    </>
                  )}

                  {(disaster === 'earthquake' || disaster === 'combined') && (
                    <>
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-[#d1d9d4]">Hypothetical Magnitude</span>
                          <span className="font-mono font-bold text-amber-300 tabular-nums">
                            M {eqTargetMag.toFixed(1)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={2.5}
                          max={6.2}
                          step={0.1}
                          value={eqTargetMag}
                          onChange={(e) => {
                            setEqTargetMag(Number(e.target.value));
                            handleResetSimulationOnly();
                          }}
                          className="w-full accent-amber-400 cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-[#d1d9d4]">Focal Depth</span>
                          <span className="font-mono font-bold text-[#5eead4] tabular-nums">
                            {eqDepthKm} km
                          </span>
                        </div>
                        <input
                          type="range"
                          min={5}
                          max={45}
                          step={1}
                          value={eqDepthKm}
                          onChange={(e) => {
                            setEqDepthKm(Number(e.target.value));
                            handleResetSimulationOnly();
                          }}
                          className="w-full accent-[#5eead4] cursor-pointer"
                        />
                      </div>
                    </>
                  )}

                  {disaster === 'earthquake' && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-[#d1d9d4]">Site Soil Amplification</span>
                        <span className="font-mono font-bold text-[#c9a64b] tabular-nums">
                          {soilAmp.toFixed(1)}×
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1.0}
                        max={1.8}
                        step={0.1}
                        value={soilAmp}
                        onChange={(e) => {
                          setSoilAmp(Number(e.target.value));
                          handleResetSimulationOnly();
                        }}
                        className="w-full accent-[#c9a64b] cursor-pointer"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Starting Baseline Readout Preview */}
              <div className="lg:col-span-5 bg-[#04100b] border border-emerald-900/70 rounded-xl p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="text-xs font-mono font-bold text-[#5eead4] uppercase tracking-wider">
                    Configured Starting Conditions ({initialMetrics.timeLabel})
                  </div>
                  <div className="text-xs text-[#9eb0a7]">
                    Region: <strong className="text-white">{activeZone.label}</strong> ({activeZone.feature})
                  </div>

                  <div className="space-y-2 pt-2 border-t border-emerald-900/50 text-xs">
                    {disaster === 'flood' && (
                      <>
                        <div className="flex justify-between">
                          <span className="text-[#9eb0a7]">Initial 1h Rain Rate</span>
                          <span className="font-mono font-bold text-[#5eead4] tabular-nums">{initialMetrics.rain1hMm} mm/h</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#9eb0a7]">Initial River Discharge</span>
                          <span className="font-mono font-bold text-[#e5c468] tabular-nums">{initialMetrics.dischargeM3s.toLocaleString()} m³/s</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#9eb0a7]">Initial Water Level</span>
                          <span className="font-mono font-bold text-white tabular-nums">{initialMetrics.waterLevelM.toFixed(2)} m</span>
                        </div>
                      </>
                    )}
                    {disaster === 'landslide' && (
                      <>
                        <div className="flex justify-between">
                          <span className="text-[#9eb0a7]">Initial Saturation</span>
                          <span className="font-mono font-bold text-[#e5c468] tabular-nums">{initialMetrics.soilSaturationPct}%</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#9eb0a7]">Stability Safety Factor</span>
                          <span className="font-mono font-bold text-[#5eead4] tabular-nums">{initialMetrics.slopeStabilityIndex}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#9eb0a7]">Slope Angle</span>
                          <span className="font-mono font-bold text-white tabular-nums">{slopeAngleDeg}°</span>
                        </div>
                      </>
                    )}
                    {disaster === 'earthquake' && (
                      <>
                        <div className="flex justify-between">
                          <span className="text-[#9eb0a7]">Ambient Background</span>
                          <span className="font-mono font-bold text-[#5eead4] tabular-nums">{initialMetrics.peakPgaG} g</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#9eb0a7]">Target Event Magnitude</span>
                          <span className="font-mono font-bold text-amber-300 tabular-nums">M {eqTargetMag.toFixed(1)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#9eb0a7]">Focal Depth</span>
                          <span className="font-mono font-bold text-white tabular-nums">{eqDepthKm} km</span>
                        </div>
                      </>
                    )}
                    {disaster === 'combined' && (
                      <>
                        <div className="flex justify-between">
                          <span className="text-[#9eb0a7]">Initial River Discharge</span>
                          <span className="font-mono font-bold text-[#5eead4] tabular-nums">{initialMetrics.dischargeM3s.toLocaleString()} m³/s</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#9eb0a7]">Initial Soil Moisture</span>
                          <span className="font-mono font-bold text-[#e5c468] tabular-nums">{initialMetrics.soilSaturationPct}%</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#9eb0a7]">Concurrent Shock Target</span>
                          <span className="font-mono font-bold text-amber-300 tabular-nums">M {eqTargetMag.toFixed(1)}</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setScreen(4)}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#c9a64b] hover:bg-[#d6b65e] text-[#04100b] font-bold text-xs cursor-pointer transition-colors"
                >
                  Continue to Simulation Stage &rarr;
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SCREEN 4 – START SIMULATION (ANIMATED STAGE + CONTROLS + LIVE MEASUREMENTS) */}
        {screen === 4 && (
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.15em] text-[#c9a64b]">
                  Screen 4 · Interactive Simulation Stage ({playback})
                </div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-white mt-0.5">
                  {scenarioDef.name} Simulation — {activeZone.label} (SIMULATED)
                </h2>
              </div>

              {/* Interactive Playback Controls */}
              <div className="flex flex-wrap items-center gap-2">
                {playback === 'IDLE' || playback === 'FINISHED' ? (
                  <button
                    type="button"
                    onClick={handleStartSimulation}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2dd4bf] hover:bg-[#5eead4] text-[#04100b] text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{playback === 'FINISHED' ? 'Replay Simulation' : 'Start Simulation'}</span>
                  </button>
                ) : playback === 'RUNNING' ? (
                  <button
                    type="button"
                    onClick={handlePause}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#c9a64b] hover:bg-[#d6b65e] text-[#04100b] text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    <span>Pause</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleResume}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2dd4bf] hover:bg-[#5eead4] text-[#04100b] text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Resume</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleResetSimulationOnly}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#04100b] hover:bg-[#0d281d] border border-emerald-900/80 text-xs font-semibold text-[#d1d9d4] cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#c9a64b]" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* Large Central Animated Disaster Visualization */}
            <SimulationStageCanvas
              disaster={disaster}
              playback={playback}
              metrics={currentMetrics}
              severity={severityAssessment.level}
              eqTargetMag={eqTargetMag}
              eqDepthKm={eqDepthKm}
              zoneLabel={activeZone.label}
              zoneDistrict={activeZone.district}
            />

            {/* Manual Timeline Scrubber + Live Updating Measurements */}
            <div className="bg-[#04100b] border border-emerald-900/70 rounded-xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <span className="font-mono text-[#9eb0a7]">
                  Timeline Control ({currentMetrics.timeLabel} · {Math.round(progressPct)}%)
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={2.5}
                  value={progressPct}
                  onChange={(e) => {
                    setPlayback('PAUSED');
                    setProgressPct(Number(e.target.value));
                  }}
                  aria-label="Simulation timeline progress"
                  className="sm:w-64 accent-[#c9a64b] cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-emerald-900/45">
                {disaster === 'flood' && (
                  <>
                    <div>
                      <div className="text-[11px] text-[#9eb0a7]">SIMULATED 24h Rain</div>
                      <div className="font-mono tabular-nums text-lg font-bold text-[#5eead4]">
                        {currentMetrics.rain24hMm.toFixed(1)} mm ({currentMetrics.rain1hMm.toFixed(1)} mm/h)
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#9eb0a7]">SIMULATED Discharge</div>
                      <div className="font-mono tabular-nums text-lg font-bold text-[#c9a64b]">
                        {currentMetrics.dischargeM3s.toLocaleString()} m³/s
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#9eb0a7]">SIMULATED Water Level</div>
                      <div className="font-mono tabular-nums text-lg font-bold text-white">
                        {currentMetrics.waterLevelM.toFixed(2)} m
                      </div>
                    </div>
                  </>
                )}

                {disaster === 'landslide' && (
                  <>
                    <div>
                      <div className="text-[11px] text-[#9eb0a7]">SIMULATED Soil Moisture</div>
                      <div className="font-mono tabular-nums text-lg font-bold text-[#c9a64b]">
                        {currentMetrics.soilSaturationPct}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#9eb0a7]">SIMULATED Safety Factor</div>
                      <div className="font-mono tabular-nums text-lg font-bold text-[#5eead4]">
                        {currentMetrics.slopeStabilityIndex}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#9eb0a7]">SIMULATED Slope Creep</div>
                      <div className="font-mono tabular-nums text-lg font-bold text-amber-300">
                        {currentMetrics.slopeSlipMm} mm
                      </div>
                    </div>
                  </>
                )}

                {disaster === 'earthquake' && (
                  <>
                    <div>
                      <div className="text-[11px] text-[#9eb0a7]">SIMULATED Peak PGA</div>
                      <div className="font-mono tabular-nums text-lg font-bold text-amber-300">
                        {currentMetrics.peakPgaG} g
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#9eb0a7]">SIMULATED Magnitude</div>
                      <div className="font-mono tabular-nums text-lg font-bold text-[#5eead4]">
                        {currentMetrics.eqOccurred ? `M ${eqTargetMag.toFixed(1)}` : 'Baseline'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#9eb0a7]">SIMULATED Felt Radius</div>
                      <div className="font-mono tabular-nums text-lg font-bold text-white">
                        {currentMetrics.feltRadiusKm} km
                      </div>
                    </div>
                  </>
                )}

                {disaster === 'combined' && (
                  <>
                    <div>
                      <div className="text-[11px] text-[#9eb0a7]">SIMULATED Discharge</div>
                      <div className="font-mono tabular-nums text-lg font-bold text-[#5eead4]">
                        {currentMetrics.dischargeM3s.toLocaleString()} m³/s
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#9eb0a7]">SIMULATED Slope Saturation</div>
                      <div className="font-mono tabular-nums text-lg font-bold text-[#c9a64b]">
                        {currentMetrics.soilSaturationPct}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#9eb0a7]">SIMULATED Tremor PGA</div>
                      <div className="font-mono tabular-nums text-lg font-bold text-amber-300">
                        {currentMetrics.peakPgaG} g
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* SCREEN 5 – SITUATION ASSESSMENT */}
        {screen === 5 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.15em] text-[#c9a64b]">
                  Screen 5 · Situation Assessment ({currentMetrics.timeLabel})
                </div>
                <h2 className="font-display text-xl font-bold text-white mt-1">
                  Simulated Severity Classification &amp; Progression Curve
                </h2>
              </div>
              <span className={`px-3 py-1 rounded border text-xs font-mono font-bold ${severityBadgeStyles[severityAssessment.level]}`}>
                {severityAssessment.level} (SIMULATED)
              </span>
            </div>

            {/* 4-Level Severity Ladder highlighting ONLY the matching evaluated tier */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {(['LOW', 'MODERATE', 'HIGH', 'SEVERE'] as SeverityLevel[]).map((tier) => {
                const isMatch = tier === severityAssessment.level;
                return (
                  <div
                    key={tier}
                    className={`rounded-xl p-3 border text-center transition-colors ${
                      isMatch
                        ? severityBadgeStyles[tier]
                        : 'bg-[#04100b] border-emerald-900/50 text-[#72877d] opacity-65'
                    }`}
                  >
                    <div className="font-mono text-xs font-bold tracking-wider">{tier}</div>
                    <div className="text-[10px] mt-0.5">{isMatch ? 'Active Evaluated Level' : 'Benchmark Tier'}</div>
                  </div>
                );
              })}
            </div>

            {/* Explanation + Focused Curve Chart */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <div className="lg:col-span-5 bg-[#04100b] border border-emerald-900/70 rounded-xl p-5 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#c9a64b] uppercase">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Why {severityAssessment.level} Was Reached</span>
                  </div>
                  <p className="text-xs text-[#d1d9d4] leading-relaxed">
                    {severityAssessment.rationale}
                  </p>
                </div>
                <div className="text-[11px] font-mono text-[#9eb0a7] pt-3 border-t border-emerald-900/50">
                  Evaluated at {Math.round(progressPct)}% simulation progress ({currentMetrics.timeLabel}).
                </div>
              </div>

              <div className="lg:col-span-7 bg-[#04100b] border border-emerald-900/70 rounded-xl p-4 h-[230px]">
                <Line data={chartCurve} options={chartOptions} />
              </div>
            </div>
          </div>
        )}

        {/* SCREEN 6 – AFFECTED AREA */}
        {screen === 6 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.15em] text-[#c9a64b]">
                  Screen 6 · Simulated Affected Area
                </div>
                <h2 className="font-display text-xl font-bold text-white mt-1">
                  Focused Impact Zone — {activeZone.label}
                </h2>
              </div>
              <span className={`px-2.5 py-1 rounded border text-[11px] font-mono font-bold ${severityBadgeStyles[severityAssessment.level]}`}>
                {severityAssessment.level} ZONE · SIMULATED
              </span>
            </div>

            <FocusedAffectedAreaMap
              disaster={disaster}
              zoneLabel={activeZone.label}
              district={activeZone.district}
              corridor={activeZone.corridor}
              coords={activeZone.coords}
              affectedRadiusKm={severityAssessment.affectedRadiusKm}
              severity={severityAssessment.level}
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
              <div className="bg-[#04100b] border border-emerald-900/70 rounded-xl p-3.5">
                <div className="text-[#9eb0a7] text-[11px]">Hypothetical District</div>
                <div className="font-semibold text-white mt-1">{activeZone.district} (SIMULATED)</div>
              </div>
              <div className="bg-[#04100b] border border-emerald-900/70 rounded-xl p-3.5">
                <div className="text-[#9eb0a7] text-[11px]">Estimated Impact Footprint</div>
                <div className="font-mono font-bold text-[#c9a64b] tabular-nums mt-1">
                  ~{severityAssessment.affectedRadiusKm} km radius
                </div>
              </div>
              <div className="bg-[#04100b] border border-emerald-900/70 rounded-xl p-3.5">
                <div className="text-[#9eb0a7] text-[11px]">Exposed Corridor Assets</div>
                <div className="text-[#d1d9d4] mt-1 leading-snug">{activeZone.exposedAssets}</div>
              </div>
            </div>
          </div>
        )}

        {/* SCREEN 7 – RESPONSE */}
        {screen === 7 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.15em] text-[#c9a64b]">
                  Screen 7 · Preparedness &amp; Response Actions
                </div>
                <h2 className="font-display text-xl font-bold text-white mt-1">
                  Simulated Response Checklist for {severityAssessment.level} {scenarioDef.name}
                </h2>
              </div>
              <span className="text-xs font-mono text-amber-200">SIMULATED PROTOCOLS</span>
            </div>

            <div className="bg-[#04100b] border border-emerald-900/70 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#5eead4]">
                <ShieldCheck className="w-4 h-4" />
                <span>Click each simulated action below to mark coordination check during your walkthrough:</span>
              </div>

              <div className="space-y-2.5">
                {recommendations.map((rec, idx) => {
                  const done = Boolean(checkedActions[idx]);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => toggleActionCheck(idx)}
                      className={`w-full text-left p-3.5 rounded-xl border transition-colors flex items-start gap-3 cursor-pointer ${
                        done
                          ? 'bg-[#0b261b] border-[#5eead4]/55 text-white'
                          : 'bg-[#071710] border-emerald-900/60 hover:border-[#c9a64b]/50 text-[#d1d9d4]'
                      }`}
                    >
                      <CheckCircle2
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          done ? 'text-[#5eead4]' : 'text-[#5b7065]'
                        }`}
                      />
                      <span className="text-xs sm:text-sm leading-relaxed">{rec}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* SCREEN 8 – FINAL REPORT */}
        {screen === 8 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.15em] text-[#c9a64b]">
                  Screen 8 · Final Simulation Report
                </div>
                <h2 className="font-display text-xl font-bold text-white mt-1">
                  Completed Simulation Summary — {scenarioDef.name}
                </h2>
              </div>
              <span className="px-2.5 py-1 rounded border border-amber-400/50 bg-[#2d1f07] text-amber-200 text-[10px] font-mono font-bold">
                ISOLATED SANDBOX REPORT
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
              <div className="bg-[#04100b] border border-emerald-900/70 rounded-xl p-4 space-y-1">
                <div className="text-[#9eb0a7]">Scenario &amp; Location</div>
                <div className="font-bold text-white text-sm">{scenarioDef.name}</div>
                <div className="text-[#5eead4]">{activeZone.label} (SIMULATED)</div>
              </div>
              <div className="bg-[#04100b] border border-emerald-900/70 rounded-xl p-4 space-y-1">
                <div className="text-[#9eb0a7]">Timeline Progression</div>
                <div className="font-mono font-bold text-white text-sm tabular-nums">
                  0% &rarr; {Math.round(progressPct)}% ({currentMetrics.timeLabel})
                </div>
                <div className="text-[#9eb0a7]">Final Status: {playback}</div>
              </div>
              <div className="bg-[#04100b] border border-emerald-900/70 rounded-xl p-4 space-y-1">
                <div className="text-[#9eb0a7]">Maximum Reached Severity</div>
                <div className="font-mono font-bold text-[#c9a64b] text-sm">
                  {maxSeverityReached} (SIMULATED)
                </div>
                <div className="text-[#9eb0a7]">Current Tier: {severityAssessment.level}</div>
              </div>
            </div>

            <div className="bg-[#04100b] border border-emerald-900/70 rounded-xl p-5 space-y-2.5">
              <div className="text-xs font-bold text-[#e5c468] uppercase tracking-wider">
                Summary of Key Recommendations (SIMULATED)
              </div>
              <ul className="text-xs text-[#d1d9d4] space-y-1.5 list-disc pl-4 leading-relaxed">
                {recommendations.map((rec, idx) => (
                  <li key={idx}>{rec}</li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleRunAnotherSimulation}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#c9a64b] hover:bg-[#d6b65e] text-[#04100b] font-bold text-xs cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Run Another Simulation</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('home')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#04100b] hover:bg-[#0d281d] border border-[#5eead4]/45 text-[#5eead4] font-semibold text-xs cursor-pointer transition-colors"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Return to Home</span>
              </button>
            </div>
          </div>
        )}

        {/* FOOTER NAVIGATION: PREVIOUS & NEXT BUTTONS (Hidden only where natural CTAs handle it cleanly, shown on 2..8) */}
        {screen > 1 && (
          <footer className="mt-6 pt-4 border-t border-emerald-900/60 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setScreen((s) => Math.max(1, s - 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#04100b] hover:bg-[#0c261b] border border-emerald-900/80 text-xs font-semibold text-[#d1d9d4] hover:text-white cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-4 h-4 text-[#5eead4]" />
              <span>Previous</span>
            </button>

            <span className="text-[11px] font-mono text-[#9eb0a7] hidden sm:inline">
              Use Previous / Next to control demonstration manually
            </span>

            {screen < TOTAL_SCREENS ? (
              <button
                type="button"
                onClick={() => setScreen((s) => Math.min(TOTAL_SCREENS, s + 1))}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#5eead4] hover:bg-[#2dd4bf] text-[#04100b] text-xs font-bold cursor-pointer transition-colors"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <span className="text-xs font-mono text-[#5eead4]">Simulation Complete</span>
            )}
          </footer>
        )}
      </main>
    </div>
  );
};
