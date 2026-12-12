import React, { useCallback, useEffect, useState } from 'react';
import {
  Info,
  Cpu,
  ShieldCheck,
  Database,
  Server,
  Activity,
  PhoneCall,
  Newspaper,
  History,
  RefreshCw,
  ExternalLink,
  Clock,
  Radio,
} from 'lucide-react';
import { SEISMIC_SCIENTIFIC_CONTEXT } from '../data/earthquakeData';
import { TechnologyPage } from './TechnologyPage';
import { CommunityPublicInfo, KARNATAKA_OFFICIAL_HELPLINES } from './CommunityPublicInfo';
import { HistoricalFloodData } from './HistoricalFloodData';
import { backendApi, LiveNewsResponse } from '../services/backendApi';

interface AboutPageProps {
  onNavigateTab?: (tab: string) => void;
}

type AboutSection = 'overview' | 'news' | 'history' | 'safety' | 'technology';
type NewsTopic = 'all' | 'flood' | 'earthquake';

export const AboutPage: React.FC<AboutPageProps> = ({ onNavigateTab }) => {
  const [section, setSection] = useState<AboutSection>('overview');
  const [newsTopic, setNewsTopic] = useState<NewsTopic>('all');
  const [newsData, setNewsData] = useState<LiveNewsResponse | null>(null);
  const [newsLoading, setNewsLoading] = useState<boolean>(false);
  const [newsError, setNewsError] = useState<string | null>(null);

  const [istNow, setIstNow] = useState<string>(() =>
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

  useEffect(() => {
    const timer = setInterval(() => {
      setIstNow(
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
    return () => clearInterval(timer);
  }, []);

  const loadLiveNews = useCallback(async (topic: NewsTopic) => {
    setNewsLoading(true);
    setNewsError(null);
    try {
      const response = await backendApi.getLiveNews(topic);
      setNewsData(response);
    } catch (err: any) {
      setNewsError(err?.message || 'Unable to reach server news endpoint.');
    } finally {
      setNewsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLiveNews(newsTopic);
  }, [loadLiveNews, newsTopic]);

  const primaryHelpCenters = KARNATAKA_OFFICIAL_HELPLINES.slice(0, 5);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header Banner & Section Switcher */}
      <div className="bg-[#071710] border border-emerald-900/50 rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#c9a64b] tracking-wider uppercase">
              <Info className="w-4 h-4 text-[#5eead4]" />
              <span>About &amp; Help</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-white mt-1 tracking-tight">
              About, Real-Time Help Centers, Live News &amp; Flood History
            </h1>
            <p className="text-xs text-slate-300 mt-1.5 leading-relaxed max-w-3xl">
              Verified 24x7 Karnataka disaster &amp; weather help center numbers, live regional disaster news updates, historical Karnataka flood archives, and technical documentation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('kaveri')}
                className="px-3.5 py-2 rounded-xl bg-[#04100b] hover:bg-[#0c261b] border border-[#5eead4]/45 text-xs font-semibold text-[#5eead4] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                Open Kaveri Voice Assistant
              </button>
            )}
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#04100b] border border-emerald-900/50 text-xs">
              <Clock className="w-3.5 h-3.5 text-[#5eead4]" />
              <span className="text-slate-400">IST:</span>
              <span className="font-mono font-semibold text-white tabular-nums">{istNow}</span>
            </div>
          </div>
        </div>

        {/* Consolidated Section Switcher */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-emerald-900/40">
          <button
            type="button"
            onClick={() => setSection('overview')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              section === 'overview'
                ? 'bg-[#c9a64b] text-[#04100b] font-bold'
                : 'bg-[#04100b] text-slate-300 hover:text-white border border-emerald-900/50'
            }`}
          >
            <Info className="w-3.5 h-3.5" />
            <span>Overview &amp; Help Centers</span>
          </button>

          <button
            type="button"
            onClick={() => setSection('news')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              section === 'news'
                ? 'bg-[#c9a64b] text-[#04100b] font-bold'
                : 'bg-[#04100b] text-slate-300 hover:text-white border border-emerald-900/50'
            }`}
          >
            <Newspaper className="w-3.5 h-3.5" />
            <span>Live News Feed</span>
          </button>

          <button
            type="button"
            onClick={() => setSection('history')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              section === 'history'
                ? 'bg-[#c9a64b] text-[#04100b] font-bold'
                : 'bg-[#04100b] text-slate-300 hover:text-white border border-emerald-900/50'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Flood History &amp; Archives</span>
          </button>

          <button
            type="button"
            onClick={() => setSection('safety')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              section === 'safety'
                ? 'bg-[#c9a64b] text-[#04100b] font-bold'
                : 'bg-[#04100b] text-slate-300 hover:text-white border border-emerald-900/50'
            }`}
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>Safety Guidelines &amp; Help</span>
          </button>

          <button
            type="button"
            onClick={() => setSection('technology')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              section === 'technology'
                ? 'bg-[#c9a64b] text-[#04100b] font-bold'
                : 'bg-[#04100b] text-slate-300 hover:text-white border border-emerald-900/50'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Technology &amp; Architecture</span>
          </button>
        </div>
      </div>

      {/* SECTION 1: OVERVIEW + REAL-TIME HELP CENTERS + LIVE NEWS PREVIEW */}
      {section === 'overview' && (
        <div className="space-y-6">
          {/* Real-Time Karnataka Help Center Numbers Strip */}
          <div className="bg-[#071710] border border-emerald-900/50 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#5eead4] uppercase tracking-wider">
                  <Radio className="w-3.5 h-3.5" />
                  <span>Real-Time Help Center Desks · 24x7 Active</span>
                </div>
                <h2 className="text-lg font-bold text-white mt-0.5">
                  Karnataka Official Disaster &amp; Weather Helplines
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSection('safety')}
                className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-[#04100b] border border-emerald-900/60 hover:border-[#5eead4]/50 text-xs font-semibold text-[#5eead4] cursor-pointer whitespace-nowrap shrink-0"
              >
                Full Directory &amp; Safety Guide &rarr;
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {primaryHelpCenters.map((h) => (
                <a
                  key={h.number}
                  href={h.telHref}
                  className="p-3.5 rounded-xl bg-[#04100b] border border-emerald-900/45 hover:border-[#c9a64b]/60 transition-colors space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>{h.category}</span>
                    <span className="text-emerald-400 font-medium">24x7</span>
                  </div>
                  <div className="flex items-center gap-2 text-[#c9a64b] font-mono text-lg font-bold tabular-nums">
                    <PhoneCall className="w-3.5 h-3.5 shrink-0" />
                    <span>{h.number}</span>
                  </div>
                  <div className="text-xs font-semibold text-white leading-snug">{h.agency}</div>
                </a>
              ))}
            </div>
          </div>

          {/* Quick Jump Strip: Live News Headlines + Flood Archives */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-[#071710] border border-emerald-900/50 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#5eead4] uppercase tracking-wider">
                  <Newspaper className="w-4 h-4" />
                  <span>Live Karnataka Disaster News</span>
                </div>
                <span className="text-[11px] font-mono text-slate-300">
                  {newsLoading ? 'SYNCING' : newsData?.status || 'READY'}
                </span>
              </div>
              {newsData?.articles && newsData.articles.length > 0 ? (
                <div className="space-y-2">
                  {newsData.articles.slice(0, 3).map((article) => (
                    <a
                      key={article.id}
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block p-3 rounded-xl bg-[#04100b] border border-emerald-900/40 hover:border-[#5eead4]/50 transition-colors"
                    >
                      <div className="text-xs font-semibold text-white leading-snug line-clamp-2">
                        {article.title}
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                        <span>{article.source}</span>
                        <span className="tabular-nums">{article.published_at_ist}</span>
                      </div>
                    </a>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-300 leading-relaxed">
                  {newsLoading
                    ? 'Fetching latest Karnataka weather, flood, and seismic news dispatches...'
                    : newsData?.message || newsError || 'Open the Live News tab to fetch regional headlines.'}
                </p>
              )}
              <button
                type="button"
                onClick={() => setSection('news')}
                className="text-xs font-semibold text-[#c9a64b] hover:text-[#5eead4] cursor-pointer"
              >
                Open Full Live News Feed &rarr;
              </button>
            </div>

            <div className="bg-[#071710] border border-emerald-900/50 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#c9a64b] uppercase tracking-wider">
                  <History className="w-4 h-4" />
                  <span>Historical Floods &amp; Archive Highlights</span>
                </div>
                <span className="text-[11px] font-mono text-slate-400">2018–2022</span>
              </div>
              <div className="space-y-2 text-xs">
                <div className="p-3 rounded-xl bg-[#04100b] border border-emerald-900/40">
                  <div className="font-semibold text-white">2019 North Karnataka &amp; Western Ghats Deluge</div>
                  <div className="text-slate-400 mt-0.5">Krishna &amp; Cauvery Basins · 7.5+ lakh displaced · 8,25,000 cusecs</div>
                </div>
                <div className="p-3 rounded-xl bg-[#04100b] border border-emerald-900/40">
                  <div className="font-semibold text-white">2018 Kodagu Cloudburst &amp; 2021 Coastal Inundation</div>
                  <div className="text-slate-400 mt-0.5">850+ mm Kodagu event · NH-66 landslides &amp; estuarine flooding</div>
                </div>
                <div className="p-3 rounded-xl bg-[#04100b] border border-emerald-900/40">
                  <div className="font-semibold text-white">2022 Bengaluru Urban Drainage Crisis</div>
                  <div className="text-slate-400 mt-0.5">131.6 mm 24h peak · Bellandur &amp; Mahadevapura catchments</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSection('history')}
                className="text-xs font-semibold text-[#5eead4] hover:underline cursor-pointer"
              >
                Explore Complete Flood History &amp; News Archive &rarr;
              </button>
            </div>
          </div>

          {/* 4-Layer Architecture Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#071710] border border-emerald-900/45 p-5 rounded-2xl space-y-2">
              <div className="flex items-center gap-2 text-[#5eead4] text-xs font-bold">
                <Database className="w-4 h-4" />
                <span>01. Telemetry &amp; Dataset Normalization</span>
              </div>
              <h3 className="text-sm font-bold text-white">Python CSV &amp; API Processors</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Ingests Karnataka rainfall and river discharge CSV datasets (<code>data/rainfall.csv</code>, <code>data/river_discharge.csv</code>) alongside Open-Meteo weather observations and USGS FDSNWS earthquake feeds via Pandas and SQLite processors.
              </p>
            </div>

            <div className="bg-[#071710] border border-emerald-900/45 p-5 rounded-2xl space-y-2">
              <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold">
                <Cpu className="w-4 h-4" />
                <span>02. Temporal Catchment Accumulators</span>
              </div>
              <h3 className="text-sm font-bold text-white">Rolling 1h, 6h &amp; 24h Windows</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Computes sustained hourly rainfall sums and pairs station coordinates with river discharge gauges to track progressive soil saturation and hydrodynamic surges.
              </p>
            </div>

            <div className="bg-[#071710] border border-emerald-900/45 p-5 rounded-2xl space-y-2">
              <div className="flex items-center gap-2 text-[#c9a64b] text-xs font-bold">
                <ShieldCheck className="w-4 h-4" />
                <span>03. Transparent Rule-Based Flood Screening</span>
              </div>
              <h3 className="text-sm font-bold text-white">Weighted Hydrological Risk Model</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Evaluates 1h intensity, 6h accumulation, 24h daily load, and river warning/danger thresholds (Warning: 800 m³/s, Danger: 1,800 m³/s) with clear operating steps.
              </p>
            </div>

            <div className="bg-[#071710] border border-emerald-900/45 p-5 rounded-2xl space-y-2">
              <div className="flex items-center gap-2 text-amber-300 text-xs font-bold">
                <Server className="w-4 h-4" />
                <span>04. 3D Geospatial Relief &amp; Seismic Isolation</span>
              </div>
              <h3 className="text-sm font-bold text-white">Three.js, Leaflet &amp; Chart.js Suite</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Renders an interactive 3D Karnataka relief map with all 31 district polygons, real station coordinates, Leaflet GIS layers, and an isolated USGS/NCS seismic surveillance stream.
              </p>
            </div>
          </div>

          {/* Scientific Honesty & Isolation Notice */}
          <div className="bg-[#071710] border border-amber-500/25 rounded-2xl p-5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#c9a64b]">
              <Activity className="w-4 h-4" />
              <span>Scientific Accuracy &amp; Non-Prediction Policy</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {SEISMIC_SCIENTIFIC_CONTEXT.floodSeparationNotice.statement} All unverified, offline, or historical records are explicitly labeled as historical or unavailable.
            </p>
          </div>
        </div>
      )}

      {/* SECTION 2: LIVE DISASTER NEWS FEED */}
      {section === 'news' && (
        <div className="space-y-5">
          <div className="bg-[#071710] border border-emerald-900/50 rounded-2xl p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#5eead4] uppercase tracking-wider">
                  <Newspaper className="w-4 h-4" />
                  <span>Live Regional News Stream</span>
                </div>
                <h2 className="text-xl font-bold text-white mt-1">
                  Karnataka Flood, Monsoon &amp; Seismic Live News
                </h2>
                <p className="text-xs text-slate-300 mt-1">
                  Fetched directly from public regional news RSS &amp; ReliefWeb feeds via server route.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => loadLiveNews(newsTopic)}
                  disabled={newsLoading}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0b2318] hover:bg-[#103021] border border-[#5eead4]/40 text-xs font-semibold text-[#5eead4] cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${newsLoading ? 'animate-spin' : ''}`} />
                  <span>{newsLoading ? 'Refreshing...' : 'Refresh Live News'}</span>
                </button>
              </div>
            </div>

            {/* Category Filters & Status Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-emerald-900/40">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All Hazards' },
                    { id: 'flood', label: 'Floods & Rainfall' },
                    { id: 'earthquake', label: 'Earthquakes & Landslides' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setNewsTopic(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      newsTopic === item.id
                        ? 'bg-[#5eead4] text-[#04100b] font-bold'
                        : 'bg-[#04100b] text-slate-300 hover:text-white border border-emerald-900/50'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span
                  className={`font-mono font-bold ${
                    newsData?.status === 'LIVE' ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                >
                  {newsLoading ? 'SYNCING' : newsData?.status || 'UNAVAILABLE'}
                </span>
                <span>·</span>
                <span>{newsData?.feed_source || 'Google News India RSS / ReliefWeb'}</span>
                {newsData?.fetched_at_ist && (
                  <>
                    <span>·</span>
                    <span className="font-mono tabular-nums">{newsData.fetched_at_ist}</span>
                  </>
                )}
              </div>
            </div>

            {/* News Articles Grid */}
            {newsError && (
              <div className="p-4 rounded-xl bg-[#04100b] border border-amber-500/35 text-xs text-amber-200">
                {newsError}
              </div>
            )}

            {newsData?.status === 'UNAVAILABLE' && !newsLoading && (
              <div className="p-5 rounded-xl bg-[#04100b] border border-amber-500/30 space-y-2">
                <div className="text-xs font-bold text-amber-300">Live Feed Temporarily Unavailable</div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {newsData.message}
                </p>
                <button
                  type="button"
                  onClick={() => setSection('history')}
                  className="text-xs font-semibold text-[#5eead4] hover:underline cursor-pointer"
                >
                  View Verified Flood History &amp; Archives Instead &rarr;
                </button>
              </div>
            )}

            {newsData?.articles && newsData.articles.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {newsData.articles.map((article) => (
                  <a
                    key={article.id}
                    href={article.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group p-4 rounded-xl bg-[#04100b] border border-emerald-900/45 hover:border-[#5eead4]/55 transition-colors flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-sm font-semibold text-white group-hover:text-[#5eead4] leading-snug transition-colors">
                        {article.title}
                      </h3>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#5eead4] shrink-0 mt-0.5" />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 pt-2 border-t border-emerald-900/30">
                      <span className="font-medium text-[#c9a64b] truncate">{article.source}</span>
                      <span className="font-mono tabular-nums shrink-0">{article.published_at_ist}</span>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: FLOOD HISTORY & NEWS ARCHIVES */}
      {section === 'history' && <HistoricalFloodData />}

      {/* SECTION 4: SAFETY, HELPLINES & COMMUNITY HELP */}
      {section === 'safety' && <CommunityPublicInfo />}

      {/* SECTION 5: TECHNOLOGY USED */}
      {section === 'technology' && (
        <TechnologyPage onNavigateTab={onNavigateTab || (() => {})} />
      )}
    </div>
  );
};
