import React, { useState } from 'react';
import {
  ChevronDown,
  Menu,
  X,
  LogOut,
  Settings,
  Upload,
  MapPin,
} from 'lucide-react';
import { AuthUser } from '../types';
import { KARNATAKA_DISTRICTS } from '../data/karnatakaDistricts';

interface HeaderProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  selectedDistrict?: string;
  setSelectedDistrict?: (district: string) => void;
  currentUser?: AuthUser;
  onLogout?: () => void;
  onOpenUpload?: () => void;
}

const BrandLogoMark: React.FC = () => (
  <svg
    viewBox="0 0 28 28"
    className="w-7 h-7 shrink-0"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <circle cx="14" cy="14" r="12.25" stroke="url(#kdiGrad)" strokeWidth="1.35" strokeOpacity="0.9" />
    <ellipse cx="14" cy="14" rx="5.5" ry="12" stroke="#5eead4" strokeWidth="1" strokeOpacity="0.42" />
    <path d="M2.5 14H25.5" stroke="#38bdf8" strokeWidth="1" strokeOpacity="0.35" />
    <path
      d="M9.5 16.5C11.2 14.4 13.1 14.4 14.8 16.5C16.2 18.2 17.6 18.1 19 16.2"
      stroke="#2dd4bf"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    <circle cx="14" cy="9.5" r="1.5" fill="#67e8f9" />
    <defs>
      <linearGradient id="kdiGrad" x1="2" y1="2" x2="26" y2="26" gradientUnits="userSpaceOnUse">
        <stop stopColor="#2dd4bf" />
        <stop offset="1" stopColor="#38bdf8" />
      </linearGradient>
    </defs>
  </svg>
);

const PRIMARY_NAV_ITEMS = [
  { id: 'home', label: 'Home' },
  { id: 'overview', label: 'Dashboard' },
  { id: 'map', label: 'Karnataka Map' },
  { id: 'safemap', label: 'Safe Map' },
  { id: 'flood', label: 'Flood' },
  { id: 'earthquake', label: 'Seismic' },
  { id: 'demo', label: 'Demo' },
  { id: 'about', label: 'About & Help' },
];

const OPS_SUB_ITEMS = [
  { id: 'operator', label: 'State Operator Control Centre' },
  { id: 'volunteer', label: 'District Volunteer Dashboard' },
  { id: 'safemap', label: 'Karnataka Safe Map' },
  { id: 'recovery', label: 'After-Disaster Recovery' },
  { id: 'alerts', label: 'Smart Alert Centre' },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  selectedDistrict = 'Coastal Karnataka',
  setSelectedDistrict,
  currentUser,
  onLogout,
  onOpenUpload,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [opsDropdownOpen, setOpsDropdownOpen] = useState(false);

  const isHome = activeTab === 'home';
  const isOpsActive = ['operator', 'volunteer', 'recovery', 'alerts'].includes(activeTab);

  const handleNavClick = (id: string) => {
    setActiveTab(id);
    setMobileMenuOpen(false);
    setUserDropdownOpen(false);
    setOpsDropdownOpen(false);
  };

  return (
    <header
      className={`sticky top-0 z-40 border-b px-5 sm:px-8 lg:px-12 py-3.5 transition-colors duration-200 ${
        isHome
          ? 'bg-[#050a12]/90 border-white/[0.07]'
          : 'bg-[#060d18]/95 border-cyan-500/15'
      }`}
    >
      <div className="flex items-center justify-between gap-6 max-w-[1600px] mx-auto">
        {/* Left Zone: Custom Logo + Brand Name */}
        <button
          onClick={() => handleNavClick('home')}
          className="flex items-center gap-2.5 shrink-0 cursor-pointer group text-left"
        >
          <BrandLogoMark />
          <span className="font-display text-sm sm:text-[15px] font-semibold tracking-tight text-slate-50 whitespace-nowrap shrink-0 group-hover:text-[#5eead4] transition-colors">
            Karnataka Disaster Intelligence
          </span>
        </button>

        {/* Center Zone: Minimal Single-Line Navigation */}
        <nav className="hidden lg:flex items-center gap-3 xl:gap-4 2xl:gap-5" aria-label="Main Navigation">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-1 text-[12px] xl:text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive ? 'text-[#5eead4] font-semibold' : 'text-slate-300 hover:text-white'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-gradient-to-r from-[#2dd4bf] to-[#38bdf8]" />
                )}
              </button>
            );
          })}

          {/* Operations Dropdown Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpsDropdownOpen((prev) => !prev)}
              aria-expanded={opsDropdownOpen}
              className={`relative inline-flex items-center gap-1 py-1 text-[12px] xl:text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isOpsActive ? 'text-[#5eead4] font-semibold' : 'text-slate-300 hover:text-white'
              }`}
            >
              <span>Operations</span>
              <ChevronDown className="w-3.5 h-3.5" />
              {isOpsActive && (
                <span className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-gradient-to-r from-[#2dd4bf] to-[#38bdf8]" />
              )}
            </button>

            {opsDropdownOpen && (
              <div className="absolute left-0 mt-2 w-60 bg-[#081426] border border-cyan-500/25 rounded-xl shadow-2xl py-1.5 z-50">
                {OPS_SUB_ITEMS.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => handleNavClick(sub.id)}
                    className={`w-full text-left px-3.5 py-2 text-xs transition-colors cursor-pointer ${
                      activeTab === sub.id
                        ? 'bg-[#0f2642] text-[#5eead4] font-semibold'
                        : 'text-slate-200 hover:text-white hover:bg-[#0f223d]'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </nav>

        {/* Right Zone: Get Started CTA (+ Interior Operator Menu) + Mobile Hamburger */}
        <div className="flex items-center gap-3 shrink-0">
          {!isHome && setSelectedDistrict && (
            <div className="hidden 2xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#091526] border border-cyan-500/20">
              <MapPin className="w-3.5 h-3.5 text-[#5eead4] shrink-0" />
              <select
                value={selectedDistrict}
                onChange={(e) => setSelectedDistrict(e.target.value)}
                aria-label="Select monitoring district scope"
                className="bg-transparent text-xs text-slate-200 font-medium focus:outline-none cursor-pointer max-w-[130px]"
              >
                <option value="Coastal Karnataka" className="bg-[#081526]">Coastal Karnataka</option>
                <option value="All districts" className="bg-[#081526]">All 31 Districts</option>
                {KARNATAKA_DISTRICTS.map((d) => (
                  <option key={d.id} value={d.name} className="bg-[#081526]">
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Primary Action Button */}
          <button
            onClick={() => handleNavClick('overview')}
            className="hidden sm:inline-flex items-center justify-center px-5 py-2 rounded-full bg-gradient-to-r from-[#2dd4bf] to-[#38bdf8] hover:from-[#5eead4] hover:to-[#67e8f9] text-[#031017] text-xs font-semibold tracking-wide transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Get Started
          </button>

          {/* Compact Account Settings Menu (Interior pages only) */}
          {currentUser && !isHome && (
            <div className="relative">
              <button
                onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                className="flex items-center gap-1.5 py-1 pl-1.5 pr-2 rounded-full bg-[#0b1b30]/90 border border-cyan-500/20 hover:border-cyan-400/50 transition-colors cursor-pointer shrink-0"
                aria-expanded={userDropdownOpen}
                aria-label="Operator settings menu"
              >
                <div className="w-6 h-6 rounded-full bg-gradient-to-br from-[#2dd4bf] to-[#38bdf8] text-[#041014] font-bold text-[11px] flex items-center justify-center">
                  {currentUser.avatarInitials}
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {userDropdownOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-[#081426] border border-cyan-500/25 rounded-xl shadow-2xl py-1 z-50">
                  <div className="px-3.5 py-2.5 border-b border-slate-800">
                    <div className="text-xs font-bold text-white">{currentUser.name}</div>
                    <div className="text-[11px] text-slate-400 truncate">{currentUser.email}</div>
                    <div className="text-[11px] text-[#5eead4] font-medium mt-0.5">
                      {currentUser.role}
                    </div>
                  </div>

                  {currentUser.role === 'Administrator' && onOpenUpload && (
                    <button
                      onClick={() => {
                        setUserDropdownOpen(false);
                        onOpenUpload();
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs text-cyan-300 hover:bg-[#0f223d] flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Import Telemetry CSV</span>
                    </button>
                  )}

                  <button
                    onClick={() => handleNavClick('settings')}
                    className="w-full text-left px-3.5 py-2 text-xs text-slate-200 hover:text-white hover:bg-[#0f223d] flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5 text-slate-400" />
                    <span>Settings &amp; Role</span>
                  </button>

                  {onLogout && (
                    <button
                      onClick={() => {
                        setUserDropdownOpen(false);
                        onLogout();
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs text-red-300 hover:bg-red-950/40 flex items-center gap-2 border-t border-slate-800 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Mobile / Tablet Hamburger Menu Toggle */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 rounded-lg bg-white/[0.06] border border-white/15 text-slate-200 hover:text-white lg:hidden cursor-pointer"
            aria-label="Toggle Menu"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile / Tablet Hamburger Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden mt-3 pt-3 border-t border-white/10 flex flex-col gap-1.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
            {[
              ...PRIMARY_NAV_ITEMS,
              { id: 'operator', label: 'State Operator Centre' },
              { id: 'volunteer', label: 'District Volunteer Dashboard' },
              { id: 'recovery', label: 'After-Disaster Recovery' },
              { id: 'kaveri', label: 'Kaveri Voice' },
              { id: 'alerts', label: 'Alert Centre' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                aria-current={activeTab === item.id ? 'page' : undefined}
                className={`px-3 py-2.5 text-xs font-medium rounded-lg text-left transition-colors cursor-pointer ${
                  activeTab === item.id
                    ? 'bg-cyan-500/15 text-[#5eead4] font-semibold'
                    : 'text-slate-200 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {!isHome && setSelectedDistrict && (
            <div className="pt-2 border-t border-white/10 flex items-center gap-2 px-1">
              <MapPin className="w-3.5 h-3.5 text-[#5eead4] shrink-0" />
              <select
                value={selectedDistrict}
                onChange={(e) => setSelectedDistrict(e.target.value)}
                aria-label="Select monitoring district"
                className="w-full bg-[#081526] border border-cyan-500/20 rounded-lg px-2.5 py-2 text-xs text-slate-200 focus:outline-none"
              >
                <option value="Coastal Karnataka">Coastal Karnataka</option>
                <option value="All districts">All 31 Districts</option>
                {KARNATAKA_DISTRICTS.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            onClick={() => handleNavClick('overview')}
            className="mt-1 sm:hidden px-4 py-2.5 rounded-full bg-gradient-to-r from-[#2dd4bf] to-[#38bdf8] text-[#031017] text-xs font-semibold tracking-wide text-center cursor-pointer"
          >
            Get Started
          </button>
        </div>
      )}
    </header>
  );
};
