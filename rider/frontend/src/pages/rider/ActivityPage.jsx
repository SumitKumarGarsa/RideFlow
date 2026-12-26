import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search,
  RotateCcw,
  Receipt,
  Leaf,
  Star,
  Calendar,
  MapPin,
} from 'lucide-react';
import RiderLayout from '../../components/rider/RiderLayout';
import VehicleIcon from '../../components/rider/VehicleIcon';
import ReceiptDrawer from '../../components/rider/ReceiptDrawer';
import { useRiderStore } from '../../context/RiderStoreContext';
import { formatINR } from '../../utils/fareEngine';

const FILTERS = ['all', 'completed', 'scheduled', 'cancelled'];

export default function ActivityPage() {
  const { tripHistory, rebookTrip } = useRiderStore();
  const navigate = useNavigate();

  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [selectedTrip, setSelectedTrip] = useState(null);

  const stats = useMemo(() => {
    const completed = tripHistory.filter((t) => t.status === 'completed');
    const totalSpent = completed.reduce((acc, t) => acc + (t.fare || 0), 0);
    const totalCo2 = completed.reduce((acc, t) => acc + (t.co2SavedKg || 0), 0);
    const rated = completed.filter((t) => t.rating);
    const avgRating = rated.length
      ? (rated.reduce((a, t) => a + t.rating, 0) / rated.length).toFixed(2)
      : '—';
    return {
      trips: completed.length,
      totalSpent,
      totalCo2: totalCo2.toFixed(1),
      avgRating,
    };
  }, [tripHistory]);

  const filtered = useMemo(() => {
    return tripHistory.filter((t) => {
      if (filter !== 'all' && t.status !== filter) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          t.pickup?.name?.toLowerCase().includes(q) ||
          t.destination?.name?.toLowerCase().includes(q) ||
          t.id?.toLowerCase().includes(q) ||
          t.vehicleName?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [tripHistory, filter, query]);

  return (
    <RiderLayout>
      <div className="py-6 sm:py-8 space-y-6">
        {/* Heading */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-extrabold tracking-[-0.035em] text-[var(--ink)]">
              Activity
            </h1>
            <p className="text-[13.5px] text-[var(--ink-muted)] mt-0.5">
              Every completed, scheduled, and cancelled trip in one place.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="activity-search"
              name="activitySearch"
              aria-label="Search trips by place or ID"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search place or trip ID"
              className="rf-input w-full pl-9 pr-3 py-2 rounded-xl text-[13px]"
            />
          </div>
        </div>

        {/* Summary Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
          <div className="p-4 rounded-2xl border rf-divider bg-[var(--bg)]">
            <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              Completed trips
            </div>
            <div className="text-[26px] font-extrabold text-[var(--ink)] mt-1">{stats.trips}</div>
          </div>
          <div className="p-4 rounded-2xl border rf-divider bg-[var(--bg)]">
            <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              Total spent
            </div>
            <div className="text-[26px] font-extrabold text-[var(--ink)] mt-1">
              {formatINR(stats.totalSpent)}
            </div>
          </div>
          <div className="p-4 rounded-2xl border rf-divider bg-[var(--bg)]">
            <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-transit inline-flex items-center gap-1">
              <Leaf className="w-3 h-3" /> CO₂ saved
            </div>
            <div className="text-[26px] font-extrabold text-[var(--ink)] mt-1">
              {stats.totalCo2} kg
            </div>
          </div>
          <div className="p-4 rounded-2xl border rf-divider bg-[var(--bg)]">
            <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              Avg rating given
            </div>
            <div className="text-[26px] font-extrabold text-[var(--ink)] mt-1 inline-flex items-center gap-1.5">
              {stats.avgRating}
              <Star className="w-4 h-4 fill-signal-dot text-signal-dot" />
            </div>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {FILTERS.map((f) => {
            const active = filter === f;
            return (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`relative px-4 py-1.5 rounded-full text-[12.5px] font-bold capitalize border transition-colors shrink-0 ${
                  active
                    ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                    : 'rf-btn-secondary'
                }`}
              >
                {f}
              </button>
            );
          })}
        </div>

        {/* Trip Cards */}
        <div className="space-y-3">
          {filtered.length === 0 ? (
            <div className="p-12 rounded-2xl border border-dashed rf-divider text-center">
              <MapPin className="w-6 h-6 text-[var(--ink-muted)] mx-auto mb-2" />
              <div className="text-[14px] font-bold text-[var(--ink)]">No trips match</div>
              <div className="text-[12.5px] text-[var(--ink-muted)] mt-0.5">
                Try clearing your filter or book a new ride.
              </div>
            </div>
          ) : (
            filtered.map((trip, i) => (
              <motion.div
                key={trip.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04, duration: 0.25 }}
                className="p-4 rounded-2xl border rf-divider bg-[var(--bg)] hover:border-[var(--line-strong)] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-14 h-12 rounded-xl bg-[var(--bg-stone)] border rf-divider flex items-center justify-center shrink-0">
                    <VehicleIcon type={trip.vehicleId} className="w-14 h-10" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[14.5px] font-extrabold text-[var(--ink)] truncate">
                        {trip.destination?.name}
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                          trip.status === 'completed'
                            ? 'bg-transit-light text-transit'
                            : trip.status === 'scheduled'
                            ? 'bg-signal-light text-signal'
                            : 'bg-danger-light text-danger'
                        }`}
                      >
                        {trip.status}
                      </span>
                      {trip.category && trip.category !== 'daily' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--bg-stone)] border rf-divider text-[var(--ink-soft)] capitalize">
                          {trip.category}
                        </span>
                      )}
                    </div>
                    <div className="text-[12px] text-[var(--ink-muted)] truncate mt-0.5">
                      From {trip.pickup?.name} · {trip.distanceKm} km
                    </div>
                    <div className="flex items-center gap-2 text-[11.5px] text-[var(--ink-muted)] mt-1 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3" /> {trip.date}
                      </span>
                      <span>·</span>
                      <span className="font-mono">#{trip.id}</span>
                    </div>
                  </div>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                  <div className="text-[18px] font-extrabold text-[var(--ink)] tabular-nums">
                    {trip.status === 'cancelled' ? '₹0' : formatINR(trip.fare)}
                  </div>
                  <div className="flex items-center gap-2">
                    {trip.status !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => setSelectedTrip(trip)}
                        className="px-3 py-1.5 rounded-lg rf-btn-secondary text-[12px] font-semibold inline-flex items-center gap-1"
                      >
                        <Receipt className="w-3.5 h-3.5" /> Receipt
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        rebookTrip(trip);
                        navigate('/home');
                      }}
                      className="px-3 py-1.5 rounded-lg rf-btn-primary text-[12px] font-bold inline-flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Rebook
                    </button>
                  </div>
                </div>
              </motion.div>
            ))
          )}
        </div>
      </div>

      <AnimatePresence>
        {selectedTrip && (
          <ReceiptDrawer trip={selectedTrip} onClose={() => setSelectedTrip(null)} />
        )}
      </AnimatePresence>
    </RiderLayout>
  );
}
