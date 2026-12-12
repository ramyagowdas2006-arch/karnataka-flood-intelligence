import React, { useEffect, useState } from 'react';
import { PhoneCall, ShieldCheck, Waves, Activity, HelpCircle, MessageSquarePlus, MapPin, Clock, Radio } from 'lucide-react';
import { KARNATAKA_DISTRICTS } from '../data/karnatakaDistricts';
import { fetchLiveDistrictWeather, BackendWeatherObs } from '../services/backendApi';

interface CommunityReport {
  id: string;
  district: string;
  category: 'Waterlogging' | 'Heavy Rain' | 'River Swell' | 'Felt Tremor';
  note: string;
  submittedAt: string;
}

const COMMUNITY_STORAGE_KEY = 'kdi_community_observations_v1';

export interface OfficialHelplineEntry {
  number: string;
  telHref: string;
  agency: string;
  note: string;
  availability: string;
  category: 'Emergency' | 'Disaster Control' | 'Weather Helpdesk' | 'Rescue';
}

export const KARNATAKA_OFFICIAL_HELPLINES: OfficialHelplineEntry[] = [
  {
    number: '112',
    telHref: 'tel:112',
    agency: 'Unified Emergency Response (ERSS)',
    note: 'Police, Fire & Immediate Disaster Rescue across Karnataka',
    availability: '24x7 Active Desk',
    category: 'Emergency',
  },
  {
    number: '1070',
    telHref: 'tel:1070',
    agency: 'KSDMA State Emergency Operations Centre',
    note: 'Statewide Flood, Landslide & Disaster Control Room (Bengaluru)',
    availability: '24x7 Active Desk',
    category: 'Disaster Control',
  },
  {
    number: '1077',
    telHref: 'tel:1077',
    agency: 'District Emergency Operations Centre (DEOC)',
    note: 'Toll-Free District Collector Flood & Relief Desk (All 31 Districts)',
    availability: '24x7 Active Desk',
    category: 'Disaster Control',
  },
  {
    number: '080-67355000',
    telHref: 'tel:08067355000',
    agency: 'KSNDMC Varuna Mitra Helpdesk',
    note: 'Interactive Weather, Heavy Rainfall & Hydrological Forecast Desk',
    availability: '24x7 Active Desk',
    category: 'Weather Helpdesk',
  },
  {
    number: '9243345433',
    telHref: 'tel:9243345433',
    agency: 'KSNDMC Varuna Mitra Toll Helpline',
    note: 'Citizen Rain Gauge, Waterlogging & Taluk Weather Support',
    availability: '24x7 Active Desk',
    category: 'Weather Helpdesk',
  },
  {
    number: '108',
    telHref: 'tel:108',
    agency: 'Arogya Kavacha Ambulance & Trauma',
    note: '24x7 Medical Evacuation & Flood Injury Response',
    availability: '24x7 Active Desk',
    category: 'Rescue',
  },
  {
    number: '101',
    telHref: 'tel:101',
    agency: 'Karnataka Fire & Emergency Services',
    note: 'Boat Rescue, Structural Collapse & Flash Flood Extraction',
    availability: '24x7 Active Desk',
    category: 'Rescue',
  },
];

export const CommunityPublicInfo: React.FC = () => {
  const [selectedDist, setSelectedDist] = useState('Udupi');
  const [weather, setWeather] = useState<BackendWeatherObs | null>(null);
  const [category, setCategory] = useState<CommunityReport['category']>('Heavy Rain');
  const [note, setNote] = useState('');
  const [istClock, setIstClock] = useState<string>(() =>
    new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  );
  const [reports, setReports] = useState<CommunityReport[]>(() => {
    try {
      const saved = localStorage.getItem(COMMUNITY_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CommunityReport[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const id = setInterval(() => {
      setIstClock(
        new Date().toLocaleString('en-IN', {
          timeZone: 'Asia/Kolkata',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const d = KARNATAKA_DISTRICTS.find((x) => x.name === selectedDist) || KARNATAKA_DISTRICTS[0];
    fetchLiveDistrictWeather(d.name, d.lat, d.lng).then(setWeather);
  }, [selectedDist]);

  const handleSubmitReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    const entry: CommunityReport = {
      id: `OBS-${Date.now().toString().slice(-5)}`,
      district: selectedDist,
      category,
      note: note.trim(),
      submittedAt: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST',
    };
    const next = [entry, ...reports].slice(0, 12);
    setReports(next);
    setNote('');
    try {
      localStorage.setItem(COMMUNITY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage limits
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Verified Real-Time Emergency & Weather Help Center Numbers */}
      <section className="rounded-2xl bg-[#071710] border border-emerald-900/50 p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-emerald-900/40">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#c9a64b] tracking-wider uppercase">
              <Radio className="w-3.5 h-3.5 text-[#5eead4]" />
              <span>Verified Karnataka Help Centers (24x7 Operations)</span>
            </div>
            <h2 className="font-display text-xl font-bold text-white mt-1">
              Real-Time Emergency &amp; Varuna Mitra Helpline Directory
            </h2>
          </div>
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#04100b] border border-emerald-900/50 text-xs">
            <Clock className="w-3.5 h-3.5 text-[#5eead4] shrink-0" />
            <span className="text-slate-300">Karnataka Desk Time:</span>
            <span className="font-mono font-semibold text-white tabular-nums">{istClock} IST</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {KARNATAKA_OFFICIAL_HELPLINES.map((h) => (
            <a
              key={h.number}
              href={h.telHref}
              className="group p-4 rounded-xl bg-[#04100b] border border-emerald-900/45 hover:border-[#5eead4]/50 transition-colors flex flex-col justify-between gap-2"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>{h.category}</span>
                  <span className="text-[#5eead4] font-medium">{h.availability}</span>
                </div>
                <div className="flex items-center gap-2 text-[#c9a64b] group-hover:text-[#5eead4] font-mono text-xl font-bold tabular-nums transition-colors">
                  <PhoneCall className="w-4 h-4 shrink-0" />
                  <span>{h.number}</span>
                </div>
                <div className="text-xs font-semibold text-white leading-snug">{h.agency}</div>
              </div>
              <div className="text-[11px] text-slate-400 leading-relaxed pt-1 border-t border-emerald-900/30">
                {h.note}
              </div>
            </a>
          ))}
        </div>

        <div className="text-xs text-slate-300 pt-2 border-t border-emerald-900/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            KSNDMC Headquarters: Major Sandeep Unnikrishnan Road, Attur Layout, Yelahanka, Bengaluru - 560 064
          </span>
          <span className="text-slate-400 font-mono text-[11px]">
            Director@ksndmc.org · dmc.kar@gmail.com
          </span>
        </div>
      </section>

      {/* Flood & Earthquake Public Safety Guidelines */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#071710] border border-emerald-900/45 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#5eead4]">
            <Waves className="w-4 h-4" />
            <span>Flood &amp; Heavy Rain Safety Guidelines</span>
          </div>
          <ul className="text-xs text-slate-300 space-y-2 leading-relaxed list-disc pl-4">
            <li>Never walk, swim, or drive through flooded streets, overflowing causeways, or submerged bridges.</li>
            <li>Keep emergency torches, clean drinking water, essential medicines, and documents waterproofed.</li>
            <li>Turn off main electrical switches and gas valves if floodwater approaches your floor level.</li>
            <li>Follow evacuation orders issued by your District Disaster Management Authority (DEOC 1077).</li>
          </ul>
        </div>

        <div className="rounded-2xl bg-[#071710] border border-emerald-900/45 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#c9a64b]">
            <Activity className="w-4 h-4" />
            <span>Earthquake Safety Guidelines</span>
          </div>
          <ul className="text-xs text-slate-300 space-y-2 leading-relaxed list-disc pl-4">
            <li>Remember <strong>Drop, Cover, and Hold On</strong> beneath sturdy furniture away from glass or shelves.</li>
            <li>Never use elevators during or immediately after seismic shaking.</li>
            <li>Move calmly to an open ground clear of buildings, overhead cables, and trees once shaking stops.</li>
            <li>Rely only on official NCS and KSNDMC advisories—no system can predict exact earthquake timing.</li>
          </ul>
        </div>
      </section>

      {/* District Weather Info + Community Observation Reporting */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-2xl bg-[#071710] border border-emerald-900/45 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <MapPin className="w-4 h-4 text-[#5eead4]" />
              <span>District Weather Check</span>
            </div>
            <select
              value={selectedDist}
              onChange={(e) => setSelectedDist(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-[#04100b] border border-emerald-900/60 text-xs text-white focus:outline-none focus:border-[#5eead4]"
            >
              {KARNATAKA_DISTRICTS.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#04100b] border border-emerald-900/40">
              <div className="text-slate-400">Temperature</div>
              <div className="text-lg font-mono font-bold text-white tabular-nums mt-0.5">
                {weather?.temperature_c !== null && weather?.temperature_c !== undefined
                  ? `${weather.temperature_c.toFixed(1)} °C`
                  : 'Unavailable'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#04100b] border border-emerald-900/40">
              <div className="text-slate-400">Humidity</div>
              <div className="text-lg font-mono font-bold text-white tabular-nums mt-0.5">
                {weather?.humidity_pct !== null && weather?.humidity_pct !== undefined
                  ? `${weather.humidity_pct}%`
                  : 'Unavailable'}
              </div>
            </div>
          </div>

          <div className="text-[11px] text-slate-400">
            {weather ? `Source: ${weather.provider} · ${weather.observed_at}` : 'Weather feed currently unavailable'}
          </div>

          <div className="pt-3 border-t border-emerald-900/40 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#6ee7b7]">
              <HelpCircle className="w-4 h-4" />
              <span>Project Support &amp; Technical Help</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              For academic inquiries, sensor onboarding, or platform feedback (separate from emergency rescue), contact the Platform Support Desk at <code>support@karnataka-disaster.gov.in</code>.
            </p>
          </div>
        </div>

        {/* Community Observation Reporting */}
        <div className="lg:col-span-7 rounded-2xl bg-[#071710] border border-emerald-900/45 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <MessageSquarePlus className="w-4 h-4 text-[#5eead4]" />
              <span>Community Field Observation Log</span>
            </div>
            <span className="text-[11px] font-mono text-amber-300">Local Citizen Record</span>
          </div>

          <form onSubmit={handleSubmitReport} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={selectedDist}
                onChange={(e) => setSelectedDist(e.target.value)}
                className="px-3 py-2 rounded-lg bg-[#04100b] border border-emerald-900/60 text-xs text-white focus:outline-none focus:border-[#5eead4]"
              >
                {KARNATAKA_DISTRICTS.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CommunityReport['category'])}
                className="px-3 py-2 rounded-lg bg-[#04100b] border border-emerald-900/60 text-xs text-white focus:outline-none focus:border-[#5eead4]"
              >
                <option value="Heavy Rain">Heavy Rain</option>
                <option value="Waterlogging">Local Waterlogging</option>
                <option value="River Swell">River Level Swell</option>
                <option value="Felt Tremor">Felt Ground Tremor</option>
              </select>
            </div>

            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Describe local environmental observation (e.g., street drainage depth, rain intensity)..."
              className="w-full px-3 py-2 rounded-lg bg-[#04100b] border border-emerald-900/60 text-xs text-white focus:outline-none focus:border-[#5eead4]"
            />

            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#5eead4] hover:bg-[#2dd4bf] text-[#04100b] font-semibold text-xs cursor-pointer transition-colors"
            >
              Save Local Observation
            </button>
          </form>

          {reports.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-emerald-900/40 max-h-[180px] overflow-y-auto">
              {reports.map((r) => (
                <div key={r.id} className="p-2.5 rounded-lg bg-[#04100b] border border-emerald-900/40 text-xs">
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span className="text-white font-semibold">
                      {r.district} · {r.category}
                    </span>
                    <span className="tabular-nums">{r.submittedAt}</span>
                  </div>
                  <p className="text-slate-300 mt-1">{r.note}</p>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-[#5eead4] shrink-0" />
            <span>Community submissions are stored locally for situational awareness and do not trigger official emergency alerts.</span>
          </div>
        </div>
      </section>
    </div>
  );
};
