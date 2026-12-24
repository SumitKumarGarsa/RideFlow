import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Star, CheckCircle2, ShieldCheck, Copy } from 'lucide-react';
import { useRiderStore } from '../../context/RiderStoreContext';
import { COMPLIMENT_TAGS } from '../../data/mockData';
import { formatINR } from '../../utils/fareEngine';

export default function CompletedRideModal() {
  const { activeRide, completeAndRateRide, toast } = useRiderStore();
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [tip, setTip] = useState(0);
  const [selectedTags, setSelectedTags] = useState([]);

  if (!activeRide || activeRide.status !== 'completed') return null;

  const toggleTag = (tag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const copyReceipt = () => {
    const txt = `RideFlow Receipt #${activeRide.id}\n${activeRide.pickup?.name} -> ${activeRide.destination?.name}\nCaptain: ${activeRide.captain?.name} (${activeRide.vehicle?.plate})\nTotal: ${formatINR(activeRide.fare + tip)}`;
    navigator.clipboard?.writeText(txt).catch(() => {});
    toast('Receipt copied to clipboard', 'transit');
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[900] bg-black/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <motion.div
        initial={{ y: 40, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 30, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl rf-panel shadow-sheet p-5 max-h-[92vh] overflow-y-auto"
      >
        <div className="flex flex-col items-center text-center pb-4 border-b rf-divider">
          <div className="w-12 h-12 rounded-full bg-transit-light text-transit flex items-center justify-center mb-2.5">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h2 className="text-[20px] font-extrabold text-[var(--ink)] tracking-[-0.025em]">
            You arrived safely
          </h2>
          <p className="text-[12.5px] text-[var(--ink-muted)] mt-0.5 tabular-nums">
            Trip #{activeRide.id} · {activeRide.distanceKm} km · {activeRide.durationMin} min
          </p>
        </div>

        {/* Receipt Summary */}
        <div className="py-4 border-b rf-divider space-y-2 text-[13px] tabular-nums">
          <div className="flex items-center justify-between">
            <span className="text-[var(--ink-soft)]">Ride fare ({activeRide.vehicleName})</span>
            <span className="font-semibold text-[var(--ink)]">
              {formatINR(activeRide.fare + (activeRide.discount || 0))}
            </span>
          </div>
          {activeRide.discount > 0 && (
            <div className="flex items-center justify-between text-transit font-semibold">
              <span>Promo / Pass savings</span>
              <span>-{formatINR(activeRide.discount)}</span>
            </div>
          )}
          {tip > 0 && (
            <div className="flex items-center justify-between text-[var(--ink-soft)]">
              <span>Captain tip</span>
              <span className="font-semibold text-[var(--ink)]">+{formatINR(tip)}</span>
            </div>
          )}
          <div className="flex items-center justify-between pt-2 border-t rf-divider text-[15px] font-extrabold text-[var(--ink)]">
            <span>Total paid ({activeRide.paymentMethod.toUpperCase()})</span>
            <span>{formatINR(activeRide.fare + tip)}</span>
          </div>
          <button
            type="button"
            onClick={copyReceipt}
            className="text-[11.5px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] inline-flex items-center gap-1 pt-0.5"
          >
            <Copy className="w-3 h-3" /> Copy receipt summary
          </button>
        </div>

        {/* Rate Captain */}
        <div className="py-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-[var(--ink)] text-[var(--bg)] flex items-center justify-center font-bold text-[12px]">
                {activeRide.captain?.initials}
              </div>
              <div>
                <div className="text-[13px] font-bold text-[var(--ink)] flex items-center gap-1">
                  Rate {activeRide.captain?.name}
                  <ShieldCheck className="w-3.5 h-3.5 text-transit" />
                </div>
                <div className="text-[11px] text-[var(--ink-muted)]">
                  {activeRide.vehicle?.model}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-2 py-1">
            {[1, 2, 3, 4, 5].map((star) => {
              const active = star <= (hoverRating || rating);
              return (
                <button
                  key={star}
                  type="button"
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  onClick={() => setRating(star)}
                  className="p-1 transition-transform active:scale-90"
                  aria-label={`Rate ${star} ${star === 1 ? 'star' : 'stars'}`}
                >
                  <Star
                    className={`w-8 h-8 transition-colors ${
                      active
                        ? 'fill-signal-dot text-signal-dot'
                        : 'text-[var(--line-strong)]'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Compliment tags */}
          <div className="flex flex-wrap justify-center gap-1.5">
            {COMPLIMENT_TAGS.map((tag) => {
              const active = selectedTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold border transition-colors ${
                    active
                      ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                      : 'bg-[var(--bg-stone)] text-[var(--ink-soft)] rf-divider hover:border-[var(--line-strong)]'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>

          {/* Tip Captain */}
          <div className="pt-2">
            <div className="text-[11.5px] font-bold text-[var(--ink-soft)] mb-2 text-center">
              Add a tip for {activeRide.captain?.name.split(' ')[0]} (100% goes to captain)
            </div>
            <div className="grid grid-cols-4 gap-2 tabular-nums">
              {[0, 10, 20, 50].map((amt) => {
                const active = tip === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setTip(amt)}
                    className={`py-2 rounded-xl text-[12.5px] font-bold border transition-colors ${
                      active
                        ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                        : 'bg-[var(--bg-stone)] text-[var(--ink)] rf-divider hover:border-[var(--ink)]'
                    }`}
                  >
                    {amt === 0 ? 'None' : `₹${amt}`}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => completeAndRateRide({ rating, tip, tags: selectedTags })}
          className="rf-btn-primary w-full py-3.5 rounded-xl text-[14px] font-bold"
        >
          Done & Book Next Ride
        </button>
      </motion.div>
    </motion.div>
  );
}
