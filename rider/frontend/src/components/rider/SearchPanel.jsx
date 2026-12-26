import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowUpDown,
  Plus,
  X,
  Clock,
  Calendar,
  MapPin,
  Home,
  Briefcase,
  Dumbbell,
  Bookmark,
  ChevronRight,
  Users,
  Crosshair,
  RotateCcw,
  ArrowRight,
  Search,
  Car,
  Timer,
  Compass,
  Minus,
} from 'lucide-react';
import { PLACES, RENTAL_PACKAGES, OUTSTATION_DESTINATIONS } from '../../data/catalog';
import { useRiderStore } from '../../context/RiderStoreContext';
import { riderApi, getStoredRiderToken } from '../../services/api';
import VehicleIcon from './VehicleIcon';
import { formatINR } from '../../utils/fareEngine';

const SAVED_ICON_MAP = {
  home: Home,
  briefcase: Briefcase,
  dumbbell: Dumbbell,
  bookmark: Bookmark,
};

const CATEGORIES = [
  { id: 'daily', label: 'Daily', icon: Car },
  { id: 'rental', label: 'Rentals', icon: Timer },
  { id: 'outstation', label: 'Outstation', icon: Compass },
];

export default function SearchPanel() {
  const {
    rider,
    rideCategory,
    setRideCategory,
    rentalPackageId,
    setRentalPackageId,
    outstationDest,
    setOutstationDest,
    outstationTripType,
    setOutstationTripType,
    outstationDays,
    setOutstationDays,
    pickup,
    setPickup,
    destination,
    setDestination,
    stops,
    setStops,
    savedPlaces,
    tripHistory,
    fleetQuotes,
    nearbyCaptains,
    selectedVehicleId,
    setSelectedVehicleId,
    scheduledAt,
    setScheduledAt,
    rideForOther,
    setRideForOther,
    setPinMode,
    swapEndpoints,
    setBookingStage,
    rebookTrip,
    toast,
  } = useRiderStore();

  const [activeField, setActiveField] = useState(null);
  const [pickupQuery, setPickupQuery] = useState(pickup?.name || '');
  const [destQuery, setDestQuery] = useState(destination?.name || '');
  const [stopQueries, setStopQueries] = useState({});
  const [locatingGps, setLocatingGps] = useState(false);
  const [showSchedulePicker, setShowSchedulePicker] = useState(false);
  const [scheduleDate, setScheduleDate] = useState(() => {
    const d = new Date(Date.now() + 2 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [scheduleTime, setScheduleTime] = useState(() => {
    const d = new Date(Date.now() + 2 * 3600 * 1000);
    return d.toTimeString().slice(0, 5);
  });
  const [showForOther, setShowForOther] = useState(rideForOther.enabled);

  React.useEffect(() => {
    setPickupQuery(pickup?.name || '');
  }, [pickup?.id, pickup?.name]);

  React.useEffect(() => {
    setDestQuery(destination?.name || '');
  }, [destination?.id, destination?.name]);

  const currentQuery = useMemo(() => {
    if (activeField === 'pickup') return pickupQuery;
    if (activeField === 'destination') return destQuery;
    if (activeField?.startsWith('stop-')) {
      const idx = Number(activeField.split('-')[1]);
      return stopQueries[idx] ?? stops[idx]?.name ?? '';
    }
    return '';
  }, [activeField, pickupQuery, destQuery, stopQueries, stops]);

  const suggestions = useMemo(() => {
    const q = currentQuery.trim().toLowerCase();
    if (!q) return PLACES.slice(0, 6);
    return PLACES.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q) ||
        p.area.toLowerCase().includes(q)
    ).slice(0, 6);
  }, [currentQuery]);

  const lastCompleted = useMemo(
    () => tripHistory.find((t) => t.status === 'completed' && (t.category || 'daily') === 'daily'),
    [tripHistory]
  );

  const handleSelectPlace = (place) => {
    if (activeField === 'pickup') {
      setPickup(place);
      setPickupQuery(place.name);
      setActiveField(rideCategory === 'daily' && !destination ? 'destination' : null);
    } else if (activeField === 'destination') {
      setDestination(place);
      setDestQuery(place.name);
      setActiveField(null);
    } else if (activeField?.startsWith('stop-')) {
      const idx = Number(activeField.split('-')[1]);
      setStops((prev) => {
        const next = [...prev];
        next[idx] = place;
        return next;
      });
      setStopQueries((prev) => ({ ...prev, [idx]: place.name }));
      setActiveField(null);
    }
  };

  const addStop = () => {
    if (stops.length >= 2) {
      toast('Maximum 2 extra stops allowed', 'neutral');
      return;
    }
    setStops((prev) => [...prev, null]);
    setActiveField(`stop-${stops.length}`);
  };

  const removeStop = (idx) => {
    setStops((prev) => prev.filter((_, i) => i !== idx));
    setStopQueries((prev) => {
      const next = { ...prev };
      delete next[idx];
      return next;
    });
    setActiveField(null);
  };

  const handleUseCurrentGps = () => {
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      toast(`GPS blocked on plain HTTP (${window.location.origin}). Enable HTTPS or Chrome flag.`, 'danger');
      return;
    }
    if (!navigator.geolocation) {
      toast('Geolocation is not supported in this browser', 'danger');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        let place = {
          id: `gps-${Date.now()}`,
          name: 'Current Location',
          address: `${latitude.toFixed(5)}, ${longitude.toFixed(5)} · GPS Fix`,
          area: 'GPS Pin',
          coords: [latitude, longitude],
        };
        if (getStoredRiderToken()) {
          try {
            const res = await riderApi.reverseGeocode(latitude, longitude);
            if (res.data?.name) place = { ...place, ...res.data, coords: [latitude, longitude] };
          } catch {
            // keep coordinates cleanly
          }
        }
        setPickup(place);
        setPickupQuery(place.name);
        setActiveField(rideCategory === 'daily' && !destination ? 'destination' : null);
        setLocatingGps(false);
        toast('Pickup set to your live GPS location', 'transit');
      },
      (err) => {
        setLocatingGps(false);
        toast(err.message || 'Could not get current location', 'danger');
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
  };

  const applySchedule = () => {
    const d = new Date(`${scheduleDate}T${scheduleTime}`);
    const label = d.toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    setScheduledAt(label);
    setShowSchedulePicker(false);
    toast(`Scheduled for ${label}`, 'transit');
  };

  const canProceed =
    rideCategory === 'rental'
      ? Boolean(pickup && rentalPackageId)
      : rideCategory === 'outstation'
      ? Boolean(pickup && outstationDest)
      : Boolean(pickup && destination);

  const handleContinue = () => {
    if (!canProceed) {
      toast(
        rideCategory === 'daily'
          ? 'Choose a destination to see fares'
          : 'Choose your pickup location',
        'danger'
      );
      setActiveField(!pickup ? 'pickup' : 'destination');
      return;
    }
    setBookingStage('select');
  };

  const firstName = rider?.name?.split(' ')[0] || 'there';

  return (
    <div className="flex flex-col gap-3.5">
      {/* Header Row */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold tracking-[-0.03em] text-[var(--ink)] leading-tight">
            Where to, {firstName}?
          </h1>
          <p className="text-[12.5px] text-[var(--ink-muted)] mt-0.5">
            {rideCategory === 'daily'
              ? 'Guaranteed fixed fares across Delhi NCR.'
              : rideCategory === 'rental'
              ? 'Keep one cab for multiple stops by the hour.'
              : 'Reliable intercity trips with clear Sarathi allowance.'}
          </p>
        </div>

        {/* Time Toggle Chip */}
        <button
          type="button"
          onClick={() => setShowSchedulePicker((v) => !v)}
          className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-semibold border transition-colors ${
            scheduledAt
              ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
              : 'rf-btn-secondary'
          }`}
        >
          {scheduledAt ? (
            <>
              <Calendar className="w-3.5 h-3.5" />
              <span className="max-w-[92px] truncate">{scheduledAt}</span>
              <X
                className="w-3 h-3 ml-0.5 opacity-80"
                onClick={(e) => {
                  e.stopPropagation();
                  setScheduledAt(null);
                }}
              />
            </>
          ) : (
            <>
              <Clock className="w-3.5 h-3.5" />
              <span>Now</span>
            </>
          )}
        </button>
      </div>

      {/* Ola-style Daily / Rentals / Outstation Category Tabs */}
      <div className="p-1 rounded-xl bg-[var(--bg-stone)] border rf-divider grid grid-cols-3 gap-1">
        {CATEGORIES.map(({ id, label, icon: Icon }) => {
          const active = rideCategory === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setRideCategory(id);
                setActiveField(null);
              }}
              className={`py-1.5 px-2 rounded-lg text-[12px] font-bold flex items-center justify-center gap-1.5 transition-all ${
                active
                  ? 'bg-[var(--bg)] text-[var(--ink)] shadow-card border rf-divider'
                  : 'text-[var(--ink-soft)] hover:text-[var(--ink)] border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Schedule Drawer */}
      <AnimatePresence>
        {showSchedulePicker && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="p-3.5 rounded-xl bg-[var(--bg-stone)] border rf-divider flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-bold text-[var(--ink)]">
                  Schedule Ride (Reserve)
                </span>
                <button
                  type="button"
                  aria-label="Close schedule picker"
                  onClick={() => setShowSchedulePicker(false)}
                  className="text-[var(--ink-muted)] hover:text-[var(--ink)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  id="schedule-date"
                  name="scheduleDate"
                  aria-label="Schedule date"
                  type="date"
                  value={scheduleDate}
                  onChange={(e) => setScheduleDate(e.target.value)}
                  className="px-2.5 py-2 rounded-lg text-[12px] bg-[var(--bg)] border rf-divider text-[var(--ink)] outline-none focus:border-[var(--ink)]"
                />
                <input
                  id="schedule-time"
                  name="scheduleTime"
                  aria-label="Schedule time"
                  type="time"
                  value={scheduleTime}
                  onChange={(e) => setScheduleTime(e.target.value)}
                  className="px-2.5 py-2 rounded-lg text-[12px] bg-[var(--bg)] border rf-divider text-[var(--ink)] outline-none focus:border-[var(--ink)]"
                />
              </div>
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[11px] text-[var(--ink-muted)]">
                  Free cancellation up to 15 min before.
                </span>
                <button
                  type="button"
                  onClick={applySchedule}
                  className="px-3 py-1.5 rounded-lg text-[12px] font-semibold rf-btn-primary"
                >
                  Set time
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pickup Input (Always visible across Daily / Rental / Outstation) */}
      <div className="relative flex flex-col gap-2">
        {rideCategory === 'daily' && (
          <div className="absolute left-[19px] top-[24px] bottom-[24px] w-[1.5px] bg-[var(--line-strong)] pointer-events-none z-10" />
        )}

        <div className="relative flex items-center">
          <span className="absolute left-3.5 w-2.5 h-2.5 rounded-full bg-transit ring-4 ring-[var(--bg)] z-20" />
          <input
            id="pickup-input"
            name="pickup"
            aria-label="Pickup location"
            type="text"
            value={pickupQuery}
            onFocus={() => setActiveField('pickup')}
            onChange={(e) => {
              setPickupQuery(e.target.value);
              setActiveField('pickup');
            }}
            placeholder="Pickup location"
            className="rf-input w-full pl-10 pr-12 py-3 rounded-xl text-[13.5px] font-medium"
          />
          <button
            type="button"
            onClick={() => {
              setPinMode('pickup');
              setActiveField(null);
            }}
            className="absolute right-2 p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--bg-hover)] transition-colors"
            title="Pin pickup on map"
            aria-label="Pin pickup on map"
          >
            <Crosshair className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* DAILY: Multi-stop + Destination */}
        {rideCategory === 'daily' && (
          <>
            <AnimatePresence>
              {stops.map((stop, idx) => (
                <motion.div
                  key={`stop-${idx}`}
                  initial={{ opacity: 0, y: -6, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="relative flex items-center overflow-hidden"
                >
                  <span className="absolute left-3.5 w-2.5 h-2.5 rounded-[3px] bg-signal-dot ring-4 ring-[var(--bg)] z-20" />
                  <input
                    id={`stop-input-${idx}`}
                    name={`stop-${idx}`}
                    aria-label={`Intermediate stop ${idx + 1}`}
                    type="text"
                    value={stopQueries[idx] ?? stop?.name ?? ''}
                    onFocus={() => setActiveField(`stop-${idx}`)}
                    onChange={(e) => {
                      setStopQueries((prev) => ({ ...prev, [idx]: e.target.value }));
                      setActiveField(`stop-${idx}`);
                    }}
                    placeholder={`Add stop ${idx + 1}`}
                    className="rf-input w-full pl-10 pr-10 py-2.5 rounded-xl text-[13px] font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => removeStop(idx)}
                    className="absolute right-2 p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-danger transition-colors"
                    aria-label={`Remove stop ${idx + 1}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>

            <div className="relative flex items-center">
              <span className="absolute left-3.5 w-2.5 h-2.5 rounded-[3px] bg-[var(--ink)] ring-4 ring-[var(--bg)] z-20" />
              <input
                id="destination-input"
                name="destination"
                aria-label="Destination location"
                type="text"
                value={destQuery}
                onFocus={() => setActiveField('destination')}
                onChange={(e) => {
                  setDestQuery(e.target.value);
                  setActiveField('destination');
                }}
                placeholder="Where are you going?"
                className="rf-input w-full pl-10 pr-20 py-3 rounded-xl text-[13.5px] font-semibold"
              />
              <div className="absolute right-2 flex items-center gap-0.5">
                {destination && (
                  <button
                    type="button"
                    onClick={swapEndpoints}
                    className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--bg-hover)] transition-colors"
                    title="Swap pickup and drop-off"
                    aria-label="Swap pickup and drop-off"
                  >
                    <ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={addStop}
                  className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--bg-hover)] transition-colors"
                  title="Add an intermediate stop"
                  aria-label="Add stop"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Inline Suggestions Dropdown */}
      <AnimatePresence>
        {activeField && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className="rounded-xl border rf-divider bg-[var(--bg)] overflow-hidden shadow-card"
          >
            <div className="flex items-center justify-between px-3 py-2 bg-[var(--bg-stone)] border-b rf-divider">
              <span className="text-[11px] font-semibold text-[var(--ink-muted)] inline-flex items-center gap-1.5">
                <Search className="w-3 h-3" />
                {activeField === 'pickup' ? 'Select pickup' : activeField === 'destination' ? 'Select destination' : 'Select stop'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPinMode(activeField === 'pickup' ? 'pickup' : 'destination');
                    setActiveField(null);
                  }}
                  className="text-[11px] font-semibold text-[var(--ink)] hover:underline inline-flex items-center gap-1"
                >
                  <MapPin className="w-3 h-3" /> Set on map
                </button>
                <button
                  type="button"
                  aria-label="Close suggestions"
                  onClick={() => setActiveField(null)}
                  className="text-[var(--ink-muted)] hover:text-[var(--ink)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="max-h-52 overflow-y-auto divide-y rf-divider">
              {activeField === 'pickup' && (
                <button
                  type="button"
                  onClick={handleUseCurrentGps}
                  disabled={locatingGps}
                  className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left bg-transit-light/40 hover:bg-transit-light/70 transition-colors"
                >
                  <div className="w-8 h-8 rounded-lg bg-transit text-white flex items-center justify-center shrink-0">
                    <Crosshair className={`w-4 h-4 ${locatingGps ? 'animate-spin' : ''}`} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-bold text-transit">
                      {locatingGps ? 'Detecting GPS location…' : 'Use my current GPS location'}
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)] truncate">
                      Real-time device coordinates
                    </div>
                  </div>
                </button>
              )}
              {suggestions.length === 0 ? (
                <div className="px-4 py-5 text-center text-[12.5px] text-[var(--ink-muted)]">
                  No match found. Try “Airport”, “CP”, “CyberHub”, or pin on map.
                </div>
              ) : (
                suggestions.map((place) => (
                  <button
                    key={place.id}
                    type="button"
                    onClick={() => handleSelectPlace(place)}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-[var(--bg-stone)] transition-colors"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[var(--bg-stone)] border rf-divider flex items-center justify-center shrink-0 text-[var(--ink-soft)]">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold text-[var(--ink)] truncate">
                        {place.name}
                      </div>
                      <div className="text-[11.5px] text-[var(--ink-muted)] truncate">
                        {place.address}
                      </div>
                    </div>
                    <span className="text-[10px] font-semibold text-[var(--ink-muted)] px-1.5 py-0.5 rounded bg-[var(--bg-stone)] shrink-0">
                      {place.tag}
                    </span>
                  </button>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* RENTAL Package Selector */}
      {!activeField && rideCategory === 'rental' && (
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
            Choose package
          </div>
          <div className="grid grid-cols-2 gap-2">
            {RENTAL_PACKAGES.map((pkg) => {
              const active = rentalPackageId === pkg.id;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => setRentalPackageId(pkg.id)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    active
                      ? 'bg-[var(--bg-stone)] border-[var(--ink)] ring-1 ring-[var(--ink)]'
                      : 'bg-[var(--bg)] rf-divider hover:bg-[var(--bg-stone)]'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2 tabular-nums">
                    <span className="text-[15px] font-extrabold text-[var(--ink)]">{pkg.label}</span>
                    <span className="text-[12px] font-bold text-[var(--ink-soft)]">{pkg.km} km</span>
                  </div>
                  <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">{pkg.subtitle}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* OUTSTATION Destination + One-way / Round-trip */}
      {!activeField && rideCategory === 'outstation' && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'oneway', label: 'One-way drop' },
              { id: 'roundtrip', label: 'Round-trip' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setOutstationTripType(t.id)}
                className={`py-2 px-3 rounded-xl border text-[12px] font-bold transition-colors ${
                  outstationTripType === t.id
                    ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                    : 'rf-btn-secondary'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {outstationTripType === 'roundtrip' && (
            <div className="px-3 py-2 rounded-xl bg-[var(--bg-stone)] border rf-divider flex items-center justify-between text-[12.5px]">
              <span className="font-semibold text-[var(--ink-soft)]">Trip duration (days)</span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  aria-label="Decrease days"
                  onClick={() => setOutstationDays((d) => Math.max(1, d - 1))}
                  className="w-7 h-7 rounded-lg bg-[var(--bg)] border rf-divider flex items-center justify-center"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="font-extrabold text-[var(--ink)] w-5 text-center tabular-nums">
                  {outstationDays}
                </span>
                <button
                  type="button"
                  aria-label="Increase days"
                  onClick={() => setOutstationDays((d) => Math.min(7, d + 1))}
                  className="w-7 h-7 rounded-lg bg-[var(--bg)] border rf-divider flex items-center justify-center"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
            Popular intercity routes
          </div>
          <div className="grid grid-cols-1 gap-1.5 max-h-40 overflow-y-auto pr-0.5">
            {OUTSTATION_DESTINATIONS.map((city) => {
              const active = outstationDest?.id === city.id;
              return (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => setOutstationDest(city)}
                  className={`px-3 py-2 rounded-xl border flex items-center justify-between text-left transition-colors ${
                    active
                      ? 'bg-[var(--bg-stone)] border-[var(--ink)]'
                      : 'bg-[var(--bg)] rf-divider hover:bg-[var(--bg-stone)]'
                  }`}
                >
                  <div>
                    <div className="text-[13px] font-bold text-[var(--ink)]">{city.name}</div>
                    <div className="text-[11px] text-[var(--ink-muted)]">{city.state}</div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="text-[12px] font-bold text-[var(--ink)]">{city.distanceKm} km</div>
                    <div className="text-[10.5px] text-[var(--ink-muted)]">{city.tag}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Book For Someone Else (Daily) */}
      {!activeField && rideCategory === 'daily' && (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              const next = !showForOther;
              setShowForOther(next);
              setRideForOther((prev) => ({ ...prev, enabled: next }));
            }}
            className="inline-flex items-center gap-1.5 self-start text-[12px] font-semibold text-[var(--ink-soft)] hover:text-[var(--ink)] transition-colors"
          >
            <Users className="w-3.5 h-3.5" />
            <span>{showForOther ? 'Booking for someone else' : 'Book for someone else'}</span>
            <ChevronRight className={`w-3.5 h-3.5 transition-transform ${showForOther ? 'rotate-90' : ''}`} />
          </button>

          <AnimatePresence>
            {showForOther && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <input
                    id="other-name"
                    name="otherName"
                    aria-label="Passenger name"
                    type="text"
                    placeholder="Passenger name"
                    value={rideForOther.name}
                    onChange={(e) =>
                      setRideForOther({ enabled: true, name: e.target.value, phone: rideForOther.phone })
                    }
                    className="rf-input px-3 py-2 rounded-lg text-[12.5px]"
                  />
                  <input
                    id="other-phone"
                    name="otherPhone"
                    aria-label="Passenger phone"
                    type="tel"
                    placeholder="+91 phone number"
                    value={rideForOther.phone}
                    onChange={(e) =>
                      setRideForOther({ enabled: true, name: rideForOther.name, phone: e.target.value })
                    }
                    className="rf-input px-3 py-2 rounded-lg text-[12.5px]"
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Primary CTA */}
      <button
        type="button"
        onClick={handleContinue}
        disabled={!canProceed}
        className="rf-btn-primary w-full py-3 rounded-xl text-[14px] font-bold flex items-center justify-center gap-2"
      >
        <span>
          {scheduledAt
            ? 'Choose ride for schedule'
            : rideCategory === 'rental'
            ? 'See rental cabs'
            : rideCategory === 'outstation'
            ? `See cabs to ${outstationDest?.name || 'city'}`
            : 'See available rides'}
        </span>
        <ArrowRight className="w-4 h-4" />
      </button>

      {/* Rapido-style Quick Fleet Strip (Daily only) */}
      {!activeField && rideCategory === 'daily' && (
        <div className="pt-0.5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              Quick Ride
            </span>
            <span className="text-[11px] font-semibold text-transit">Zero surge now</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {fleetQuotes.slice(0, 3).map((v) => {
              const selected = selectedVehicleId === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setSelectedVehicleId(v.id);
                    if (destination) setBookingStage('select');
                    else setActiveField('destination');
                  }}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    selected
                      ? 'bg-[var(--bg-stone)] border-[var(--ink)]'
                      : 'bg-[var(--bg)] rf-divider hover:bg-[var(--bg-stone)]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <VehicleIcon type={v.id} className="w-12 h-9" />
                    <span className="text-[10px] font-bold text-[var(--ink-muted)] tabular-nums">
                      {v.etaMin}m
                    </span>
                  </div>
                  <div className="text-[12.5px] font-bold text-[var(--ink)] leading-tight">
                    {v.name}
                  </div>
                  <div className="text-[10.5px] text-[var(--ink-muted)] truncate mt-0.5">
                    {nearbyCaptains.filter((c) => c.vehicle?.vehicleType === v.id).length} online
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Saved Places */}
      {!activeField && rideCategory === 'daily' && savedPlaces.length > 0 && (
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)] mb-2">
            Saved Places
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {savedPlaces.map((sp) => {
              const Icon = SAVED_ICON_MAP[sp.icon] || Bookmark;
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => {
                    setDestination(sp);
                    setDestQuery(sp.name);
                    setBookingStage('select');
                  }}
                  className="shrink-0 flex items-center gap-2 px-3 py-2 rounded-xl rf-btn-secondary text-[12.5px] font-semibold"
                >
                  <Icon className="w-3.5 h-3.5 text-[var(--ink-soft)]" />
                  <span>{sp.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 1-Tap Repeat Last Ride */}
      {!activeField && rideCategory === 'daily' && lastCompleted && (
        <button
          type="button"
          onClick={() => rebookTrip(lastCompleted)}
          className="w-full p-3 rounded-xl bg-[var(--bg-stone)] border rf-divider hover:border-[var(--line-strong)] flex items-center justify-between gap-3 text-left transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--bg)] border rf-divider flex items-center justify-center shrink-0">
              <RotateCcw className="w-3.5 h-3.5 text-[var(--ink-soft)]" />
            </div>
            <div className="min-w-0">
              <div className="text-[12.5px] font-bold text-[var(--ink)] truncate">
                Repeat · {lastCompleted.destination?.name}
              </div>
              <div className="text-[11px] text-[var(--ink-muted)] truncate">
                {lastCompleted.vehicleName} · {lastCompleted.distanceKm} km
              </div>
            </div>
          </div>
          <div className="text-[13px] font-bold text-[var(--ink)] tabular-nums shrink-0">
            {formatINR(lastCompleted.fare)}
          </div>
        </button>
      )}
    </div>
  );
}
