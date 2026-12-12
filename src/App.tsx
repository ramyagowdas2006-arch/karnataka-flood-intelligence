/**
 * Karnataka Disaster Intelligence – Flood & Earthquake Assessment and Decision Support System
 * Geospatial Control-Room Platform
 */

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { ArrowLeft, Home, ChevronRight, Bell, FlaskConical, Mic } from 'lucide-react';
import { Header } from './components/Header';
import { LoginPage } from './components/LoginPage';
import { HomePage } from './components/HomePage';
import { LiveOverview } from './components/LiveOverview';
import { KarnatakaMapHub } from './components/KarnatakaMapHub';
import { FloodIntelligenceHub } from './components/FloodIntelligenceHub';
import { DataSourcesPage } from './components/DataSourcesPage';
import { SettingsPage } from './components/SettingsPage';
import { EarthquakeMonitoring } from './components/EarthquakeMonitoring';
import { BackendAnalyticsDashboard } from './components/BackendAnalyticsDashboard';
import { AboutPage } from './components/AboutPage';
import { DataImportModal } from './components/DataImportModal';
import { DataAuditModal } from './components/DataAuditModal';
import { DemoWorkflowPage } from './components/DemoWorkflowPage';
import { SmartAlertSystem } from './components/SmartAlertSystem';
import { KaveriAssistant } from './components/KaveriAssistant';
import { StateOperatorCentre } from './components/StateOperatorCentre';
import { DistrictVolunteerDashboard } from './components/DistrictVolunteerDashboard';
import { KarnatakaSafeMapPage } from './components/KarnatakaSafeMapPage';
import { AfterDisasterRecoveryPage } from './components/AfterDisasterRecoveryPage';

import { INITIAL_RAINFALL_STATIONS, INITIAL_RIVER_STATIONS } from './data/monitoringStations';
import { KARNATAKA_DISTRICTS, matchesDistrictFilter } from './data/karnatakaDistricts';
import { RainfallStation, RiverStation, AuthUser, UserRole, EarthquakeEvent, DemoSimulationState } from './types';
import { calculateRisk } from './services/riskEngine';
import { fetchEarthquakeData } from './services/earthquakeService';
import { setStoredJwtToken } from './services/backendApi';

const STORAGE_AUTH_KEY = 'karnataka_flood_auth_user';

const PAGE_TITLES: Record<string, string> = {
  home: 'Home',
  overview: 'Dashboard',
  map: 'Karnataka Map',
  flood: 'Flood Monitoring',
  earthquake: 'Earthquake Monitoring',
  alerts: 'Smart Alert Centre',
  operator: 'State Operator Control Centre',
  volunteer: 'District Volunteer Dashboard',
  safemap: 'Karnataka Safe Map',
  recovery: 'After-Disaster Recovery',
  kaveri: 'Kaveri Voice Assistant',
  demo: 'Demo',
  about: 'About & Help',
  datasources: 'Data Sources Audit',
  settings: 'Settings & Role',
  analytics: 'SQLite Developer Analytics',
};

function resolveDistrictSlugToName(slug?: string | null): string | null {
  if (!slug) return null;
  const cleaned = decodeURIComponent(slug).trim().toLowerCase().replace(/[_-]+/g, ' ');
  const aliases: Record<string, string> = {
    davangere: 'Davanagere',
    'bangalore urban': 'Bengaluru Urban',
    'bangalore rural': 'Bengaluru Rural',
    mysore: 'Mysuru',
    belgaum: 'Belagavi',
    bellary: 'Ballari',
    bijapur: 'Vijayapura',
    gulbarga: 'Kalaburagi',
    shimoga: 'Shivamogga',
    tumkur: 'Tumakuru',
    chikmagalur: 'Chikkamagaluru',
    chickballapur: 'Chikkaballapura',
  };
  if (aliases[cleaned]) return aliases[cleaned];
  const matched = KARNATAKA_DISTRICTS.find(
    (d) => d.id.replace(/_/g, ' ') === cleaned || d.name.toLowerCase() === cleaned
  );
  return matched ? matched.name : null;
}

function resolveInitialRoute(): { tab: string; volunteerDistrict: string | null } {
  if (typeof window === 'undefined') return { tab: 'home', volunteerDistrict: null };
  if (
    window.location.search.includes('dev=analytics') ||
    window.location.hash === '#/internal-analytics' ||
    window.location.pathname === '/internal-analytics'
  ) {
    return { tab: 'analytics', volunteerDistrict: null };
  }
  const hashClean = window.location.hash.replace(/^#\/?/, '').trim();
  const pathClean = window.location.pathname.replace(/^\/+|\/+$/g, '').trim();
  const candidate = hashClean || pathClean;
  if (candidate.startsWith('volunteer/')) {
    const slug = candidate.slice('volunteer/'.length);
    return {
      tab: 'volunteer',
      volunteerDistrict: resolveDistrictSlugToName(slug),
    };
  }
  if (hashClean && PAGE_TITLES[hashClean]) {
    return { tab: hashClean, volunteerDistrict: null };
  }
  if (pathClean && PAGE_TITLES[pathClean]) {
    return { tab: pathClean, volunteerDistrict: null };
  }
  return { tab: 'home', volunteerDistrict: null };
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_AUTH_KEY);
      if (stored) {
        return JSON.parse(stored) as AuthUser;
      }
    } catch {
      // ignore parsing errors
    }
    return {
      id: 'operator-1',
      name: 'R. Kulkarni',
      email: 'operator@karnataka-disaster.gov.in',
      role: 'Monitoring operator',
      agency: 'Coastal Emergency Operations Centre (EOC)',
      avatarInitials: 'RK',
    };
  });

  const initialRoute = resolveInitialRoute();
  const [activeTab, setActiveTab] = useState<string>(initialRoute.tab);
  const [requestedVolunteerDistrict, setRequestedVolunteerDistrict] = useState<string | null>(
    initialRoute.volunteerDistrict
  );
  const [navHistory, setNavHistory] = useState<string[]>([]);

  const navigateTo = useCallback((nextTab: string, volunteerDistrictName?: string | null) => {
    const target = PAGE_TITLES[nextTab] ? nextTab : 'home';
    if (target === 'volunteer' && volunteerDistrictName) {
      setRequestedVolunteerDistrict(volunteerDistrictName);
    }
    setActiveTab((prev) => {
      if (prev !== target) {
        setNavHistory((hist) => [...hist.slice(-15), prev]);
      }
      return target;
    });
    if (typeof window !== 'undefined') {
      let nextSuffix = target;
      if (target === 'volunteer' && volunteerDistrictName) {
        const matched = KARNATAKA_DISTRICTS.find(
          (d) => d.name.toLowerCase() === volunteerDistrictName.toLowerCase()
        );
        nextSuffix = matched ? `volunteer/${matched.id}` : target;
      }
      const nextHash = `#/${nextSuffix}`;
      const nextPath = target === 'home' ? '/' : `/${nextSuffix}`;
      if (window.location.pathname !== nextPath || window.location.hash !== nextHash) {
        window.history.pushState(null, '', `${nextPath}${nextHash}`);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleGoBack = useCallback(() => {
    setNavHistory((hist) => {
      if (hist.length === 0) {
        navigateTo('home');
        return [];
      }
      const prev = hist[hist.length - 1];
      setActiveTab(prev);
      if (typeof window !== 'undefined') {
        const prevPath = prev === 'home' ? '/' : `/${prev}`;
        window.history.pushState(null, '', `${prevPath}#/${prev}`);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return hist.slice(0, -1);
    });
  }, [navigateTo]);

  useEffect(() => {
    const syncRouteFromLocation = () => {
      const nextRoute = resolveInitialRoute();
      setActiveTab(nextRoute.tab);
      if (nextRoute.volunteerDistrict) {
        setRequestedVolunteerDistrict(nextRoute.volunteerDistrict);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('hashchange', syncRouteFromLocation);
    window.addEventListener('popstate', syncRouteFromLocation);
    return () => {
      window.removeEventListener('hashchange', syncRouteFromLocation);
      window.removeEventListener('popstate', syncRouteFromLocation);
    };
  }, []);

  const [selectedDistrict, setSelectedDistrict] = useState<string>('Coastal Karnataka');
  const [rainfallStations, setRainfallStations] = useState<RainfallStation[]>(INITIAL_RAINFALL_STATIONS);
  const [riverStations, setRiverStations] = useState<RiverStation[]>(INITIAL_RIVER_STATIONS);
  const [isUploadOpen, setIsUploadOpen] = useState<boolean>(false);
  const [isAuditOpen, setIsAuditOpen] = useState<boolean>(false);
  const [rainfallLastFetch, setRainfallLastFetch] = useState<string>('Loaded at app initialization');
  const [riverLastFetch, setRiverLastFetch] = useState<string>('Loaded at app initialization');
  const [earthquakes, setEarthquakes] = useState<EarthquakeEvent[]>([]);
  const [earthquakeStatus, setEarthquakeStatus] = useState<'LIVE' | 'FALLBACK_VERIFIED' | 'ERROR'>('LIVE');
  const [earthquakeLastFetch, setEarthquakeLastFetch] = useState<string>('Initializing seismic stream...');
  const [demoSimulation, setDemoSimulation] = useState<DemoSimulationState | null>(null);

  useEffect(() => {
    let isMounted = true;
    fetchEarthquakeData()
      .then((res) => {
        if (isMounted) {
          setEarthquakes(res.events);
          setEarthquakeStatus(res.connectionStatus);
          setEarthquakeLastFetch(res.lastSuccessfulFetch);
        }
      })
      .catch((err) => {
        console.error('Initial earthquake fetch error', err);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const handleAuthenticatedUser = (user: AuthUser) => {
    setCurrentUser(user);
    try {
      localStorage.setItem(STORAGE_AUTH_KEY, JSON.stringify(user));
    } catch {
      // ignore
    }
  };

  const handleLogin = (user: AuthUser, rememberMe: boolean) => {
    setCurrentUser(user);
    if (rememberMe) {
      try {
        localStorage.setItem(STORAGE_AUTH_KEY, JSON.stringify(user));
      } catch {
        // ignore
      }
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setStoredJwtToken(null);
    try {
      localStorage.removeItem(STORAGE_AUTH_KEY);
    } catch {
      // ignore
    }
  };

  const handleUpdateRole = (newRole: UserRole) => {
    if (!currentUser) return;
    const updated: AuthUser = {
      ...currentUser,
      role: newRole,
    };
    setCurrentUser(updated);
    try {
      localStorage.setItem(STORAGE_AUTH_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
  };

  const districtRainfall = useMemo(() => {
    return rainfallStations.filter((s) => matchesDistrictFilter(s.district, selectedDistrict));
  }, [rainfallStations, selectedDistrict]);

  const districtRivers = useMemo(() => {
    return riverStations.filter((r) => matchesDistrictFilter(r.district, selectedDistrict));
  }, [riverStations, selectedDistrict]);

  const latestRainfallStation = useMemo(() => {
    if (districtRainfall.length === 0) return undefined;
    const reporting = districtRainfall.filter((s) => s.rainfall_1h_mm !== null);
    if (reporting.length > 0) {
      return [...reporting].sort((a, b) => (b.rainfall_24h_mm ?? 0) - (a.rainfall_24h_mm ?? 0))[0];
    }
    return districtRainfall[0];
  }, [districtRainfall]);

  const latestRiverStation = useMemo(() => {
    if (!latestRainfallStation) {
      return districtRivers.length > 0 ? districtRivers[0] : undefined;
    }
    const exactMatch = riverStations.find(
      (r) =>
        r.district.toLowerCase() === latestRainfallStation.district.toLowerCase() &&
        r.station.toLowerCase() === latestRainfallStation.station.toLowerCase()
    );
    if (exactMatch) return exactMatch;

    const districtMatch = riverStations.find(
      (r) => r.district.toLowerCase() === latestRainfallStation.district.toLowerCase()
    );
    return districtMatch || (districtRivers.length > 0 ? districtRivers[0] : undefined);
  }, [latestRainfallStation, riverStations, districtRivers]);

  const activeRisk = useMemo(() => {
    return calculateRisk(
      latestRainfallStation?.rainfall_1h_mm,
      latestRainfallStation?.rainfall_6h_mm,
      latestRainfallStation?.rainfall_24h_mm,
      latestRiverStation?.discharge_m3s,
      latestRiverStation?.previous_discharge_m3s,
      Boolean(latestRiverStation)
    );
  }, [latestRainfallStation, latestRiverStation]);

  const dataFreshnessTimestamp = '29 Oct 2026, 08:30 IST';

  if (!currentUser) {
    return <LoginPage onLogin={handleLogin} />;
  }

  return (
    <div className="min-h-screen bg-[#050a12] text-slate-100 flex flex-col font-sans selection:bg-[#5eead4] selection:text-slate-950">
      <Header
        activeTab={activeTab}
        setActiveTab={navigateTo}
        selectedDistrict={selectedDistrict}
        setSelectedDistrict={setSelectedDistrict}
        currentUser={currentUser}
        onLogout={handleLogout}
        onOpenUpload={() => setIsUploadOpen(true)}
      />

      <main
        className={
          activeTab === 'home'
            ? 'flex-1 w-full'
            : 'flex-1 max-w-[1600px] w-full mx-auto p-4 lg:p-6 space-y-6'
        }
      >
        {/* Consistent Interior Back / Home Page Breadcrumb Bar */}
        {activeTab !== 'home' && (
          <nav
            aria-label="Page navigation breadcrumb"
            className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.08] text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <button
                onClick={handleGoBack}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#081322] hover:bg-[#10223b] border border-white/10 text-slate-200 hover:text-white font-medium transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#5eead4]" />
                <span>Back</span>
              </button>
              <button
                onClick={() => navigateTo('home')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#081322] hover:bg-[#10223b] border border-white/10 text-slate-300 hover:text-[#5eead4] font-medium transition-colors cursor-pointer shrink-0"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Home</span>
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-slate-600 shrink-0" />
              <span className="font-semibold text-[#5eead4] truncate">
                {PAGE_TITLES[activeTab] || 'Overview'}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {activeTab !== 'alerts' && (
                <button
                  onClick={() => navigateTo('alerts')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#081322] hover:bg-[#10223b] border border-cyan-500/20 text-slate-200 hover:text-[#5eead4] font-medium transition-colors cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5 text-[#5eead4]" />
                  <span>Alert Centre</span>
                </button>
              )}
              {activeTab !== 'kaveri' && (
                <button
                  onClick={() => navigateTo('kaveri')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#081322] hover:bg-[#10223b] border border-emerald-400/25 text-emerald-200 hover:text-emerald-100 font-medium transition-colors cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5 text-[#5eead4]" />
                  <span>Kaveri</span>
                </button>
              )}
              {activeTab !== 'demo' && (
                <button
                  onClick={() => navigateTo('demo')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#081322] hover:bg-[#10223b] border border-amber-400/25 text-amber-200 hover:text-amber-100 font-medium transition-colors cursor-pointer"
                >
                  <FlaskConical className="w-3.5 h-3.5 text-amber-300" />
                  <span>Demo</span>
                </button>
              )}
            </div>
          </nav>
        )}

        {/* 1. Home (minimal landing hero + 3D Earth + dedicated page cards) */}
        {activeTab === 'home' && (
          <HomePage
            selectedDistrict={selectedDistrict}
            onSelectDistrict={setSelectedDistrict}
            onNavigateTab={navigateTo}
            rainfallStations={rainfallStations}
            riverStations={riverStations}
            activeRisk={activeRisk}
            earthquakes={earthquakes}
            earthquakeStatus={earthquakeStatus}
            earthquakeLastFetch={earthquakeLastFetch}
            dataFreshnessTimestamp={dataFreshnessTimestamp}
          />
        )}

        {/* 2. Dashboard (key statistics, charts and monitoring summaries only) */}
        {activeTab === 'overview' && (
          <LiveOverview
            selectedDistrict={selectedDistrict}
            latestRainfallStation={latestRainfallStation}
            latestRiverStation={latestRiverStation}
            activeRisk={activeRisk}
            rainfallStations={rainfallStations}
            riverStations={riverStations}
            totalRainStations={rainfallStations.length}
            totalRiverStations={riverStations.length}
            dataFreshnessTimestamp={dataFreshnessTimestamp}
            onSelectDistrict={setSelectedDistrict}
            onNavigateTab={navigateTo}
            earthquakes={earthquakes}
            earthquakeStatus={earthquakeStatus}
            earthquakeLastFetch={earthquakeLastFetch}
            demoSimulation={demoSimulation}
            onResetDemo={() => setDemoSimulation(null)}
            onSyncEarthquakes={(events, status, lastFetch) => {
              setEarthquakes(events);
              setEarthquakeStatus(status);
              setEarthquakeLastFetch(lastFetch);
            }}
          />
        )}

        {/* 3. Karnataka Map (interactive 3D map and map layers only) */}
        {activeTab === 'map' && (
          <KarnatakaMapHub
            rainfallStations={rainfallStations}
            riverStations={riverStations}
            earthquakes={earthquakes}
            selectedDistrict={selectedDistrict}
            onSelectDistrict={setSelectedDistrict}
            onNavigateTab={navigateTo}
          />
        )}

        {/* 4. Flood Monitoring (rainfall, river observations and flood-risk assessment only) */}
        {activeTab === 'flood' && (
          <FloodIntelligenceHub
            rainfallStations={rainfallStations}
            riverStations={riverStations}
            selectedDistrict={selectedDistrict}
            onSelectDistrict={setSelectedDistrict}
            onNavigateTab={navigateTo}
          />
        )}

        {/* 6. Earthquake Monitoring (verified earthquake observations and historical records only) */}
        {activeTab === 'earthquake' && (
          <EarthquakeMonitoring onNavigateTab={navigateTo} />
        )}

        {/* Dedicated Smart Alert Centre Page */}
        {activeTab === 'alerts' && (
          <SmartAlertSystem
            rainfallStations={rainfallStations}
            riverStations={riverStations}
            earthquakes={earthquakes}
            selectedDistrict={selectedDistrict}
            currentUser={currentUser}
            demoSimulation={demoSimulation}
          />
        )}

        {/* State Operator Control Centre (All 31 Karnataka Districts) */}
        {activeTab === 'operator' && (
          <StateOperatorCentre
            currentUser={currentUser}
            onAuthenticated={handleAuthenticatedUser}
            onNavigateTab={navigateTo}
            onInspectDistrictVolunteer={(district) => navigateTo('volunteer', district)}
          />
        )}

        {/* Separate District Volunteer Dashboard (31 Districts, Strictly District-Isolated) */}
        {activeTab === 'volunteer' && (
          <DistrictVolunteerDashboard
            currentUser={currentUser}
            requestedDistrict={requestedVolunteerDistrict}
            onSelectInspectDistrict={(district) => navigateTo('volunteer', district)}
            onAuthenticated={handleAuthenticatedUser}
          />
        )}

        {/* Karnataka Safe Evacuation Map */}
        {activeTab === 'safemap' && (
          <KarnatakaSafeMapPage
            currentUser={currentUser}
            selectedDistrict={selectedDistrict}
          />
        )}

        {/* After-Disaster Recovery & District Report Summary */}
        {activeTab === 'recovery' && (
          <AfterDisasterRecoveryPage
            currentUser={currentUser}
            onAuthenticated={handleAuthenticatedUser}
          />
        )}

        {/* 7. About & Help (project details, data sources and safety guidance only) */}
        {activeTab === 'about' && <AboutPage onNavigateTab={navigateTo} />}

        {/* Kaveri Voice & English/Kannada Assistant */}
        {activeTab === 'kaveri' && (
          <KaveriAssistant
            rainfallStations={rainfallStations}
            riverStations={riverStations}
            earthquakes={earthquakes}
          />
        )}

        {/* Dedicated Isolated Disaster Simulation Demo Page */}
        {activeTab === 'demo' && (
          <DemoWorkflowPage
            currentUser={currentUser}
            onAuthenticated={handleAuthenticatedUser}
          />
        )}

        {/* Internal-only SQLite Developer Analytics (hidden from public navigation) */}
        {activeTab === 'analytics' && (
          <BackendAnalyticsDashboard
            rainfallStations={rainfallStations}
            riverStations={riverStations}
            earthquakes={earthquakes}
          />
        )}

        {/* Data Sources Audit & Account Settings */}
        {activeTab === 'datasources' && (
          <DataSourcesPage
            rainfallLastFetch={rainfallLastFetch}
            riverLastFetch={riverLastFetch}
            rainfallObsTimestamp={latestRainfallStation?.datetime}
            riverObsTimestamp={latestRiverStation?.datetime}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsPage
            currentUser={currentUser}
            onUpdateRole={handleUpdateRole}
            onAuthenticated={handleAuthenticatedUser}
            onLogout={handleLogout}
            defaultScope={selectedDistrict}
            onUpdateDefaultScope={setSelectedDistrict}
          />
        )}
      </main>

      <DataImportModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onImportRainfall={(stns) => {
          setRainfallStations(stns);
          setRainfallLastFetch(`Manual CSV imported at ${new Date().toLocaleTimeString()} IST`);
          setIsUploadOpen(false);
        }}
        onImportRiver={(stns) => {
          setRiverStations(stns);
          setRiverLastFetch(`Manual CSV imported at ${new Date().toLocaleTimeString()} IST`);
          setIsUploadOpen(false);
        }}
      />

      <DataAuditModal
        isOpen={isAuditOpen}
        onClose={() => setIsAuditOpen(false)}
        rainfallLastFetch={rainfallLastFetch}
        riverLastFetch={riverLastFetch}
        rainfallObsTimestamp={latestRainfallStation?.datetime}
        riverObsTimestamp={latestRiverStation?.datetime}
      />
    </div>
  );
}
