import React, { useState } from 'react';
import { Shield, Lock, Mail, AlertCircle, UserCheck, ChevronRight, LogOut } from 'lucide-react';
import { AuthUser, UserRole } from '../types';
import { KARNATAKA_DISTRICTS } from '../data/karnatakaDistricts';
import { backendApi, getStoredJwtToken, setStoredJwtToken } from '../services/backendApi';

interface OpsAuthGateProps {
  currentUser: AuthUser;
  allowedRoles: UserRole[];
  title: string;
  subtitle: string;
  onAuthenticated: (user: AuthUser) => void;
  defaultVolunteerDistrict?: string;
}

export function isOperatorAuthorizedRole(role?: UserRole | string): boolean {
  return role === 'State Operator' || role === 'Administrator' || role === 'Monitoring operator';
}

export const OpsAuthGate: React.FC<OpsAuthGateProps> = ({
  currentUser,
  allowedRoles,
  title,
  subtitle,
  onAuthenticated,
  defaultVolunteerDistrict = 'Bengaluru Urban',
}) => {
  const [email, setEmail] = useState('state.operator@karnataka-disaster.gov.in');
  const [password, setPassword] = useState('CoastalFlood@2026');
  const [selectedVolDistrict, setSelectedVolDistrict] = useState<string>(defaultVolunteerDistrict);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasJwt = Boolean(getStoredJwtToken());

  const handleSelectPreset = (mode: 'operator' | 'volunteer' | 'viewer', districtName = selectedVolDistrict) => {
    setError(null);
    if (mode === 'operator') {
      setEmail('state.operator@karnataka-disaster.gov.in');
      setPassword('CoastalFlood@2026');
    } else if (mode === 'volunteer') {
      const distMeta = KARNATAKA_DISTRICTS.find((d) => d.name === districtName) || KARNATAKA_DISTRICTS[0];
      setSelectedVolDistrict(distMeta.name);
      setEmail(`volunteer.${distMeta.id}@karnataka-disaster.gov.in`);
      setPassword('CoastalFlood@2026');
    } else {
      setEmail('viewer@karnataka-disaster.gov.in');
      setPassword('CoastalFlood@2026');
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await backendApi.login(email.trim(), password);
      const u = res.user;
      const roleCast = (u.role || 'Viewer') as UserRole;
      const parts = u.full_name.split(' ').filter(Boolean);
      const initials =
        parts.length >= 2
          ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
          : u.full_name.slice(0, 2).toUpperCase();

      onAuthenticated({
        id: String(u.id),
        name: u.full_name,
        email: u.email,
        role: roleCast,
        agency: u.agency,
        avatarInitials: initials,
        assignedDistrict: u.assigned_district || null,
        isDemo: Boolean(u.is_demo),
      });
    } catch (err: any) {
      setError(err.message || 'Authentication failed. Check email and password.');
    } finally {
      setBusy(false);
    }
  };

  const handleClearSession = () => {
    setStoredJwtToken(null);
    setError(null);
  };

  return (
    <div className="max-w-3xl mx-auto my-6 rounded-xl bg-[#071426] border border-white/10 p-6 sm:p-8 text-slate-100 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-white/10 pb-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#5eead4]">
            <Shield className="w-4 h-4" />
            <span>Server-Verified Operations Access</span>
          </div>
          <h2 className="font-display text-xl font-bold text-white">{title}</h2>
          <p className="text-xs text-slate-300 leading-relaxed max-w-xl">{subtitle}</p>
        </div>

        {hasJwt && (
          <button
            type="button"
            onClick={handleClearSession}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0d1f36] hover:bg-[#132c4d] border border-white/10 text-xs text-slate-200 cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5 text-amber-300" />
            <span>Switch Account</span>
          </button>
        )}
      </div>

      {hasJwt && !allowedRoles.includes(currentUser.role) && (
        <div className="rounded-lg bg-amber-950/40 border border-amber-500/40 p-4 text-xs text-amber-100 space-y-1">
          <div className="font-semibold text-amber-300">Role Authorization Required</div>
          <p>
            Signed in as <strong>{currentUser.name}</strong> ({currentUser.role}
            {currentUser.assignedDistrict ? ` · ${currentUser.assignedDistrict}` : ''}). This page requires:{' '}
            <strong>{allowedRoles.join(' or ')}</strong>.
          </p>
        </div>
      )}

      {/* Quick Demo Role Selector */}
      <div className="space-y-3">
        <div className="text-xs font-semibold text-slate-200">
          Select Account Mode (DEMO Credentials Clearly Labeled)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => handleSelectPreset('operator')}
            className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
              email === 'state.operator@karnataka-disaster.gov.in'
                ? 'bg-[#0e2644] border-[#5eead4]/60 text-white'
                : 'bg-[#050e1c] border-white/10 text-slate-300 hover:border-white/25'
            }`}
          >
            <div className="text-xs font-bold text-white">State Operator (DEMO)</div>
            <div className="text-[11px] text-slate-400 mt-1">
              Full control over all 31 districts, volunteers, safe map, and recovery reports.
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleSelectPreset('volunteer', selectedVolDistrict)}
            className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
              email.startsWith('volunteer.')
                ? 'bg-[#0e2644] border-[#5eead4]/60 text-white'
                : 'bg-[#050e1c] border-white/10 text-slate-300 hover:border-white/25'
            }`}
          >
            <div className="text-xs font-bold text-white">District Volunteer (DEMO)</div>
            <div className="text-[11px] text-slate-400 mt-1">
              Scoped login for 1 assigned district only. Cross-district access blocked on server.
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleSelectPreset('viewer')}
            className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
              email === 'viewer@karnataka-disaster.gov.in'
                ? 'bg-[#0e2644] border-[#5eead4]/60 text-white'
                : 'bg-[#050e1c] border-white/10 text-slate-300 hover:border-white/25'
            }`}
          >
            <div className="text-xs font-bold text-white">Public Viewer (DEMO)</div>
            <div className="text-[11px] text-slate-400 mt-1">
              Read-only access to approved public information and verified safe locations.
            </div>
          </button>
        </div>

        {/* 31-District Volunteer Account Picker */}
        <div className="rounded-lg bg-[#050e1c] border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-300">
            <span className="font-semibold text-white">Individual District Volunteer Account (All 31 Districts):</span>
            <span className="block text-[11px] text-slate-400">
              Select any district to load its isolated volunteer account credentials.
            </span>
          </div>
          <select
            aria-label="Select District Volunteer Login"
            value={selectedVolDistrict}
            onChange={(e) => handleSelectPreset('volunteer', e.target.value)}
            className="bg-[#0a182c] border border-cyan-500/30 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#5eead4]"
          >
            {KARNATAKA_DISTRICTS.map((d) => (
              <option key={d.id} value={d.name}>
                {d.name} Volunteer Dashboard (DEMO)
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-950/50 border border-red-500/40 px-4 py-3 text-xs text-red-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleLoginSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/10">
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">Account Email</label>
          <div className="relative">
            <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full bg-[#050e1c] border border-white/15 focus:border-[#5eead4] rounded-lg pl-9 pr-3 py-2 text-xs text-white outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">Password</label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full bg-[#050e1c] border border-white/15 focus:border-[#5eead4] rounded-lg pl-9 pr-3 py-2 text-xs text-white outline-none"
            />
          </div>
        </div>

        <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-[#5eead4]" />
            <span>Authenticates with signed JWT &amp; server-side role/district isolation</span>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0f4c5c] hover:bg-[#146478] disabled:opacity-60 border border-[#5eead4]/40 text-xs font-semibold text-white cursor-pointer transition-colors"
          >
            <span>{busy ? 'Signing in...' : 'Sign In & Verify Role'}</span>
            <ChevronRight className="w-4 h-4 text-[#5eead4]" />
          </button>
        </div>
      </form>
    </div>
  );
};
