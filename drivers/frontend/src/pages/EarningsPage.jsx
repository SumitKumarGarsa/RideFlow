import React, { useState } from 'react';
import { Wallet, ArrowUpRight, Star, CheckCircle2 } from 'lucide-react';
import CaptainLayout from '../components/CaptainLayout';
import { useCaptainStore } from '../context/CaptainStoreContext';
import { formatINR } from '../services/api';

export default function EarningsPage() {
  const { earningsData, requestPayout } = useCaptainStore();
  const [withdrawing, setWithdrawing] = useState(false);
  const s = earningsData?.summary || {
    todayEarnings: 0,
    weekEarnings: 0,
    totalEarnings: 0,
    availableBalance: 0,
    withdrawnTotal: 0,
    totalTips: 0,
    completedCount: 0,
    lifetimeTrips: 0,
    totalKm: 0,
    rating: 0,
    acceptanceRate: 0,
  };
  const series = earningsData?.dailySeries || [];
  const payouts = earningsData?.payouts || [];
  const maxAmt = Math.max(100, ...series.map((d) => d.amount));

  return (
    <CaptainLayout>
      <div className="py-6 sm:py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-extrabold tracking-[-0.035em]">Earnings & Payouts</h1>
            <p className="text-[13.5px] text-[var(--ink-muted)] mt-0.5">
              Real-time MongoDB summary · You keep 85% of every fare + 100% of tips.
            </p>
          </div>
          <button
            type="button"
            disabled={withdrawing || (s.availableBalance || 0) <= 0}
            onClick={async () => {
              setWithdrawing(true);
              try {
                await requestPayout();
              } finally {
                setWithdrawing(false);
              }
            }}
            className="rf-btn-primary px-4 py-2.5 rounded-xl text-[13px] font-bold inline-flex items-center gap-2 shrink-0"
          >
            <Wallet className="w-4 h-4" />
            {withdrawing ? 'Processing…' : `Withdraw ${formatINR(s.availableBalance || 0)}`}
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
          {[
            { label: 'Today (Net)', value: formatINR(s.todayEarnings) },
            { label: 'Withdrawable', value: formatINR(s.availableBalance || 0) },
            { label: 'Lifetime Trips', value: s.lifetimeTrips.toLocaleString() },
            { label: 'Acceptance Rate', value: `${s.acceptanceRate}%` },
          ].map((kpi) => (
            <div key={kpi.label} className="p-4 rounded-2xl border rf-divider bg-[var(--bg)]">
              <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                {kpi.label}
              </div>
              <div className="text-[26px] font-extrabold mt-1">{kpi.value}</div>
            </div>
          ))}
        </div>

        <div className="p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-extrabold">Last 7 Days</h2>
            <span className="text-[12px] font-semibold text-transit inline-flex items-center gap-1">
              <Star className="w-3.5 h-3.5 fill-signal-dot text-signal-dot" />
              {s.rating > 0 ? s.rating : 'New'} rating · {s.totalKm} km driven
            </span>
          </div>
          <div className="grid grid-cols-7 gap-2 items-end h-40 pt-4">
            {series.map((d) => {
              const pct = Math.max(6, Math.round((d.amount / maxAmt) * 100));
              return (
                <div key={d.label} className="flex flex-col items-center gap-2 h-full justify-end">
                  <span className="text-[10px] font-bold text-[var(--ink-muted)] tabular-nums">
                    {d.amount > 0 ? `₹${d.amount}` : '—'}
                  </span>
                  <div
                    className={`w-full max-w-[36px] rounded-t-lg transition-all ${
                      d.amount > 0 ? 'bg-[var(--ink)]' : 'bg-[var(--bg-stone)]'
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                  <span className="text-[11px] font-semibold text-[var(--ink-soft)]">{d.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-5">
          <div className="p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-3">
            <h2 className="text-[16px] font-extrabold">Trip Earnings</h2>
            {(earningsData?.recentPayouts || []).length === 0 ? (
              <div className="py-8 text-center text-[13px] text-[var(--ink-muted)]">
                Complete a trip to see real earnings here.
              </div>
            ) : (
              <div className="divide-y rf-divider">
                {earningsData.recentPayouts.map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-transit-light text-transit flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-bold truncate">{p.destination}</div>
                        <div className="text-[11px] text-[var(--ink-muted)] font-mono">
                          #{p.id} · Gross {formatINR(p.grossFare)} {p.tip ? `+ ₹${p.tip} tip` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="text-right tabular-nums shrink-0">
                      <div className="text-[15px] font-extrabold text-transit inline-flex items-center gap-0.5">
                        <ArrowUpRight className="w-3.5 h-3.5" /> {formatINR(p.netPayout)}
                      </div>
                      <div className="text-[10.5px] text-[var(--ink-muted)] uppercase">{p.paymentMethod}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-3">
            <h2 className="text-[16px] font-extrabold">Withdrawal History</h2>
            {payouts.length === 0 ? (
              <div className="py-8 text-center text-[13px] text-[var(--ink-muted)]">
                No withdrawals yet. Withdrawn total: {formatINR(s.withdrawnTotal || 0)}.
              </div>
            ) : (
              <div className="divide-y rf-divider">
                {payouts.map((po) => (
                  <div key={po.id} className="py-3 flex items-center justify-between">
                    <div>
                      <div className="font-mono text-[13px] font-bold">{po.id}</div>
                      <div className="text-[11px] text-[var(--ink-muted)]">
                        {new Date(po.createdAt).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <div className="text-[15px] font-extrabold">{formatINR(po.amount)}</div>
                      <div className="text-[10px] font-bold uppercase text-transit">{po.status}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </CaptainLayout>
  );
}
