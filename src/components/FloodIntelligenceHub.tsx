import React, { useEffect, useMemo, useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import {
  Waves,
  Compass,
  Filter,
  History,
  Bell,
  ShieldAlert,
  Droplets,
} from 'lucide-react';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);
import { RainfallStation, RiverStation } from '../types';
import { KARNATAKA_DISTRICTS, COASTAL_DISTRICTS } from '../data/karnatakaDistricts';
import { calculateRisk } from '../services/riskEngine';
import { FloodRiskAnalysis } from './FloodRiskAnalysis';
import { RiverMonitoring } from './RiverMonitoring';
import { HistoricalFloodData } from './HistoricalFloodData';
import { backendApi, ReservoirSummary } from '../services/backendApi';

interface FloodIntelligenceHubProps {
  rainfallStations: RainfallStation[];
  riverStations: RiverStation[];
  selectedDistrict: string;
  onSelectDistrict: (district: string) => void;
  onNavigateTab: (tab: string) => void;
}

type FloodSubSection = 'overview' | 'rivers' | 'history';

export const FloodIntelligenceHub: React.FC<FloodIntelligenceHubProps> = ({
  rainfallStations,
  riverStations,
  selectedDistrict,
  onSelectDistrict,
  onNavigateTab,
}) => {
  const [activeSection, setActiveSection] = useState<FloodSubSection>('overview');
  const [divisionFilter, setDivisionFilter] = useState<string>('ALL');
  const [reservoirs, setReservoirs] = useState<ReservoirSummary[]>([]);
  const [reservoirsLoaded, setReservoirsLoaded] = useState(false);

  useEffect(() => {
    backendApi
      .getReservoirsSummary()
      .then((res) => setReservoirs(res.reservoirs || []))
      .catch(() => setReservoirs([]))
      .finally(() => setReservoirsLoaded(true));
  }, []);

  // District-wise computed assessment joining authentic district metadata with stations
  const districtAssessments = useMemo(() => {
    return KARNATAKA_DISTRICTS.map((dist) => {
      const rainStns = rainfallStations.filter(
        (s) => s.district.toLowerCase() === dist.name.toLowerCase()
      );
      const rivStns = riverStations.filter(
        (r) => r.district.toLowerCase() === dist.name.toLowerCase()
      );

      const peakRain24 = rainStns.reduce((max, s) => Math.max(max, s.rainfall_24h_mm ?? 0), 0);
      const peakRain1 = rainStns.reduce((max, s) => Math.max(max, s.rainfall_1h_mm ?? 0), 0);
      const peakRain6 = rainStns.reduce((max, s) => Math.max(max, s.rainfall_6h_mm ?? 0), 0);

      const peakRiver = rivStns.reduce(
        (best, r) => ((r.discharge_m3s ?? -1) > (best?.discharge_m3s ?? -1) ? r : best),
        null as RiverStation | null
      );

      const screened =
        rainStns.length > 0
          ? calculateRisk(
              peakRain1 || null,
              peakRain6 || null,
              peakRain24 || null,
              peakRiver?.discharge_m3s ?? null,
              peakRiver?.previous_discharge_m3s ?? null,
              Boolean(peakRiver && peakRiver.discharge_m3s !== null)
            )
          : null;

      return {
        district: dist,
        rainCount: rainStns.length,
        riverCount: rivStns.length,
        peakRain24,
        peakDischarge: peakRiver?.discharge_m3s ?? null,
        riverName: peakRiver?.river ?? '—',
        screenedScore: screened?.risk_score ?? Math.round(dist.vulnerabilityIndex * 100),
        screenedLevel: screened?.risk_level ?? dist.warningStatus,
      };
    });
  }, [rainfallStations, riverStations]);

  const coastalSummaries = useMemo(
    () =>
      districtAssessments.filter((d) =>
        COASTAL_DISTRICTS.some((c) => c.toLowerCase() === d.district.name.toLowerCase())
      ),
    [districtAssessments]
  );

  const filteredDistricts = useMemo(() => {
    if (divisionFilter === 'ALL') return districtAssessments;
    return districtAssessments.filter((d) => d.district.division === divisionFilter);
  }, [districtAssessments, divisionFilter]);

  const chartData = useMemo(() => {
    const top12 = [...districtAssessments]
      .sort((a, b) => b.screenedScore - a.screenedScore)
      .slice(0, 12);

    return {
      labels: top12.map((d) => d.district.name),
      datasets: [
        {
          label: 'Screening Risk Score (0-100)',
          data: top12.map((d) => d.screenedScore),
          backgroundColor: top12.map((d) =>
            d.screenedLevel === 'HIGH'
              ? 'rgba(239, 68, 68, 0.78)'
              : d.screenedLevel === 'MODERATE'
              ? 'rgba(245, 158, 11, 0.78)'
              : 'rgba(34, 211, 238, 0.75)'
          ),
          borderRadius: 6,
        },
        {
          label: 'Peak 24h Rainfall (mm)',
          data: top12.map((d) => d.peakRain24),
          backgroundColor: 'rgba(56, 189, 248, 0.42)',
          borderRadius: 6,
        },
      ],
    };
  }, [districtAssessments]);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header Banner + Consolidated In-Page Section Switcher */}
      <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
              <Waves className="w-4 h-4" />
              <span>FLOOD MONITORING &amp; HYDROLOGICAL ASSESSMENT</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight mt-1">
              Flood Monitoring — Rainfall, Rivers, Reservoirs &amp; Verified Warnings
            </h1>
            <p className="text-xs text-slate-300 mt-1 max-w-3xl leading-relaxed">
              Review flood risk across Karnataka&apos;s 31 districts, river water flow gauges (measured in m³/s — cubic metres of water flowing per second), major reservoir storage, past floods, and official verification alert workflows.
            </p>
          </div>

          <div className="text-[11px] bg-[#060f1d] border border-cyan-500/20 px-3.5 py-2.5 rounded-xl shrink-0 space-y-0.5">
            <div className="text-slate-400">
              Status: <span className="font-mono font-semibold text-amber-300">HISTORICAL BASELINE</span>
            </div>
            <div className="text-slate-400">
              Source: <span className="text-cyan-300">KSNDMC &amp; CWC CSV Datasets</span>
            </div>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/[0.08]">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'overview', label: 'Flood Risk & Coastal Overview', icon: ShieldAlert },
              { id: 'rivers', label: 'River Levels, Discharge & Reservoirs', icon: Waves },
              { id: 'history', label: 'Past Flood Records (2018–2024)', icon: History },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeSection === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveSection(tab.id as FloodSubSection)}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-cyan-500 text-slate-950 font-bold'
                      : 'bg-[#07131e] text-slate-300 hover:text-white border border-cyan-500/15'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <button
            onClick={() => onNavigateTab('alerts')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#07131e] hover:bg-[#0d2238] border border-cyan-500/25 text-xs font-semibold text-[#5eead4] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Open Smart Alert Centre</span>
          </button>
        </div>
      </div>

      {/* SECTION 1: OVERVIEW & DISTRICT RISK ASSESSMENT */}
      {activeSection === 'overview' && (
        <div className="space-y-6">
          {/* Plain-language threshold explanation */}
          <div className="glass-panel rounded-xl px-4 py-3 text-xs text-slate-300 flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <span><strong className="text-white">River Warning Level:</strong> 800 m³/s flow rate</span>
            <span className="text-slate-600">·</span>
            <span><strong className="text-white">River Danger Level:</strong> 1,800 m³/s flow rate</span>
            <span className="text-slate-600">·</span>
            <span><strong className="text-white">Heavy Rain Threshold:</strong> 64.5 mm in 24 hours</span>
          </div>

          {/* Coastal Karnataka Priority Surveillance Strip */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Compass className="w-4 h-4 text-cyan-400" />
                <span>Coastal District Monitoring (Arabian Sea &amp; Western Ghats Basins)</span>
              </h2>
              <span className="text-xs text-slate-400">Uttara Kannada · Udupi · Dakshina Kannada</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {coastalSummaries.map((item) => {
                const isSelected = selectedDistrict.toLowerCase() === item.district.name.toLowerCase();
                return (
                  <div
                    key={item.district.id}
                    onClick={() => onSelectDistrict(item.district.name)}
                    className={`glass-panel glass-panel-hover rounded-2xl p-5 cursor-pointer ${
                      isSelected ? 'border-cyan-400/60' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="text-sm font-bold text-white">{item.district.name}</div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          HQ: {item.district.headquarters} · Basin: {item.district.basin}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-mono font-bold ${
                          item.screenedLevel === 'HIGH'
                            ? 'text-red-400'
                            : item.screenedLevel === 'MODERATE'
                            ? 'text-amber-300'
                            : 'text-emerald-400'
                        }`}
                      >
                        {item.screenedLevel}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2 pt-3 border-t border-cyan-500/15 text-xs">
                      <div>
                        <div className="text-[11px] text-slate-400">Peak 24h Rain</div>
                        <div className="font-mono font-bold text-cyan-300 tabular-nums mt-0.5">
                          {item.peakRain24.toFixed(1)} mm
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">River Flow</div>
                        <div className="font-mono font-bold text-sky-300 tabular-nums mt-0.5">
                          {item.peakDischarge !== null ? `${item.peakDischarge} m³/s` : '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">Risk Index</div>
                        <div className="font-mono font-bold text-white tabular-nums mt-0.5">
                          {item.screenedScore}/100
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Risk Assessment Visualization Chart + District Table */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 glass-panel rounded-2xl p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">
                  District Risk Screening &amp; Rainfall Comparison
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Top 12 districts ranked by rule-based hydrological composite score
                </p>
              </div>
              <div className="h-[320px] mt-4">
                <Bar
                  data={chartData}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                      legend: {
                        labels: { color: '#cbd5e1', font: { size: 11 } },
                      },
                    },
                    scales: {
                      x: {
                        ticks: { color: '#94a3b8', font: { size: 10 } },
                        grid: { color: 'rgba(148, 163, 184, 0.08)' },
                      },
                      y: {
                        ticks: { color: '#94a3b8', font: { size: 10 } },
                        grid: { color: 'rgba(148, 163, 184, 0.08)' },
                      },
                    },
                  }}
                />
              </div>
            </div>

            {/* 31-District Assessment Table */}
            <div className="lg:col-span-7 glass-panel rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    District-Wise Flood Assessment Matrix ({filteredDistricts.length})
                  </h3>
                  <p className="text-xs text-slate-400">Click any row to filter surveillance scope</p>
                </div>
                <div className="flex items-center gap-1 bg-[#060f1d] border border-cyan-500/20 p-1 rounded-lg">
                  <Filter className="w-3 h-3 text-slate-400 ml-1" />
                  {['ALL', 'Coastal', 'Belagavi', 'Kalaburagi', 'Mysuru', 'Bengaluru'].map((div) => (
                    <button
                      key={div}
                      onClick={() => setDivisionFilter(div)}
                      className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                        divisionFilter === div
                          ? 'bg-cyan-500 text-slate-950 font-bold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {div}
                    </button>
                  ))}
                </div>
              </div>

              <div className="max-h-[320px] overflow-y-auto overflow-x-auto border border-slate-800/80 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[#071222] text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">District</th>
                      <th className="py-2.5 px-3 font-semibold">Basin</th>
                      <th className="py-2.5 px-3 font-semibold text-right">24h Peak Rain</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Peak Discharge</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {filteredDistricts.map((row) => {
                      const isSel = selectedDistrict.toLowerCase() === row.district.name.toLowerCase();
                      return (
                        <tr
                          key={row.district.id}
                          onClick={() => onSelectDistrict(row.district.name)}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-cyan-500/15' : 'hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="py-2.5 px-3 font-semibold text-white">
                            {row.district.name}
                            <span className="text-[10px] text-slate-400 font-normal ml-1.5">
                              ({row.district.division})
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-300">{row.district.basin}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-cyan-300">
                            {row.peakRain24 > 0 ? `${row.peakRain24.toFixed(1)} mm` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-sky-300">
                            {row.peakDischarge !== null ? `${row.peakDischarge} m³/s` : '—'}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono font-bold ${
                              row.screenedLevel === 'HIGH'
                                ? 'text-red-400'
                                : row.screenedLevel === 'MODERATE'
                                ? 'text-amber-300'
                                : 'text-emerald-400'
                            }`}
                          >
                            {row.screenedLevel}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Interactive Rule-Based Risk Screening Simulator */}
          <FloodRiskAnalysis rainfallStations={rainfallStations} riverStations={riverStations} />
        </div>
      )}

      {/* SECTION 2: RIVER GAUGES & RESERVOIRS */}
      {activeSection === 'rivers' && (
        <div className="space-y-6">
          <RiverMonitoring stations={riverStations} selectedDistrict={selectedDistrict} />

          {/* Reservoir Storage Status (from Backend CSV/SQLite when available) */}
          <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold text-cyan-300">
                  <Droplets className="w-4 h-4" />
                  <span>MAJOR KARNATAKA RESERVOIR STORAGE</span>
                </div>
                <h2 className="text-base font-bold text-white mt-0.5">
                  Dam Inflow, Outflow &amp; Storage Capacity (TMC ft)
                </h2>
                <p className="text-xs text-slate-400">
                  TMC = Thousand Million Cubic Feet. Live telemetry depends on KSNDMC / CWC SCADA feed; baseline dataset shown when available.
                </p>
              </div>
              <span className="text-[11px] font-mono font-semibold text-amber-300">
                {reservoirs.length > 0 ? 'HISTORICAL DATASET' : reservoirsLoaded ? 'UNAVAILABLE' : 'CHECKING...'}
              </span>
            </div>

            {reservoirs.length > 0 ? (
              <div className="overflow-x-auto border border-slate-800 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#06111f] text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3">Reservoir (District)</th>
                      <th className="py-2.5 px-3">River / Basin</th>
                      <th className="py-2.5 px-3 text-right">Storage</th>
                      <th className="py-2.5 px-3 text-right">Fill %</th>
                      <th className="py-2.5 px-3 text-right">Inflow / Outflow (cusecs)</th>
                      <th className="py-2.5 px-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {reservoirs.map((res) => (
                      <tr key={res.reservoir} className="hover:bg-slate-800/35">
                        <td className="py-2.5 px-3 font-semibold text-white">
                          {res.reservoir}{' '}
                          <span className="text-slate-400 font-normal">({res.district})</span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-300">
                          {res.river} · {res.basin}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-cyan-300">
                          {res.current_tmc} / {res.capacity_tmc} TMC
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-white font-semibold">
                          {res.storage_pct}%
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                          +{res.inflow_cusecs} / -{res.outflow_cusecs}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-amber-300 font-semibold">
                          {res.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-[#071120] border border-slate-800 text-xs text-slate-300">
                Reservoir live SCADA feed is currently <strong className="text-amber-300">UNAVAILABLE</strong>. Connect official KSNDMC / CWC reservoir APIs to display live inflow and storage gates.
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: HISTORICAL FLOOD RECORDS */}
      {activeSection === 'history' && <HistoricalFloodData />}
    </div>
  );
};
