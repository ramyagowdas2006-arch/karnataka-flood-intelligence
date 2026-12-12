import React, { useState } from 'react';
import { ShieldAlert, Sliders, AlertTriangle, ArrowRight, Gauge, CheckCircle2, RotateCcw } from 'lucide-react';
import { calculateRisk, RISK_THRESHOLDS } from '../services/riskEngine';
import { RainfallStation, RiverStation } from '../types';

interface FloodRiskAnalysisProps {
  rainfallStations: RainfallStation[];
  riverStations: RiverStation[];
}

export const FloodRiskAnalysis: React.FC<FloodRiskAnalysisProps> = ({
  rainfallStations,
  riverStations,
}) => {
  // Preset or manual simulation
  const [selectedStation, setSelectedStation] = useState<string>('Custom');
  const [rain1h, setRain1h] = useState<number>(38.5);
  const [rain6h, setRain6h] = useState<number>(84.2);
  const [rain24h, setRain24h] = useState<number>(174.0);
  const [discharge, setDischarge] = useState<number>(1180.0);
  const [prevDischarge, setPrevDischarge] = useState<number>(1040.0);
  const [riverConnected, setRiverConnected] = useState<boolean>(true);

  const handleStationChange = (stationName: string) => {
    setSelectedStation(stationName);
    if (stationName === 'Custom') return;

    const rain = rainfallStations.find((s) => s.station === stationName);
    const river = riverStations.find((s) => s.station === stationName);

    if (rain) {
      setRain1h(rain.rainfall_1h_mm ?? 0);
      setRain6h(rain.rainfall_6h_mm ?? 0);
      setRain24h(rain.rainfall_24h_mm ?? 0);
    }
    if (river && river.discharge_m3s !== null) {
      setDischarge(river.discharge_m3s);
      setPrevDischarge(river.previous_discharge_m3s ?? river.discharge_m3s);
      setRiverConnected(true);
    } else {
      setRiverConnected(false);
    }
  };

  const riskResult = calculateRisk(
    rain1h,
    rain6h,
    rain24h,
    riverConnected ? discharge : null,
    riverConnected ? prevDischarge : null,
    riverConnected
  );

  const resetToBenchmark = () => {
    setSelectedStation('Custom');
    setRain1h(25.0);
    setRain6h(50.0);
    setRain24h(90.0);
    setDischarge(850.0);
    setPrevDischarge(800.0);
    setRiverConnected(true);
  };

  const isHigh = riskResult.risk_level === 'HIGH';
  const isModerate = riskResult.risk_level === 'MODERATE';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#09172a] border border-[#1b314d] rounded-2xl p-5 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-cyan-400 uppercase tracking-wider mb-1">
              <Sliders className="w-4 h-4 text-cyan-400" />
              <span>Rule-Based Risk Screening</span>
            </div>
            <h1 className="text-xl font-bold text-white tracking-tight">
              Flood Risk Screening &amp; Sensitivity Analysis
            </h1>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
              Transparent, rule-based screening combining rainfall intensity and river water flow to assess flood threat levels. No fabricated ML claims.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={resetToBenchmark}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-[#0e223b] hover:bg-[#152e4e] text-slate-200 text-xs font-semibold rounded-xl border border-[#1e3859] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Values</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Form: Parameter Controls (7 cols) */}
        <div className="lg:col-span-7 bg-[#09172a] border border-[#1b314d] rounded-xl p-5 shadow-md space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-[#152a42]">
            <h3 className="text-sm font-bold text-white">Scenario Telemetry Inputs</h3>

            {/* Station Presets */}
            <select
              aria-label="Load telemetry from station"
              value={selectedStation}
              onChange={(e) => handleStationChange(e.target.value)}
              className="bg-[#06111f] border border-[#1d3552] text-xs text-slate-200 px-3 py-1 rounded-lg focus:outline-none focus:border-blue-500 font-medium"
            >
              <option value="Custom">Custom Simulation Controls</option>
              {rainfallStations.map((s) => (
                <option key={s.station} value={s.station}>
                  Preset: {s.station} ({s.district})
                </option>
              ))}
            </select>
          </div>

          {/* Slider 1: 1-Hour Rainfall */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-300 font-medium">1-Hour Instantaneous Rainfall (mm):</span>
              <span className="font-mono font-bold text-white bg-[#06111f] px-2 py-0.5 rounded border border-[#172d46]">
                {rain1h.toFixed(1)} mm
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="0.5"
              value={rain1h}
              onChange={(e) => {
                setSelectedStation('Custom');
                setRain1h(parseFloat(e.target.value));
              }}
              className="w-full accent-blue-500 bg-[#06111f] h-2 rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-400">
              <span>0 mm</span>
              <span>Low (&lt;15 mm)</span>
              <span>Mod (15–35 mm)</span>
              <span>High (&gt;35 mm)</span>
              <span>100 mm</span>
            </div>
          </div>

          {/* Slider 2: 6-Hour Rainfall */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-300 font-medium">6-Hour Cumulative Catchment Precipitation (mm):</span>
              <span className="font-mono font-bold text-white bg-[#06111f] px-2 py-0.5 rounded border border-[#172d46]">
                {rain6h.toFixed(1)} mm
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="200"
              step="1"
              value={rain6h}
              onChange={(e) => {
                setSelectedStation('Custom');
                setRain6h(parseFloat(e.target.value));
              }}
              className="w-full accent-cyan-500 bg-[#06111f] h-2 rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-400">
              <span>0 mm</span>
              <span>Low (&lt;30 mm)</span>
              <span>Mod (30–65 mm)</span>
              <span>High (&gt;65 mm)</span>
              <span>200 mm</span>
            </div>
          </div>

          {/* Slider 3: 24-Hour Rainfall */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-300 font-medium">24-Hour Cumulative Catchment Load (mm):</span>
              <span className="font-mono font-bold text-white bg-[#06111f] px-2 py-0.5 rounded border border-[#172d46]">
                {rain24h.toFixed(1)} mm
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="350"
              step="1"
              value={rain24h}
              onChange={(e) => {
                setSelectedStation('Custom');
                setRain24h(parseFloat(e.target.value));
              }}
              className="w-full accent-indigo-500 bg-[#06111f] h-2 rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-400">
              <span>0 mm</span>
              <span>Heavy (&gt;64.5 mm)</span>
              <span>Very Heavy (&gt;115.5 mm)</span>
              <span>Extreme (&gt;204.4 mm)</span>
              <span>350 mm</span>
            </div>
          </div>

          {/* River Discharge Switch & Controls */}
          <div className="pt-3 border-t border-[#152a42] space-y-4">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={riverConnected}
                  onChange={(e) => setRiverConnected(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-0 bg-[#06111f] border-slate-700"
                />
                <span>Include River Water Flow (m³/s)</span>
              </label>
              <span className="text-[11px] text-slate-400">
                {riverConnected ? '25% Weight' : 'Reallocated to Rainfall'}
              </span>
            </div>

            {riverConnected && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Current Flow:</span>
                    <span className="font-mono font-bold text-sky-300">{discharge.toFixed(0)} m³/s</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="5000"
                    step="25"
                    value={discharge}
                    onChange={(e) => setDischarge(parseFloat(e.target.value))}
                    className="w-full accent-sky-500 bg-[#06111f] h-2 rounded-lg cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>0</span>
                    <span>Warning (800)</span>
                    <span>Danger (1800)</span>
                    <span>5000</span>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Previous Flow (1h prior):</span>
                    <span className="font-mono font-bold text-slate-300">{prevDischarge.toFixed(0)} m³/s</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="5000"
                    step="25"
                    value={prevDischarge}
                    onChange={(e) => setPrevDischarge(parseFloat(e.target.value))}
                    className="w-full accent-slate-500 bg-[#06111f] h-2 rounded-lg cursor-pointer"
                  />
                  <div className="text-[10px] text-slate-400">
                    {discharge > prevDischarge ? (
                      <span className="text-red-400 font-semibold">Surge: +{(discharge - prevDischarge).toFixed(0)} m³/s (Penalty added)</span>
                    ) : (
                      <span className="text-emerald-400">Discharge receding / steady</span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Output: Real-Time Risk Scorecard (5 cols) */}
        <div className="lg:col-span-5 bg-[#09172a] border border-[#1b314d] rounded-xl p-5 shadow-md flex flex-col justify-between space-y-4">
          <div>
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Hydrological Composite Indicator
            </div>

            {/* Big Risk Banner */}
            <div className={`mt-3 p-5 rounded-xl border ${
              isHigh
                ? 'bg-red-950/50 border-red-500/50 text-red-200'
                : isModerate
                ? 'bg-amber-950/50 border-amber-500/50 text-amber-200'
                : 'bg-emerald-950/50 border-emerald-500/50 text-emerald-200'
            }`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider opacity-80">Computed Level</span>
                <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-black/30">
                  {riskResult.risk_level === 'HIGH' ? '⚠️ EVACUATION READINESS' : riskResult.risk_level === 'MODERATE' ? '⚡ ADVISORY STAGE' : '✅ NORMAL'}
                </span>
              </div>
              <div className="text-3xl font-extrabold mt-1 tracking-tight">
                {riskResult.risk_level}
              </div>
              <div className="text-sm font-mono mt-1 opacity-90">
                Composite Score: <strong>{riskResult.risk_score} / 100</strong>
              </div>
            </div>

            {/* Sub-Score Breakdown Table */}
            <div className="mt-4 bg-[#06111f] border border-[#172c44] rounded-lg p-3 text-xs space-y-2">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider pb-1 border-b border-[#13243a]">
                Contributing Risk Factors
              </div>
              <div className="flex justify-between items-center text-slate-300">
                <span>1-Hour Rainfall Intensity:</span>
                <span className="font-mono font-bold text-white">{riskResult.rainfall_1h_score ?? '—'} / 100</span>
              </div>
              <div className="flex justify-between items-center text-slate-300">
                <span>6-Hour Rain Accumulation:</span>
                <span className="font-mono font-bold text-white">{riskResult.rainfall_6h_score ?? '—'} / 100</span>
              </div>
              <div className="flex justify-between items-center text-slate-300">
                <span>24-Hour Catchment Load:</span>
                <span className="font-mono font-bold text-white">{riskResult.rainfall_24h_score ?? '—'} / 100</span>
              </div>
              <div className="flex justify-between items-center text-slate-300">
                <span>River Water Flow Rate:</span>
                <span className="font-mono font-bold text-sky-300">{riskResult.river_score !== null && riskResult.river_score !== undefined ? `${riskResult.river_score} / 100` : 'Not included'}</span>
              </div>
              {riskResult.surge_penalty ? (
                <div className="flex justify-between items-center text-red-400 font-medium pt-1 border-t border-[#13243a]">
                  <span>Rate-of-Rise Surge Penalty:</span>
                  <span className="font-mono font-bold">+{riskResult.surge_penalty}</span>
                </div>
              ) : null}
            </div>
          </div>

          {/* Standard Operating Procedure */}
          <div className="bg-[#071322] border border-[#193352] p-4 rounded-lg">
            <div className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-1">
              Standard Operating Procedure (SOP) Action
            </div>
            <p className="text-xs text-slate-200 leading-relaxed font-medium">
              {riskResult.recommended_action}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
