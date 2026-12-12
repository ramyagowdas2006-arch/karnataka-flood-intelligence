import React from 'react';
import {
  CloudSun,
  Radio,
  CloudRain,
  Compass,
  Satellite,
  Activity,
  Cpu,
  Mic,
  ArrowRight,
} from 'lucide-react';

interface TechnologyPageProps {
  onNavigateTab: (tab: string) => void;
}

export const TechnologyPage: React.FC<TechnologyPageProps> = ({ onNavigateTab }) => {
  const architectureLayers = [
    {
      num: '01',
      title: 'Weather Data Collection',
      icon: CloudSun,
      status: 'Open-Meteo Live API + IMD Prototype Reference',
      desc: 'Python Pandas processors query Open-Meteo meteorological forecasts concurrently for Karnataka hubs (air temperature, humidity, precipitation, wind speed/direction, and surface pressure) alongside structured IMD district alert bulletins.',
      targetTab: 'overview',
    },
    {
      num: '02',
      title: 'Environmental Sensors',
      icon: Radio,
      status: 'CSV Telemetry + Pending Soil/Water IoT Integrations',
      desc: 'Standardizes local gauge metadata, coordinates, and timestamps. Parameters without an active physical hardware feed (such as soil moisture, river water temperature, and water quality) are explicitly reported as Unavailable.',
      targetTab: 'datasources',
    },
    {
      num: '03',
      title: 'Rainfall & River Monitoring',
      icon: CloudRain,
      status: 'KSNDMC & CWC Calibrated CSV Datasets (Active)',
      desc: 'Preserved Python modules (src/rainfall_data.py, src/river_data.py) and Pandas ingestion normalize 1h, 6h, and 24h cumulative rainfall alongside Krishna, Cauvery, Sharavathi, Kali, and Netravati river discharge gauges.',
      targetTab: 'flood',
    },
    {
      num: '04',
      title: 'GIS Mapping',
      icon: Compass,
      status: 'Three.js 3D Relief + Leaflet GIS + 2D Vector (Active)',
      desc: 'Combines an authentic Natural Earth 3D Earth globe, clipped 31-district Karnataka elevation meshes, actual station coordinates, and interactive Leaflet satellite layers for spatial basin and coastal analysis.',
      targetTab: 'map',
    },
    {
      num: '05',
      title: 'Satellite Observations',
      icon: Satellite,
      status: 'Sentinel-1A / RISAT SAR Prototype + NRSC Roadmap',
      desc: 'Incorporates synthetic aperture radar (SAR) inundation polygon references for flood extent verification, engineered to integrate with ISRO Bhoovan / NRSC and Copernicus data pipelines when departmental credentials are configured.',
      targetTab: 'datasources',
    },
    {
      num: '06',
      title: 'Seismic Event Monitoring',
      icon: Activity,
      status: 'USGS Live GeoJSON + NCS Verified Archive (Active)',
      desc: 'Ingests earthquake epicentres, magnitude, focal depth, and distance from Karnataka strictly isolated from flood screening—never claiming deterministic earthquake prediction.',
      targetTab: 'earthquake',
    },
    {
      num: '07',
      title: 'Data Processing & Risk Assessment',
      icon: Cpu,
      status: 'Python risk_engine.py + Backend Risk Logs (Active)',
      desc: 'Evaluates hydrological inputs against transparent warning and danger thresholds (800 m³/s warning, 1,800 m³/s danger) and archives operator risk logs with FastAPI/Express persistence.',
      targetTab: 'flood',
    },
    {
      num: '08',
      title: 'AI Voice Assistant (KAVERI)',
      icon: Mic,
      status: 'English & Kannada Web Speech Assistant (Bottom-Right)',
      desc: 'KAVERI (Karnataka Environmental & Risk Intelligence Assistant) answers voice and text questions about district weather, river conditions, verified seismic reports, and disaster safety using real platform data.',
      targetTab: 'overview',
    },
  ];

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      {/* Header Banner */}
      <section className="glass-panel rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2.5 max-w-3xl">
          <div className="text-xs font-medium tracking-[0.18em] text-[#5eead4]">
            OUR TECHNOLOGY &amp; DATA PIPELINE
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            How Karnataka Disaster Intelligence Works
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Built incrementally atop our existing Python hydrological processors, CSV baselines, FastAPI/SQLite storage,
            and interactive 3D/GIS web stack—prioritizing transparent thresholds and honest data provenance.
          </p>
        </div>

        <div className="flex flex-wrap gap-3 shrink-0">
          <button
            onClick={() => onNavigateTab('datasources')}
            className="px-4 py-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-xs font-semibold text-[#5eead4] cursor-pointer whitespace-nowrap"
          >
            Inspect Data Sources Audit
          </button>
        </div>
      </section>

      {/* 8-Layer Architecture Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {architectureLayers.map((layer) => {
          const Icon = layer.icon;
          return (
            <div
              key={layer.num}
              className="glass-panel rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs text-slate-500">{layer.num}</span>
                    <Icon className="w-4 h-4 text-[#5eead4]" />
                    <h2 className="text-sm sm:text-base font-bold text-white">{layer.title}</h2>
                  </div>
                </div>
                <div className="text-[11px] font-mono text-[#6ee7b7]">{layer.status}</div>
                <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">{layer.desc}</p>
              </div>

              <button
                onClick={() => onNavigateTab(layer.targetTab)}
                className="self-start inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-[#6ee7b7] cursor-pointer"
              >
                <span>Inspect Module</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </section>
    </div>
  );
};
