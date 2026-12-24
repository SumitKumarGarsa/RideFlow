import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { X, ShieldAlert, PhoneCall, Mic, Share2, CheckCircle2 } from 'lucide-react';
import { useRiderStore } from '../../context/RiderStoreContext';

export default function SafetyModal({ onClose, onShareTrip }) {
  const { trustedContacts, toast, preferences } = useRiderStore();
  const [recording, setRecording] = useState(false);
  const [sosSent, setSosSent] = useState(false);

  const triggerSos = () => {
    setSosSent(true);
    toast('Demo SOS alert logged & trusted contacts notified', 'danger');
  };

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
            <ShieldAlert className="w-5 h-5 text-danger" />
            <h3 className="text-[17px] font-extrabold text-[var(--ink)]">Safety Toolkit</h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Close safety toolkit"
            className="w-8 h-8 rounded-lg hover:bg-[var(--bg-stone)] flex items-center justify-center text-[var(--ink-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Route Health Indicator */}
        <div className="p-3 rounded-xl bg-transit-light border border-transit-border flex items-center gap-2.5 text-[12.5px] font-semibold text-transit">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Route looks normal · GPS tracking active</span>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onShareTrip}
            className="p-3 rounded-xl rf-btn-secondary flex flex-col items-start gap-2 text-left"
          >
            <Share2 className="w-4 h-4 text-[var(--ink)]" />
            <div>
              <div className="text-[12.5px] font-bold">Share live trip</div>
              <div className="text-[10.5px] text-[var(--ink-muted)]">
                {trustedContacts.length} trusted contacts
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setRecording((r) => !r);
              toast(!recording ? 'Audio safety recording active (demo)' : 'Audio recording stopped', 'neutral');
            }}
            className={`p-3 rounded-xl border flex flex-col items-start gap-2 text-left transition-colors ${
              recording
                ? 'bg-danger-light border-danger-border text-danger'
                : 'rf-btn-secondary'
            }`}
          >
            <Mic className={`w-4 h-4 ${recording ? 'animate-pulse' : ''}`} />
            <div>
              <div className="text-[12.5px] font-bold">
                {recording ? 'Recording…' : 'Record audio'}
              </div>
              <div className="text-[10.5px] opacity-75">
                {preferences.audioSafety ? 'Encrypted local clip' : 'Enabled on tap'}
              </div>
            </div>
          </button>
        </div>

        {/* Emergency Numbers */}
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
            Emergency assistance
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => toast('Dialing 112 National Emergency (demo)', 'danger')}
              className="py-2.5 px-3 rounded-xl bg-[var(--bg-stone)] border rf-divider hover:border-danger flex items-center justify-center gap-2 text-[12.5px] font-bold text-[var(--ink)]"
            >
              <PhoneCall className="w-3.5 h-3.5 text-danger" /> Call 112
            </button>
            <button
              type="button"
              onClick={() => toast('Dialing Women Helpline 1091 (demo)', 'danger')}
              className="py-2.5 px-3 rounded-xl bg-[var(--bg-stone)] border rf-divider hover:border-danger flex items-center justify-center gap-2 text-[12.5px] font-bold text-[var(--ink)]"
            >
              <PhoneCall className="w-3.5 h-3.5 text-danger" /> 1091 Helpline
            </button>
          </div>
        </div>

        {/* Primary SOS Trigger */}
        <button
          type="button"
          onClick={triggerSos}
          className={`w-full py-3.5 rounded-xl font-bold text-[14px] flex items-center justify-center gap-2 transition-all active:scale-[0.985] ${
            sosSent
              ? 'bg-transit text-white'
              : 'bg-danger text-white hover:opacity-95'
          }`}
        >
          {sosSent ? (
            <>
              <CheckCircle2 className="w-4 h-4" /> SOS Alert Dispatched (Demo)
            </>
          ) : (
            <>
              <ShieldAlert className="w-4 h-4" /> Trigger Emergency SOS
            </>
          )}
        </button>
      </motion.div>
    </motion.div>
  );
}
