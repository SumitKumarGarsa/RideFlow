import React from 'react';
import { motion } from 'framer-motion';
import { X, Copy, Check, Send } from 'lucide-react';
import { useRiderStore } from '../../context/RiderStoreContext';

export default function ShareTripModal({ onClose }) {
  const { activeRide, trustedContacts, toast } = useRiderStore();
  const [copied, setCopied] = React.useState(false);

  const shareUrl = `https://rideflow.app/live/${activeRide?.id || 'RF-LIVE'}`;

  const handleCopy = () => {
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopied(true);
    toast('Live tracking link copied', 'transit');
    setTimeout(() => setCopied(false), 1800);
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
          <h3 className="text-[17px] font-extrabold text-[var(--ink)]">Share live ride</h3>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-[var(--bg-stone)] flex items-center justify-center text-[var(--ink-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[12.5px] text-[var(--ink-muted)] leading-relaxed">
          Anyone with this link can follow your live route, Sarathi details, plate{' '}
          <span className="font-mono font-bold text-[var(--ink)]">{activeRide?.vehicle?.plate}</span>, and ETA.
        </p>

        <div className="flex items-center gap-2 p-2 rounded-xl bg-[var(--bg-stone)] border rf-divider">
          <span className="flex-1 text-[12px] font-mono text-[var(--ink)] truncate pl-1">
            {shareUrl}
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="px-3 py-1.5 rounded-lg rf-btn-primary text-[12px] font-semibold inline-flex items-center gap-1"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        {trustedContacts.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              Send directly to
            </div>
            {trustedContacts.map((tc) => (
              <div
                key={tc.id}
                className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--bg-stone)] border rf-divider"
              >
                <div>
                  <div className="text-[13px] font-semibold text-[var(--ink)]">{tc.name}</div>
                  <div className="text-[11px] text-[var(--ink-muted)]">
                    {tc.relation} · {tc.phone}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toast(`Shared live link with ${tc.name}`, 'transit')}
                  className="px-2.5 py-1.5 rounded-lg rf-btn-secondary text-[11.5px] font-semibold inline-flex items-center gap-1"
                >
                  <Send className="w-3 h-3" /> Send
                </button>
              </div>
            ))}
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
