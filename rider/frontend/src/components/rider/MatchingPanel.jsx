import React from 'react';
import { motion } from 'framer-motion';
import { Radio, UserCheck, ShieldCheck } from 'lucide-react';
import { useRiderStore } from '../../context/RiderStoreContext';
import VehicleIcon from './VehicleIcon';
import { formatINR } from '../../utils/fareEngine';

export default function MatchingPanel() {
  const {
    selectedQuote,
    finalFare,
    pickup,
    effectiveDestination,
    activeRide,
    backendConnected,
    simulateCaptainAccept,
    cancelActiveOrSearch,
  } = useRiderStore();

  const displayPickup = activeRide?.pickup?.name || pickup?.name;
  const displayDest = activeRide?.destination?.name || effectiveDestination?.name;
  const displayVehicleId = activeRide?.vehicleId || selectedQuote?.id || 'go';
  const displayVehicleName = activeRide?.vehicleName || selectedQuote?.name;
  const rideOtp = activeRide?.otp;
  const rideCode = activeRide?.id;

  return (
    <div className="flex flex-col gap-4 py-1">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-transit mb-1">
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            <span>{backendConnected ? 'Live request sent' : 'Request pending'}</span>
          </div>
          <h2 className="text-[19px] font-extrabold text-[var(--ink)] tracking-[-0.02em] leading-tight">
            Waiting for a captain
          </h2>
          <p className="text-[12px] text-[var(--ink-muted)] mt-0.5 tabular-nums">
            {displayVehicleName} · Guaranteed {formatINR(activeRide?.fare || finalFare)}
            {rideCode ? ` · #${rideCode}` : ''}
          </p>
        </div>
        <VehicleIcon type={displayVehicleId} className="w-16 h-10" />
      </div>

      {/* Subtle Scanning Bar */}
      <div className="w-full h-1.5 rounded-full bg-[var(--bg-stone)] overflow-hidden">
        <motion.div
          className="h-full w-1/3 rounded-full bg-[var(--ink)]"
          animate={{ x: ['-100%', '300%'] }}
          transition={{ repeat: Infinity, duration: 1.8, ease: 'easeInOut' }}
        />
      </div>

      {/* Explicit Status Card (never auto-completes without driver action!) */}
      <div className="p-3.5 rounded-xl bg-[var(--bg-stone)] border rf-divider space-y-2.5 text-[12.5px]">
        <div className="flex items-center gap-2.5">
          <span className="w-2 h-2 rounded-full bg-transit shrink-0" />
          <span className="font-semibold text-[var(--ink)] truncate">{displayPickup}</span>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="w-2 h-2 rounded-[2px] bg-[var(--ink)] shrink-0" />
          <span className="font-semibold text-[var(--ink)] truncate">{displayDest}</span>
        </div>
        <div className="pt-2 border-t rf-divider flex items-center justify-between text-[11.5px]">
          <span className="inline-flex items-center gap-1.5 text-[var(--ink-muted)] font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-transit" />
            {backendConnected
              ? 'Stored in DB — waiting for driver app'
              : 'Staying pending until captain accepts'}
          </span>
          {rideOtp && (
            <span className="font-mono font-bold text-[var(--ink)] bg-[var(--bg)] border rf-divider px-2 py-0.5 rounded">
              PIN {rideOtp}
            </span>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={() => cancelActiveOrSearch('Cancelled while waiting for captain')}
        className="w-full py-2.5 rounded-xl rf-btn-secondary text-[13px] font-semibold"
      >
        Cancel request
      </button>

      {/* Manual Test Action (never auto-runs!) */}
      <div className="pt-2 border-t rf-divider border-dashed flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-semibold text-[var(--ink-muted)] uppercase tracking-[0.04em]">
          No driver connected?
        </span>
        <button
          type="button"
          onClick={simulateCaptainAccept}
          className="px-3 py-1.5 rounded-lg bg-[var(--ink)] text-[var(--bg)] text-[11.5px] font-bold hover:opacity-90 inline-flex items-center gap-1.5 transition-opacity"
        >
          <UserCheck className="w-3.5 h-3.5" /> Assign Demo Captain
        </button>
      </div>
    </div>
  );
}
