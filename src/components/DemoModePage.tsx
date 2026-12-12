import React, { useMemo, useState } from 'react';
import {
  FlaskConical,
  CloudRain,
  Activity,
  AlertTriangle,
  ShieldAlert,
  Radio,
  RotateCcw,
  Play,
  ArrowLeft,
  CheckCircle2,
  MapPin,
} from 'lucide-react';
import { DemoSimulationState } from '../types';
import { KARNATAKA_DISTRICTS, COASTAL_DISTRICTS } from '../data/karnatakaDistricts';
import { calculateRisk } from '../services/riskEngine';

interface DemoModePageProps {
  activeDemo: DemoSimulationState | null;
  onApplyDemo: (state: DemoSimulationState | null) => void;
  onNavigateTab: (tab: string) => void;
}

const SAMPLE_EQ_LOCATIONS = [
  { label: 'Near Vijayapura / Almatti Dam Zone (16.45°N, 75.85°E)', district: 'Vijayapura' },
  { label: 'Coastal Arabian Sea Shelf off Mangaluru (12.88°N, 74.55°E)', district: 'Dakshina Kannada' },
  { label: 'Chikkaballapura Seismic Cluster (13.48°N, 77.74°E)', district: 'Chikkaballapura' },
  { label: 'Bidar — Kalaburagi Deccan Margin (17.52°N, 77.12°E)', district: 'Kalaburagi' },
  { label: 'Kodagu Western Ghats Fault Line (12.40°N, 75.72°E)', district: 'Kodagu' },
  { label: 'Koyna — Belagavi Border Zone (16.75°N, 74.35°E)', district: 'Belagavi' },
];

export const DemoModePage: React.FC<DemoModePageProps> = ({
  activeDemo,
  onApplyDemo,
  onNavigateTab,
}) => {
  const [simMode, setSimMode] = useState<'flood' | 'earthquake'>(activeDemo?.mode || 'flood');

  // Flood Demo Controls
  const [floodDistrict, setFloodDistrict] = useState<string>(
    activeDemo?.mode === 'flood' ? activeDemo.district : 'Dakshina Kannada'
  );
  const [rain1h, setRain1h] = useState<number>(activeDemo?.rainfall1hMm ?? 42.0);
  const [rain6h, setRain6h] = useState<number>(activeDemo?.rainfall6hMm ?? 96.0);
  const [rain24h, setRain24h] = useState<number>(activeDemo?.rainfall24hMm ?? 198.0);
  const [waterLevel, setWaterLevel] = useState<number>(activeDemo?.waterLevelM ?? 10.6);
  const [discharge, setDischarge] = useState<number>(activeDemo?.dischargeM3s ?? 1950);

  // Earthquake Demo Controls
  const [eqMagnitude, setEqMagnitude] = useState<number>(activeDemo?.magnitude ?? 4.6);
  const [eqDepth, setEqDepth] = useState<number>(activeDemo?.depthKm ?? 12);
  const [eqLocationIdx, setEqLocationIdx] = useState<number>(0);

  // Live preview calculation for flood without triggering simulation until "Run Simulation"
  const floodPreview = useMemo(
    () => calculateRisk(rain1h, rain6h, rain24h, discharge, Math.max(0, discharge - 280), true),
    [rain1h, rain6h, rain24h, discharge]
  );

  const runFloodSimulation = () => {
    const assessment = calculateRisk(rain1h, rain6h, rain24h, discharge, Math.max(0, discharge - 280), true);
    const waterLevelCrossed = waterLevel >= 9.0;
    const thresholdCrossed =
      assessment.risk_level === 'HIGH' || assessment.risk_level === 'MODERATE' || waterLevelCrossed;

    const reasons: string[] = [];
    if (rain1h >= 35) reasons.push(`1h rainfall (${rain1h.toFixed(1)} mm) exceeded 35 mm/h torrential mark`);
    else if (rain1h >= 15) reasons.push(`1h rainfall (${rain1h.toFixed(1)} mm) exceeded 15 mm/h advisory mark`);
    if (rain24h >= 115.5) reasons.push(`24h rainfall (${rain24h.toFixed(1)} mm) exceeded IMD Very Heavy threshold (115.5 mm)`);
    else if (rain24h >= 64.5) reasons.push(`24h rainfall (${rain24h.toFixed(1)} mm) exceeded IMD Heavy threshold (64.5 mm)`);
    if (discharge >= 1800) reasons.push(`River discharge (${discharge.toLocaleString()} m³/s) breached Danger threshold (1,800 m³/s)`);
    else if (discharge >= 800) reasons.push(`River discharge (${discharge.toLocaleString()} m³/s) exceeded Warning threshold (800 m³/s)`);
    if (waterLevelCrossed) reasons.push(`River stage (${waterLevel.toFixed(1)} m) crossed local flood watch datum (9.0 m)`);

    const reasonText =
      reasons.length > 0
        ? reasons.join('; ') + '.'
        : `Simulated telemetry scored ${assessment.risk_score ?? 0}/100 (${assessment.risk_level}), remaining below emergency threshold.`;

    const isHigh = assessment.risk_level === 'HIGH' || discharge >= 1800 || rain24h >= 204.4;
    const timestamp = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST';

    onApplyDemo({
      active: true,
      mode: 'flood',
      thresholdCrossed,
      district: floodDistrict,
      headline: thresholdCrossed
        ? `DEMO ONLY: ${isHigh ? 'Red Flood Danger' : 'Moderate Flood Watch'} Simulated for ${floodDistrict}`
        : `DEMO ONLY: Routine Flood Check Below Alert Threshold (${floodDistrict})`,
      reason: reasonText,
      rainfall1hMm: rain1h,
      rainfall6hMm: rain6h,
      rainfall24hMm: rain24h,
      waterLevelM: waterLevel,
      dischargeM3s: discharge,
      floodRiskLevel: assessment.risk_level,
      floodRiskScore: assessment.risk_score,
      authorityAlert: {
        agency: `DDMA ${floodDistrict} & Karnataka State EOC (Simulated Dispatch)`,
        severity: isHigh ? 'RED FLOOD DANGER (DEMO ONLY)' : thresholdCrossed ? 'ORANGE FLOOD WATCH (DEMO ONLY)' : 'ROUTINE (DEMO ONLY)',
        message: thresholdCrossed
          ? `[DEMO ONLY — NOT SENT] Flood threshold triggered for ${floodDistrict}. Observed simulation: 24h rain ${rain24h.toFixed(1)} mm, stage ${waterLevel.toFixed(1)} m, discharge ${discharge.toLocaleString()} m³/s. Stage SDRF boats near low-lying riverbanks and verify upstream sluice releases.`
          : `[DEMO ONLY] Telemetry within seasonal absorption limits for ${floodDistrict}. Continue standard observation.`,
      },
      publicNotification: {
        channel: 'Simulated Citizen Broadcast / SMS Preview',
        headline: thresholdCrossed
          ? `DEMO ONLY: Flood Precaution Notice — ${floodDistrict}`
          : `DEMO ONLY: Normal Conditions — ${floodDistrict}`,
        message: thresholdCrossed
          ? `[DEMO ONLY — NOT BROADCAST] Heavy rain (${rain24h.toFixed(0)} mm/24h) and elevated river flow (${discharge.toLocaleString()} m³/s, level ${waterLevel.toFixed(1)} m) simulated in ${floodDistrict}. Avoid flooded causeways and riverbanks, keep emergency kit ready, and follow official KSDMA guidance.`
          : `[DEMO ONLY] Simulated rainfall and river gauges in ${floodDistrict} are below public warning thresholds.`,
      },
      simulatedAt: timestamp,
    });
  };

  const runEarthquakeSimulation = () => {
    const loc = SAMPLE_EQ_LOCATIONS[eqLocationIdx] || SAMPLE_EQ_LOCATIONS[0];
    const thresholdCrossed = eqMagnitude >= 3.5;
    const isStrong = eqMagnitude >= 4.5;
    const timestamp = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST';

    const reasonText = thresholdCrossed
      ? `Simulated seismic magnitude M ${eqMagnitude.toFixed(1)} at ${eqDepth} km depth exceeded presentation alert threshold (M 3.5).`
      : `Simulated micro-tremor M ${eqMagnitude.toFixed(1)} at ${eqDepth} km depth is below M 3.5 public advisory threshold.`;

    onApplyDemo({
      active: true,
      mode: 'earthquake',
      thresholdCrossed,
      district: loc.district,
      headline: thresholdCrossed
        ? `DEMO ONLY: M ${eqMagnitude.toFixed(1)} Seismic Alert Simulated (${loc.district})`
        : `DEMO ONLY: Minor Tremor Below Threshold (M ${eqMagnitude.toFixed(1)})`,
      reason: reasonText,
      magnitude: eqMagnitude,
      depthKm: eqDepth,
      locationLabel: loc.label,
      authorityAlert: {
        agency: `KSDMA Seismic Cell & DDMA ${loc.district} (Simulated Dispatch)`,
        severity: isStrong ? 'MAJOR SEISMIC ADVISORY (DEMO ONLY)' : thresholdCrossed ? 'SEISMIC WATCH (DEMO ONLY)' : 'MICRO-TREMOR LOG (DEMO ONLY)',
        message: thresholdCrossed
          ? `[DEMO ONLY — NOT SENT] Simulated M ${eqMagnitude.toFixed(1)} event (depth ${eqDepth} km) at ${loc.label}. Inspect critical masonry, dam piezometers, and bridge abutments across ${loc.district}.`
          : `[DEMO ONLY] Micro-event M ${eqMagnitude.toFixed(1)} logged near ${loc.district}; no emergency mobilization required.`,
      },
      publicNotification: {
        channel: 'Simulated Citizen Seismic Advisory Preview',
        headline: thresholdCrossed
          ? `DEMO ONLY: Seismic Safety Advisory — ${loc.district}`
          : `DEMO ONLY: Routine Seismic Notice — ${loc.district}`,
        message: thresholdCrossed
          ? `[DEMO ONLY — NOT BROADCAST] A simulated M ${eqMagnitude.toFixed(1)} tremor at ${eqDepth} km depth near ${loc.district} crossed demo thresholds. Practice Drop, Cover, and Hold On; move to open ground away from unstable walls after shaking stops, and monitor NCS/KSDMA updates.`
          : `[DEMO ONLY] Simulated tremor M ${eqMagnitude.toFixed(1)} is typically unfelt or minor; no action needed.`,
      },
      simulatedAt: timestamp,
    });
  };

  const handleReset = () => {
    onApplyDemo(null);
  };

  const applyFloodPreset = (preset: 'normal' | 'moderate' | 'extreme') => {
    if (preset === 'normal') {
      setRain1h(6.0);
      setRain6h(18.0);
      setRain24h(34.0);
      setWaterLevel(4.2);
      setDischarge(420);
    } else if (preset === 'moderate') {
      setRain1h(24.0);
      setRain6h(58.0);
      setRain24h(108.0);
      setWaterLevel(9.4);
      setDischarge(1180);
    } else {
      setRain1h(48.5);
      setRain6h(112.0);
      setRain24h(224.0);
      setWaterLevel(12.2);
      setDischarge(2480);
    }
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Unmistakable Permanent DEMO ONLY Header Banner */}
      <div className="rounded-2xl border border-amber-400/40 bg-amber-950/25 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[11px] font-mono font-bold tracking-wider">
              <FlaskConical className="w-3.5 h-3.5" />
              DEMO ONLY · SANDBOX SIMULATION
            </span>
            <span className="text-[11px] font-mono text-slate-300">
              Real CSVs, SQLite Records &amp; Live Alerts Never Modified
            </span>
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight">
            Presentation Simulation Mode
          </h1>
          <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
            Demonstrate flood and earthquake alert workflows safely for presentations. Crossed thresholds trigger a clearly stamped <strong className="text-amber-200">DEMO ONLY</strong> dashboard warning banner, sample authority dispatch, and public safety notification.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => onNavigateTab('overview')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#071526] hover:bg-[#0d223d] border border-cyan-500/25 text-xs font-semibold text-cyan-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Dashboard</span>
          </button>

          {activeDemo?.active && (
            <button
              onClick={handleReset}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-950/40 hover:bg-red-900/50 border border-red-400/40 text-xs font-semibold text-red-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Simulation</span>
            </button>
          )}
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setSimMode('flood')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
            simMode === 'flood'
              ? 'bg-[#2dd4bf]/15 border-[#2dd4bf]/50 text-[#5eead4]'
              : 'bg-[#071324] border-white/[0.08] text-slate-300 hover:text-white'
          }`}
        >
          <CloudRain className="w-4 h-4" />
          <span>Flood Threshold Simulation</span>
        </button>
        <button
          onClick={() => setSimMode('earthquake')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
            simMode === 'earthquake'
              ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
              : 'bg-[#071324] border-white/[0.08] text-slate-300 hover:text-white'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>Earthquake Alert Simulation</span>
        </button>
      </div>

      {/* Input Controls Panel */}
      {simMode === 'flood' ? (
        <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
            <div>
              <div className="text-xs font-mono text-[#5eead4] font-semibold">
                FLOOD SIMULATION CONTROLS · DEMO ONLY
              </div>
              <h2 className="text-base font-bold text-white mt-0.5">
                Adjust District, Rainfall &amp; River Parameters
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <button
                onClick={() => applyFloodPreset('normal')}
                className="px-2.5 py-1 rounded-lg bg-[#081526] hover:bg-[#0e2440] border border-white/10 text-slate-300 cursor-pointer"
              >
                Normal Preset
              </button>
              <button
                onClick={() => applyFloodPreset('moderate')}
                className="px-2.5 py-1 rounded-lg bg-amber-950/40 hover:bg-amber-900/50 border border-amber-400/30 text-amber-200 cursor-pointer"
              >
                Moderate Watch
              </button>
              <button
                onClick={() => applyFloodPreset('extreme')}
                className="px-2.5 py-1 rounded-lg bg-red-950/40 hover:bg-red-900/50 border border-red-400/30 text-red-200 cursor-pointer"
              >
                Extreme Flood Danger
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {/* District Selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 block">
                Target Karnataka District
              </label>
              <select
                value={floodDistrict}
                onChange={(e) => setFloodDistrict(e.target.value)}
                className="w-full bg-[#061120] border border-cyan-500/25 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#5eead4]"
              >
                {KARNATAKA_DISTRICTS.map((d) => (
                  <option key={d.id} value={d.name} className="bg-[#061120]">
                    {d.name} {COASTAL_DISTRICTS.includes(d.name) ? '(Coastal Priority)' : `(${d.division})`}
                  </option>
                ))}
              </select>
            </div>

            {/* 1h Rainfall */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300 font-semibold">1h Rainfall (mm)</span>
                <span className="font-mono font-bold text-[#5eead4] tabular-nums">{rain1h.toFixed(1)} mm</span>
              </div>
              <input
                type="range"
                min={0}
                max={90}
                step={0.5}
                value={rain1h}
                onChange={(e) => setRain1h(Number(e.target.value))}
                className="w-full accent-[#2dd4bf] cursor-pointer"
              />
              <div className="text-[10px] text-slate-400 font-mono">
                Advisory: 15 mm · Torrential: 35 mm · Severe: 65 mm
              </div>
            </div>

            {/* 6h Rainfall */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300 font-semibold">6h Rainfall (mm)</span>
                <span className="font-mono font-bold text-[#5eead4] tabular-nums">{rain6h.toFixed(1)} mm</span>
              </div>
              <input
                type="range"
                min={0}
                max={160}
                step={1}
                value={rain6h}
                onChange={(e) => setRain6h(Number(e.target.value))}
                className="w-full accent-[#2dd4bf] cursor-pointer"
              />
              <div className="text-[10px] text-slate-400 font-mono">
                Watch: 30 mm · Elevated: 65 mm · High: 115 mm
              </div>
            </div>

            {/* 24h Rainfall */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300 font-semibold">24h Rainfall (mm)</span>
                <span className="font-mono font-bold text-[#5eead4] tabular-nums">{rain24h.toFixed(1)} mm</span>
              </div>
              <input
                type="range"
                min={0}
                max={320}
                step={1}
                value={rain24h}
                onChange={(e) => setRain24h(Number(e.target.value))}
                className="w-full accent-[#2dd4bf] cursor-pointer"
              />
              <div className="text-[10px] text-slate-400 font-mono">
                Heavy: 64.5 mm · Very Heavy: 115.5 mm · Extreme: 204.4 mm
              </div>
            </div>

            {/* River Water Level */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300 font-semibold">River Water Level (m)</span>
                <span className="font-mono font-bold text-sky-300 tabular-nums">{waterLevel.toFixed(1)} m</span>
              </div>
              <input
                type="range"
                min={1}
                max={18}
                step={0.1}
                value={waterLevel}
                onChange={(e) => setWaterLevel(Number(e.target.value))}
                className="w-full accent-[#38bdf8] cursor-pointer"
              />
              <div className="text-[10px] text-slate-400 font-mono">
                Demo Flood Watch Datum: &ge; 9.0 m
              </div>
            </div>

            {/* River Discharge */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300 font-semibold">River Discharge (m³/s)</span>
                <span className="font-mono font-bold text-sky-300 tabular-nums">{discharge.toLocaleString()} m³/s</span>
              </div>
              <input
                type="range"
                min={100}
                max={4200}
                step={25}
                value={discharge}
                onChange={(e) => setDischarge(Number(e.target.value))}
                className="w-full accent-[#38bdf8] cursor-pointer"
              />
              <div className="text-[10px] text-slate-400 font-mono">
                Warning: 800 m³/s · Danger: 1,800 m³/s · Extreme: 3,500 m³/s
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-300">
              Preview Risk Score:{' '}
              <span className="font-mono font-bold text-white tabular-nums">
                {floodPreview.risk_score ?? 0}/100 ({floodPreview.risk_level})
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={handleReset}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#071324] hover:bg-[#0e223d] border border-white/10 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Simulation</span>
              </button>
              <button
                onClick={runFloodSimulation}
                className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#2dd4bf] to-[#38bdf8] hover:from-[#5eead4] hover:to-[#67e8f9] text-[#031017] text-xs font-bold cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Run Simulation (DEMO ONLY)</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="pb-4 border-b border-white/[0.08]">
            <div className="text-xs font-mono text-amber-300 font-semibold">
              EARTHQUAKE SIMULATION CONTROLS · DEMO ONLY
            </div>
            <h2 className="text-base font-bold text-white mt-0.5">
              Configure Sample Magnitude, Focal Depth &amp; Event Location
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Sample Location */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 block">
                Sample Event Location
              </label>
              <select
                value={eqLocationIdx}
                onChange={(e) => setEqLocationIdx(Number(e.target.value))}
                className="w-full bg-[#061120] border border-cyan-500/25 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#5eead4]"
              >
                {SAMPLE_EQ_LOCATIONS.map((loc, idx) => (
                  <option key={loc.label} value={idx} className="bg-[#061120]">
                    {loc.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Sample Magnitude */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300 font-semibold">Sample Magnitude (M)</span>
                <span className="font-mono font-bold text-amber-300 tabular-nums">
                  M {eqMagnitude.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={1.5}
                max={6.5}
                step={0.1}
                value={eqMagnitude}
                onChange={(e) => setEqMagnitude(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
              <div className="text-[10px] text-slate-400 font-mono">
                Demo Alert Threshold: &ge; M 3.5 · Major Advisory: &ge; M 4.5
              </div>
            </div>

            {/* Sample Depth */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300 font-semibold">Sample Focal Depth (km)</span>
                <span className="font-mono font-bold text-cyan-300 tabular-nums">{eqDepth} km</span>
              </div>
              <input
                type="range"
                min={5}
                max={60}
                step={1}
                value={eqDepth}
                onChange={(e) => setEqDepth(Number(e.target.value))}
                className="w-full accent-[#2dd4bf] cursor-pointer"
              />
              <div className="text-[10px] text-slate-400 font-mono">
                Shallow Crustal Focus: 5–25 km
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-400">
              Note: Earthquakes cannot be predicted; simulation demonstrates rapid detection alerts only.
            </div>
            <div className="flex items-center gap-2.5">
              <button
                onClick={handleReset}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#071324] hover:bg-[#0e223d] border border-white/10 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Simulation</span>
              </button>
              <button
                onClick={runEarthquakeSimulation}
                className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Run Simulation (DEMO ONLY)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active Simulation Output Cards — Every Output Explicitly Stamped DEMO ONLY */}
      {activeDemo?.active && (
        <div className="space-y-4">
          {/* 1. Dashboard Warning Status Confirmation */}
          <div
            className={`rounded-2xl p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              activeDemo.thresholdCrossed
                ? 'bg-red-950/30 border-red-400/40'
                : 'bg-emerald-950/25 border-emerald-400/30'
            }`}
          >
            <div className="flex items-start gap-3">
              {activeDemo.thresholdCrossed ? (
                <AlertTriangle className="w-5 h-5 text-red-300 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-mono font-bold">
                    DEMO ONLY
                  </span>
                  <span className="text-sm font-bold text-white">{activeDemo.headline}</span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  <strong>Reason for Alert:</strong> {activeDemo.reason}
                </p>
                <p className="text-[11px] font-mono text-slate-400">
                  Simulated at {activeDemo.simulatedAt} ·{' '}
                  {activeDemo.thresholdCrossed
                    ? 'Dashboard Warning Notification is now active on the Dashboard tab.'
                    : 'No warning banner triggered because threshold was not crossed.'}
                </p>
              </div>
            </div>

            <button
              onClick={() => onNavigateTab('overview')}
              className="shrink-0 px-4 py-2 rounded-xl bg-[#071526] hover:bg-[#0e233d] border border-cyan-400/35 text-xs font-semibold text-[#5eead4] cursor-pointer whitespace-nowrap"
            >
              Inspect on Dashboard &rarr;
            </button>
          </div>

          {/* Summary Grid: Affected District & Simulated Observation Values */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-[#5eead4]">
                  <MapPin className="w-4 h-4" />
                  Affected District
                </span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 font-bold">
                  DEMO ONLY
                </span>
              </div>
              <div className="text-xl font-bold text-white">{activeDemo.district}</div>
              {activeDemo.locationLabel && (
                <div className="text-xs text-slate-300">{activeDemo.locationLabel}</div>
              )}
            </div>

            <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-cyan-300">Simulated Observation Values</span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 font-bold">
                  DEMO ONLY
                </span>
              </div>
              {activeDemo.mode === 'flood' ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums pt-1">
                  <div>
                    <div className="text-slate-400 text-[10px]">1h Rain</div>
                    <div className="text-white font-bold">{activeDemo.rainfall1hMm?.toFixed(1)} mm</div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-[10px]">24h Rain</div>
                    <div className="text-white font-bold">{activeDemo.rainfall24hMm?.toFixed(1)} mm</div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-[10px]">Water Level</div>
                    <div className="text-sky-300 font-bold">{activeDemo.waterLevelM?.toFixed(1)} m</div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-[10px]">Discharge</div>
                    <div className="text-amber-300 font-bold">
                      {activeDemo.dischargeM3s?.toLocaleString()} m³/s
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums pt-1">
                  <div>
                    <div className="text-slate-400 text-[10px]">Magnitude</div>
                    <div className="text-amber-300 font-bold">M {activeDemo.magnitude?.toFixed(1)}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-[10px]">Focal Depth</div>
                    <div className="text-cyan-300 font-bold">{activeDemo.depthKm} km</div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-[10px]">Zone Status</div>
                    <div className="text-white font-bold">
                      {activeDemo.thresholdCrossed ? 'TRIGGERED' : 'BELOW LIMIT'}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 2 & 3. Sample Authority Alert & Sample Public Notification */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="glass-panel rounded-2xl p-5 space-y-2.5 border border-cyan-500/25">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <ShieldAlert className="w-4 h-4 text-[#5eead4]" />
                  <span>Sample Authority Alert</span>
                </div>
                <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-mono font-bold">
                  DEMO ONLY · NOT SENT
                </span>
              </div>
              <div className="text-[11px] font-mono text-cyan-300">
                Recipient: {activeDemo.authorityAlert.agency}
              </div>
              <div className="text-[11px] font-mono text-amber-300">
                Severity: {activeDemo.authorityAlert.severity}
              </div>
              <p className="text-xs text-slate-200 leading-relaxed bg-[#06101e] border border-white/[0.06] rounded-xl p-3">
                {activeDemo.authorityAlert.message}
              </p>
            </div>

            <div className="glass-panel rounded-2xl p-5 space-y-2.5 border border-cyan-500/25">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <Radio className="w-4 h-4 text-sky-300" />
                  <span>Sample Public Notification</span>
                </div>
                <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-mono font-bold">
                  DEMO ONLY · NOT BROADCAST
                </span>
              </div>
              <div className="text-[11px] font-mono text-sky-300">
                Channel: {activeDemo.publicNotification.channel}
              </div>
              <div className="text-xs font-bold text-white">
                {activeDemo.publicNotification.headline}
              </div>
              <p className="text-xs text-slate-200 leading-relaxed bg-[#06101e] border border-white/[0.06] rounded-xl p-3">
                {activeDemo.publicNotification.message}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
