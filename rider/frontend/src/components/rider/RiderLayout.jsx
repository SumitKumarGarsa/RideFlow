import React from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Map,
  Clock,
  Wallet,
  ShieldCheck,
  User,
  Sun,
  Moon,
  Sparkles,
} from 'lucide-react';
import BrandMark from './BrandMark';
import ToastHost from './ToastHost';
import { useRiderStore } from '../../context/RiderStoreContext';
import { DRIVER_APP_URL } from '../../services/api';

const NAV_ITEMS = [
  { to: '/home', label: 'Ride', icon: Map },
  { to: '/activity', label: 'Activity', icon: Clock },
  { to: '/wallet', label: 'Wallet', icon: Wallet },
  { to: '/safety', label: 'Safety', icon: ShieldCheck },
];

export default function RiderLayout({ children, fullBleedMap = false }) {
  const { theme, toggleTheme, rider, passActive, activeRide, backendConnected, dbMode } = useRiderStore();
  const location = useLocation();

  const initials = rider?.name
    ? rider.name
        .split(' ')
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'RF';

  return (
    <div className="min-h-screen w-full bg-[var(--bg)] text-[var(--ink)] flex flex-col">
      {/* Desktop & Mobile Top Navigation Bar */}
      <header className="fixed top-0 inset-x-0 h-14 z-[600] rf-panel border-t-0 border-x-0 flex items-center justify-between px-4 lg:px-6 backdrop-blur-md">
        <div className="flex items-center gap-6">
          <Link to="/" className="shrink-0">
            <BrandMark size="sm" />
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
              const active = location.pathname === to;
              return (
                <NavLink
                  key={to}
                  to={to}
                  className={`relative px-3.5 py-1.5 rounded-lg text-[13px] font-semibold flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'text-[var(--ink)]'
                      : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="rider-nav-pill"
                      transition={{ type: 'spring', stiffness: 450, damping: 36 }}
                      className="absolute inset-0 rounded-lg bg-[var(--bg-stone)] border rf-divider -z-10"
                    />
                  )}
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                  {to === '/home' && activeRide && (
                    <span className="w-1.5 h-1.5 rounded-full bg-transit animate-pulse" />
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
              backendConnected
                ? 'bg-transit-light text-transit border-transit-border'
                : 'bg-[var(--bg-stone)] text-[var(--ink-muted)] rf-divider'
            }`}
            title={
              backendConnected
                ? `Connected to RideFlow API (${dbMode || 'MongoDB'})`
                : 'Offline — local state mode'
            }
          >
            <span className={`w-1.5 h-1.5 rounded-full ${backendConnected ? 'bg-transit' : 'bg-[var(--ink-muted)]'}`} />
            {backendConnected
              ? dbMode === 'persistent-local'
                ? 'DB Live'
                : 'API Live'
              : 'Local'}
          </span>

          {passActive && (
            <Link
              to="/wallet"
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-transit-light text-transit border border-transit-border text-[11px] font-bold"
            >
              <Sparkles className="w-3 h-3" />
              PASS
            </Link>
          )}

          <a
            href={DRIVER_APP_URL}
            className="hidden lg:inline-flex items-center px-3 py-1.5 rounded-lg text-[12px] font-semibold text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--bg-stone)] transition-colors"
          >
            Sarathi Portal
          </a>

          <button
            onClick={toggleTheme}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--bg-stone)] transition-colors"
            aria-label="Toggle color theme"
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <Link
            to="/profile"
            className="h-8 p-1 sm:pr-2.5 rounded-full rf-btn-secondary flex items-center gap-2 text-[12px] font-semibold"
          >
            <span className="w-6 h-6 rounded-full bg-[var(--ink)] text-[var(--bg)] flex items-center justify-center text-[10px] font-bold">
              {initials}
            </span>
            <span className="hidden sm:inline max-w-[90px] truncate">
              {rider?.name?.split(' ')[0] || 'Account'}
            </span>
          </Link>
        </div>
      </header>

      <ToastHost />

      {/* Main Content */}
      <main
        className={
          fullBleedMap
            ? 'flex-1 pt-14 relative w-full h-screen overflow-hidden'
            : 'flex-1 pt-14 pb-20 md:pb-10 w-full max-w-5xl mx-auto px-4 lg:px-6'
        }
      >
        {children}
      </main>

      {/* Mobile Bottom Tab Bar (hidden on full-bleed map booking screen so bottom sheets have full room) */}
      {!fullBleedMap && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 h-16 z-[600] rf-panel border-b-0 border-x-0 flex items-center justify-around px-2">
          {[...NAV_ITEMS, { to: '/profile', label: 'Account', icon: User }].map(
            ({ to, label, icon: Icon }) => {
              const active = location.pathname === to;
              return (
                <NavLink
                  key={to}
                  to={to}
                  className={`flex flex-col items-center justify-center gap-1 px-3 py-1 rounded-xl text-[10px] font-semibold transition-colors ${
                    active ? 'text-[var(--ink)]' : 'text-[var(--ink-muted)]'
                  }`}
                >
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.8} />
                  <span>{label}</span>
                </NavLink>
              );
            }
          )}
        </nav>
      )}
    </div>
  );
}
