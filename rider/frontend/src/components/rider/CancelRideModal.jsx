import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useRiderStore } from '../../context/RiderStoreContext';
import { CANCEL_REASONS } from '../../data/mockData';

export default function CancelRideModal({ onClose }) {
  const { cancelActiveOrSearch, passActive } = useRiderStore();
  const [reason, setReason] = useState(CANCEL_REASONS[0]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[900] bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 36, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 24, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl rf-panel shadow-sheet p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[17px] font-extrabold text-[var(--ink)]">Cancel this ride?</h3>
          <button
            onClick={onClose}
            aria-label="Close cancel dialog"
            className="w-8 h-8 rounded-lg hover:bg-[var(--bg-stone)] flex items-center justify-center text-[var(--ink-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[12.5px] text-[var(--ink-muted)]">
          {passActive
            ? 'Zero cancellation fee with your active RideFlow Pass.'
            : 'Free cancellation within 3 minutes of matching. Tell us what happened:'}
        </p>

        <div className="space-y-1.5">
          {CANCEL_REASONS.map((r) => {
            const active = reason === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() => setReason(r)}
                className={`w-full px-3 py-2.5 rounded-xl border text-left text-[12.5px] font-semibold flex items-center justify-between transition-colors ${
                  active
                    ? 'bg-[var(--bg-stone)] border-[var(--ink)] text-[var(--ink)]'
                    : 'bg-[var(--bg)] rf-divider text-[var(--ink-soft)] hover:bg-[var(--bg-stone)]'
                }`}
              >
                <span>{r}</span>
                <span
                  className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                    active ? 'border-[var(--ink)]' : 'border-[var(--line-strong)]'
                  }`}
                >
                  {active && <span className="w-2 h-2 rounded-full bg-[var(--ink)]" />}
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 rounded-xl rf-btn-secondary text-[13px] font-bold"
          >
            Keep ride
          </button>
          <button
            type="button"
            onClick={() => {
              cancelActiveOrSearch(reason);
              onClose();
            }}
            className="py-2.5 rounded-xl bg-danger text-white hover:opacity-95 text-[13px] font-bold"
          >
            Confirm cancel
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
