import React, { useState, useMemo } from 'react';
import { Waves, TrendingUp, TrendingDown, Minus, AlertCircle, ArrowUpRight, Droplet, Download } from 'lucide-react';
import { RiverStation } from '../types';
import { HOURLY_HYDROGRAPH_SERIES } from '../data/monitoringStations';
import { matchesDistrictFilter } from '../data/karnatakaDistricts';

interface RiverMonitoringProps {
  stations: RiverStation[];
  selectedDistrict: string;
}

export const RiverMonitoring: React.FC<RiverMonitoringProps> = ({
  stations,
  selectedDistrict,
}) => {
  const [selectedStationName, setSelectedStationName] = useState<string>('Kudachi');

  const filteredStations = useMemo(() => {
    return stations.filter((s) => {
      if (!matchesDistrictFilter(s.district, selectedDistrict)) {
        return false;
      }
      return true;
    });
  }, [stations, selectedDistrict]);

  const selectedStation = useMemo(() => {
    return stations.find((s) => s.station.toLowerCase() === selectedStationName.toLowerCase()) || stations[0];
  }, [stations, selectedStationName]);

  const dangerCount = useMemo(() => {
    return stations.filter((s) => s.discharge_m3s !== null && s.discharge_m3s >= s.danger_level_m3s).length;
  }, [stations]);

  const warningCount = useMemo(() => {
    return stations.filter((s) => s.discharge_m3s !== null && s.discharge_m3s >= s.warning_level_m3s && s.discharge_m3s < s.danger_level_m3s).length;
  }, [stations]);

  const risingCount = useMemo(() => {
    return stations.filter((s) => s.trend === 'RISING').length;
  }, [stations]);

  const exportRiverCSV = () => {
    const headers = ['Station', 'District', 'River', 'Basin', 'Discharge_m3s', 'Previous_Discharge_m3s', 'Warning_Level_m3s', 'Danger_Level_m3s', 'Trend', 'Datetime'];
    const rows = filteredStations.map((s) => [
      s.station,
      s.district,
      s.river,
      s.basin,
      s.discharge_m3s !== null ? s.discharge_m3s : 'NA',
      s.previous_discharge_m3s !== null ? s.previous_discharge_m3s : 'NA',
      s.warning_level_m3s,
      s.danger_level_m3s,
      s.trend,
      s.datetime,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `karnataka_river_discharge_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-[#09172a] border border-[#1b314d] rounded-xl p-5 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-sky-400 uppercase tracking-wider">
              <Waves className="w-4 h-4 text-sky-400" />
              <span>Hydrological Gauging Network</span>
            </div>
            <h2 className="text-xl font-bold text-white mt-1">
              River Discharge Surveillance &amp; Stage-Discharge Monitoring
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Hydrological cross-section records from Central Water Commission (CWC) baseline (<code className="text-sky-300 font-mono">data/river.csv</code> &amp; <code className="text-sky-300 font-mono">data/river_discharge.csv</code>).
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px] font-mono">
              <span className="px-2 py-0.5 rounded bg-blue-950/80 border border-blue-500/40 text-blue-300">
                STATUS: HISTORICAL (STATIC CSV)
              </span>
              <span className="text-slate-400">
                OBSERVATION: <strong className="text-slate-200">2026-10-29 08:30:00 IST</strong>
              </span>
              <span className="text-slate-400">
                FETCH: <strong className="text-slate-200">Filesystem Cache</strong>
              </span>
            </div>
          </div>

          <button
            onClick={exportRiverCSV}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0e223b] hover:bg-[#142c4a] border border-[#213d62] text-xs font-semibold text-slate-200 rounded-lg transition-colors shadow-sm self-start md:self-auto"
          >
            <Download className="w-3.5 h-3.5 text-sky-400" />
            <span>Export River CSV</span>
          </button>
        </div>

        {/* River Status Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4 pt-4 border-t border-[#14273e]">
          <div className="bg-[#06111f] p-3 rounded-lg border border-[#162a42]">
            <div className="text-[11px] text-slate-400 uppercase font-semibold">Active Gauges</div>
            <div className="text-xl font-bold text-white font-mono mt-0.5">{filteredStations.length}</div>
            <div className="text-[10px] text-slate-400">Reporting discharge flow</div>
          </div>
          <div className="bg-[#06111f] p-3 rounded-lg border border-[#162a42]">
            <div className="text-[11px] text-slate-400 uppercase font-semibold">Breaching Danger Level</div>
            <div className="text-xl font-bold text-red-400 font-mono mt-0.5">{dangerCount}</div>
            <div className="text-[10px] text-slate-400">Immediate inundation threat</div>
          </div>
          <div className="bg-[#06111f] p-3 rounded-lg border border-[#162a42]">
            <div className="text-[11px] text-slate-400 uppercase font-semibold">Above Warning Stage</div>
            <div className="text-xl font-bold text-amber-400 font-mono mt-0.5">{warningCount}</div>
            <div className="text-[10px] text-slate-400">Channel bank-full conditions</div>
          </div>
          <div className="bg-[#06111f] p-3 rounded-lg border border-[#162a42]">
            <div className="text-[11px] text-slate-400 uppercase font-semibold">Surging Inflow Trend</div>
            <div className="text-xl font-bold text-sky-400 font-mono mt-0.5">{risingCount}</div>
            <div className="text-[10px] text-slate-400">Gauges with rising rate (ΔQ)</div>
          </div>
        </div>
      </div>

      {/* Hydrograph Visualizer for Selected River Station */}
      <div className="bg-[#09172a] border border-[#1b314d] rounded-xl p-5 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#172c44]">
          <div>
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Hydrograph Analysis</div>
            <h3 className="text-base font-bold text-white mt-0.5">
              {selectedStation.station} Gauging Station &bull; River {selectedStation.river} ({selectedStation.district})
            </h3>
            <div className="text-xs text-slate-400 mt-0.5">
              Discharge Flow: <strong className="text-sky-300 font-mono">{selectedStation.discharge_m3s !== null ? `${selectedStation.discharge_m3s} m³/s` : 'Data Unavailable'}</strong> &bull;
              Warning: <span className="font-mono text-amber-300">{selectedStation.warning_level_m3s} m³/s</span> &bull;
              Danger: <span className="font-mono text-red-400">{selectedStation.danger_level_m3s} m³/s</span>
            </div>
          </div>

          {/* Station switcher pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs text-slate-400 font-medium">Select Station:</span>
            {['Kudachi', 'Gokak', 'Almatti', 'Bantwal', 'Bhagamandala', 'Deosugur'].map((name) => (
              <button
                key={name}
                onClick={() => setSelectedStationName(name)}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                  selectedStationName.toLowerCase() === name.toLowerCase()
                    ? 'bg-sky-600 text-white font-semibold'
                    : 'bg-[#0f233a] text-slate-300 hover:text-white'
                }`}
              >
                {name}
              </button>
            ))}
          </div>
        </div>

        {/* Hydrograph Chart Canvas Simulation */}
        <div className="mt-5 relative h-64 w-full bg-[#06111f] border border-[#162a42] rounded-lg p-4 flex flex-col justify-between">
          {/* Threshold lines */}
          <div className="absolute left-0 right-0 top-[28%] border-b border-dashed border-red-500/50 flex justify-between px-3 text-[10px] text-red-400 font-mono">
            <span>DANGER LEVEL THRESHOLD ({selectedStation.danger_level_m3s} m³/s)</span>
            <span>CRITICAL FLOOD STAGE</span>
          </div>
          <div className="absolute left-0 right-0 top-[52%] border-b border-dashed border-amber-500/50 flex justify-between px-3 text-[10px] text-amber-400 font-mono">
            <span>WARNING LEVEL THRESHOLD ({selectedStation.warning_level_m3s} m³/s)</span>
            <span>BANKFULL WARNING</span>
          </div>

          {/* Hydrograph Curves */}
          <div className="relative flex-1 flex items-end justify-between px-6 pt-6 pb-2">
            {HOURLY_HYDROGRAPH_SERIES.map((pt, idx) => {
              // Scale relative to 4000 m3/s max
              const heightPct = Math.min(95, Math.max(15, (pt.discharge_m3s / 4000) * 100));

              return (
                <div key={pt.hour} className="flex flex-col items-center gap-2 group z-10">
                  <div className="text-[10px] font-mono text-sky-300 font-bold opacity-80 group-hover:opacity-100">
                    {pt.discharge_m3s}
                  </div>
                  <div
                    style={{ height: `${heightPct}%` }}
                    className="w-10 bg-gradient-to-t from-sky-600 to-cyan-400 rounded-t-sm shadow-sm group-hover:brightness-125 transition-all"
                  />
                  <div className="text-[11px] font-mono text-slate-400">{pt.hour}</div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-between items-center text-[11px] text-slate-400 pt-2 border-t border-[#122236]">
            <span>Time Series: 12-Hour Hydrograph Discharge Evolution</span>
            <span className="font-mono text-emerald-400">Telemetry Feed: CWC Hydro-Informatics Portal</span>
          </div>
        </div>
      </div>

      {/* River Gauging Stations Table */}
      <div className="bg-[#09172a] border border-[#1b314d] rounded-xl overflow-hidden shadow-md">
        <div className="p-4 border-b border-[#172c44]">
          <h3 className="text-sm font-bold text-white">Karnataka River Gauging Cross-Sections ({filteredStations.length})</h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#071322] text-slate-400 border-b border-[#182e49] uppercase tracking-wider font-semibold">
                <th className="py-3 px-4">Station &bull; River</th>
                <th className="py-3 px-3">Basin</th>
                <th className="py-3 px-3">District</th>
                <th className="py-3 px-3 text-right">Discharge (m³/s)</th>
                <th className="py-3 px-3 text-right">Previous (m³/s)</th>
                <th className="py-3 px-3 text-center">Trend (ΔQ)</th>
                <th className="py-3 px-3 text-center">Warning / Danger</th>
                <th className="py-3 px-4">Observation Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#13273e]">
              {filteredStations.map((stn) => {
                const isDanger = stn.discharge_m3s !== null && stn.discharge_m3s >= stn.danger_level_m3s;
                const isWarning = stn.discharge_m3s !== null && stn.discharge_m3s >= stn.warning_level_m3s && !isDanger;

                return (
                  <tr
                    key={stn.station}
                    onClick={() => setSelectedStationName(stn.station)}
                    className="hover:bg-[#0c1f36] cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-4 font-medium text-white">
                      <div className="font-bold">{stn.station}</div>
                      <div className="text-[11px] text-sky-400">River {stn.river}</div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">{stn.basin}</td>
                    <td className="py-2.5 px-3 text-slate-400">{stn.district}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-sky-300">
                      {stn.discharge_m3s !== null ? stn.discharge_m3s.toFixed(1) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-400">
                      {stn.previous_discharge_m3s !== null ? stn.previous_discharge_m3s.toFixed(1) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold ${
                        stn.trend === 'RISING' ? 'text-red-400' : stn.trend === 'FALLING' ? 'text-emerald-400' : 'text-slate-400'
                      }`}>
                        {stn.trend === 'RISING' && <TrendingUp className="w-3.5 h-3.5" />}
                        {stn.trend === 'FALLING' && <TrendingDown className="w-3.5 h-3.5" />}
                        {stn.trend === 'STEADY' && <Minus className="w-3.5 h-3.5" />}
                        {stn.trend}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono text-[11px]">
                      <span className={isDanger ? 'text-red-400 font-bold' : isWarning ? 'text-amber-400 font-bold' : 'text-slate-400'}>
                        {stn.warning_level_m3s} / {stn.danger_level_m3s}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-400">
                      {stn.datetime}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
