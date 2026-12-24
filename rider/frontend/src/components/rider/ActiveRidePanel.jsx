import React from 'react';
import { motion } from 'framer-motion';
import {
  Star,
  ShieldCheck,
  Phone,
  MessageSquare,
  Share2,
  ShieldAlert,
  Copy,
  Users,
  XCircle,
  CheckCircle2,
  Navigation,
} from 'lucide-react';
import { useRiderStore } from '../../context/RiderStoreContext';
import { formatINR } from '../../utils/fareEngine';
import VehicleIcon from './VehicleIcon';

export default function ActiveRidePanel({
  onOpenChat,
  onOpenSafety,
  onOpenShare,
  onOpenSplit,
  onOpenCancel,
}) {
  const { activeRide, advanceRideStatus, chatMessages, toast } = useRiderStore();

  if (!activeRide || activeRide.status === 'pending') return null;

  const isArriving = activeRide.status === 'arriving';
  const isArrived = activeRide.status === 'arrived';
  const isOngoing = activeRide.status === 'ongoing';

  const copyOtp = () => {
    navigator.clipboard?.writeText(activeRide.otp).catch(() => {});
    toast(`PIN ${activeRide.otp} copied`, 'transit');
  };

  const remainingMin = isOngoing
    ? Math.max(1, Math.ceil((1 - (activeRide.progress || 0)) * activeRide.durationMin))
    : activeRide.etaToPickupMin;

  return (
    <div className="flex flex-col gap-3.5">
      {/* Live Status Banner */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.06em] mb-1">
            <span
              className={`w-2 h-2 rounded-full ${
                isArrived ? 'bg-transit animate-pulse' : isOngoing ? 'bg-[var(--ink)]' : 'bg-transit'
              }`}
            />
            <span className={isOngoing ? 'text-[var(--ink-soft)]' : 'text-transit'}>
              {isArriving
                ? 'Captain on the way'
                : isArrived
                ? 'Captain arrived'
                : 'Trip in progress'}
            </span>
          </div>
          <h2 className="text-[20px] font-extrabold text-[var(--ink)] tracking-[-0.025em] leading-tight tabular-nums">
            {isArriving
              ? `Arriving in ${remainingMin} min`
              : isArrived
              ? 'Meet at pickup pin'
              : activeRide.status === 'completed'
              ? 'Trip completed'
              : `${remainingMin} min to drop-off`}
          </h2>
        </div>

        {/* Share PIN / OTP */}
        {(isArriving || isArrived) && (
          <button
            type="button"
            onClick={copyOtp}
            className="shrink-0 px-3 py-2 rounded-xl bg-[var(--ink)] text-[var(--bg)] text-center hover:opacity-90 transition-opacity"
            title="Copy ride verification PIN"
          >
            <div className="text-[9px] font-bold tracking-[0.12em] uppercase opacity-75">
              Start PIN
            </div>
            <div className="font-mono text-[16px] font-bold tracking-[0.18em] leading-tight flex items-center gap-1">
              {activeRide.otp}
              <Copy className="w-3 h-3 opacity-70" />
            </div>
          </button>
        )}
      </div>

      {/* Live Progress Track */}
      <div className="w-full h-1.5 rounded-full bg-[var(--bg-stone)] overflow-hidden">
        <motion.div
          className={`h-full rounded-full ${isOngoing ? 'bg-[var(--ink)]' : 'bg-transit'}`}
          animate={{ width: `${Math.max(8, Math.round((activeRide.progress || 0) * 100))}%` }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
        />
      </div>

      {/* Captain & Vehicle Card */}
      <div className="p-3.5 rounded-xl bg-[var(--bg-stone)] border rf-divider flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            <div className="w-12 h-12 rounded-full bg-[var(--ink)] text-[var(--bg)] flex items-center justify-center font-extrabold text-[15px]">
              {activeRide.captain?.initials}
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-transit text-white flex items-center justify-center ring-2 ring-[var(--bg-stone)]">
              <ShieldCheck className="w-2.5 h-2.5" />
            </span>
          </div>
          <div className="min-w-0">
            <div className="text-[14px] font-extrabold text-[var(--ink)] truncate">
              {activeRide.captain?.name}
            </div>
            <div className="flex items-center gap-1.5 text-[11.5px] text-[var(--ink-muted)] tabular-nums mt-0.5">
              <span className="inline-flex items-center gap-0.5 text-[var(--ink-soft)] font-bold">
                <Star className="w-3 h-3 fill-signal-dot text-signal-dot" />
                {activeRide.captain?.rating}
              </span>
              <span>·</span>
              <span>{activeRide.captain?.trips?.toLocaleString()} trips</span>
            </div>
            <div className="text-[11px] text-[var(--ink-muted)] truncate mt-0.5">
              {activeRide.vehicle?.color} {activeRide.vehicle?.model}
            </div>
          </div>
        </div>

        <div className="text-right shrink-0 flex flex-col items-end gap-1">
          <VehicleIcon type={activeRide.vehicleId} className="w-12 h-7" />
          <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-[var(--bg)] border rf-divider text-[var(--ink)]">
            {activeRide.vehicle?.plate}
          </span>
        </div>
      </div>

      {/* Quick Action Bar */}
      <div className="grid grid-cols-4 gap-2">
        <button
          type="button"
          onClick={onOpenChat}
          className="relative py-2.5 px-2 rounded-xl rf-btn-secondary flex flex-col items-center gap-1 text-[11px] font-semibold"
        >
          <MessageSquare className="w-4 h-4" />
          <span>Chat</span>
          {chatMessages.length > 0 && (
            <span className="absolute top-1.5 right-2 w-1.5 h-1.5 rounded-full bg-transit" />
          )}
        </button>

        <button
          type="button"
          onClick={() => toast(`Calling ${activeRide.captain?.name.split(' ')[0]} (demo masked call)…`, 'neutral')}
          className="py-2.5 px-2 rounded-xl rf-btn-secondary flex flex-col items-center gap-1 text-[11px] font-semibold"
        >
          <Phone className="w-4 h-4" />
          <span>Call</span>
        </button>

        <button
          type="button"
          onClick={onOpenShare}
          className="py-2.5 px-2 rounded-xl rf-btn-secondary flex flex-col items-center gap-1 text-[11px] font-semibold"
        >
          <Share2 className="w-4 h-4" />
          <span>Share</span>
        </button>

        <button
          type="button"
          onClick={onOpenSafety}
          className="py-2.5 px-2 rounded-xl bg-danger-light text-danger border border-danger-border hover:opacity-90 flex flex-col items-center gap-1 text-[11px] font-bold transition-opacity"
        >
          <ShieldAlert className="w-4 h-4" />
          <span>SOS</span>
        </button>
      </div>

      {/* Trip Route & Fare Summary */}
      <div className="p-3 rounded-xl border rf-divider bg-[var(--bg)] space-y-2.5">
        <div className="flex items-start gap-2.5">
          <span className="w-2 h-2 rounded-full bg-transit mt-1.5 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              Pickup
            </div>
            <div className="text-[12.5px] font-semibold text-[var(--ink)] truncate">
              {activeRide.pickup?.name}
            </div>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <span className="w-2 h-2 rounded-[2px] bg-[var(--ink)] mt-1.5 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              Destination
            </div>
            <div className="text-[12.5px] font-semibold text-[var(--ink)] truncate">
              {activeRide.destination?.name}
            </div>
          </div>
        </div>
        <div className="pt-2 border-t rf-divider flex items-center justify-between text-[12.5px] tabular-nums">
          <span className="text-[var(--ink-muted)] font-medium uppercase text-[11px]">
            {activeRide.paymentMethod} · {activeRide.category || 'daily'}
            {activeRide.insuranceFee ? ' · Insured' : ''}
          </span>
          <span className="font-extrabold text-[var(--ink)] text-[14px]">
            {formatINR(activeRide.fare)}
          </span>
        </div>
        {activeRide.note && (
          <div className="text-[11.5px] text-[var(--ink-soft)] px-2.5 py-1.5 rounded-lg bg-[var(--bg-stone)]">
            Pickup note: <span className="font-semibold text-[var(--ink)]">{activeRide.note}</span>
          </div>
        )}
      </div>

      {/* Ongoing extra action: Split Fare / Cancel */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenSplit}
          className="flex-1 py-2.5 rounded-xl rf-btn-secondary text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
        >
          <Users className="w-3.5 h-3.5" /> Split fare
        </button>
        {(isArriving || isArrived) && (
          <button
            type="button"
            onClick={onOpenCancel}
            className="flex-1 py-2.5 rounded-xl rf-btn-secondary text-[12px] font-semibold text-danger hover:bg-danger-light hover:border-danger-border inline-flex items-center justify-center gap-1.5"
          >
            <XCircle className="w-3.5 h-3.5" /> Cancel ride
          </button>
        )}
      </div>

      {/* Manual Driver Status Controls (never auto-advances or auto-completes!) */}
      <div className="pt-2 border-t rf-divider border-dashed flex items-center justify-between gap-2 flex-wrap">
        <span className="text-[10px] font-semibold text-[var(--ink-muted)] uppercase tracking-[0.04em]">
          Driver Step Control
        </span>
        <div className="flex items-center gap-1.5">
          {isArriving && (
            <button
              type="button"
              onClick={() => advanceRideStatus('arrived')}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-[var(--bg-stone)] border rf-divider hover:border-[var(--ink)] text-[var(--ink)] inline-flex items-center gap-1"
            >
              <Navigation className="w-3 h-3" /> Captain arrived
            </button>
          )}
          {(isArriving || isArrived) && (
            <button
              type="button"
              onClick={() => advanceRideStatus('ongoing')}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-transit text-white hover:opacity-90 inline-flex items-center gap-1"
            >
              <CheckCircle2 className="w-3 h-3" /> Verify PIN & Start
            </button>
          )}
          {isOngoing && (
            <button
              type="button"
              onClick={() => advanceRideStatus('completed')}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-[var(--ink)] text-[var(--bg)] hover:opacity-90 inline-flex items-center gap-1"
            >
              <CheckCircle2 className="w-3 h-3" /> Complete trip
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
