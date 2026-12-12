import React, { useState } from 'react';
import { CloudSun, Wind, Droplets, AlertTriangle, Compass, ShieldAlert } from 'lucide-react';
import { WEATHER_BULLETINS } from '../data/weatherForecasts';

interface WeatherForecastsProps {
  selectedDistrict: string;
}

export const WeatherForecasts: React.FC<WeatherForecastsProps> = ({
  selectedDistrict,
}) => {
  const [filterAlert, setFilterAlert] = useState<string>('ALL');

  const filteredBulletins = WEATHER_BULLETINS.filter((b) => {
    if (selectedDistrict !== 'All districts' && b.district.toLowerCase() !== selectedDistrict.toLowerCase()) {
      return false;
    }
    if (filterAlert !== 'ALL' && b.alertColor !== filterAlert) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="bg-[#09172a] border border-[#1b314d] rounded-xl p-5 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-amber-400 uppercase tracking-wider">
              <CloudSun className="w-4 h-4 text-amber-400" />
              <span>Synoptic Meteorology &amp; IMD Warning Bulletin</span>
            </div>
            <h2 className="text-xl font-bold text-white mt-1">
              Karnataka Numerical Weather Prediction &amp; Heavy Rainfall Watch
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Reference meteorological alerts based on India Meteorological Department (IMD) warning criteria.
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px] font-mono">
              <span className="px-2 py-0.5 rounded bg-purple-950/80 border border-purple-500/40 text-purple-300">
                STATUS: DEMO (OFFLINE BULLETIN)
              </span>
              <span className="text-slate-400">
                SCENARIO DATE: <strong className="text-slate-200">2026-10-29</strong>
              </span>
              <span className="text-slate-400">
                LIVE API: <strong className="text-amber-300">Not Polling IMD</strong>
              </span>
            </div>
          </div>

          {/* Alert Filter Buttons */}
          <div className="flex items-center gap-1.5 bg-[#06111f] border border-[#172c44] p-1 rounded-lg text-xs self-start md:self-auto">
            <span className="text-slate-400 font-medium px-2">Alert Level:</span>
            {['ALL', 'RED', 'ORANGE', 'YELLOW', 'GREEN'].map((lvl) => (
              <button
                key={lvl}
                onClick={() => setFilterAlert(lvl)}
                className={`px-2 py-0.5 rounded text-[11px] font-bold transition-colors ${
                  filterAlert === lvl
                    ? lvl === 'RED'
                      ? 'bg-red-600 text-white'
                      : lvl === 'ORANGE'
                      ? 'bg-amber-600 text-white'
                      : lvl === 'YELLOW'
                      ? 'bg-yellow-600 text-white'
                      : 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Synoptic Overview Card */}
      <div className="bg-gradient-to-br from-[#0a1a30] to-[#071322] border border-[#1d3552] rounded-xl p-5 shadow-md">
        <div className="flex items-center gap-2 text-xs font-bold text-blue-400 uppercase tracking-wider mb-2">
          <Compass className="w-4 h-4" />
          <span>Regional Synoptic Meteorological Situation</span>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">
          An active offshore trough at mean sea level persists from the south Maharashtra coast to the Kerala coast off Karnataka. Strong south-westerly monsoonal winds gusting up to 55 km/h prevail over the Arabian Sea. The confluence of moist air with the steep Western Ghats orographic barrier is triggering intense convective precipitation over <strong>Uttara Kannada, Udupi, Dakshina Kannada, Shivamogga, and Kodagu</strong> districts.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-3 border-t border-[#142840]">
          <div className="bg-[#06111f] p-2.5 rounded-lg border border-[#162a42]">
            <div className="text-[10px] text-slate-400 uppercase">Monsoon Trough</div>
            <div className="text-xs font-bold text-white mt-0.5">Active &bull; Offshore</div>
          </div>
          <div className="bg-[#06111f] p-2.5 rounded-lg border border-[#162a42]">
            <div className="text-[10px] text-slate-400 uppercase">Ghat Squall Wind</div>
            <div className="text-xs font-bold text-amber-400 font-mono mt-0.5">35–55 km/h</div>
          </div>
          <div className="bg-[#06111f] p-2.5 rounded-lg border border-[#162a42]">
            <div className="text-[10px] text-slate-400 uppercase">Arabian Sea State</div>
            <div className="text-xs font-bold text-red-400 mt-0.5">Rough to Very Rough</div>
          </div>
          <div className="bg-[#06111f] p-2.5 rounded-lg border border-[#162a42]">
            <div className="text-[10px] text-slate-400 uppercase">Fishermen Warning</div>
            <div className="text-xs font-bold text-red-400 mt-0.5">Do Not Venture (Red)</div>
          </div>
        </div>
      </div>

      {/* District Warning Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredBulletins.map((bulletin) => {
          const isRed = bulletin.alertColor === 'RED';
          const isOrange = bulletin.alertColor === 'ORANGE';
          const isYellow = bulletin.alertColor === 'YELLOW';

          const cardBorder = isRed
            ? 'border-red-500/50 bg-[#160a0f]'
            : isOrange
            ? 'border-amber-500/50 bg-[#181109]'
            : isYellow
            ? 'border-yellow-500/40 bg-[#14140a]'
            : 'border-emerald-500/40 bg-[#071713]';

          const badgeColor = isRed
            ? 'bg-red-950/80 text-red-400 border-red-500/40'
            : isOrange
            ? 'bg-amber-950/80 text-amber-400 border-amber-500/40'
            : isYellow
            ? 'bg-yellow-950/80 text-yellow-400 border-yellow-500/40'
            : 'bg-emerald-950/80 text-emerald-400 border-emerald-500/40';

          return (
            <div key={bulletin.district} className={`p-4 rounded-xl border ${cardBorder} shadow-sm space-y-3`}>
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">{bulletin.district}</h3>
                  <div className="text-[11px] text-slate-400 font-mono">Date: {bulletin.date}</div>
                </div>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono border ${badgeColor}`}>
                  {bulletin.alertColor} WARNING
                </span>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                {bulletin.forecastSummary}
              </p>

              <div className="pt-2 border-t border-white/5 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="bg-black/30 p-1.5 rounded">
                  <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
                    <Droplets className="w-3 h-3 text-cyan-400" /> Expected
                  </div>
                  <div className="text-[11px] font-bold text-white font-mono mt-0.5">{bulletin.expectedRainfall_mm}</div>
                </div>

                <div className="bg-black/30 p-1.5 rounded">
                  <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
                    <Wind className="w-3 h-3 text-slate-400" /> Wind
                  </div>
                  <div className="text-[11px] font-bold text-white font-mono mt-0.5">{bulletin.windSpeed_kmh} km/h</div>
                </div>

                <div className="bg-black/30 p-1.5 rounded">
                  <div className="text-[10px] text-slate-400">Humidity</div>
                  <div className="text-[11px] font-bold text-slate-300 font-mono mt-0.5">{bulletin.humidity_percent}%</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
