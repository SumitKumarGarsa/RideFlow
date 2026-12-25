import React, { useState } from 'react';
import { Star, X } from 'lucide-react';
import { useCaptainStore } from '../context/CaptainStoreContext';

const RIDER_TAGS = [
  'Polite & respectful',
  'On time at pickup',
  'Clear directions',
  'Rude behavior',
  'Late arrival',
  'Unsafe request',
];

export default function RateRiderModal({ ride, onClose }) {
  const { submitRiderReview } = useCaptainStore();
  const [rating, setRating] = useState(5);
  const [hover, setHover] = useState(0);
  const [tags, setTags] = useState([]);
  const [review, setReview] = useState('');
  const [saving, setSaving] = useState(false);

  if (!ride) return null;

  const riderName =
    `${ride.user?.fullname?.firstname || ''} ${ride.user?.fullname?.lastname || ''}`.trim() ||
    'Passenger';

  const toggleTag = (tag) => {
    setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    const ok = await submitRiderReview(ride._id, rating, review.trim(), tags);
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[940] bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl rf-panel shadow-sheet p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              Passenger Feedback
            </div>
            <h3 className="text-[18px] font-extrabold">Rate {riderName}</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Close review modal">
            <X className="w-4 h-4 text-[var(--ink-muted)]" />
          </button>
        </div>

        <p className="text-[12px] text-[var(--ink-muted)]">
          #{ride.rideCode || ride._id?.slice(-5)} · {ride.pickup} → {ride.destination}
        </p>

        <div className="flex items-center justify-center gap-2 py-1">
          {[1, 2, 3, 4, 5].map((star) => {
            const active = star <= (hover || rating);
            return (
              <button
                key={star}
                type="button"
                aria-label={`Rate passenger ${star} ${star === 1 ? 'star' : 'stars'}`}
                onMouseEnter={() => setHover(star)}
                onMouseLeave={() => setHover(0)}
                onClick={() => setRating(star)}
                className="p-1 transition-transform active:scale-90"
              >
                <Star
                  className={`w-8 h-8 transition-colors ${
                    active ? 'fill-signal-dot text-signal-dot' : 'text-[var(--line-strong)]'
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-1.5 justify-center">
          {RIDER_TAGS.map((tag) => {
            const active = tags.includes(tag);
            const isNegative = tag === 'Rude behavior' || tag === 'Unsafe request' || tag === 'Late arrival';
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleTag(tag)}
                className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold border transition-colors ${
                  active
                    ? isNegative
                      ? 'bg-danger text-white border-transparent'
                      : 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                    : 'rf-btn-secondary'
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>

        <textarea
          rows={3}
          maxLength={400}
          value={review}
          onChange={(e) => setReview(e.target.value)}
          placeholder="Write feedback about passenger behavior (optional)…"
          className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13px] resize-none"
        />

        <div className="grid grid-cols-3 gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 rounded-xl rf-btn-secondary text-[13px] font-bold"
          >
            Skip
          </button>
          <button
            type="submit"
            disabled={saving}
            className="col-span-2 py-2.5 rounded-xl rf-btn-primary text-[13px] font-bold"
          >
            {saving ? 'Saving…' : 'Submit Review'}
          </button>
        </div>
      </form>
    </div>
  );
}
