import React, { useState } from 'react';
import { X, ShieldAlert } from 'lucide-react';
import { useCaptainStore } from '../context/CaptainStoreContext';

const REASONS = [
  { label: 'Passenger was rude / abusive', flag: true },
  { label: 'Safety concern', flag: true },
  { label: 'Passenger not at pickup point', flag: false },
  { label: 'Passenger asked to cancel', flag: false },
  { label: 'Vehicle issue / breakdown', flag: false },
];

export default function CancelRideModal({ onClose }) {
  const { activeRide, cancelActiveRide } = useCaptainStore();
  const [selected, setSelected] = useState(REASONS[0].label);
  const [flagBehavior, setFlagBehavior] = useState(REASONS[0].flag);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!activeRide) return null;

  const handleConfirm = async () => {
    setSubmitting(true);
    const ok = await cancelActiveRide({
      reason: selected,
      review: note.trim(),
      reportedBehavior: flagBehavior,
    });
    setSubmitting(false);
    if (ok) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[940] bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl rf-panel shadow-sheet p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-danger" />
            <h3 className="text-[17px] font-extrabold">Cancel Ride</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Close cancel dialog">
            <X className="w-4 h-4 text-[var(--ink-muted)]" />
          </button>
        </div>

        <p className="text-[12.5px] text-[var(--ink-muted)]">
          Cancel your ride with{' '}
          <span className="font-bold text-[var(--ink)]">
            {activeRide.user?.fullname?.firstname || 'Passenger'}
          </span>
          . The rider will be notified immediately.
        </p>

        <div className="space-y-2">
          {REASONS.map((r) => {
            const active = selected === r.label;
            return (
              <button
                key={r.label}
                type="button"
                onClick={() => {
                  setSelected(r.label);
                  setFlagBehavior(r.flag);
                }}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-semibold border transition-colors ${
                  active
                    ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                    : 'rf-btn-secondary'
                }`}
              >
                {r.label}
              </button>
            );
          })}
        </div>

        <textarea
          rows={2}
          maxLength={400}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional note / incident details…"
          className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13px] resize-none"
        />

        <label className="flex items-center gap-2.5 text-[12px] font-semibold text-[var(--ink-soft)] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={flagBehavior}
            onChange={(e) => setFlagBehavior(e.target.checked)}
            className="w-4 h-4 accent-[#B91C1C]"
          />
          Flag passenger behavior in ride record
        </label>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 rounded-xl rf-btn-secondary text-[13px] font-bold"
          >
            Keep Ride
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirm}
            className="py-2.5 rounded-xl bg-danger text-white text-[13px] font-bold hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? 'Cancelling…' : 'Confirm Cancel'}
          </button>
        </div>
      </div>
    </div>
  );
}
