import React, { useState, useMemo } from 'react';
import { CloudRain, Download, Search, Filter, AlertTriangle, ArrowUpDown } from 'lucide-react';
import { RainfallStation } from '../types';
import { matchesDistrictFilter } from '../data/karnatakaDistricts';

interface RainfallMonitoringProps {
  stations: RainfallStation[];
  selectedDistrict: string;
  onSelectDistrict: (district: string) => void;
}

export const RainfallMonitoring: React.FC<RainfallMonitoringProps> = ({
  stations,
  selectedDistrict,
  onSelectDistrict,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState<'rainfall_1h_mm' | 'rainfall_6h_mm' | 'rainfall_24h_mm' | 'station'>('rainfall_24h_mm');
  const [sortAsc, setSortAsc] = useState(false);

  const filteredStations = useMemo(() => {
    return stations
      .filter((s) => {
        if (!matchesDistrictFilter(s.district, selectedDistrict)) {
          return false;
        }
        if (searchTerm && !s.station.toLowerCase().includes(searchTerm.toLowerCase()) && !s.district.toLowerCase().includes(searchTerm.toLowerCase())) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const valA = a[sortField];
        const valB = b[sortField];
        if (typeof valA === 'string' && typeof valB === 'string') {
          return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        }
        const numA = (valA as number | null) ?? -1;
        const numB = (valB as number | null) ?? -1;
        return sortAsc ? numA - numB : numB - numA;
      });
  }, [stations, selectedDistrict, searchTerm, sortField, sortAsc]);

  // Statistics
  const maxRain24h = useMemo(() => {
    return Math.max(...stations.map((s) => s.rainfall_24h_mm ?? 0), 0);
  }, [stations]);

  const heavyRainCount = useMemo(() => {
    return stations.filter((s) => (s.rainfall_24h_mm ?? 0) >= 64.5).length;
  }, [stations]);

  const extremelyHeavyCount = useMemo(() => {
    return stations.filter((s) => (s.rainfall_24h_mm ?? 0) >= 115.5).length;
  }, [stations]);

  const exportCSV = () => {
    const headers = ['Station', 'District', 'Latitude', 'Longitude', 'Rainfall_1h_mm', 'Rainfall_6h_mm', 'Rainfall_24h_mm', 'Datetime', 'Status'];
    const rows = filteredStations.map((s) => [
      s.station,
      s.district,
      s.latitude,
      s.longitude,
      s.rainfall_1h_mm !== null ? s.rainfall_1h_mm : 'NA',
      s.rainfall_6h_mm !== null ? s.rainfall_6h_mm : 'NA',
      s.rainfall_24h_mm !== null ? s.rainfall_24h_mm : 'NA',
      s.datetime,
      s.status,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `karnataka_rainfall_telemetry_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Top Section Summary Banner */}
      <div className="bg-[#09172a] border border-[#1b314d] rounded-xl p-5 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-blue-400 uppercase tracking-wider">
              <CloudRain className="w-4 h-4 text-blue-400" />
              <span>Statewide Precipitation Telemetry</span>
            </div>
            <h2 className="text-xl font-bold text-white mt-1">
              Rainfall Monitoring &amp; Catchment Inundation Surveillance
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Calibrated rainfall records from KSNDMC automatic rain gauge baseline (<code className="text-sky-300 font-mono">data/rainfall.csv</code>).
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

          <div className="flex items-center gap-3">
            <button
              onClick={exportCSV}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0e223b] hover:bg-[#142c4a] border border-[#213d62] text-xs font-semibold text-slate-200 rounded-lg transition-colors shadow-sm"
            >
              <Download className="w-3.5 h-3.5 text-blue-400" />
              <span>Export Telemetry CSV</span>
            </button>
          </div>
        </div>

        {/* Quick KPI stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4 pt-4 border-t border-[#14273e]">
          <div className="bg-[#06111f] p-3 rounded-lg border border-[#162a42]">
            <div className="text-[11px] text-slate-400 uppercase font-semibold">Active Gauges</div>
            <div className="text-xl font-bold text-white font-mono mt-0.5">{filteredStations.length}</div>
            <div className="text-[10px] text-slate-400">Reporting within 1h</div>
          </div>
          <div className="bg-[#06111f] p-3 rounded-lg border border-[#162a42]">
            <div className="text-[11px] text-slate-400 uppercase font-semibold">Max 24h Precipitation</div>
            <div className="text-xl font-bold text-red-400 font-mono mt-0.5">{maxRain24h.toFixed(1)} mm</div>
            <div className="text-[10px] text-slate-400">Western Ghats peak</div>
          </div>
          <div className="bg-[#06111f] p-3 rounded-lg border border-[#162a42]">
            <div className="text-[11px] text-slate-400 uppercase font-semibold">Heavy Rain Gauges (&gt;64.5 mm)</div>
            <div className="text-xl font-bold text-amber-400 font-mono mt-0.5">{heavyRainCount}</div>
            <div className="text-[10px] text-slate-400">IMD Heavy benchmark</div>
          </div>
          <div className="bg-[#06111f] p-3 rounded-lg border border-[#162a42]">
            <div className="text-[11px] text-slate-400 uppercase font-semibold">Extremely Heavy (&gt;115.5 mm)</div>
            <div className="text-xl font-bold text-red-500 font-mono mt-0.5">{extremelyHeavyCount}</div>
            <div className="text-[10px] text-slate-400">Flash-flood threat stage</div>
          </div>
        </div>
      </div>

      {/* Top 8 Highest Rainfall Hyetograph Chart */}
      <div className="bg-[#09172a] border border-[#1b314d] rounded-xl p-5 shadow-md">
        <h3 className="text-sm font-bold text-white mb-1">
          Top Precipitation Stations (24-Hour Cumulative vs 1-Hour Intensity)
        </h3>
        <p className="text-xs text-slate-400 mb-4">
          Compares sustained catchment load against peak instantaneous cloudburst intensity.
        </p>

        <div className="space-y-3">
          {filteredStations.slice(0, 8).map((stn) => {
            const r24 = stn.rainfall_24h_mm ?? 0;
            const r1 = stn.rainfall_1h_mm;
            const pct24 = Math.min(100, (r24 / 250) * 100);
            const isDanger = r24 >= 115.5;

            return (
              <div key={stn.station} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white">{stn.station}</span>
                    <span className="text-[11px] text-slate-400">({stn.district})</span>
                    {isDanger && (
                      <span className="text-[10px] text-red-400 font-bold px-1.5 py-0.2 bg-red-950/60 rounded border border-red-500/30">
                        CRITICAL RUNOFF
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 font-mono">
                    <span className="text-slate-400">1h: <b className="text-slate-200">{r1 !== null ? `${r1.toFixed(1)} mm` : 'NA'}</b></span>
                    <span className="text-slate-400">24h: <b className={isDanger ? 'text-red-400' : 'text-amber-400'}>{stn.rainfall_24h_mm !== null ? `${stn.rainfall_24h_mm.toFixed(1)} mm` : 'NA'}</b></span>
                  </div>
                </div>

                {/* Dual bar representation */}
                <div className="h-2.5 w-full bg-[#06111f] rounded-full overflow-hidden flex">
                  <div
                    style={{ width: `${pct24}%` }}
                    className={`h-full rounded-full transition-all duration-300 ${
                      isDanger
                        ? 'bg-gradient-to-r from-amber-500 to-red-500'
                        : 'bg-gradient-to-r from-blue-500 to-cyan-400'
                    }`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Station Telemetry Data Table */}
      <div className="bg-[#09172a] border border-[#1b314d] rounded-xl overflow-hidden shadow-md">
        <div className="p-4 border-b border-[#172c44] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="text-sm font-bold text-white">Station Observation Records ({filteredStations.length})</div>

          <div className="flex items-center gap-3">
            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search station or district..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="bg-[#06111f] border border-[#1c3350] text-xs text-white pl-8 pr-3 py-1.5 rounded-lg focus:outline-none focus:border-blue-500 w-52"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#071322] text-slate-400 border-b border-[#182e49] uppercase tracking-wider font-semibold">
                <th
                  onClick={() => {
                    setSortField('station');
                    setSortAsc(!sortAsc);
                  }}
                  className="py-3 px-4 cursor-pointer hover:text-white"
                >
                  <div className="flex items-center gap-1">
                    <span>Station &bull; District</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th className="py-3 px-3">Coordinates</th>
                <th
                  onClick={() => {
                    setSortField('rainfall_1h_mm');
                    setSortAsc(!sortAsc);
                  }}
                  className="py-3 px-3 text-right cursor-pointer hover:text-white"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>1h Rain</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  onClick={() => {
                    setSortField('rainfall_6h_mm');
                    setSortAsc(!sortAsc);
                  }}
                  className="py-3 px-3 text-right cursor-pointer hover:text-white"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>6h Rain</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  onClick={() => {
                    setSortField('rainfall_24h_mm');
                    setSortAsc(!sortAsc);
                  }}
                  className="py-3 px-3 text-right cursor-pointer hover:text-white"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>24h Total</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th className="py-3 px-4 text-center">IMD Category</th>
                <th className="py-3 px-4">Observation Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#13273e]">
              {filteredStations.map((stn) => {
                const r24 = stn.rainfall_24h_mm;
                const isVeryHeavy = r24 !== null && r24 >= 115.5;
                const isHeavy = r24 !== null && r24 >= 64.5;
                const category = r24 === null
                  ? 'Unavailable'
                  : isVeryHeavy
                  ? 'Very Heavy'
                  : isHeavy
                  ? 'Heavy'
                  : r24 >= 35.5
                  ? 'Moderate'
                  : 'Normal';

                const categoryBadge = r24 === null
                  ? 'text-slate-400 bg-slate-800/40 border border-slate-600'
                  : isVeryHeavy
                  ? 'text-red-400 bg-red-950/50 border border-red-500/30'
                  : isHeavy
                  ? 'text-amber-400 bg-amber-950/50 border border-amber-500/30'
                  : 'text-slate-300 bg-slate-800/40';

                return (
                  <tr key={stn.station} className="hover:bg-[#0c1f36] transition-colors">
                    <td className="py-2.5 px-4 font-medium text-white">
                      <div>{stn.station}</div>
                      <div className="text-[11px] text-slate-400">{stn.district}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-400 text-[11px]">
                      {stn.latitude.toFixed(2)}°N, {stn.longitude.toFixed(2)}°E
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-200">
                      {stn.rainfall_1h_mm !== null ? `${stn.rainfall_1h_mm.toFixed(1)} mm` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-200">
                      {stn.rainfall_6h_mm !== null ? `${stn.rainfall_6h_mm.toFixed(1)} mm` : '—'}
                    </td>
                    <td className={`py-2.5 px-3 text-right font-mono font-bold ${
                      isVeryHeavy ? 'text-red-400' : isHeavy ? 'text-amber-400' : 'text-slate-200'
                    }`}>
                      {stn.rainfall_24h_mm !== null ? `${stn.rainfall_24h_mm.toFixed(1)} mm` : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-center">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${categoryBadge}`}>
                        {category}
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
