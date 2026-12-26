import React from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, Wallet, History, UserCog, Sun, Moon, LogOut } from 'lucide-react';
import { useCaptainStore } from '../context/CaptainStoreContext';
import { RIDER_APP_URL } from '../services/api';

const NAV = [
  { to: '/home', label: 'Dispatch', icon: LayoutDashboard },
  { to: '/earnings', label: 'Earnings', icon: Wallet },
  { to: '/trips', label: 'Trips', icon: History },
  { to: '/profile', label: 'Profile', icon: UserCog, matchPaths: ['/profile', '/vehicle'] },
];

export default function CaptainLayout({ children, fullBleed = false }) {
  const { captain, theme, toggleTheme, toggleOnlineStatus, dbConnected, toasts, logout } = useCaptainStore();
  const location = useLocation();
  const isOnline = captain?.status === 'active';
  const initials = `${captain?.fullname?.firstname?.[0] || ''}${captain?.fullname?.lastname?.[0] || ''}`.toUpperCase() || 'S';

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)] flex flex-col">
      <header className="fixed top-0 inset-x-0 h-14 z-[600] rf-panel border-t-0 border-x-0 flex items-center justify-between px-4 lg:px-6">
        <div className="flex items-center gap-6">
          <Link to="/home" className="inline-flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-[10px] bg-transit text-white flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M5 17a7 7 0 1 1 14 0" />
                <circle cx="12" cy="16" r="2.2" fill="currentColor" stroke="none" />
                <path d="M12 16l4-5" />
              </svg>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold tracking-[-0.03em] text-[16px]">RideFlow</span>
              <span className="hidden sm:inline text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[var(--bg-stone)] border rf-divider text-[var(--ink-soft)]">
                Sarathi
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {NAV.map(({ to, label, icon: Icon, matchPaths }) => {
              const active = matchPaths ? matchPaths.includes(location.pathname) : location.pathname === to;
              return (
                <NavLink
                  key={to}
                  to={to}
                  className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-[var(--bg-stone)] text-[var(--ink)] border rf-divider'
                      : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
              dbConnected
                ? 'bg-transit-light text-transit border-transit-border'
                : 'bg-danger-light text-danger border-danger-border'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${dbConnected ? 'bg-transit' : 'bg-danger'}`} />
            {dbConnected ? 'DB Live' : 'Offline'}
          </span>

          {captain && (
            <button
              type="button"
              onClick={toggleOnlineStatus}
              className={`px-3 py-1.5 rounded-full text-[12px] font-bold border transition-colors ${
                isOnline
                  ? 'bg-transit text-white border-transparent'
                  : 'rf-btn-secondary text-[var(--ink-soft)]'
              }`}
            >
              {isOnline ? 'Online' : 'Offline'}
            </button>
          )}

          <a
            href={RIDER_APP_URL}
            target="_blank"
            rel="noreferrer"
            className="hidden lg:inline-flex items-center px-2.5 py-1.5 rounded-lg text-[12px] font-semibold text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--bg-stone)]"
          >
            Yatri App
          </a>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-stone)]"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {captain && (
            <Link
              to="/profile"
              title="Edit Sarathi profile & vehicle"
              aria-label="Edit Sarathi profile"
              className="h-8 p-1 sm:pr-2 rounded-full rf-btn-secondary inline-flex items-center gap-1.5 text-[12px] font-semibold"
            >
              <span className="w-6 h-6 rounded-full bg-[var(--ink)] text-[var(--bg)] flex items-center justify-center text-[10px] font-bold overflow-hidden shrink-0">
                {captain.avatar ? (
                  <img src={captain.avatar} alt={captain.fullname?.firstname || 'Sarathi'} className="w-full h-full object-cover" />
                ) : (
                  initials
                )}
              </span>
              <span className="hidden sm:inline max-w-[82px] truncate">
                {captain.fullname?.firstname || 'Profile'}
              </span>
            </Link>
          )}

          <button
            type="button"
            onClick={logout}
            aria-label="Sign out"
            title="Sign out"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--ink-soft)] hover:text-danger hover:bg-danger-light"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Toasts */}
      <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[1200] flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-3.5 py-2.5 rounded-xl rf-panel shadow-sheet text-[12.5px] font-semibold border ${
              t.tone === 'transit'
                ? 'border-transit-border'
                : t.tone === 'danger'
                ? 'border-danger-border text-danger'
                : ''
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>

      <main
        className={
          fullBleed
            ? 'flex-1 pt-14 relative w-full h-screen overflow-hidden'
            : 'flex-1 pt-14 pb-20 md:pb-10 w-full max-w-5xl mx-auto px-4 lg:px-6'
        }
      >
        {children}
      </main>

      <nav className="md:hidden fixed bottom-0 inset-x-0 h-16 z-[600] rf-panel border-b-0 border-x-0 flex items-center justify-around">
        {NAV.map(({ to, label, icon: Icon, matchPaths }) => {
          const active = matchPaths ? matchPaths.includes(location.pathname) : location.pathname === to;
          return (
            <NavLink
              key={to}
              to={to}
              className={`flex flex-col items-center gap-1 text-[10px] font-semibold ${
                active ? 'text-[var(--ink)]' : 'text-[var(--ink-muted)]'
              }`}
            >
              <Icon className="w-5 h-5" />
              {label}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
