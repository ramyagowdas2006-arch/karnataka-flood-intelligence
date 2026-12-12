import React, { useState } from 'react';
import { History, Calendar, Users, Droplets, AlertTriangle, ChevronRight, Newspaper } from 'lucide-react';
import { HISTORICAL_FLOOD_EVENTS } from '../data/historicalFloods';

const HISTORICAL_DISPATCH_NOTES: Record<string, { headline: string; agencyRef: string; context: string }> = {
  'karnataka-2019': {
    headline: 'Over 7.5 lakh evacuated across Krishna & Malnad basins as Almatti inflows surpass 5.7 lakh cusecs',
    agencyRef: 'KSDMA / CWC Situation Archive · Aug 2019',
    context:
      'Statewide situation dispatches recorded submergence across 1,000+ villages in Belagavi, Bagalkot, and coastal ghats with multi-agency NDRF/SDRF boat rescues.',
  },
  'kodagu-2018': {
    headline: 'Cloudburst & 120+ slope failures sever Madikeri–Mangaluru corridor; 51 relief camps activated',
    agencyRef: 'KSNDMC / GSI Post-Event Record · Aug 2018',
    context:
      'Bulletin logs tracked 850+ mm seven-day cumulative rainfall around Bhagamandala and Harangi, leading to road washouts and coordinated defence helicopter airlifts.',
  },
  'bengaluru-2022': {
    headline: 'Mahadevapura records 131.6 mm 24h peak; ORR, Bellandur & Varthur drainage corridors inundated',
    agencyRef: 'BBMP / KSNDMC Urban Hydrology Record · Sep 2022',
    context:
      'Emergency drainage briefings documented lake spillway backwaters across Bellandur–Varthur cascade channels and tractor-assisted evacuations along Outer Ring Road.',
  },
  'coastal-2021': {
    headline: 'Kali, Sharavathi & Netravati basins cross warning levels during spring high tide; NH-66 blocked',
    agencyRef: 'IMD / KSDMA Coastal Bulletin · Jul 2021',
    context:
      'Coastal news bulletins reported 35,000+ precautionary evacuations across Karwar, Honnavar, and Bhatkal following Kadra dam releases and Western Ghats mudslides.',
  },
};

export const HistoricalFloodData: React.FC = () => {
  const [selectedEventId, setSelectedEventId] = useState<string>(HISTORICAL_FLOOD_EVENTS[0].id);

  const selectedEvent = HISTORICAL_FLOOD_EVENTS.find((e) => e.id === selectedEventId) || HISTORICAL_FLOOD_EVENTS[0];
  const archiveDispatch = HISTORICAL_DISPATCH_NOTES[selectedEvent.id];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#071710] border border-emerald-900/50 rounded-2xl p-5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#c9a64b] uppercase tracking-wider mb-1">
          <History className="w-4 h-4 text-[#c9a64b]" />
          <span>Historical Records &amp; Media Archive (2018–2022)</span>
        </div>
        <h2 className="text-xl font-bold text-white tracking-tight">
          Karnataka Past Flood Events &amp; Impact Archive
        </h2>
        <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
          Verified historical flood disasters across Karnataka river basins, compiled from KSNDMC, CWC, and archival situation bulletins to contextualize present monitoring thresholds.
        </p>
      </div>

      {/* Main Grid: Event Selector on Left, Event Detail on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left Column: Event List */}
        <div className="space-y-3">
          {HISTORICAL_FLOOD_EVENTS.map((event) => {
            const isSelected = event.id === selectedEvent.id;
            return (
              <button
                key={event.id}
                type="button"
                onClick={() => setSelectedEventId(event.id)}
                className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#0b2318] border-[#5eead4]/60'
                    : 'bg-[#071710] border-emerald-900/45 hover:bg-[#091d14]'
                }`}
              >
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="flex items-center gap-1 font-mono text-[#5eead4] font-bold tabular-nums">
                    <Calendar className="w-3.5 h-3.5" />
                    {event.year}
                  </span>
                  <span className="text-[11px] truncate max-w-[180px]">{event.primaryBasin}</span>
                </div>
                <h3 className="text-sm font-bold text-white mt-1.5 leading-snug">
                  {event.title}
                </h3>
                <p className="text-xs text-slate-300 mt-1 line-clamp-2">
                  {event.impactSummary}
                </p>
                <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400 border-t border-emerald-900/35 pt-2">
                  <span className="tabular-nums">Districts Affected: {event.affectedDistricts.length}</span>
                  <span className="flex items-center gap-1 text-[#c9a64b] font-medium">
                    Inspect Record <ChevronRight className="w-3 h-3" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Column: Deep-Dive Event Dossier */}
        <div className="lg:col-span-2 bg-[#071710] border border-emerald-900/50 rounded-2xl p-6 space-y-5">
          <div>
            <div className="flex items-center justify-between flex-wrap gap-2 text-xs text-slate-400">
              <span className="font-mono text-[#c9a64b] font-semibold tabular-nums">
                {selectedEvent.dateRange}
              </span>
              <span>
                Primary Basin: <strong className="text-slate-200">{selectedEvent.primaryBasin}</strong>
              </span>
            </div>
            <h3 className="text-xl font-bold text-white mt-2 leading-tight">
              {selectedEvent.title}
            </h3>
            <p className="text-xs text-slate-300 mt-2 leading-relaxed">
              {selectedEvent.impactSummary}
            </p>
          </div>

          {/* Archival News & Situation Bulletin Summary */}
          {archiveDispatch && (
            <div className="bg-[#04100b] p-4 rounded-xl border border-emerald-900/45 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#c9a64b]">
                <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider">
                  <Newspaper className="w-3.5 h-3.5" />
                  <span>Historical News &amp; Situation Record</span>
                </span>
                <span className="font-mono text-slate-400">{archiveDispatch.agencyRef}</span>
              </div>
              <div className="text-xs font-semibold text-white">{archiveDispatch.headline}</div>
              <p className="text-xs text-slate-300 leading-relaxed">{archiveDispatch.context}</p>
            </div>
          )}

          {/* Key Hydrometeorological Metrics Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-4 border-t border-emerald-900/40">
            <div className="bg-[#04100b] p-3.5 rounded-xl border border-emerald-900/40">
              <div className="text-[11px] text-slate-400 uppercase font-semibold flex items-center gap-1.5">
                <Droplets className="w-3.5 h-3.5 text-[#5eead4]" /> Peak Discharge
              </div>
              <div className="text-xs font-semibold text-white mt-1.5 font-mono tabular-nums leading-snug">
                {selectedEvent.peakDischarge_cusecs}
              </div>
            </div>

            <div className="bg-[#04100b] p-3.5 rounded-xl border border-emerald-900/40">
              <div className="text-[11px] text-slate-400 uppercase font-semibold flex items-center gap-1.5">
                <Droplets className="w-3.5 h-3.5 text-emerald-400" /> Peak Rainfall Record
              </div>
              <div className="text-xs font-semibold text-emerald-300 mt-1.5 font-mono tabular-nums leading-snug">
                {selectedEvent.peakRainfall_mm}
              </div>
            </div>

            <div className="bg-[#04100b] p-3.5 rounded-xl border border-emerald-900/40">
              <div className="text-[11px] text-slate-400 uppercase font-semibold flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-amber-400" /> Impact &amp; Evacuations
              </div>
              <div className="text-xs font-semibold text-amber-300 mt-1.5 font-mono tabular-nums leading-snug">
                {selectedEvent.displacedCount} ({selectedEvent.casualties} recorded fatalities)
              </div>
            </div>
          </div>

          {/* Affected Districts List */}
          <div>
            <div className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
              Declared Flood-Hit Districts
            </div>
            <div className="text-xs text-slate-200 bg-[#04100b] px-3.5 py-2.5 rounded-xl border border-emerald-900/40 leading-relaxed">
              {selectedEvent.affectedDistricts.join(' · ')}
            </div>
          </div>

          {/* Hydrological Drivers */}
          <div>
            <div className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-[#c9a64b]" />
              <span>Hydrological Drivers &amp; Failure Mechanisms</span>
            </div>
            <div className="space-y-2 text-xs text-slate-300 bg-[#04100b] p-4 rounded-xl border border-emerald-900/40">
              {selectedEvent.keyFactors.map((factor, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <span className="text-[#5eead4] font-bold mt-0.5">&bull;</span>
                  <span>{factor}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
