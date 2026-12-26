import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  Users,
  Tag,
  Wallet,
  CreditCard,
  Banknote,
  Smartphone,
  Leaf,
  Info,
  X,
  VolumeX,
  Snowflake,
  Shield,
  PawPrint,
  ChevronDown,
  ShieldCheck,
  Clock,
  Check,
} from 'lucide-react';
import { useRiderStore } from '../../context/RiderStoreContext';
import { PROMO_CODES, NOTE_CHIPS } from '../../data/catalog';
import { formatINR } from '../../utils/fareEngine';
import VehicleIcon from './VehicleIcon';

const PAYMENT_ICON = {
  wallet: Wallet,
  paylater: Clock,
  upi: Smartphone,
  card: CreditCard,
  cash: Banknote,
};

export default function VehicleSelectPanel() {
  const {
    rideCategory,
    outstationTripType,
    pickup,
    effectiveDestination,
    stops,
    routeInfo,
    fleetQuotes,
    selectedQuote,
    setSelectedVehicleId,
    promoCode,
    setPromoCode,
    promoResult,
    passDiscount,
    passActive,
    insuranceFee,
    finalFare,
    rideNote,
    setRideNote,
    paymentMethods,
    selectedPaymentId,
    setSelectedPaymentId,
    walletBalance,
    payLaterUsed,
    payLaterLimit,
    preferences,
    setPreferences,
    scheduledAt,
    setBookingStage,
    confirmSelectionAndProceed,
    toast,
  } = useRiderStore();

  const [showPromo, setShowPromo] = useState(false);
  const [promoInput, setPromoInput] = useState(promoCode);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [showPayments, setShowPayments] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);
  const drawerEndRef = useRef(null);

  useEffect(() => {
    if (showPayments || showPromo || showPrefs || showBreakdown) {
      const t = setTimeout(() => {
        drawerEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 120);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [showPayments, showPromo, showPrefs, showBreakdown]);

  const selectedPayment =
    paymentMethods.find((p) => p.id === selectedPaymentId) || paymentMethods[0];
  const PaymentIcon = PAYMENT_ICON[selectedPayment.type] || Wallet;

  const activePrefCount = [
    preferences.quietRide,
    preferences.acOn,
    preferences.femalePreferred,
    preferences.petFriendly,
  ].filter(Boolean).length;

  const applyPromo = (code) => {
    setPromoCode(code);
    setPromoInput(code);
    setShowPromo(false);
    toast(`Promo ${code} applied`, 'transit');
  };

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-0.5 flex flex-col gap-3.5 pb-3" style={{ WebkitOverflowScrolling: 'touch' }}>
      {/* Top Route Pill + Back */}
      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={() => setBookingStage('search')}
          className="w-8 h-8 rounded-lg rf-btn-secondary flex items-center justify-center shrink-0"
          aria-label="Back to search"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setBookingStage('search')}
          className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--bg-stone)] border rf-divider text-left hover:border-[var(--line-strong)] transition-colors"
        >
          <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-[var(--ink)] truncate">
            <span className="truncate">{pickup?.name}</span>
            <span className="text-[var(--ink-muted)] font-normal">→</span>
            <span className="truncate">{effectiveDestination?.name}</span>
          </div>
          <div className="text-[11px] text-[var(--ink-muted)] tabular-nums mt-0.5">
            {rideCategory === 'rental'
              ? `Hourly Rental · ${selectedQuote?.packageLabel}`
              : rideCategory === 'outstation'
              ? `Outstation (${outstationTripType === 'roundtrip' ? 'Round-trip' : 'One-way'}) · ${routeInfo.distanceKm} km`
              : `${routeInfo.distanceKm} km · ~${selectedQuote?.durationMin} min${stops.length > 0 ? ` · ${stops.length} stop${stops.length > 1 ? 's' : ''}` : ''}`}
            {scheduledAt ? ` · ${scheduledAt}` : ''}
          </div>
        </button>
      </div>

      {/* Category Header */}
      <div className="flex items-center justify-between px-1 shrink-0">
        <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
          Choose a ride · Guaranteed fare
        </span>
        <span className="text-[11px] font-bold text-transit">Zero surge</span>
      </div>

      {/* Vehicle Fleet List */}
      <div className="flex flex-col gap-1.5 max-h-[280px] sm:max-h-[320px] overflow-y-auto overscroll-contain pr-0.5 shrink-0">
        {fleetQuotes.map((v) => {
          const isSelected = v.id === selectedQuote?.id;
          return (
            <motion.button
              key={v.id}
              type="button"
              whileTap={{ scale: 0.99 }}
              onClick={() => setSelectedVehicleId(v.id)}
              className={`w-full p-2.5 rounded-xl border flex items-center gap-3 text-left transition-all ${
                isSelected
                  ? 'bg-[var(--bg-stone)] border-[var(--ink)] ring-1 ring-[var(--ink)]'
                  : 'bg-[var(--bg)] rf-divider hover:bg-[var(--bg-stone)]'
              }`}
            >
              <div className="w-12 flex items-center justify-center shrink-0">
                <VehicleIcon type={v.id} className="w-14 h-10" showBadge />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[13.5px] font-extrabold text-[var(--ink)]">
                    {v.name}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-[var(--ink-muted)]">
                    <Users className="w-3 h-3" /> {v.capacity}
                  </span>
                  {v.badge && (
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                        v.badgeTone === 'transit'
                          ? 'bg-transit-light text-transit border border-transit-border'
                          : v.badgeTone === 'signal'
                          ? 'bg-signal-light text-signal border border-signal-border'
                          : 'bg-[var(--bg-hover)] text-[var(--ink-soft)]'
                      }`}
                    >
                      {v.badge}
                    </span>
                  )}
                </div>
                <div className="text-[11.5px] text-[var(--ink-muted)] flex items-center gap-1.5 mt-0.5 tabular-nums flex-wrap">
                  <span className="font-semibold text-[var(--ink-soft)]">{v.etaMin} min away</span>
                  <span>·</span>
                  <span>{rideCategory === 'daily' ? `Drop ${v.dropClock}` : v.dropClock}</span>
                </div>
                {v.co2SavedKg > 0 && (
                  <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-transit mt-0.5">
                    <Leaf className="w-2.5 h-2.5" /> Saves {v.co2SavedKg} kg CO₂
                  </div>
                )}
              </div>

              <div className="text-right shrink-0 tabular-nums">
                <div className="text-[15.5px] font-extrabold text-[var(--ink)]">
                  {formatINR(v.fare)}
                </div>
                <div className="text-[10px] text-[var(--ink-muted)]">
                  Fixed
                </div>
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Ola-style Optional ₹1 Ride Insurance Cover */}
      <button
        type="button"
        onClick={() =>
          setPreferences((prev) => ({ ...prev, rideInsurance: !prev.rideInsurance }))
        }
        className={`w-full px-3 py-2.5 rounded-xl border flex items-center justify-between text-left transition-colors shrink-0 ${
          preferences.rideInsurance
            ? 'bg-transit-light/70 border-transit-border'
            : 'bg-[var(--bg-stone)] rf-divider'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <ShieldCheck
            className={`w-4 h-4 shrink-0 ${
              preferences.rideInsurance ? 'text-transit' : 'text-[var(--ink-muted)]'
            }`}
          />
          <div className="min-w-0">
            <div className="text-[12px] font-bold text-[var(--ink)]">
              Ride Cover Insurance · ₹1
            </div>
            <div className="text-[10.5px] text-[var(--ink-muted)] truncate">
              Personal accident, baggage & trip delay cover
            </div>
          </div>
        </div>
        <span
          className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] font-bold shrink-0 ${
            preferences.rideInsurance
              ? 'bg-transit border-transit text-white'
              : 'bg-[var(--bg)] rf-divider'
          }`}
        >
          {preferences.rideInsurance ? <Check className="w-3 h-3" strokeWidth={3} /> : null}
        </span>
      </button>

      {/* Pickup Landmark Note Chips */}
      <div className="flex flex-wrap gap-1.5 shrink-0">
        {NOTE_CHIPS.map((chip) => {
          const active = rideNote === chip;
          return (
            <button
              key={chip}
              type="button"
              onClick={() => setRideNote(active ? '' : chip)}
              className={`text-[10.5px] font-semibold px-2 py-1 rounded-md border transition-colors ${
                active
                  ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                  : 'bg-[var(--bg)] text-[var(--ink-soft)] rf-divider hover:border-[var(--line-strong)]'
              }`}
            >
              {chip}
            </button>
          );
        })}
      </div>

      {/* Utility Row: Payment | Promo | Prefs | Breakdown */}
      <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap shrink-0">
        <button
          type="button"
          onClick={() => {
            setShowPayments((v) => !v);
            setShowPromo(false);
            setShowPrefs(false);
            setShowBreakdown(false);
          }}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg rf-btn-secondary text-[12px] font-semibold"
        >
          <PaymentIcon className="w-3.5 h-3.5" />
          <span className="max-w-[96px] truncate">{selectedPayment.label.split('·')[0]}</span>
          <ChevronDown className="w-3 h-3 text-[var(--ink-muted)]" />
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setShowPromo((v) => !v);
              setShowPayments(false);
              setShowPrefs(false);
              setShowBreakdown(false);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold border transition-colors ${
              promoResult.valid
                ? 'bg-transit-light text-transit border-transit-border'
                : 'rf-btn-secondary'
            }`}
          >
            <Tag className="w-3 h-3" />
            <span>{promoResult.valid ? `-${formatINR(promoResult.discount)}` : 'Promo'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowPrefs((v) => !v);
              setShowPayments(false);
              setShowPromo(false);
              setShowBreakdown(false);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg rf-btn-secondary text-[12px] font-semibold"
          >
            <span>Prefs</span>
            {activePrefCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-[var(--ink)] text-[var(--bg)] text-[10px] font-bold flex items-center justify-center">
                {activePrefCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowBreakdown((v) => !v);
              setShowPayments(false);
              setShowPromo(false);
              setShowPrefs(false);
            }}
            className="p-1.5 rounded-lg rf-btn-secondary"
            title="Fare breakdown"
            aria-label="Toggle fare breakdown"
          >
            <Info className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Expandable Utility Drawers */}
      <AnimatePresence>
        {showPayments && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden shrink-0"
          >
            <div className="p-2 rounded-xl bg-[var(--bg-stone)] border rf-divider flex flex-col gap-1 max-h-60 overflow-y-auto overscroll-contain">
              {paymentMethods.map((pm) => {
                const Icon = PAYMENT_ICON[pm.type] || Wallet;
                const active = pm.id === selectedPaymentId;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => {
                      setSelectedPaymentId(pm.id);
                      setShowPayments(false);
                    }}
                    className={`px-2.5 py-2 rounded-lg flex items-center justify-between text-left transition-colors ${
                      active ? 'bg-[var(--bg)] border rf-divider' : 'hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 text-[var(--ink-soft)]" />
                      <div>
                        <div className="text-[12.5px] font-semibold text-[var(--ink)]">{pm.label}</div>
                        <div className="text-[10.5px] text-[var(--ink-muted)] tabular-nums">
                          {pm.type === 'wallet'
                            ? `Balance: ${formatINR(walletBalance)}`
                            : pm.type === 'paylater'
                            ? `Available: ${formatINR(Math.max(0, payLaterLimit - payLaterUsed))} of ${formatINR(payLaterLimit)}`
                            : pm.subtitle}
                        </div>
                      </div>
                    </div>
                    {active && <span className="w-2 h-2 rounded-full bg-transit" />}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}

        {showPromo && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden shrink-0"
          >
            <div className="p-3 rounded-xl bg-[var(--bg-stone)] border rf-divider flex flex-col gap-2">
              <div className="flex gap-2">
                <input
                  id="promo-code-input"
                  name="promoCode"
                  aria-label="Promo code"
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  placeholder="Enter code (e.g. RIDEFIRST)"
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[var(--bg)] border rf-divider text-[12px] font-mono font-semibold uppercase outline-none focus:border-[var(--ink)]"
                />
                {promoCode ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPromoCode('');
                      setPromoInput('');
                    }}
                    className="px-3 py-1.5 rounded-lg text-[12px] font-semibold rf-btn-secondary"
                  >
                    Clear
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => applyPromo(promoInput)}
                    className="px-3 py-1.5 rounded-lg text-[12px] font-semibold rf-btn-primary"
                  >
                    Apply
                  </button>
                )}
              </div>
              {promoResult.error && (
                <div className="text-[11px] font-medium text-danger">{promoResult.error}</div>
              )}
              <div className="flex flex-col gap-1.5">
                {PROMO_CODES.map((p) => (
                  <button
                    key={p.code}
                    type="button"
                    onClick={() => applyPromo(p.code)}
                    className="p-2 rounded-lg bg-[var(--bg)] border rf-divider hover:border-[var(--ink)] flex items-center justify-between text-left transition-colors"
                  >
                    <div>
                      <div className="text-[11.5px] font-mono font-bold text-[var(--ink)]">{p.code}</div>
                      <div className="text-[10.5px] text-[var(--ink-muted)]">{p.subtitle}</div>
                    </div>
                    <span className="text-[11px] font-bold text-transit">Use</span>
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        {showPrefs && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden shrink-0"
          >
            <div className="p-3 rounded-xl bg-[var(--bg-stone)] border rf-divider grid grid-cols-2 gap-2">
              {[
                { key: 'quietRide', label: 'Quiet ride', icon: VolumeX },
                { key: 'acOn', label: 'AC on', icon: Snowflake },
                { key: 'femalePreferred', label: 'Woman Sarathi', icon: Shield },
                { key: 'petFriendly', label: 'Pet friendly', icon: PawPrint },
              ].map(({ key, label, icon: Icon }) => {
                const active = preferences[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      setPreferences((prev) => ({ ...prev, [key]: !prev[key] }))
                    }
                    className={`px-2.5 py-2 rounded-lg border text-[11.5px] font-semibold flex items-center gap-2 transition-colors ${
                      active
                        ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                        : 'bg-[var(--bg)] text-[var(--ink-soft)] rf-divider'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}

        {showBreakdown && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden shrink-0"
          >
            <div className="p-3 rounded-xl bg-[var(--bg-stone)] border rf-divider text-[12px] space-y-1.5 tabular-nums">
              <div className="flex items-center justify-between font-bold text-[var(--ink)] pb-1 border-b rf-divider">
                <span>Transparent fare breakdown</span>
                <button
                  type="button"
                  aria-label="Close fare breakdown"
                  onClick={() => setShowBreakdown(false)}
                >
                  <X className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                </button>
              </div>
              {selectedQuote.breakdown.baseFare > 0 && (
                <div className="flex justify-between text-[var(--ink-soft)]">
                  <span>{rideCategory === 'rental' ? `Package (${selectedQuote.packageLabel})` : 'Base fare'}</span>
                  <span>{formatINR(selectedQuote.breakdown.baseFare)}</span>
                </div>
              )}
              {selectedQuote.breakdown.distanceFare > 0 && (
                <div className="flex justify-between text-[var(--ink-soft)]">
                  <span>Distance ({selectedQuote.billedKm || routeInfo.distanceKm} km)</span>
                  <span>{formatINR(selectedQuote.breakdown.distanceFare)}</span>
                </div>
              )}
              {selectedQuote.breakdown.timeFare > 0 && (
                <div className="flex justify-between text-[var(--ink-soft)]">
                  <span>Est. time ({selectedQuote.durationMin} min)</span>
                  <span>{formatINR(selectedQuote.breakdown.timeFare)}</span>
                </div>
              )}
              {selectedQuote.breakdown.stopFee > 0 && (
                <div className="flex justify-between text-[var(--ink-soft)]">
                  <span>Extra stops</span>
                  <span>{formatINR(selectedQuote.breakdown.stopFee)}</span>
                </div>
              )}
              {selectedQuote.breakdown.driverAllowance > 0 && (
                <div className="flex justify-between text-[var(--ink-soft)]">
                  <span>Sarathi allowance</span>
                  <span>{formatINR(selectedQuote.breakdown.driverAllowance)}</span>
                </div>
              )}
              {insuranceFee > 0 && (
                <div className="flex justify-between text-[var(--ink-soft)]">
                  <span>Ride Cover insurance</span>
                  <span>{formatINR(insuranceFee)}</span>
                </div>
              )}
              <div className="flex justify-between text-transit font-semibold">
                <span>Surge multiplier</span>
                <span>1.0× (No surge)</span>
              </div>
              {(promoResult.discount > 0 || passDiscount > 0) && (
                <div className="flex justify-between text-transit font-semibold">
                  <span>Discounts {passActive && passDiscount > 0 ? '(Promo + Pass)' : ''}</span>
                  <span>-{formatINR(promoResult.discount + passDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between font-extrabold text-[var(--ink)] pt-1 border-t rf-divider">
                <span>Total payable</span>
                <span>{formatINR(finalFare)}</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div ref={drawerEndRef} />
      </div>

      {/* Non-overlapping Fixed Footer CTA (always cleanly separated below scroll area) */}
      <div className="shrink-0 pt-3 border-t rf-divider bg-[var(--bg)]">
        <button
          type="button"
          onClick={confirmSelectionAndProceed}
          className="rf-btn-primary w-full py-3.5 rounded-xl text-[14.5px] font-bold flex items-center justify-center gap-2 tabular-nums"
        >
          <span>
            {scheduledAt
              ? `Schedule ${selectedQuote.name} · ${formatINR(finalFare)}`
              : `Confirm ${selectedQuote.name} · ${formatINR(finalFare)}`}
          </span>
        </button>
      </div>
    </div>
  );
}
