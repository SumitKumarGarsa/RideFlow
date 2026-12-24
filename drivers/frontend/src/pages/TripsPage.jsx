import React, { useState, useMemo } from 'react';
import { Calendar, Search } from 'lucide-react';
import CaptainLayout from '../components/CaptainLayout';
import { useCaptainStore } from '../context/CaptainStoreContext';
import { formatINR } from '../services/api';

export default function TripsPage() {
  const { tripHistory } = useCaptainStore();
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    return tripHistory.filter((t) => {
      if (filter !== 'all' && t.status !== filter) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          t.pickup?.toLowerCase().includes(q) ||
          t.destination?.toLowerCase().includes(q) ||
          t.rideCode?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [tripHistory, filter, query]);

  return (
    <CaptainLayout>
      <div className="py-6 sm:py-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-extrabold tracking-[-0.035em]">Trip History</h1>
            <p className="text-[13.5px] text-[var(--ink-muted)] mt-0.5">
              All rides assigned to your account in MongoDB.
            </p>
          </div>
          <div className="relative sm:w-64">
            <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="driver-trips-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search route or ride ID"
              className="rf-input w-full pl-9 pr-3 py-2 rounded-xl text-[13px]"
            />
          </div>
        </div>

        <div className="flex gap-2">
          {['all', 'completed', 'cancelled'].map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-4 py-1.5 rounded-full text-[12.5px] font-bold capitalize border ${
                filter === f ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent' : 'rf-btn-secondary'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {filtered.length === 0 ? (
            <div className="p-10 rounded-2xl border border-dashed rf-divider text-center text-[13px] text-[var(--ink-muted)]">
              No trips match your filter.
            </div>
          ) : (
            filtered.map((t) => (
              <div
                key={t._id}
                className="p-4 rounded-2xl border rf-divider bg-[var(--bg)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[14.5px] font-extrabold truncate">
                      {t.pickup} → {t.destination}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                        t.status === 'completed'
                          ? 'bg-transit-light text-transit'
                          : 'bg-danger-light text-danger'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                  <div className="text-[11.5px] text-[var(--ink-muted)] mt-1 inline-flex items-center gap-2 tabular-nums">
                    <Calendar className="w-3 h-3" />
                    {new Date(t.createdAt).toLocaleString('en-IN')} · #{t.rideCode || t._id.slice(-5)}
                  </div>
                </div>
                <div className="text-right tabular-nums shrink-0">
                  <div className="text-[17px] font-extrabold">{formatINR(t.fare)}</div>
                  <div className={`text-[11px] font-bold ${t.status === 'completed' ? 'text-transit' : 'text-[var(--ink-muted)]'}`}>
                    {t.status === 'completed' ? `Net ${formatINR(Math.round((t.fare || 0) * 0.85))}` : 'Cancelled'}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </CaptainLayout>
  );
}
