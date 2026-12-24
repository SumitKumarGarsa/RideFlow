import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { X, Users, Plus, Minus } from 'lucide-react';
import { useRiderStore } from '../../context/RiderStoreContext';
import { formatINR } from '../../utils/fareEngine';

export default function SplitFareModal({ onClose }) {
  const { activeRide, toast } = useRiderStore();
  const [people, setPeople] = useState(2);
  const [contact, setContact] = useState('');

  const total = activeRide?.fare || 0;
  const perPerson = Math.ceil(total / people);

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
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[var(--ink)]" />
            <h3 className="text-[17px] font-extrabold text-[var(--ink)]">Split fare</h3>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-[var(--bg-stone)] flex items-center justify-center text-[var(--ink-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 rounded-xl bg-[var(--bg-stone)] border rf-divider flex items-center justify-between tabular-nums">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              Each person pays
            </div>
            <div className="text-[28px] font-extrabold text-[var(--ink)] leading-tight">
              {formatINR(perPerson)}
            </div>
            <div className="text-[11px] text-[var(--ink-muted)]">
              Total fare {formatINR(total)} ÷ {people}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPeople((p) => Math.max(2, p - 1))}
              className="w-9 h-9 rounded-lg bg-[var(--bg)] border rf-divider flex items-center justify-center hover:border-[var(--ink)]"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="w-5 text-center font-extrabold text-[15px]">{people}</span>
            <button
              type="button"
              onClick={() => setPeople((p) => Math.min(4, p + 1))}
              className="w-9 h-9 rounded-lg bg-[var(--bg)] border rf-divider flex items-center justify-center hover:border-[var(--ink)]"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        <input
          type="text"
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          placeholder="Friend's phone or UPI ID (optional)"
          className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13px]"
        />

        <button
          type="button"
          onClick={() => {
            toast(`Split invite sent for ${formatINR(perPerson)} each`, 'transit');
            onClose();
          }}
          className="rf-btn-primary w-full py-3 rounded-xl text-[13.5px] font-bold tabular-nums"
        >
          Send split request ({formatINR(perPerson)}/person)
        </button>
      </motion.div>
    </motion.div>
  );
}
