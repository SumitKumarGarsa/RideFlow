import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, EyeOff, ArrowRight, CheckCircle2 } from 'lucide-react';
import BrandMark from '../components/rider/BrandMark';
import { useRiderStore } from '../context/RiderStoreContext';
import { riderApi, setStoredRiderToken, API_BASE_URL, DRIVER_APP_URL } from '../services/api';

export default function UserLogin() {
  const { hydrateAfterAuth, toast } = useRiderStore();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.includes('@') || password.length < 6) {
      setError('Enter a valid email and password (min 6 characters).');
      return;
    }
    setLoading(true);
    try {
      const res = await riderApi.login({ email: cleanEmail, password });
      setStoredRiderToken(res.data.token);
      await hydrateAfterAuth(res.data.user);
      toast('Signed in to RideFlow', 'transit');
      navigate('/home');
    } catch (err) {
      if (!err.response) {
        setError(`Cannot reach server (${API_BASE_URL}). Check Wi-Fi & port 4000 firewall access.`);
      } else {
        setError(err.response?.data?.message || 'Invalid email or password.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-2 bg-[var(--bg)] text-[var(--ink)]">
      <div className="flex flex-col justify-between p-6 sm:p-10 lg:p-14">
        <div className="flex items-center justify-between">
          <Link to="/"><BrandMark size="md" /></Link>
          <a href={DRIVER_APP_URL} className="text-[12.5px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)]">
            Sarathi Portal →
          </a>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="w-full max-w-sm mx-auto py-10 space-y-6"
        >
          <div>
            <h1 className="text-[28px] font-extrabold tracking-[-0.035em] text-[var(--ink)]">
              Sign in to RideFlow
            </h1>
            <p className="text-[13.5px] text-[var(--ink-muted)] mt-1">
              Sign in with your RideFlow Yatri account.
            </p>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-danger-light border border-danger-border text-danger text-[12.5px] font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-[11.5px] font-bold uppercase tracking-[0.05em] text-[var(--ink-muted)] mb-1.5">
                Email address
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="rf-input w-full px-4 py-3 rounded-xl text-[14px]"
              />
            </div>
            <div>
              <label htmlFor="login-password" className="block text-[11.5px] font-bold uppercase tracking-[0.05em] text-[var(--ink-muted)] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="rf-input w-full pl-4 pr-11 py-3 rounded-xl text-[14px]"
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
              className="rf-btn-primary w-full py-3.5 rounded-xl text-[14px] font-bold inline-flex items-center justify-center gap-2"
            >
              {loading ? 'Signing in…' : 'Sign In'} <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="text-[13px] text-[var(--ink-muted)] text-center">
            New here?{' '}
            <Link to="/signup" className="font-bold text-[var(--ink)] hover:underline">Create account</Link>
          </p>
        </motion.div>

        <div className="text-[12px] text-[var(--ink-muted)]">RideFlow Yatri Portal</div>
      </div>

      <div className="hidden lg:flex flex-col justify-between p-14 bg-[var(--bg-stone)] border-l rf-divider rf-bg-grid">
        <div className="text-[12px] font-bold uppercase tracking-[0.08em] text-[var(--ink-muted)]">Mobility · Live</div>
        <div className="space-y-6 max-w-md">
          <h2 className="text-[36px] font-extrabold tracking-[-0.035em] leading-[1.08] text-[var(--ink)]">
            Transparent fares.
            <br />
            Verified Sarathis.
            <br />
            Zero noise.
          </h2>
          <div className="space-y-3 text-[14px] text-[var(--ink-soft)]">
            {[
              'Daily rides, hourly Rentals & intercity Outstation in one app',
              'Real-time GPS tracking with PIN start & SOS logging',
              'Persistent MongoDB wallet, PayLater & trip history',
            ].map((item) => (
              <div key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-transit mt-0.5 shrink-0" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="text-[12px] text-[var(--ink-muted)]">Authenticated via JWT & MongoDB</div>
      </div>
    </div>
  );
}
