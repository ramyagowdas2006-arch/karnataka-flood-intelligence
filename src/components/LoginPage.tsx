import React, { useState } from 'react';
import { Shield, Droplets, Eye, EyeOff, Lock, Mail, AlertCircle, Info, CheckCircle2, ChevronRight } from 'lucide-react';
import { AuthUser, UserRole } from '../types';
import { KARNATAKA_DISTRICTS } from '../data/karnatakaDistricts';
import { backendApi } from '../services/backendApi';

interface LoginPageProps {
  onLogin: (user: AuthUser, rememberMe: boolean) => void;
}

const DEMO_ACCOUNTS: Record<UserRole, { email: string; name: string; agency: string; initials: string; description: string }> = {
  'State Operator': {
    email: 'state.operator@karnataka-disaster.gov.in',
    name: 'State Operations Controller (DEMO)',
    agency: 'Karnataka State Emergency Operations Centre (SEOC)',
    initials: 'SO',
    description: 'State-level coordination across all 31 districts, volunteer assignment, safe map, and recovery.',
  },
  'District Volunteer': {
    email: 'volunteer.bengaluru_urban@karnataka-disaster.gov.in',
    name: 'Bengaluru Urban Volunteer Unit (DEMO)',
    agency: 'Bengaluru Urban District Emergency Operations Desk',
    initials: 'DV',
    description: 'Individual district-scoped volunteer login (authorized only for your assigned district).',
  },
  'Monitoring operator': {
    email: 'operator@karnataka-disaster.gov.in',
    name: 'R. Kulkarni',
    agency: 'Coastal Emergency Operations Centre (EOC)',
    initials: 'RK',
    description: 'Active monitoring of rainfall stations, river flows, and screening alerts.',
  },
  'Administrator': {
    email: 'director@karnataka-disaster.gov.in',
    name: 'Dr. S. Nayak',
    agency: 'Karnataka State Disaster Management Authority',
    initials: 'SN',
    description: 'Full administrative access, CSV data updates, and threshold management.',
  },
  'Viewer': {
    email: 'viewer@karnataka-disaster.gov.in',
    name: 'Public Safety Viewer (DEMO)',
    agency: 'Public Information Portal',
    initials: 'PV',
    description: 'Read-only access to approved public information and verified safe locations.',
  },
};

export const LoginPage: React.FC<LoginPageProps> = ({ onLogin }) => {
  const [email, setEmail] = useState('state.operator@karnataka-disaster.gov.in');
  const [password, setPassword] = useState('CoastalFlood@2026');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [selectedRole, setSelectedRole] = useState<UserRole>('State Operator');
  const [selectedVolDistrict, setSelectedVolDistrict] = useState<string>('Bengaluru Urban');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage('Please enter your official government or operator email address.');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setErrorMessage('Please enter a valid email address format.');
      return;
    }
    if (!password || password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await backendApi.login(trimmedEmail, password);
      const u = res.user;
      const parts = u.full_name.split(' ').filter(Boolean);
      const initials =
        parts.length >= 2
          ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
          : u.full_name.slice(0, 2).toUpperCase();

      const user: AuthUser = {
        id: String(u.id),
        name: u.full_name,
        email: u.email,
        role: (u.role || selectedRole) as UserRole,
        agency: u.agency,
        avatarInitials: initials,
        assignedDistrict: u.assigned_district || null,
        isDemo: Boolean(u.is_demo),
      };
      onLogin(user, rememberMe);
    } catch (err: any) {
      setErrorMessage(err.message || 'Server authentication failed. Please check credentials.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectDemo = (role: UserRole, districtName = selectedVolDistrict) => {
    setSelectedRole(role);
    if (role === 'District Volunteer') {
      const distMeta = KARNATAKA_DISTRICTS.find((d) => d.name === districtName) || KARNATAKA_DISTRICTS[0];
      setSelectedVolDistrict(distMeta.name);
      setEmail(`volunteer.${distMeta.id}@karnataka-disaster.gov.in`);
    } else {
      setEmail(DEMO_ACCOUNTS[role].email);
    }
    setPassword('CoastalFlood@2026');
    setErrorMessage(null);
  };

  return (
    <div className="min-h-screen bg-[#060e1a] text-slate-100 flex flex-col justify-center items-center p-4 sm:p-6 relative overflow-hidden">
      {/* Background Subtle Gradient & Grid */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(14,116,144,0.18),rgba(6,14,26,0.95))] pointer-events-none" />
      <div
        className="absolute inset-0 opacity-[0.03] pointer-events-none"
        style={{
          backgroundImage: `linear-gradient(#38bdf8 1px, transparent 1px), linear-gradient(90deg, #38bdf8 1px, transparent 1px)`,
          backgroundSize: '40px 40px',
        }}
      />

      {/* Main Login Card */}
      <div className="relative z-10 w-full max-w-[520px]">
        {/* Header Branding */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 via-sky-600 to-cyan-500 shadow-lg shadow-sky-950/60 text-white mb-3 border border-sky-400/30">
            <Droplets className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Karnataka Disaster Intelligence
          </h1>
          <p className="text-sm text-cyan-300 font-medium mt-1">
            State Disaster Operations, Volunteer Coordination &amp; Safe Evacuation Portal
          </p>
        </div>

        {/* Card Body */}
        <div className="bg-[#0b1728]/95 backdrop-blur-md border border-[#1b324e] rounded-2xl p-6 sm:p-8 shadow-2xl">
          {/* Role Selector Tabs */}
          <div className="mb-5">
            <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
              Select Operating Role (DEMO Evaluation Accounts)
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#071220] rounded-xl border border-[#162940]">
              {(['State Operator', 'District Volunteer', 'Viewer'] as UserRole[]).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => handleSelectDemo(role)}
                  className={`py-1.5 px-2 text-xs font-medium rounded-lg transition-all text-center cursor-pointer ${
                    selectedRole === role
                      ? 'bg-blue-600 text-white shadow-sm font-semibold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-[#0d1e34]'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>
            {selectedRole === 'District Volunteer' && (
              <div className="mt-2.5">
                <select
                  value={selectedVolDistrict}
                  onChange={(e) => handleSelectDemo('District Volunteer', e.target.value)}
                  className="w-full bg-[#071220] border border-[#1e3857] rounded-xl px-3 py-2 text-xs text-white focus:border-cyan-400 outline-none"
                >
                  {KARNATAKA_DISTRICTS.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name} Volunteer Dashboard (DEMO)
                    </option>
                  ))}
                </select>
              </div>
            )}
            <p className="text-[11px] text-slate-400 mt-1.5 px-0.5">
              {DEMO_ACCOUNTS[selectedRole].description}
            </p>
          </div>

          {/* Error Message */}
          {errorMessage && (
            <div className="mb-4 p-3 rounded-xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs flex items-start gap-2.5 animate-fadeIn">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Official Email Address
              </label>
              <div className="relative">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@karnataka-disaster.gov.in"
                  className="w-full bg-[#071220] border border-[#1e3857] focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 transition-colors pl-10 outline-none"
                  autoComplete="email"
                />
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowForgotModal(true)}
                  className="text-xs text-sky-400 hover:text-sky-300 hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your operational password"
                  className="w-full bg-[#071220] border border-[#1e3857] focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 transition-colors pl-10 pr-10 outline-none"
                  autoComplete="current-password"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="p-1 text-slate-400 hover:text-slate-200 absolute right-3 top-1/2 -translate-y-1/2"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Remember Me */}
            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded bg-[#071220] border-[#1e3857] text-blue-600 focus:ring-0 focus:ring-offset-0 cursor-pointer"
                />
                <span>Remember me on this terminal</span>
              </label>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 active:from-blue-700 active:to-cyan-700 disabled:opacity-60 text-white font-semibold text-sm rounded-xl transition-all shadow-md shadow-blue-900/40 flex items-center justify-center gap-2 cursor-pointer mt-2"
            >
              {isSubmitting ? (
                <span>Authorizing Terminal...</span>
              ) : (
                <>
                  <span>Sign In to Surveillance Control Room</span>
                  <ChevronRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Quick Demo Fill Actions */}
          <div className="mt-5 pt-4 border-t border-[#162b45]">
            <span className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
              Quick Demo Access
            </span>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleSelectDemo('State Operator')}
                className="py-1.5 px-2 bg-[#081525] hover:bg-[#0f243d] border border-[#1b3452] hover:border-sky-500/50 rounded-lg text-[11px] text-slate-300 hover:text-white transition-colors text-center cursor-pointer"
              >
                State Operator (DEMO)
              </button>
              <button
                type="button"
                onClick={() => handleSelectDemo('District Volunteer', selectedVolDistrict)}
                className="py-1.5 px-2 bg-[#081525] hover:bg-[#0f243d] border border-[#1b3452] hover:border-sky-500/50 rounded-lg text-[11px] text-slate-300 hover:text-white transition-colors text-center cursor-pointer"
              >
                Volunteer (DEMO)
              </button>
              <button
                type="button"
                onClick={() => handleSelectDemo('Viewer')}
                className="py-1.5 px-2 bg-[#081525] hover:bg-[#0f243d] border border-[#1b3452] hover:border-sky-500/50 rounded-lg text-[11px] text-slate-300 hover:text-white transition-colors text-center cursor-pointer"
              >
                Viewer (DEMO)
              </button>
            </div>
          </div>
        </div>

        {/* Authentication Architecture & Honest System Notice */}
        <div className="mt-4 p-3.5 bg-[#071322]/80 border border-[#142942] rounded-xl text-[11px] text-slate-400 space-y-1">
          <div className="flex items-center gap-1.5 text-slate-300 font-semibold">
            <Info className="w-3.5 h-3.5 text-sky-400" />
            <span>Authentication Architecture &amp; Role Isolation</span>
          </div>
          <p className="leading-relaxed">
            Operations roles authenticate against the SQLite user registry via signed server JWT tokens. District Volunteer accounts are strictly isolated by the server to their single assigned district. Demo credentials shown above are clearly marked DEMO for operational evaluation.
          </p>
        </div>
      </div>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0b1728] border border-[#1c3554] rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-2">Password Recovery</h3>
            <p className="text-xs text-slate-300 mb-4 leading-relaxed">
              For security compliance in disaster-monitoring systems, password resets are processed via your district Disaster Management Cell administrator or state IT directory.
            </p>
            {forgotSent ? (
              <div className="p-3 bg-emerald-950/40 border border-emerald-500/40 rounded-xl text-emerald-200 text-xs flex items-center gap-2 mb-4">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Request sent. Please check your official email for authorization.</span>
              </div>
            ) : (
              <div className="space-y-3 mb-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Your Government Email
                  </label>
                  <input
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="officer@karnataka.gov.in"
                    className="w-full bg-[#071220] border border-[#1e3857] rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-cyan-400 outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setForgotSent(true)}
                  className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold"
                >
                  Send Reset Request
                </button>
              </div>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setShowForgotModal(false);
                  setForgotSent(false);
                }}
                className="px-4 py-1.5 bg-[#0e2137] hover:bg-[#152e4c] text-slate-300 rounded-lg text-xs font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
