import React from 'react';
import { motion } from 'framer-motion';
import { X, Copy, RotateCcw, HelpCircle, Star } from 'lucide-react';
import { formatINR } from '../../utils/fareEngine';
import { useRiderStore } from '../../context/RiderStoreContext';
import { useNavigate } from 'react-router-dom';

export default function ReceiptDrawer({ trip, onClose }) {
  const { rebookTrip, submitSupportTicket, toast } = useRiderStore();
  const navigate = useNavigate();
  const [ticketOpen, setTicketOpen] = React.useState(false);
  const [issueText, setIssueText] = React.useState('');

  if (!trip) return null;

  const handleCopy = () => {
    const summary = `RideFlow Receipt #${trip.id}\nDate: ${trip.date}\nRoute: ${trip.pickup?.name} -> ${trip.destination?.name}\nTotal: ${formatINR((trip.fare || 0) + (trip.tip || 0))}`;
    navigator.clipboard?.writeText(summary).catch(() => {});
    toast('Receipt copied', 'transit');
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[900] bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 36, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 24, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl rf-panel shadow-sheet p-5 space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b rf-divider pb-3">
          <div>
            <div className="text-[11px] font-mono font-bold text-[var(--ink-muted)]">
              #{trip.id}
            </div>
            <h3 className="text-[18px] font-extrabold text-[var(--ink)]">Trip Receipt</h3>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-[var(--bg-stone)] flex items-center justify-center text-[var(--ink-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Route timeline */}
        <div className="p-3.5 rounded-xl bg-[var(--bg-stone)] border rf-divider space-y-3">
          <div className="flex items-start gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-transit mt-1 shrink-0" />
            <div>
              <div className="text-[13px] font-bold text-[var(--ink)]">{trip.pickup?.name}</div>
              <div className="text-[11px] text-[var(--ink-muted)]">{trip.pickup?.address}</div>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <span className="w-2.5 h-2.5 rounded-[3px] bg-[var(--ink)] mt-1 shrink-0" />
            <div>
              <div className="text-[13px] font-bold text-[var(--ink)]">{trip.destination?.name}</div>
              <div className="text-[11px] text-[var(--ink-muted)]">{trip.destination?.address}</div>
            </div>
          </div>
        </div>

        {/* Meta */}
        <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
          <div className="p-2.5 rounded-xl border rf-divider">
            <div className="text-[10px] font-bold uppercase text-[var(--ink-muted)]">Distance</div>
            <div className="text-[14px] font-extrabold text-[var(--ink)] mt-0.5">{trip.distanceKm} km</div>
          </div>
          <div className="p-2.5 rounded-xl border rf-divider">
            <div className="text-[10px] font-bold uppercase text-[var(--ink-muted)]">Duration</div>
            <div className="text-[14px] font-extrabold text-[var(--ink)] mt-0.5">{trip.durationMin} min</div>
          </div>
          <div className="p-2.5 rounded-xl border rf-divider">
            <div className="text-[10px] font-bold uppercase text-[var(--ink-muted)]">Rating</div>
            <div className="text-[14px] font-extrabold text-[var(--ink)] mt-0.5 inline-flex items-center gap-0.5">
              {trip.rating ? (
                <>
                  {trip.rating} <Star className="w-3 h-3 fill-signal-dot text-signal-dot" />
                </>
              ) : (
                '—'
              )}
            </div>
          </div>
        </div>

        {/* Fare Breakdown */}
        <div className="space-y-1.5 text-[13px] border-t rf-divider pt-3 tabular-nums">
          <div className="flex justify-between text-[var(--ink-soft)]">
            <span>Base fare ({trip.vehicleName})</span>
            <span>{formatINR(trip.baseFare)}</span>
          </div>
          <div className="flex justify-between text-[var(--ink-soft)]">
            <span>Distance fare</span>
            <span>{formatINR(trip.distanceFare)}</span>
          </div>
          <div className="flex justify-between text-[var(--ink-soft)]">
            <span>Time fare</span>
            <span>{formatINR(trip.timeFare)}</span>
          </div>
          {trip.discount > 0 && (
            <div className="flex justify-between text-transit font-semibold">
              <span>Discount</span>
              <span>-{formatINR(trip.discount)}</span>
            </div>
          )}
          {trip.tip > 0 && (
            <div className="flex justify-between text-[var(--ink-soft)]">
              <span>Sarathi tip</span>
              <span>+{formatINR(trip.tip)}</span>
            </div>
          )}
          <div className="flex justify-between font-extrabold text-[15px] text-[var(--ink)] pt-2 border-t rf-divider">
            <span>Total ({trip.paymentMethod?.toUpperCase()})</span>
            <span>{formatINR((trip.fare || 0) + (trip.tip || 0))}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={handleCopy}
            className="py-2.5 rounded-xl rf-btn-secondary text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" /> Copy receipt
          </button>
          <button
            type="button"
            onClick={() => {
              rebookTrip(trip);
              onClose();
              navigate('/home');
            }}
            className="py-2.5 rounded-xl rf-btn-primary text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Rebook
          </button>
        </div>

        {!ticketOpen ? (
          <button
            type="button"
            onClick={() => setTicketOpen(true)}
            className="w-full text-[12px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] inline-flex items-center justify-center gap-1 pt-1"
          >
            <HelpCircle className="w-3.5 h-3.5" /> Report lost item or fare issue
          </button>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!issueText.trim()) return;
              const ticket = await submitSupportTicket(trip._id || trip.id, issueText.trim());
              if (ticket) {
                setIssueText('');
                setTicketOpen(false);
              }
            }}
            className="pt-2 border-t rf-divider space-y-2"
          >
            <input
              value={issueText}
              onChange={(e) => setIssueText(e.target.value)}
              placeholder="Describe lost item or fare issue…"
              className="rf-input w-full px-3 py-2 rounded-xl text-[12.5px]"
            />
            <button type="submit" className="rf-btn-primary w-full py-2 rounded-xl text-[12.5px] font-bold">
              Submit Support Ticket
            </button>
          </form>
        )}
      </motion.div>
    </motion.div>
  );
}
