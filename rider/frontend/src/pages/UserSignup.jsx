import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, EyeOff, ArrowRight, CheckCircle2 } from 'lucide-react';
import BrandMark from '../components/rider/BrandMark';
import { useRiderStore } from '../context/RiderStoreContext';
import { riderApi, setStoredRiderToken } from '../services/api';

export default function UserSignup() {
  const { setRider, applyServerUser, backendConnected, toast } = useRiderStore();
  const navigate = useNavigate();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (firstName.trim().length < 2) {
      setError('First name must be at least 2 characters.');
      return;
    }
    if (!email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (backendConnected) {
      try {
        const res = await riderApi.register({
          fullname: { firstname: firstName.trim(), lastname: lastName.trim() },
          email: email.trim(),
          password,
          phone: phone.trim() || '+91 98110 42108',
        });
        setStoredRiderToken(res.data.token);
        applyServerUser(res.data.user);
        toast('Account created — welcome to RideFlow!', 'transit');
        navigate('/home');
        return;
      } catch (err) {
        setError(err.response?.data?.message || 'Could not create account.');
        return;
      }
    }

    setRider({
      id: `rider-${Date.now()}`,
      name: `${firstName.trim()} ${lastName.trim()}`.trim(),
      email: email.trim(),
      phone: phone.trim() || '+91 98110 42108',
      rating: 5.0,
      memberSince: '2026',
      isDemo: true,
    });
    toast('Account created — welcome to RideFlow!', 'transit');
    navigate('/home');
  };

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-2 bg-[var(--bg)] text-[var(--ink)]">
      <div className="flex flex-col justify-between p-6 sm:p-10 lg:p-14">
        <div className="flex items-center justify-between">
          <Link to="/">
            <BrandMark size="md" />
          </Link>
          <Link to="/home" className="text-[12.5px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)]">
            Explore map →
          </Link>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="w-full max-w-sm mx-auto py-8 space-y-5"
        >
          <div>
            <h1 className="text-[28px] font-extrabold tracking-[-0.035em]">
              Create your account
            </h1>
            <p className="text-[13.5px] text-[var(--ink-muted)] mt-1">
              Start with ₹485 demo wallet balance & promo <span className="font-mono font-bold text-[var(--ink)]">RIDEFIRST</span>.
            </p>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-danger-light border border-danger-border text-danger text-[12.5px] font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-[var(--ink-muted)] mb-1">
                  First name
                </label>
                <input
                  required
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Anurag"
                  className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-[var(--ink-muted)] mb-1">
                  Last name
                </label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Verma"
                  className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-[var(--ink-muted)] mb-1">
                Phone number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98110 42108"
                className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-[var(--ink-muted)] mb-1">
                Email address
              </label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-[var(--ink-muted)] mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  required
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="rf-input w-full pl-3.5 pr-11 py-2.5 rounded-xl text-[13.5px]"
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
              className="rf-btn-primary w-full py-3.5 rounded-xl text-[14px] font-bold inline-flex items-center justify-center gap-2 mt-1"
            >
              Create Account <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="text-[13px] text-[var(--ink-muted)] text-center">
            Already have an account?{' '}
            <Link to="/login" className="font-bold text-[var(--ink)] hover:underline">
              Sign in
            </Link>
          </p>
        </motion.div>

        <div className="flex items-center justify-between text-[12px] text-[var(--ink-muted)]">
          <span>RideFlow Rider Portal</span>
          <Link to="/captain-signup" className="font-semibold hover:text-[var(--ink)]">
            Register as driver →
          </Link>
        </div>
      </div>

      <div className="hidden lg:flex flex-col justify-between p-14 bg-[var(--bg-stone)] border-l rf-divider rf-bg-grid">
        <div className="text-[12px] font-bold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
          Rider First
        </div>
        <div className="space-y-5 max-w-md">
          <h2 className="text-[36px] font-extrabold tracking-[-0.035em] leading-[1.08]">
            One app for every daily commute.
          </h2>
          <div className="space-y-3 text-[14px] text-[var(--ink-soft)]">
            {[
              '30% off your first trip with code RIDEFIRST',
              'Guaranteed fixed fares across Daily, Rentals & Outstation',
              'Save Home, Work & favorite stops for 1-tap booking',
            ].map((item) => (
              <div key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-transit mt-0.5 shrink-0" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="text-[12px] text-[var(--ink-muted)]">
          Local frontend prototype — backend sync coming next.
        </div>
      </div>
    </div>
  );
}
