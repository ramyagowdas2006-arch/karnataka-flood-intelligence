import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import {
  RainfallStation,
  RiverStation,
  RiskAssessmentResult,
  EarthquakeEvent,
} from '../types';
import { EarthGlobe3D } from './EarthGlobe3D';

export interface HomePageProps {
  selectedDistrict?: string;
  onSelectDistrict?: (district: string) => void;
  onNavigateTab: (tab: string) => void;
  rainfallStations?: RainfallStation[];
  riverStations?: RiverStation[];
  activeRisk?: RiskAssessmentResult;
  earthquakes?: EarthquakeEvent[];
  earthquakeStatus?: 'LIVE' | 'FALLBACK_VERIFIED' | 'ERROR';
  earthquakeLastFetch?: string;
  dataFreshnessTimestamp?: string;
}

const EnvironmentalContourVisual: React.FC = () => (
  <svg
    viewBox="0 0 280 92"
    className="w-full h-20 text-[#5eead4]"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path
      d="M8 68C52 38 102 22 152 34C194 44 232 28 272 16"
      stroke="currentColor"
      strokeOpacity="0.45"
      strokeWidth="1.2"
    />
    <path
      d="M8 78C60 54 114 42 164 52C206 60 238 46 272 34"
      stroke="#38bdf8"
      strokeOpacity="0.32"
      strokeWidth="1"
    />
    <path
      d="M8 54C46 28 96 14 146 22C190 29 228 14 272 8"
      stroke="currentColor"
      strokeOpacity="0.2"
      strokeWidth="0.9"
      strokeDasharray="3 4"
    />
    <circle cx="152" cy="34" r="3" fill="#5eead4" fillOpacity="0.85" />
    <circle cx="152" cy="34" r="8" stroke="#5eead4" strokeOpacity="0.25" />
  </svg>
);

const FloodHydrographVisual: React.FC = () => (
  <svg
    viewBox="0 0 280 92"
    className="w-full h-20 text-[#38bdf8]"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <line x1="8" y1="74" x2="272" y2="74" stroke="#64748b" strokeOpacity="0.24" strokeWidth="1" />
    <line
      x1="8"
      y1="42"
      x2="272"
      y2="42"
      stroke="#2dd4bf"
      strokeOpacity="0.28"
      strokeWidth="0.9"
      strokeDasharray="4 4"
    />
    <path
      d="M8 72C42 71 72 64 98 44C122 25 138 18 156 26C178 36 202 58 272 68"
      stroke="currentColor"
      strokeOpacity="0.6"
      strokeWidth="1.35"
    />
    <path
      d="M8 72C42 71 72 64 98 44C122 25 138 18 156 26C178 36 202 58 272 68L272 74L8 74Z"
      fill="url(#hydroGrad)"
    />
    <circle cx="144" cy="22" r="3" fill="#38bdf8" />
    <defs>
      <linearGradient id="hydroGrad" x1="140" y1="18" x2="140" y2="74" gradientUnits="userSpaceOnUse">
        <stop stopColor="#38bdf8" stopOpacity="0.22" />
        <stop offset="1" stopColor="#38bdf8" stopOpacity="0" />
      </linearGradient>
    </defs>
  </svg>
);

const SeismicWaveVisual: React.FC = () => (
  <svg
    viewBox="0 0 280 92"
    className="w-full h-20 text-[#2dd4bf]"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path
      d="M8 48H72L84 42L94 56L106 30L116 68L128 16L138 78L150 32L160 58L172 44L184 48H272"
      stroke="currentColor"
      strokeOpacity="0.58"
      strokeWidth="1.25"
      strokeLinejoin="round"
    />
    <circle cx="128" cy="48" r="24" stroke="#38bdf8" strokeOpacity="0.16" strokeWidth="1" />
    <circle cx="128" cy="48" r="12" stroke="#2dd4bf" strokeOpacity="0.28" strokeWidth="1" />
    <circle cx="128" cy="48" r="2.8" fill="#5eead4" />
  </svg>
);

export const HomePage: React.FC<HomePageProps> = ({ onNavigateTab }) => {
  const pillars = [
    {
      id: 'dashboard',
      index: '01',
      title: 'MONITORING DASHBOARD',
      description: 'Inspect current temperature, rainfall, river flow summaries and district charts.',
      actionLabel: 'Explore Dashboard',
      targetTab: 'overview',
      visual: <EnvironmentalContourVisual />,
    },
    {
      id: 'map',
      index: '02',
      title: 'KARNATAKA 3D MAP',
      description: 'Navigate all 31 districts with independent rainfall, river and seismic layers.',
      actionLabel: 'View Karnataka Map',
      targetTab: 'map',
      visual: <FloodHydrographVisual />,
    },
    {
      id: 'demo',
      index: '03',
      title: 'DISASTER SIMULATION DEMO',
      description: 'Run step-by-step hypothetical flood, landslide, earthquake, and combined simulations.',
      actionLabel: 'Open Demo',
      targetTab: 'demo',
      visual: <EnvironmentalContourVisual />,
    },
    {
      id: 'hazards',
      index: '04',
      title: 'FLOOD & SEISMIC INTELLIGENCE',
      description: 'Review flood-risk assessments, verified USGS earthquakes and alert workflows.',
      actionLabel: 'Explore Flood & Alerts',
      targetTab: 'flood',
      visual: <SeismicWaveVisual />,
    },
  ];

  return (
    <div className="w-full overflow-x-hidden bg-[#050a12] text-slate-100">
      {/* FULL-SCREEN CINEMATIC 3D EARTH HERO */}
      <section className="relative w-full min-h-[calc(100vh-66px)] flex items-center overflow-hidden bg-gradient-to-br from-[#04080f] via-[#060f1c] to-[#040a12]">
        {/* Atmospheric Radial Illumination behind Earth */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 72% 48%, rgba(45, 212, 191, 0.13) 0%, rgba(56, 189, 248, 0.08) 32%, transparent 66%), radial-gradient(circle at 12% 24%, rgba(34, 211, 238, 0.05) 0%, transparent 44%)',
          }}
        />

        {/* Contrast Protection Scrim Behind Left Editorial Copy */}
        <div
          className="hidden md:block absolute inset-y-0 left-0 w-[56%] z-[2] pointer-events-none"
          style={{
            background:
              'linear-gradient(90deg, rgba(4, 8, 15, 0.96) 0%, rgba(5, 11, 20, 0.78) 64%, rgba(5, 10, 18, 0) 100%)',
          }}
        />

        {/* Foreground Content Container: Text Left, 3D Earth Right Beside It */}
        <div className="relative z-10 w-full max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14 py-10 lg:py-14">
          <div className="grid grid-cols-1 md:grid-cols-12 items-center gap-8 lg:gap-6">
            {/* HERO LEFT */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 md:col-span-6 space-y-8"
            >
              <div className="space-y-5">
                <p className="text-[11px] sm:text-xs font-medium tracking-[0.24em] text-[#5eead4]">
                  KARNATAKA GEOSPATIAL INTELLIGENCE
                </p>

                <h1
                  className="font-display font-semibold text-slate-50 tracking-[-0.025em] leading-[1.06]"
                  style={{
                    fontSize: 'clamp(2.4rem, 4.5vw, 4.35rem)',
                    textWrap: 'balance',
                  }}
                >
                  Understanding Earth.
                  <br />
                  <span className="bg-gradient-to-r from-slate-50 via-[#a5f3fc] to-[#5eead4] bg-clip-text text-transparent">
                    Protecting Karnataka.
                  </span>
                </h1>

                <p className="text-sm sm:text-base text-slate-300/90 leading-[1.7] max-w-[50ch] font-normal">
                  Explore environmental conditions, monitor changing water systems and access verified disaster intelligence across Karnataka.
                </p>
              </div>

              {/* Hero CTAs */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 pt-1">
                <button
                  onClick={() => onNavigateTab('overview')}
                  className="group inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-full bg-gradient-to-r from-[#2dd4bf] to-[#38bdf8] hover:from-[#5eead4] hover:to-[#67e8f9] text-[#031017] font-semibold text-xs tracking-[0.08em] shadow-[0_10px_34px_-10px_rgba(45,212,191,0.45)] transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>EXPLORE DASHBOARD</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>

                <button
                  onClick={() => onNavigateTab('map')}
                  className="group inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-white/15 hover:border-[#5eead4]/50 text-slate-100 font-medium text-xs tracking-[0.08em] transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>VIEW KARNATAKA MAP</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#5eead4] transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
              </div>

              <p className="text-[11px] text-slate-500 tracking-wide">
                Drag globe to orbit · Select a dedicated platform module below or in the top bar
              </p>
            </motion.div>

            {/* HERO RIGHT: SINGLE INTERACTIVE 3D EARTH DIRECTLY BESIDE HERO COPY */}
            <div className="md:col-span-6 flex items-center justify-center md:justify-start relative z-[3]">
              <div className="w-full shrink-0 h-[380px] sm:h-[440px] md:h-[520px] lg:h-[640px] xl:h-[720px] md:w-[134%] lg:w-[144%] md:-ml-[8%] lg:-ml-[10%] relative">
                <EarthGlobe3D onSelectKarnataka={() => onNavigateTab('map')} />
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Horizon Fade */}
        <div
          className="absolute bottom-0 inset-x-0 h-24 pointer-events-none z-[4]"
          style={{
            background: 'linear-gradient(to top, #050a12 0%, transparent 100%)',
          }}
        />
      </section>

      {/* BELOW THE HERO: DEDICATED PLATFORM MODULES (PAGE-BY-PAGE ENTRY CARDS) */}
      <section className="relative w-full bg-[#050a12] border-t border-white/[0.07]">
        <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14 py-16 lg:py-24 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <p className="text-[11px] font-medium tracking-[0.22em] text-[#5eead4]">
                PLATFORM MODULES
              </p>
              <h2
                className="font-display text-3xl sm:text-4xl font-semibold text-slate-50 tracking-[-0.02em] leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                Focused Views for Every Monitoring Domain.
              </h2>
            </div>

            <button
              onClick={() => onNavigateTab('earthquake')}
              className="self-start md:self-auto text-xs font-medium tracking-[0.08em] text-slate-300 hover:text-[#5eead4] transition-colors inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <span>VIEW EARTHQUAKE MONITORING</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Four Focused Feature Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {pillars.map((item) => (
              <div
                key={item.id}
                className="group rounded-2xl bg-[#07111e]/80 border border-white/[0.08] hover:border-[#5eead4]/55 p-6 shadow-[0_18px_45px_-22px_rgba(45,212,191,0.18)] hover:shadow-[0_24px_55px_-20px_rgba(45,212,191,0.3)] hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between gap-6"
              >
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 group-hover:text-[#5eead4] transition-colors">
                    <span>{item.index}</span>
                    <span>KARNATAKA</span>
                  </div>

                  <div className="opacity-85 group-hover:opacity-100 transition-opacity duration-200">
                    {item.visual}
                  </div>

                  <h3 className="font-display text-sm font-semibold tracking-[0.09em] text-slate-50 group-hover:text-[#5eead4] transition-colors">
                    {item.title}
                  </h3>

                  <p className="text-xs sm:text-sm text-slate-400 group-hover:text-slate-300 leading-relaxed transition-colors">
                    {item.description}
                  </p>
                </div>

                <div>
                  <button
                    onClick={() => onNavigateTab(item.targetTab)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.05] hover:bg-[#2dd4bf]/15 border border-white/12 hover:border-[#5eead4]/50 text-xs font-semibold text-slate-200 hover:text-[#5eead4] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>{item.actionLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Quiet Provenance & Support Line */}
          <div className="pt-8 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
            <span>
              31 Karnataka Districts · Dedicated Views for Dashboard, Map, Floods, Earthquakes &amp; Demo
            </span>
            <button
              onClick={() => onNavigateTab('about')}
              className="text-slate-300 hover:text-[#5eead4] transition-colors cursor-pointer whitespace-nowrap"
            >
              About, Data Sources &amp; Safety Guide &rarr;
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
