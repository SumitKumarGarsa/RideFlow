import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, EyeOff, ArrowRight, CheckCircle2 } from 'lucide-react';
import BrandMark from '../components/rider/BrandMark';
import { useRiderStore } from '../context/RiderStoreContext';
import { riderApi, setStoredRiderToken } from '../services/api';

export default function UserLogin() {
  const { setRider, applyServerUser, backendConnected, toast } = useRiderStore();
  const navigate = useNavigate();

  const [authTab, setAuthTab] = useState('otp'); // 'otp' | 'email'
  const [phone, setPhone] = useState('+91 98110 42108');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const handleOtpSubmit = (e) => {
    e.preventDefault();
    setError('');
    if (!otpSent) {
      if (phone.replace(/\D/g, '').length < 10) {
        setError('Enter a valid 10-digit mobile number.');
        return;
      }
      setOtpSent(true);
      toast('Demo OTP sent: use 1234', 'neutral');
      return;
    }
    if (otp !== '1234' && otp.length < 4) {
      setError('Enter the 4-digit OTP (demo code: 1234).');
      return;
    }
    setRider((prev) => ({
      ...prev,
      phone,
      isDemo: true,
    }));
    toast('Signed in to RideFlow', 'transit');
    navigate('/home');
  };

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.includes('@') || password.length < 6) {
      setError('Enter a valid email and password (min 6 characters).');
      return;
    }
    if (backendConnected) {
      try {
        const res = await riderApi.login({ email, password });
        setStoredRiderToken(res.data.token);
        applyServerUser(res.data.user);
        toast('Welcome back to RideFlow', 'transit');
        navigate('/home');
        return;
      } catch (err) {
        setError(err.response?.data?.message || 'Invalid email or password.');
        return;
      }
    }
    setRider((prev) => ({
      ...prev,
      email,
      name: email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      isDemo: true,
    }));
    toast('Welcome back to RideFlow', 'transit');
    navigate('/home');
  };

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-2 bg-[var(--bg)] text-[var(--ink)]">
      {/* Left Form Panel */}
      <div className="flex flex-col justify-between p-6 sm:p-10 lg:p-14">
        <div className="flex items-center justify-between">
          <Link to="/">
            <BrandMark size="md" />
          </Link>
          <Link
            to="/home"
            className="text-[12.5px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)]"
          >
            Skip to demo map →
          </Link>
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
              Frontend demo mode — no backend required.
            </p>
          </div>

          {/* Auth Mode Toggle */}
          <div className="p-1 rounded-xl bg-[var(--bg-stone)] border rf-divider grid grid-cols-2">
            {[
              { id: 'otp', label: 'Phone OTP' },
              { id: 'email', label: 'Email' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setAuthTab(t.id);
                  setError('');
                }}
                className={`relative py-2 rounded-lg text-[13px] font-bold transition-colors ${
                  authTab === t.id
                    ? 'bg-[var(--bg)] text-[var(--ink)] shadow-card border rf-divider'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-danger-light border border-danger-border text-danger text-[12.5px] font-medium">
              {error}
            </div>
          )}

          {authTab === 'otp' ? (
            <form onSubmit={handleOtpSubmit} className="space-y-4">
              <div>
                <label className="block text-[11.5px] font-bold uppercase tracking-[0.05em] text-[var(--ink-muted)] mb-1.5">
                  Mobile number
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  disabled={otpSent}
                  placeholder="+91 98XXX XXXXX"
                  className="rf-input w-full px-4 py-3 rounded-xl text-[14px] font-semibold disabled:opacity-60"
                />
              </div>

              {otpSent && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[11.5px] font-bold uppercase tracking-[0.05em] text-[var(--ink-muted)]">
                      4-digit OTP
                    </label>
                    <button
                      type="button"
                      onClick={() => setOtp('1234')}
                      className="text-[11.5px] font-bold text-transit hover:underline"
                    >
                      Auto-fill 1234
                    </button>
                  </div>
                  <input
                    type="text"
                    maxLength={4}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    className="rf-input w-full px-4 py-3 rounded-xl text-[18px] font-mono font-bold tracking-[0.3em] text-center"
                  />
                </div>
              )}

              <button
                type="submit"
                className="rf-btn-primary w-full py-3.5 rounded-xl text-[14px] font-bold inline-flex items-center justify-center gap-2"
              >
                {otpSent ? 'Verify & Continue' : 'Send OTP'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleEmailSubmit} className="space-y-4">
              <div>
                <label className="block text-[11.5px] font-bold uppercase tracking-[0.05em] text-[var(--ink-muted)] mb-1.5">
                  Email address
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="rf-input w-full px-4 py-3 rounded-xl text-[14px]"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-bold uppercase tracking-[0.05em] text-[var(--ink-muted)] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="rf-input w-full pl-4 pr-11 py-3 rounded-xl text-[14px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                className="rf-btn-primary w-full py-3.5 rounded-xl text-[14px] font-bold inline-flex items-center justify-center gap-2"
              >
                Continue <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          <p className="text-[13px] text-[var(--ink-muted)] text-center">
            New here?{' '}
            <Link to="/signup" className="font-bold text-[var(--ink)] hover:underline">
              Create account
            </Link>
          </p>
        </motion.div>

        <div className="flex items-center justify-between text-[12px] text-[var(--ink-muted)]">
          <span>RideFlow Rider Portal</span>
          <Link to="/captain-login" className="font-semibold hover:text-[var(--ink)]">
            Looking to drive?
          </Link>
        </div>
      </div>

      {/* Right Editorial Panel */}
      <div className="hidden lg:flex flex-col justify-between p-14 bg-[var(--bg-stone)] border-l rf-divider rf-bg-grid">
        <div className="text-[12px] font-bold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
          Mobility · Rebuilt
        </div>

        <div className="space-y-6 max-w-md">
          <h2 className="text-[36px] font-extrabold tracking-[-0.035em] leading-[1.08] text-[var(--ink)]">
            Transparent fares.
            <br />
            Verified captains.
            <br />
            Zero noise.
          </h2>
          <div className="space-y-3 text-[14px] text-[var(--ink-soft)]">
            {[
              'Daily rides, hourly Rentals & intercity Outstation in one app',
              'Live tracking with PIN start, ₹1 Ride Cover & SOS tools',
              'Wallet, PayLater postpaid credit, Pass savings & CO₂ tracker',
            ].map((item) => (
              <div key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-transit mt-0.5 shrink-0" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[var(--bg)] border rf-divider flex items-center justify-between max-w-sm shadow-card">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              Avg Pickup Time
            </div>
            <div className="text-[22px] font-extrabold tabular-nums">2 min 40 sec</div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-transit-light text-transit text-[11px] font-bold">
            Zero Surge
          </span>
        </div>
      </div>
    </div>
  );
}
