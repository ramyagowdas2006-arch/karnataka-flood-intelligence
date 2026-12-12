import React from 'react';
import { Satellite, Radio, ShieldAlert, AlertCircle, Info, Layers, Eye } from 'lucide-react';
import { SATELLITE_OBSERVATIONS } from '../data/weatherForecasts';

export const SatelliteMonitoring: React.FC = () => {
  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="bg-[#09172a] border border-[#1b314d] rounded-xl p-5 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-cyan-400 uppercase tracking-wider">
              <Satellite className="w-4 h-4 text-cyan-400" />
              <span>Spaceborne Radar Remote Sensing</span>
            </div>
            <h2 className="text-xl font-bold text-white mt-1">
              Satellite SAR Flood Inundation &amp; Standing Water Detection
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Microwave radar surveillance using European Space Agency (ESA) Copernicus Sentinel-1 C-Band Synthetic Aperture Radar (SAR).
            </p>
          </div>

          <div className="flex items-center gap-2 bg-amber-950/40 border border-amber-500/30 px-3 py-1.5 rounded-lg text-xs text-amber-300 font-semibold shrink-0">
            <AlertCircle className="w-4 h-4 text-amber-400" />
            <span>PROTOTYPE STAGE &bull; SIMULATED ORBITAL PASSES</span>
          </div>
        </div>
      </div>

      {/* Prominent Architectural Disclaimer */}
      <div className="bg-[#081524] border border-[#1b3452] p-4 rounded-xl flex items-start gap-3">
        <Info className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-300 space-y-1">
          <strong className="text-white block font-semibold">
            Status of Satellite Integration:
          </strong>
          <p>
            As documented in the project source architecture (<code>app.py:1176</code>), automated Sentinel-1 GRD ingestion via ESA SciHub / Copernicus Data Space Ecosystem is currently staged in <strong>Prototype Simulation</strong>. Real-world SAR inundation extraction requires pre-flood vs. post-flood radiometric calibration ($\sigma^0$ in dB), speckle filtering (Lee/Refined Lee filter), and thresholding over water bodies.
          </p>
        </div>
      </div>

      {/* SAR Radar Technology Pillars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#09172a] border border-[#182e4a] p-4 rounded-xl space-y-2">
          <div className="w-8 h-8 rounded-lg bg-blue-900/40 border border-blue-500/30 flex items-center justify-center text-blue-400">
            <Radio className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-bold text-white">All-Weather &amp; Cloud Penetration</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Unlike optical sensors (Sentinel-2, Landsat) which are blocked by dense monsoon cloud cover, C-band radar microwaves (5.405 GHz, wavelength ~5.6 cm) penetrate clouds, rain, and nocturnal conditions without attenuation.
          </p>
        </div>

        <div className="bg-[#09172a] border border-[#182e4a] p-4 rounded-xl space-y-2">
          <div className="w-8 h-8 rounded-lg bg-cyan-900/40 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <Layers className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-bold text-white">Specular Surface Reflection</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Smooth open floodwaters act as specular reflectors, deflecting incoming radar pulses away from the satellite antenna. Inundated zones appear as distinct dark pixels with backscatter under -16.5 dB.
          </p>
        </div>

        <div className="bg-[#09172a] border border-[#182e4a] p-4 rounded-xl space-y-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-900/40 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
            <Eye className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-bold text-white">10-Meter Spatial Resolution</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Interferometric Wide (IW) swath mode provides 250 km coverage at 10-meter pixel resolution, enabling taluk-level agricultural field and village settlement inundation mapping.
          </p>
        </div>
      </div>

      {/* Simulated Satellite Passes Table */}
      <div className="bg-[#09172a] border border-[#1b314d] rounded-xl overflow-hidden shadow-md">
        <div className="p-4 border-b border-[#172c44]">
          <h3 className="text-sm font-bold text-white">
            Recent &amp; Upcoming Spaceborne Radar Passes Over Karnataka
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#071322] text-slate-400 border-b border-[#182e49] uppercase tracking-wider font-semibold">
                <th className="py-3 px-4">Satellite &bull; Sensor</th>
                <th className="py-3 px-3">Pass Timestamp</th>
                <th className="py-3 px-3">Orbit &bull; Polarization</th>
                <th className="py-3 px-3">Resolution</th>
                <th className="py-3 px-4">Coverage Zone</th>
                <th className="py-3 px-3 text-right">Inundation Extent</th>
                <th className="py-3 px-4 text-center">Pipeline State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#13273e]">
              {SATELLITE_OBSERVATIONS.map((obs) => (
                <tr key={obs.id} className="hover:bg-[#0c1f36] transition-colors">
                  <td className="py-3 px-4 font-bold text-white">
                    <div>{obs.satellite}</div>
                    <div className="text-[10px] text-slate-400 font-normal">{obs.sensor}</div>
                  </td>
                  <td className="py-3 px-3 font-mono text-slate-300">{obs.passDate}</td>
                  <td className="py-3 px-3">
                    <span className="font-semibold text-slate-200">{obs.orbitDirection}</span>
                    <span className="text-[10px] text-slate-400 block font-mono">{obs.polarization}</span>
                  </td>
                  <td className="py-3 px-3 font-mono text-slate-300">{obs.resolution_m} m</td>
                  <td className="py-3 px-4">
                    <div className="flex flex-wrap gap-1">
                      {obs.coveredDistricts.map((d) => (
                        <span key={d} className="px-1.5 py-0.5 rounded bg-[#0b1c30] text-[10px] text-slate-300">
                          {d}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-bold text-cyan-300">
                    {obs.inundationArea_sqkm.toFixed(1)} km²
                  </td>
                  <td className="py-3 px-4 text-center">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-amber-950/60 text-amber-300 border border-amber-500/30">
                      SIMULATED
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
