import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import { useCaptainStore } from '../context/CaptainStoreContext';
import { API_BASE_URL, RIDER_APP_URL } from '../services/api';

export default function LoginPage() {
  const { login } = useCaptainStore();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email.trim().toLowerCase(), password);
      navigate('/home');
    } catch (err) {
      if (!err.response) {
        setError(`Cannot reach server (${API_BASE_URL}). Check Wi-Fi & port 4000 firewall access.`);
      } else {
        setError(err.response?.data?.message || 'Invalid email or password');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-[var(--bg)] text-[var(--ink)]">
      <div className="flex flex-col justify-between p-6 sm:p-10 lg:p-14">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[10px] bg-transit text-white flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M5 17a7 7 0 1 1 14 0" />
                <circle cx="12" cy="16" r="2.2" fill="currentColor" stroke="none" />
                <path d="M12 16l4-5" />
              </svg>
            </div>
            <span className="font-extrabold text-[17px] tracking-[-0.03em]">RideFlow Sarathi</span>
          </div>
          <a href={RIDER_APP_URL} className="text-[12.5px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)]">
            Yatri App →
          </a>
        </div>

        <div className="w-full max-w-sm mx-auto py-8 space-y-6">
          <div>
            <h1 className="text-[28px] font-extrabold tracking-[-0.035em]">Sarathi Sign In</h1>
            <p className="text-[13.5px] text-[var(--ink-muted)] mt-1">
              Sign in with your registered Sarathi account.
            </p>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-danger-light border border-danger-border text-danger text-[12.5px] font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="cap-email" className="block text-[11px] font-bold uppercase tracking-[0.05em] text-[var(--ink-muted)] mb-1">
                Email address
              </label>
              <input
                id="cap-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="sarathi@example.com"
                className="rf-input w-full px-3.5 py-3 rounded-xl text-[13.5px]"
              />
            </div>
            <div>
              <label htmlFor="cap-password" className="block text-[11px] font-bold uppercase tracking-[0.05em] text-[var(--ink-muted)] mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  id="cap-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="rf-input w-full pl-3.5 pr-11 py-3 rounded-xl text-[13.5px]"
                />
                <button
                  type="button"
                  aria-label="Toggle password visibility"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] hover:text-[var(--ink)]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="rf-btn-primary w-full py-3 rounded-xl text-[14px] font-bold inline-flex items-center justify-center gap-2"
            >
              {loading ? 'Signing in…' : 'Sign In'} <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="text-[13px] text-[var(--ink-muted)] text-center">
            New Sarathi?{' '}
            <Link to="/signup" className="font-bold text-[var(--ink)] hover:underline">
              Register your vehicle
            </Link>
          </p>
        </div>

        <div className="text-[12px] text-[var(--ink-muted)]">
          Authenticated via JWT & MongoDB
        </div>
      </div>

      <div className="hidden lg:flex flex-col justify-between p-14 bg-[var(--bg-stone)] border-l rf-divider rf-bg-grid">
        <div className="text-[12px] font-bold uppercase tracking-[0.08em] text-transit">
          Sarathi Partner Portal
        </div>
        <div className="space-y-5 max-w-md">
          <h2 className="text-[36px] font-extrabold tracking-[-0.035em] leading-[1.08]">
            Keep 85% of every fare.
            <br />
            Real-time dispatch.
          </h2>
          <div className="space-y-2.5 text-[14px] text-[var(--ink-soft)]">
            <div className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-transit" /> PIN-verified pickups for your safety</div>
            <div className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-transit" /> Live device GPS tracking synced via Socket.IO</div>
            <div className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-transit" /> Daily, Rentals & Outstation trips</div>
          </div>
        </div>
        <div className="text-[12px] text-[var(--ink-muted)]">RideFlow Shared Core API</div>
      </div>
    </div>
  );
}
