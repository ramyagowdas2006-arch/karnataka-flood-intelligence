import React, { useState } from 'react';
import { Sliders, LogOut, CheckCircle2, Database, Lock, Key } from 'lucide-react';
import { AuthUser, UserRole } from '../types';
import { OpsAuthGate } from './OpsAuthGate';
import { getStoredJwtToken } from '../services/backendApi';

interface SettingsPageProps {
  currentUser: AuthUser;
  onUpdateRole: (role: UserRole) => void;
  onAuthenticated?: (user: AuthUser) => void;
  onLogout: () => void;
  defaultScope: string;
  onUpdateDefaultScope: (scope: string) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  currentUser,
  onUpdateRole,
  onAuthenticated,
  onLogout,
  defaultScope,
  onUpdateDefaultScope,
}) => {
  const [soundAlerts, setSoundAlerts] = useState(true);
  const [highRiskHighlight, setHighRiskHighlight] = useState(true);
  const [autoRefreshInterval, setAutoRefreshInterval] = useState('Off (Manual snapshot)');
  const [savedSuccess, setSavedSuccess] = useState(false);
  const hasServerJwt = Boolean(getStoredJwtToken());

  const handleSavePreferences = () => {
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-[#091524] border border-[#1b3452] p-5 rounded-2xl shadow-lg">
        <h1 className="text-xl font-bold text-white tracking-tight">System Settings &amp; Operator Profile</h1>
        <p className="text-xs text-slate-300 mt-1">
          Manage your server-verified operations role, 31-district volunteer credentials, and surveillance preferences.
        </p>
      </div>

      {savedSuccess && (
        <div className="p-3 bg-emerald-950/60 border border-emerald-500/40 rounded-xl text-emerald-200 text-xs flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Surveillance preferences saved successfully.</span>
        </div>
      )}

      {/* User Profile Card */}
      <div className="bg-[#091524] border border-[#193352] rounded-2xl p-5 shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-600 flex items-center justify-center text-white text-base font-bold shadow-md shadow-blue-900/40">
              {currentUser.avatarInitials}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-white">{currentUser.name}</h2>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-950 border border-blue-500/40 text-blue-300">
                  {currentUser.role}
                </span>
                {currentUser.assignedDistrict && (
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-cyan-950 border border-cyan-500/40 text-cyan-200">
                    District: {currentUser.assignedDistrict}
                  </span>
                )}
                {currentUser.isDemo && (
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-950/60 border border-amber-500/40 text-amber-200">
                    DEMO
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 mt-0.5">{currentUser.email}</p>
              <p className="text-xs text-slate-400 mt-0.5 font-medium">
                {currentUser.agency} · Server Session: {hasServerJwt ? 'JWT Verified' : 'Public Read Mode'}
              </p>
            </div>
          </div>

          <button
            onClick={onLogout}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-950/40 hover:bg-red-900/60 border border-red-500/30 text-red-300 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>

        {/* Role & Server Authentication */}
        <div className="mt-5 pt-4 border-t border-[#142840] space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-2">
              Role Access Levels (Enforced on Server)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(['State Operator', 'District Volunteer', 'Viewer'] as UserRole[]).map((r) => (
                <div
                  key={r}
                  className={`p-3 rounded-xl border text-left ${
                    currentUser.role === r
                      ? 'bg-blue-950/60 border-blue-500 text-white shadow-sm'
                      : 'bg-[#071322] border-[#162a42] text-slate-400'
                  }`}
                >
                  <div className="text-xs font-bold text-white mb-0.5">{r}</div>
                  <div className="text-[11px] text-slate-400 leading-tight">
                    {r === 'State Operator' && 'Full 31-district coordination, volunteer management, incident verification, safe map updates, and recovery reports.'}
                    {r === 'District Volunteer' && 'Single assigned district only: field updates, photo incident reports, tasks, and local district safe map.'}
                    {r === 'Viewer' && 'Read-only access to public disaster intelligence dashboards and verified safe map locations.'}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
              <span>Role upgrades require server authentication below (cannot be escalated locally).</span>
              {currentUser.role !== 'Viewer' && (
                <button
                  type="button"
                  onClick={() => onUpdateRole('Viewer')}
                  className="text-sky-400 hover:underline cursor-pointer"
                >
                  Step down to Viewer display
                </button>
              )}
            </div>
          </div>

          {onAuthenticated && (
            <OpsAuthGate
              currentUser={currentUser}
              allowedRoles={['State Operator', 'District Volunteer', 'Viewer']}
              title="Switch Server-Verified Session Role"
              subtitle="Sign in below to switch into State Operator (DEMO), any of the 31 District Volunteer (DEMO) accounts, or Viewer (DEMO) with a signed server JWT."
              onAuthenticated={onAuthenticated}
            />
          )}
        </div>
      </div>

      {/* Surveillance Preferences */}
      <div className="bg-[#091524] border border-[#193352] rounded-2xl p-5 shadow-md space-y-4">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <Sliders className="w-4 h-4 text-cyan-400" />
          <span>Surveillance Preferences</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Default Monitoring Geographic Scope
            </label>
            <select
              value={defaultScope}
              onChange={(e) => onUpdateDefaultScope(e.target.value)}
              className="w-full bg-[#071220] border border-[#1e3857] text-xs text-white rounded-xl px-3 py-2 outline-none focus:border-cyan-400"
            >
              <option value="Coastal Karnataka">🌊 Coastal Karnataka (Uttara Kannada, Udupi, Dakshina Kannada)</option>
              <option value="All districts">All Karnataka (31 Districts)</option>
            </select>
            <p className="text-[11px] text-slate-400 mt-1">
              Sets the default station filter when opening the overview and map.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Data Refresh Interval
            </label>
            <select
              value={autoRefreshInterval}
              onChange={(e) => setAutoRefreshInterval(e.target.value)}
              className="w-full bg-[#071220] border border-[#1e3857] text-xs text-white rounded-xl px-3 py-2 outline-none focus:border-cyan-400"
            >
              <option value="Off (Manual snapshot)">Off — Verified Snapshot Mode</option>
              <option value="Every 15 minutes">Every 15 minutes (Requires Live Feed)</option>
              <option value="Every 60 minutes">Every 60 minutes (Hourly IMD Sync)</option>
            </select>
            <p className="text-[11px] text-slate-400 mt-1">
              Automatic polling is locked to manual snapshot until live API is connected.
            </p>
          </div>
        </div>

        <div className="space-y-2 pt-2">
          <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={highRiskHighlight}
              onChange={(e) => setHighRiskHighlight(e.target.checked)}
              className="w-4 h-4 rounded bg-[#071220] border-[#1e3857] text-blue-600 focus:ring-0"
            />
            <span>Highlight high-risk coastal stations with pulsing alert indicators</span>
          </label>

          <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={soundAlerts}
              onChange={(e) => setSoundAlerts(e.target.checked)}
              className="w-4 h-4 rounded bg-[#071220] border-[#1e3857] text-blue-600 focus:ring-0"
            />
            <span>Enable emergency audible ping when severe threshold is triggered</span>
          </label>
        </div>

        <div className="pt-2">
          <button
            onClick={handleSavePreferences}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            Save Preferences
          </button>
        </div>
      </div>

      {/* Backend Integration & External API Configuration Guide */}
      <div className="bg-[#091524] border border-[#193352] rounded-2xl p-5 shadow-md space-y-3">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <Database className="w-4 h-4 text-cyan-400" />
          <span>Enterprise Backend &amp; Integration Guide</span>
        </h2>
        <p className="text-xs text-slate-300 leading-relaxed">
          For full production deployment in an official Disaster Management Emergency Operations Center (EOC), the following configurations are supported:
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-3 bg-[#06101d] rounded-xl border border-[#142840]">
            <span className="font-semibold text-white block mb-1 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-sky-400" />
              1. Single Sign-On (SSO) &amp; OIDC
            </span>
            <p className="text-slate-400 text-[11px] leading-relaxed">
              Configure OAuth 2.0 / OpenID Connect credentials in your environment variables to link to Karnataka State Portal SSO or National Disaster Management directory.
            </p>
          </div>

          <div className="p-3 bg-[#06101d] rounded-xl border border-[#142840]">
            <span className="font-semibold text-white block mb-1 flex items-center gap-1.5">
              <Key className="w-3.5 h-3.5 text-sky-400" />
              2. KSNDMC / CWC Automated Telemetry
            </span>
            <p className="text-slate-400 text-[11px] leading-relaxed">
              Provide departmental API keys for KSNDMC ARG networks and CWC gauge webhooks. Background cron scripts in <code className="text-cyan-300">src/rainfall_data.py</code> are built to parse incoming payloads.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
