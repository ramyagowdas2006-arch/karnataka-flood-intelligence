import React, { useMemo, useState } from 'react';
import { History, Activity, Waves, MapPin, ExternalLink } from 'lucide-react';
import { HistoricalFloodData } from './HistoricalFloodData';
import {
  VERIFIED_HISTORICAL_EARTHQUAKES,
  SEISMIC_SCIENTIFIC_CONTEXT,
} from '../data/earthquakeData';
import { KARNATAKA_DISTRICTS } from '../data/karnatakaDistricts';

export const HistoricalDataHub: React.FC = () => {
  const [section, setSection] = useState<'floods' | 'earthquakes'>('floods');

  const sortedSeismicHistory = useMemo(
    () => [...VERIFIED_HISTORICAL_EARTHQUAKES].sort((a, b) => b.epochMs - a.epochMs),
    []
  );

  // Authentic IS 1893:2016 Seismic Zoning district distribution
  const zoneIIIDistricts = useMemo(
    () =>
      KARNATAKA_DISTRICTS.filter((d) =>
        ['Uttara Kannada', 'Udupi', 'Dakshina Kannada', 'Vijayapura', 'Bidar', 'Belagavi', 'Kalaburagi'].includes(
          d.name
        )
      ),
    []
  );

  return (
    <div className="space-y-6">
      {/* Segmented Switcher */}
      <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
            <History className="w-4 h-4" />
            <span>Verified Historical Archive · Flood &amp; Seismic Records</span>
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">
            Karnataka Historical Disaster Records
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Past flood events and verified historical earthquakes are archived in separate scientific streams.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#060f1d] border border-cyan-500/20 self-start sm:self-auto">
          <button
            onClick={() => setSection('floods')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              section === 'floods'
                ? 'bg-cyan-500 text-slate-950 font-bold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Waves className="w-3.5 h-3.5" />
            <span>Historical Floods (2018–2024)</span>
          </button>
          <button
            onClick={() => setSection('earthquakes')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              section === 'earthquakes'
                ? 'bg-amber-400 text-slate-950 font-bold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Historical Earthquake Timeline</span>
          </button>
        </div>
      </div>

      {section === 'floods' ? (
        <HistoricalFloodData />
      ) : (
        <div className="space-y-6">
          {/* Chronological Verified Seismic Catalog Timeline */}
          <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <div>
                <h2 className="text-base font-bold text-white">
                  Historical Earthquake Timeline (NCS / KSNDMC / USGS Verified)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Chronological record of verified tremors inside Karnataka and nearby peninsular border zones.
                </p>
              </div>
              <span className="text-xs font-mono text-amber-300">
                {sortedSeismicHistory.length} verified records
              </span>
            </div>

            <div className="space-y-3">
              {sortedSeismicHistory.map((eq) => (
                <div
                  key={eq.id}
                  className="p-4 rounded-xl bg-[#071120] border border-slate-800 hover:border-amber-400/40 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-amber-300">
                        M {eq.magnitude.toFixed(1)} {eq.magType}
                      </span>
                      <span className="text-slate-600">·</span>
                      <span className="font-mono text-cyan-300 tabular-nums">{eq.timeIst}</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-400">{eq.source} ({eq.status})</span>
                    </div>
                    <div className="text-sm font-bold text-white">{eq.place}</div>
                    <div className="text-xs text-slate-400">
                      {eq.nearestTown} · {eq.nearestKarnatakaBorder}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-xs shrink-0">
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400">Coordinates</div>
                      <div className="font-mono tabular-nums text-slate-200">
                        {eq.latitude.toFixed(2)}°N, {eq.longitude.toFixed(2)}°E
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400">Depth</div>
                      <div className="font-mono tabular-nums text-white font-semibold">
                        {eq.depthKm} km
                      </div>
                    </div>
                    <a
                      href={eq.url}
                      target="_blank"
                      rel="noreferrer"
                      className="p-2 rounded-lg bg-[#0b1b30] hover:bg-[#132c4d] border border-cyan-500/20 text-cyan-300 transition-colors"
                      title="Open official event catalog reference"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* District-wise Geographical Seismic Analysis (IS 1893:2016) */}
          <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <MapPin className="w-4 h-4 text-cyan-400" />
              <span>District-Wise Geographical Seismic Zoning (IS 1893:2016)</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {SEISMIC_SCIENTIFIC_CONTEXT.zoneClassification.zoneII}{' '}
              {SEISMIC_SCIENTIFIC_CONTEXT.zoneClassification.zoneIII}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {zoneIIIDistricts.map((d) => (
                <div
                  key={d.id}
                  className="p-3 rounded-xl bg-[#071120] border border-amber-500/25 text-xs"
                >
                  <div className="font-bold text-white">{d.name}</div>
                  <div className="text-[11px] text-amber-300 mt-0.5">Zone III (Coastal / Border)</div>
                  <div className="text-[10px] font-mono text-slate-400 mt-1 tabular-nums">
                    {d.lat.toFixed(2)}°N, {d.lng.toFixed(2)}°E
                  </div>
                </div>
              ))}
            </div>
            <div className="text-xs text-slate-400 pt-2 border-t border-slate-800">
              {SEISMIC_SCIENTIFIC_CONTEXT.floodSeparationNotice.statement}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
