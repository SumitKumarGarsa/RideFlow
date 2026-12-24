import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Zap,
  Tag,
  ShieldCheck,
  Leaf,
  Sun,
  Moon,
  MapPin,
  Clock,
  Check,
  Star,
} from 'lucide-react';
import BrandMark from '../components/rider/BrandMark';
import VehicleIcon from '../components/rider/VehicleIcon';
import RideFlowMap from '../components/rider/RideFlowMap';
import { PLACES, VEHICLE_FLEET } from '../data/mockData';
import { useRiderStore } from '../context/RiderStoreContext';

export default function Start() {
  const { theme, toggleTheme, setPickup, setDestination, setBookingStage } = useRiderStore();
  const navigate = useNavigate();

  const [pickupId, setPickupId] = useState(PLACES[0].id);
  const [dropId, setDropId] = useState(PLACES[3].id);

  const handleQuickStart = (e) => {
    e.preventDefault();
    const p = PLACES.find((x) => x.id === pickupId) || PLACES[0];
    const d = PLACES.find((x) => x.id === dropId) || PLACES[3];
    setPickup(p);
    setDestination(d);
    setBookingStage('select');
    navigate('/home');
  };

  return (
    <div className="min-h-screen w-full bg-[var(--bg)] text-[var(--ink)] flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-[700] h-16 border-b rf-divider bg-[var(--bg)]">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-8">
            <Link to="/">
              <BrandMark size="md" />
            </Link>
            <nav className="hidden md:flex items-center gap-6 text-[13.5px] font-semibold text-[var(--ink-soft)]">
              <Link to="/home" className="hover:text-[var(--ink)] transition-colors">Ride</Link>
              <Link to="/activity" className="hover:text-[var(--ink)] transition-colors">Activity</Link>
              <Link to="/wallet" className="hover:text-[var(--ink)] transition-colors">Wallet</Link>
              <Link to="/safety" className="hover:text-[var(--ink)] transition-colors">Safety</Link>
              <Link to="/captain-login" className="hover:text-[var(--ink)] transition-colors">Drive</Link>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={toggleTheme}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--bg-stone)] transition-colors"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <Link
              to="/login"
              className="px-3.5 py-2 rounded-lg text-[13px] font-semibold text-[var(--ink)] hover:bg-[var(--bg-stone)] transition-colors"
            >
              Log in
            </Link>
            <Link
              to="/signup"
              className="px-4 py-2 rounded-lg rf-btn-primary text-[13px] font-bold"
            >
              Sign up
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Split */}
      <section className="max-w-6xl mx-auto w-full px-4 sm:px-6 pt-10 pb-14 lg:py-16 grid lg:grid-cols-12 gap-10 items-center">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-5 space-y-6"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--bg-stone)] border rf-divider text-[12px] font-semibold text-[var(--ink-soft)]">
            <span className="w-2 h-2 rounded-full bg-transit" />
            Live across Delhi NCR · Zero hidden surge
          </div>

          <h1 className="text-[40px] sm:text-[52px] font-extrabold tracking-[-0.04em] leading-[1.03] text-[var(--ink)]">
            City rides.
            <br />
            Rentals & trips.
            <br />
            <span className="text-[var(--ink-muted)]">Zero surge.</span>
          </h1>

          <p className="text-[15px] text-[var(--ink-soft)] leading-relaxed max-w-md">
            Book Bike, Auto, EV, or Cab in two taps — or grab hourly Rentals and intercity Outstation cabs with transparent fixed fares.
          </p>

          {/* Quick Booking Form */}
          <form onSubmit={handleQuickStart} className="space-y-2.5 max-w-md pt-1">
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-transit" />
              <select
                id="landing-pickup"
                name="pickup"
                aria-label="Pickup location"
                value={pickupId}
                onChange={(e) => setPickupId(e.target.value)}
                className="rf-input w-full pl-9 pr-4 py-3.5 rounded-xl text-[13.5px] font-semibold appearance-none cursor-pointer"
              >
                {PLACES.map((p) => (
                  <option key={p.id} value={p.id}>
                    Pickup: {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-[3px] bg-[var(--ink)]" />
              <select
                id="landing-drop"
                name="destination"
                aria-label="Destination location"
                value={dropId}
                onChange={(e) => setDropId(e.target.value)}
                className="rf-input w-full pl-9 pr-4 py-3.5 rounded-xl text-[13.5px] font-semibold appearance-none cursor-pointer"
              >
                {PLACES.map((p) => (
                  <option key={p.id} value={p.id}>
                    Drop: {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2.5 pt-1">
              <button
                type="submit"
                className="rf-btn-primary flex-1 py-3.5 px-5 rounded-xl text-[14px] font-bold inline-flex items-center justify-center gap-2"
              >
                See fares <ArrowRight className="w-4 h-4" />
              </button>
              <Link
                to="/home"
                className="rf-btn-secondary py-3.5 px-4 rounded-xl text-[13.5px] font-semibold inline-flex items-center justify-center"
              >
                Open map
              </Link>
            </div>
          </form>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] font-medium text-[var(--ink-muted)] pt-1">
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-transit" /> PIN-verified rides
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-transit" /> Live fare split
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-transit" /> Multi-stop routing
            </span>
          </div>
        </motion.div>

        {/* Live Architectural Map Preview Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-7"
        >
          <div className="relative h-[380px] sm:h-[460px] rounded-2xl border rf-divider overflow-hidden shadow-sheet bg-[var(--bg-stone)]">
            <RideFlowMap
              showControls={false}
              previewOnly
              previewPickup={PLACES.find((x) => x.id === pickupId)}
              previewDest={PLACES.find((x) => x.id === dropId)}
            />

            {/* Floating sample captain offer card */}
            <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:w-80 rf-panel rounded-xl p-3.5 shadow-sheet z-[450]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-transit inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-transit animate-pulse" />
                  Captain Matched
                </span>
                <span className="text-[11px] font-semibold text-[var(--ink-muted)] tabular-nums inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" /> 2 min away
                </span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-[var(--ink)] text-[var(--bg)] font-bold text-[12px] flex items-center justify-center">
                    RS
                  </div>
                  <div>
                    <div className="text-[13px] font-bold text-[var(--ink)] inline-flex items-center gap-1">
                      <span>Rajesh S. · 4.94</span>
                      <Star className="w-3 h-3 fill-signal-dot text-signal-dot" />
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)] font-mono">Swift Dzire · DL 03 CR 8821</div>
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="text-[18px] font-extrabold text-[var(--ink)]">₹240</div>
                  <div className="text-[10px] font-bold text-transit">Guaranteed</div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Fleet Strip */}
      <section className="border-y rf-divider bg-[var(--bg-stone)]/60 py-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex items-end justify-between mb-7 gap-4">
            <div>
              <h2 className="text-[24px] font-extrabold tracking-[-0.03em] text-[var(--ink)]">
                Every ride for every budget
              </h2>
              <p className="text-[13.5px] text-[var(--ink-muted)] mt-1">
                Switch effortlessly between Moto speed, Auto value, EV quietness, and Premier comfort.
              </p>
            </div>
            <Link to="/home" className="hidden sm:inline-flex items-center gap-1 text-[13px] font-bold text-[var(--ink)] hover:underline">
              Compare fares <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {VEHICLE_FLEET.map((v) => (
              <Link
                key={v.id}
                to="/home"
                className="p-4 rounded-xl bg-[var(--bg)] border rf-divider hover:border-[var(--ink)] transition-colors flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <VehicleIcon type={v.id} className="w-12 h-8" showBadge />
                  <span className="text-[10.5px] font-bold text-[var(--ink-muted)] tabular-nums">
                    {v.baseEtaMin}m
                  </span>
                </div>
                <div>
                  <div className="text-[14px] font-extrabold text-[var(--ink)]">{v.name}</div>
                  <div className="text-[11.5px] text-[var(--ink-muted)] mt-0.5 leading-snug">
                    {v.tagline}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Product Pillars */}
      <section className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-16">
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              icon: Zap,
              title: 'Instant Dispatch',
              desc: 'Guaranteed fixed fares with rapid Bike, Auto, and Cab pickup under 3 minutes.',
            },
            {
              icon: Tag,
              title: 'Rentals & Outstation',
              desc: 'Book hourly chauffeur packages (1–8 hrs) or intercity one-way & round-trip cabs cleanly.',
            },
            {
              icon: ShieldCheck,
              title: 'Built-in Safety',
              desc: 'PIN start verification, live trip sharing, audio recording, SOS, and woman-captain preference.',
            },
            {
              icon: Leaf,
              title: 'Track Every Gram',
              desc: 'Real fare breakdowns, zero surge surprises, and live CO₂ savings on Moto & EV trips.',
            },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--bg-stone)] border rf-divider flex items-center justify-center">
                <Icon className="w-5 h-5 text-[var(--ink)]" />
              </div>
              <h3 className="text-[15.5px] font-extrabold text-[var(--ink)] tracking-[-0.015em]">
                {title}
              </h3>
              <p className="text-[13px] text-[var(--ink-muted)] leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t rf-divider py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-[12.5px] text-[var(--ink-muted)]">
          <div className="flex items-center gap-3">
            <BrandMark size="sm" />
            <span>· Rider Portal Preview</span>
          </div>
          <div className="flex items-center gap-5 font-semibold">
            <Link to="/home" className="hover:text-[var(--ink)]">Book Ride</Link>
            <Link to="/safety" className="hover:text-[var(--ink)]">Safety</Link>
            <Link to="/wallet" className="hover:text-[var(--ink)]">Wallet</Link>
            <Link to="/captain-login" className="hover:text-[var(--ink)] inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" /> Driver Portal
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
