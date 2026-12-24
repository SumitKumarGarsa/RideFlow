import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  Smartphone,
  Banknote,
  Wallet as WalletIcon,
  Copy,
  Check,
  Sparkles,
  Tag,
} from 'lucide-react';
import RiderLayout from '../../components/rider/RiderLayout';
import { useRiderStore } from '../../context/RiderStoreContext';
import { PROMO_CODES } from '../../data/mockData';
import { formatINR } from '../../utils/fareEngine';

const PM_ICONS = {
  wallet: WalletIcon,
  upi: Smartphone,
  card: CreditCard,
  cash: Banknote,
};

export default function WalletPage() {
  const {
    walletBalance,
    payLaterUsed,
    payLaterLimit,
    settlePayLaterBill,
    topUpWallet,
    transactions,
    paymentMethods,
    selectedPaymentId,
    setSelectedPaymentId,
    passActive,
    setPassActive,
    setPromoCode,
    toast,
  } = useRiderStore();

  const [customAmt, setCustomAmt] = useState('');
  const [copiedRef, setCopiedRef] = useState(false);

  const handleCopyRef = () => {
    navigator.clipboard?.writeText('RIDE-ANURAG50').catch(() => {});
    setCopiedRef(true);
    toast('Referral code RIDE-ANURAG50 copied', 'transit');
    setTimeout(() => setCopiedRef(false), 1800);
  };

  return (
    <RiderLayout>
      <div className="py-6 sm:py-8 space-y-6">
        <div>
          <h1 className="text-[28px] font-extrabold tracking-[-0.035em] text-[var(--ink)]">
            Wallet & Payments
          </h1>
          <p className="text-[13.5px] text-[var(--ink-muted)] mt-0.5">
            Fast zero-fee checkout, RideFlow Pass benefits, and transparent ledger.
          </p>
        </div>

        <div className="grid lg:grid-cols-12 gap-5">
          {/* Left Column */}
          <div className="lg:col-span-7 space-y-5">
            {/* Matte Charcoal Balance Card (NO neon/rainbow gradients!) */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-6 rounded-2xl bg-[#111111] dark:bg-[#1C1C1A] border border-white/10 text-white shadow-sheet space-y-6"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-[0.1em] text-white/60">
                    RideFlow Balance
                  </div>
                  <div className="text-[40px] font-extrabold tracking-[-0.04em] tabular-nums leading-tight mt-1">
                    {formatINR(walletBalance)}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-bold">
                  Instant Pay
                </span>
              </div>

              <div className="space-y-2.5">
                <div className="text-[11px] font-semibold text-white/60">Quick add money</div>
                <div className="flex flex-wrap gap-2">
                  {[100, 250, 500, 1000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => topUpWallet(amt)}
                      className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[13px] font-bold tabular-nums transition-colors inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> ₹{amt}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2 pt-1">
                  <input
                    id="wallet-custom-amount"
                    name="walletCustomAmount"
                    aria-label="Custom wallet top-up amount"
                    type="number"
                    min="10"
                    value={customAmt}
                    onChange={(e) => setCustomAmt(e.target.value)}
                    placeholder="Custom amount (₹)"
                    className="flex-1 px-3.5 py-2 rounded-xl bg-white/10 border border-white/15 text-[13px] text-white placeholder-white/40 outline-none focus:border-white/40 tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (Number(customAmt) >= 10) {
                        topUpWallet(Number(customAmt));
                        setCustomAmt('');
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-white text-[#111111] text-[13px] font-bold hover:opacity-90 transition-opacity"
                  >
                    Add
                  </button>
                </div>
              </div>
            </motion.div>

            {/* Saved Payment Methods */}
            <div className="p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-3">
              <div className="text-[15px] font-extrabold text-[var(--ink)]">
                Payment Methods
              </div>
              <div className="divide-y rf-divider">
                {paymentMethods.map((pm) => {
                  const Icon = PM_ICONS[pm.type] || WalletIcon;
                  const active = selectedPaymentId === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => {
                        setSelectedPaymentId(pm.id);
                        toast(`${pm.label} set as default`, 'transit');
                      }}
                      className="w-full py-3 flex items-center justify-between text-left hover:opacity-90"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[var(--bg-stone)] border rf-divider flex items-center justify-center">
                          <Icon className="w-4 h-4 text-[var(--ink)]" />
                        </div>
                        <div>
                          <div className="text-[13.5px] font-bold text-[var(--ink)]">{pm.label}</div>
                          <div className="text-[11.5px] text-[var(--ink-muted)]">{pm.subtitle}</div>
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                          active
                            ? 'bg-transit-light text-transit border border-transit-border'
                            : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        {active ? 'Default' : 'Select'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Transaction Ledger */}
            <div className="p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-3">
              <div className="text-[15px] font-extrabold text-[var(--ink)]">
                Recent Transactions
              </div>
              <div className="divide-y rf-divider">
                {transactions.map((tx) => {
                  const isCredit = tx.type === 'credit';
                  return (
                    <div
                      key={tx.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                            isCredit
                              ? 'bg-transit-light text-transit'
                              : 'bg-[var(--bg-stone)] text-[var(--ink-soft)]'
                          }`}
                        >
                          {isCredit ? (
                            <ArrowDownLeft className="w-4 h-4" />
                          ) : (
                            <ArrowUpRight className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[13px] font-bold text-[var(--ink)] truncate">
                            {tx.title}
                          </div>
                          <div className="text-[11px] text-[var(--ink-muted)]">
                            {tx.date} · {tx.method}
                          </div>
                        </div>
                      </div>
                      <div
                        className={`text-[14px] font-extrabold tabular-nums shrink-0 ${
                          isCredit ? 'text-transit' : 'text-[var(--ink)]'
                        }`}
                      >
                        {isCredit ? '+' : '-'}{formatINR(tx.amount)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column */}
          <div className="lg:col-span-5 space-y-5">
            {/* Ola-style RideFlow PayLater (Postpaid) Card */}
            <div className="p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                    RideFlow PayLater
                  </div>
                  <div className="text-[22px] font-extrabold text-[var(--ink)] tabular-nums leading-tight mt-0.5">
                    {formatINR(payLaterUsed)} <span className="text-[13px] font-semibold text-[var(--ink-muted)]">used</span>
                  </div>
                </div>
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[var(--bg-stone)] border rf-divider text-[var(--ink-soft)] tabular-nums">
                  Limit {formatINR(payLaterLimit)}
                </span>
              </div>

              <div className="w-full h-2 rounded-full bg-[var(--bg-hover)] border rf-divider overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    payLaterUsed / payLaterLimit > 0.75 ? 'bg-signal-dot' : 'bg-[var(--ink)]'
                  }`}
                  style={{ width: `${Math.min(100, Math.round((payLaterUsed / payLaterLimit) * 100))}%` }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="text-[var(--ink-muted)]">
                  {payLaterUsed > 0 ? 'Bill due 5th of next month' : 'All settled · zero interest'}
                </span>
                {payLaterUsed > 0 && (
                  <button
                    type="button"
                    onClick={settlePayLaterBill}
                    className="px-3 py-1.5 rounded-lg rf-btn-primary text-[12px] font-bold tabular-nums"
                  >
                    Pay {formatINR(payLaterUsed)}
                  </button>
                )}
              </div>
            </div>

            {/* RideFlow Pass */}
            <div className="p-5 rounded-2xl border rf-divider bg-[var(--bg-stone)] space-y-4">
              <div className="flex items-center justify-between">
                <div className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[var(--ink)]">
                  <Sparkles className="w-4 h-4 text-transit" />
                  RideFlow Pass
                </div>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--bg)] border rf-divider">
                  ₹99 / mo
                </span>
              </div>
              <div>
                <h3 className="text-[18px] font-extrabold tracking-[-0.02em] text-[var(--ink)]">
                  {passActive ? 'Pass is active on your account' : 'Save more on daily commutes'}
                </h3>
                <ul className="mt-2.5 space-y-1.5 text-[12.5px] text-[var(--ink-soft)]">
                  <li>• 10% instant discount on every Moto & Auto ride</li>
                  <li>• Zero cancellation fee on all bookings</li>
                  <li>• Priority matching during peak rush hours</li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !passActive;
                  setPassActive(next);
                  toast(
                    next
                      ? 'RideFlow Pass activated (demo) — 10% off applied!'
                      : 'RideFlow Pass paused',
                    next ? 'transit' : 'neutral'
                  );
                }}
                className={`w-full py-3 rounded-xl text-[13.5px] font-bold ${
                  passActive ? 'rf-btn-secondary' : 'rf-btn-primary'
                }`}
              >
                {passActive ? 'Pause Pass' : 'Activate Free Trial (Demo)'}
              </button>
            </div>

            {/* Promos */}
            <div className="p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-3">
              <div className="flex items-center gap-2 text-[15px] font-extrabold text-[var(--ink)]">
                <Tag className="w-4 h-4" /> Available Offers
              </div>
              <div className="space-y-2">
                {PROMO_CODES.map((p) => (
                  <div
                    key={p.code}
                    className="p-3 rounded-xl bg-[var(--bg-stone)] border rf-divider flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-mono text-[12.5px] font-bold text-[var(--ink)]">
                        {p.code}
                      </div>
                      <div className="text-[11.5px] text-[var(--ink-muted)]">{p.subtitle}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPromoCode(p.code);
                        toast(`${p.code} ready for your next ride`, 'transit');
                      }}
                      className="text-[11.5px] font-bold text-transit hover:underline shrink-0"
                    >
                      Save
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Referral */}
            <div className="p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-3">
              <div className="text-[15px] font-extrabold text-[var(--ink)]">
                Invite & earn ₹50
              </div>
              <p className="text-[12.5px] text-[var(--ink-muted)]">
                Share your code. When a friend finishes their first ride, both of you get ₹50 wallet credit.
              </p>
              <div className="flex items-center gap-2 p-2 rounded-xl bg-[var(--bg-stone)] border rf-divider">
                <span className="flex-1 font-mono text-[13px] font-bold pl-2 text-[var(--ink)]">
                  RIDE-ANURAG50
                </span>
                <button
                  type="button"
                  onClick={handleCopyRef}
                  className="px-3 py-1.5 rounded-lg rf-btn-primary text-[12px] font-bold inline-flex items-center gap-1"
                >
                  {copiedRef ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedRef ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </RiderLayout>
  );
}
