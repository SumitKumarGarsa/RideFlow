import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { io } from 'socket.io-client';
import {
  PLACES,
  OUTSTATION_DESTINATIONS,
  RENTAL_PACKAGES,
  VEHICLE_FLEET,
  CAPTAIN_POOL,
  INITIAL_SAVED_PLACES,
  INITIAL_PAYMENT_METHODS,
  INITIAL_TRANSACTIONS,
  INITIAL_TRIP_HISTORY,
  INITIAL_TRUSTED_CONTACTS,
} from '../data/mockData';
import {
  computeRouteMetrics,
  buildSmoothRoute,
  calculateFleetQuotes,
  calculateRentalQuotes,
  calculateOutstationQuotes,
  evaluatePromo,
  generateOtp,
  generateRideId,
} from '../utils/fareEngine';
import {
  API_BASE_URL,
  checkBackendHealth,
  getStoredRiderToken,
  setStoredRiderToken,
  riderApi,
} from '../services/api';

const RiderStoreContext = createContext(null);

const STORAGE_KEYS = {
  theme: 'rideflow_theme',
  session: 'rideflow_rider_session',
  savedPlaces: 'rideflow_saved_places',
  history: 'rideflow_trip_history',
  wallet: 'rideflow_wallet_balance',
  payLaterUsed: 'rideflow_paylater_used',
  transactions: 'rideflow_transactions',
  payments: 'rideflow_payment_methods',
  contacts: 'rideflow_trusted_contacts',
  prefs: 'rideflow_preferences',
  pass: 'rideflow_pass_active',
  activeRide: 'rideflow_active_ride',
};

const PAYLATER_LIMIT = 2000;

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function mapServerRideToUi(doc) {
  if (!doc) return null;
  const statusMap = {
    pending: 'pending',
    scheduled: 'scheduled',
    accepted: 'arriving',
    arrived: 'arrived',
    ongoing: 'ongoing',
    completed: 'completed',
    cancelled: 'cancelled',
  };
  const uiStatus = statusMap[doc.status] || doc.status;
  const pickupObj = doc.pickupPlace?.name
    ? doc.pickupPlace
    : { name: doc.pickup, address: doc.pickup, coords: PLACES[0].coords };
  const destObj = doc.destinationPlace?.name
    ? doc.destinationPlace
    : { name: doc.destination, address: doc.destination, coords: PLACES[1].coords };

  const pCoords = pickupObj.coords?.length === 2 ? pickupObj.coords : PLACES[0].coords;
  const dCoords = destObj.coords?.length === 2 ? destObj.coords : PLACES[1].coords;

  const cap = doc.captain
    ? {
        id: doc.captain._id || doc.captain.id,
        name: `${doc.captain.fullname?.firstname || ''} ${doc.captain.fullname?.lastname || ''}`.trim() || 'Captain',
        initials: `${doc.captain.fullname?.firstname?.[0] || 'C'}${doc.captain.fullname?.lastname?.[0] || ''}`.toUpperCase(),
        rating: doc.captain.rating || 4.92,
        trips: doc.captain.trips || 120,
        verified: true,
      }
    : null;

  const vehicle = doc.captain?.vehicle || {
    model: 'Standard Vehicle',
    color: 'Silver',
    plate: 'DL 01 RF 0001',
  };

  const routePath =
    doc.category === 'rental'
      ? buildSmoothRoute([[pCoords[0] + 0.011, pCoords[1] - 0.013], pCoords], 14)
      : buildSmoothRoute([pCoords, dCoords]);

  const pickupApproach = buildSmoothRoute(
    [[pCoords[0] + 0.011, pCoords[1] - 0.013], pCoords],
    14
  );

  const fleetMatch = VEHICLE_FLEET.find((v) => v.id === (doc.vehicleType || 'go'));

  return {
    id: doc.rideCode || doc._id,
    _id: doc._id,
    status: uiStatus,
    category: doc.category || 'daily',
    date: doc.createdAt
      ? new Date(doc.createdAt).toLocaleString('en-IN', {
          day: 'numeric',
          month: 'short',
          hour: 'numeric',
          minute: '2-digit',
        })
      : 'Just now',
    pickup: { ...pickupObj, coords: pCoords },
    destination: { ...destObj, coords: dCoords },
    stops: doc.stops || [],
    routePath,
    pickupApproach,
    vehicleId: doc.vehicleType || 'go',
    vehicleName: fleetMatch?.name || doc.vehicleType || 'Cab Go',
    vehicle,
    captain: cap,
    distanceKm: Number(((doc.distance || 0) / 1000).toFixed(1)),
    durationMin: Math.max(1, Math.round((doc.duration || 600) / 60)),
    etaToPickupMin: uiStatus === 'arrived' ? 0 : 3,
    baseFare: doc.baseFare || 0,
    distanceFare: doc.distanceFare || 0,
    timeFare: doc.timeFare || 0,
    stopFee: doc.stopFee || 0,
    driverAllowance: doc.driverAllowance || 0,
    insuranceFee: doc.insuranceFee || 0,
    discount: doc.discount || 0,
    tip: doc.tip || 0,
    fare: doc.fare || 0,
    co2SavedKg: doc.co2SavedKg || 0,
    paymentMethod: doc.paymentMethod || 'upi',
    note: doc.note || '',
    otp: doc.otp || '',
    progress: uiStatus === 'completed' || uiStatus === 'arrived' ? 1 : 0,
    rating: doc.rating || null,
    chatMessages: doc.chatMessages || [],
  };
}

export function RiderStoreProvider({ children }) {
  // Theme (light default — architectural daylight UI)
  const [theme, setTheme] = useState(() => readStorage(STORAGE_KEYS.theme, 'light'));
  const [backendConnected, setBackendConnected] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  // Auth / Rider profile
  const [rider, setRider] = useState(() =>
    readStorage(STORAGE_KEYS.session, {
      id: 'rider-demo',
      name: 'Anurag Verma',
      email: 'anurag@rideflow.in',
      phone: '+91 98110 42108',
      rating: 4.92,
      memberSince: '2024',
      isDemo: true,
    })
  );

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(rider));
  }, [rider]);

  // Persistent user data
  const [savedPlaces, setSavedPlaces] = useState(() =>
    readStorage(STORAGE_KEYS.savedPlaces, INITIAL_SAVED_PLACES)
  );
  const [tripHistory, setTripHistory] = useState(() =>
    readStorage(STORAGE_KEYS.history, INITIAL_TRIP_HISTORY)
  );
  const [walletBalance, setWalletBalance] = useState(() =>
    readStorage(STORAGE_KEYS.wallet, 485)
  );
  const [payLaterUsed, setPayLaterUsed] = useState(() =>
    readStorage(STORAGE_KEYS.payLaterUsed, 412)
  );
  const [transactions, setTransactions] = useState(() =>
    readStorage(STORAGE_KEYS.transactions, INITIAL_TRANSACTIONS)
  );
  const [paymentMethods, setPaymentMethods] = useState(() => {
    const stored = readStorage(STORAGE_KEYS.payments, INITIAL_PAYMENT_METHODS);
    if (!stored.some((p) => p.id === 'paylater')) {
      return [stored[0], INITIAL_PAYMENT_METHODS[1], ...stored.slice(1)].filter(Boolean);
    }
    return stored;
  });
  const [trustedContacts, setTrustedContacts] = useState(() =>
    readStorage(STORAGE_KEYS.contacts, INITIAL_TRUSTED_CONTACTS)
  );
  const [passActive, setPassActive] = useState(() =>
    readStorage(STORAGE_KEYS.pass, false)
  );
  const [preferences, setPreferences] = useState(() =>
    readStorage(STORAGE_KEYS.prefs, {
      quietRide: false,
      acOn: true,
      femalePreferred: false,
      petFriendly: false,
      rideInsurance: true,
      pinAlwaysOn: true,
      audioSafety: true,
      nightCheckIn: true,
    })
  );

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.savedPlaces, JSON.stringify(savedPlaces));
  }, [savedPlaces]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(tripHistory));
  }, [tripHistory]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.wallet, JSON.stringify(walletBalance));
  }, [walletBalance]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.payLaterUsed, JSON.stringify(payLaterUsed));
  }, [payLaterUsed]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.transactions, JSON.stringify(transactions));
  }, [transactions]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.payments, JSON.stringify(paymentMethods));
  }, [paymentMethods]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.contacts, JSON.stringify(trustedContacts));
  }, [trustedContacts]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.pass, JSON.stringify(passActive));
  }, [passActive]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.prefs, JSON.stringify(preferences));
  }, [preferences]);

  // Booking workbench state
  const [rideCategory, setRideCategory] = useState('daily');
  const [rentalPackageId, setRentalPackageId] = useState(RENTAL_PACKAGES[1].id);
  const [outstationDest, setOutstationDest] = useState(OUTSTATION_DESTINATIONS[2]);
  const [outstationTripType, setOutstationTripType] = useState('oneway');
  const [outstationDays, setOutstationDays] = useState(2);

  const [pickup, setPickup] = useState(PLACES[0]);
  const [destination, setDestination] = useState(null);
  const [stops, setStops] = useState([]);
  const [activeRide, setActiveRide] = useState(() =>
    readStorage(STORAGE_KEYS.activeRide, null)
  );
  const [bookingStage, setBookingStage] = useState(() => {
    const saved = readStorage(STORAGE_KEYS.activeRide, null);
    if (!saved) return 'search';
    return saved.status === 'pending' ? 'matching' : 'riding';
  });
  const [selectedVehicleId, setSelectedVehicleId] = useState('go');
  const [promoCode, setPromoCode] = useState('');
  const [rideNote, setRideNote] = useState('');
  const [rideForOther, setRideForOther] = useState({ enabled: false, name: '', phone: '' });
  const [scheduledAt, setScheduledAt] = useState(null);
  const [selectedPaymentId, setSelectedPaymentId] = useState(
    () => paymentMethods.find((p) => p.isDefault)?.id || 'upi'
  );
  const [pinMode, setPinMode] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);

  useEffect(() => {
    if (activeRide) {
      localStorage.setItem(STORAGE_KEYS.activeRide, JSON.stringify(activeRide));
    } else {
      localStorage.removeItem(STORAGE_KEYS.activeRide);
    }
  }, [activeRide]);

  // Toast notifications
  const [toasts, setToasts] = useState([]);
  const toast = useCallback((message, tone = 'neutral') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Hydrate user fields from backend user document
  const applyServerUser = useCallback((u) => {
    if (!u) return;
    setRider({
      id: u._id,
      name: `${u.fullname?.firstname || ''} ${u.fullname?.lastname || ''}`.trim() || u.email,
      email: u.email,
      phone: u.phone || '+91 98110 42108',
      rating: u.rating || 4.92,
      memberSince: u.createdAt ? new Date(u.createdAt).getFullYear().toString() : '2026',
      isDemo: false,
    });
    if (typeof u.walletBalance === 'number') setWalletBalance(u.walletBalance);
    if (typeof u.payLaterUsed === 'number') setPayLaterUsed(u.payLaterUsed);
    if (typeof u.passActive === 'boolean') setPassActive(u.passActive);
    if (Array.isArray(u.savedPlaces) && u.savedPlaces.length) setSavedPlaces(u.savedPlaces);
    if (Array.isArray(u.trustedContacts)) setTrustedContacts(u.trustedContacts);
    if (Array.isArray(u.transactions)) setTransactions(u.transactions);
    if (u.preferences) setPreferences((prev) => ({ ...prev, ...u.preferences }));
  }, []);

  // Check backend health & bootstrap session cleanly (never blocks UI!)
  const socketRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    async function bootstrapBackend() {
      const healthy = await checkBackendHealth();
      if (cancelled || !healthy) {
        setBackendConnected(false);
        return;
      }
      setBackendConnected(true);

      let token = getStoredRiderToken();
      let serverUser = null;

      if (token) {
        try {
          const prof = await riderApi.getProfile();
          serverUser = prof.data.user;
        } catch {
          setStoredRiderToken(null);
          token = null;
        }
      }

      if (!token) {
        // Seamless auto-auth against local backend using demo rider account
        const demoCreds = { email: 'anurag@rideflow.in', password: 'password123' };
        try {
          const loginRes = await riderApi.login(demoCreds);
          token = loginRes.data.token;
          serverUser = loginRes.data.user;
          setStoredRiderToken(token);
        } catch {
          try {
            const regRes = await riderApi.register({
              fullname: { firstname: 'Anurag', lastname: 'Verma' },
              ...demoCreds,
              phone: '+91 98110 42108',
            });
            token = regRes.data.token;
            serverUser = regRes.data.user;
            setStoredRiderToken(token);
          } catch {
            // Stay connected in local auth state if signup fails
          }
        }
      }

      if (cancelled || !serverUser) return;
      applyServerUser(serverUser);

      // Hydrate history & active ride from MongoDB
      try {
        const [histRes, actRes] = await Promise.all([
          riderApi.getHistory(),
          riderApi.getActiveRide(),
        ]);
        if (!cancelled && Array.isArray(histRes.data.rides) && histRes.data.rides.length) {
          setTripHistory(histRes.data.rides.map(mapServerRideToUi));
        }
        if (!cancelled && actRes.data.ride) {
          const mapped = mapServerRideToUi(actRes.data.ride);
          setActiveRide(mapped);
          setPickup(mapped.pickup);
          if (mapped.category === 'daily') setDestination(mapped.destination);
          setRideCategory(mapped.category || 'daily');
          setSelectedVehicleId(mapped.vehicleId || 'go');
          setChatMessages(mapped.chatMessages || []);
          setBookingStage(mapped.status === 'pending' ? 'matching' : 'riding');
        }
      } catch {
        // ignore if empty
      }

      // Connect Socket.IO ONLY when backend is confirmed live
      if (!cancelled && serverUser?._id) {
        const s = io(API_BASE_URL, { withCredentials: true, transports: ['websocket', 'polling'] });
        socketRef.current = s;
        s.on('connect', () => {
          s.emit('join', { userId: serverUser._id, userType: 'user' });
        });
        s.on('ride-confirmed', (rideDoc) => {
          const mapped = mapServerRideToUi(rideDoc);
          setActiveRide(mapped);
          setBookingStage('riding');
          toast(`${mapped.captain?.name?.split(' ')[0] || 'Captain'} accepted your ride`, 'transit');
        });
        s.on('ride-arrived', () => {
          setActiveRide((prev) => (prev ? { ...prev, status: 'arrived', progress: 1, etaToPickupMin: 0 } : prev));
          toast('Captain arrived at pickup point', 'transit');
        });
        s.on('ride-started', () => {
          setActiveRide((prev) => (prev ? { ...prev, status: 'ongoing', progress: 0.1 } : prev));
          toast('PIN verified · Trip started', 'transit');
        });
        s.on('ride-ended', (rideDoc) => {
          const mapped = mapServerRideToUi(rideDoc);
          setActiveRide((prev) => (prev ? { ...prev, ...mapped, status: 'completed', progress: 1 } : mapped));
          toast('You have arrived at your destination', 'transit');
        });
        s.on('ride-cancelled', () => {
          setActiveRide(null);
          setBookingStage('select');
          toast('Ride was cancelled', 'danger');
        });
        s.on('ride-message', ({ msg }) => {
          if (msg) setChatMessages((prev) => [...prev, msg]);
        });
      }
    }

    bootstrapBackend();

    return () => {
      cancelled = true;
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [applyServerUser, toast]);

  // Effective destination based on ride category
  const effectiveDestination = useMemo(() => {
    if (rideCategory === 'rental') {
      const pkg = RENTAL_PACKAGES.find((p) => p.id === rentalPackageId) || RENTAL_PACKAGES[1];
      return pickup
        ? {
            id: `rental-${pkg.id}`,
            name: `Rental · ${pkg.label} / ${pkg.km} km`,
            address: `Flexible stops starting from ${pickup.name}`,
            coords: pickup.coords,
          }
        : null;
    }
    if (rideCategory === 'outstation') return outstationDest;
    return destination;
  }, [rideCategory, rentalPackageId, outstationDest, destination, pickup]);

  // Derived route & quotes
  const routeInfo = useMemo(() => {
    if (rideCategory === 'rental') {
      const pkg = RENTAL_PACKAGES.find((p) => p.id === rentalPackageId) || RENTAL_PACKAGES[1];
      return { distanceKm: pkg.km, waypoints: pickup?.coords ? [pickup.coords] : [] };
    }
    if (rideCategory === 'outstation') {
      const dist = outstationDest
        ? outstationTripType === 'roundtrip'
          ? outstationDest.distanceKm * 2
          : outstationDest.distanceKm
        : 0;
      const waypoints =
        pickup?.coords && outstationDest?.coords ? [pickup.coords, outstationDest.coords] : [];
      return { distanceKm: dist, waypoints };
    }
    return computeRouteMetrics(pickup, destination, stops);
  }, [rideCategory, rentalPackageId, outstationDest, outstationTripType, pickup, destination, stops]);

  const routePath = useMemo(
    () => (routeInfo.waypoints.length >= 2 ? buildSmoothRoute(routeInfo.waypoints) : []),
    [routeInfo.waypoints]
  );

  const fleetQuotes = useMemo(() => {
    if (rideCategory === 'rental') return calculateRentalQuotes(rentalPackageId);
    if (rideCategory === 'outstation') {
      return calculateOutstationQuotes(outstationDest, outstationTripType, outstationDays);
    }
    if (!destination) return calculateFleetQuotes(4.2, 0);
    return calculateFleetQuotes(routeInfo.distanceKm, stops.length);
  }, [
    rideCategory,
    rentalPackageId,
    outstationDest,
    outstationTripType,
    outstationDays,
    destination,
    routeInfo.distanceKm,
    stops.length,
  ]);

  const selectedQuote = useMemo(() => {
    const found = fleetQuotes.find((v) => v.id === selectedVehicleId);
    return found || fleetQuotes.find((v) => v.id === 'go') || fleetQuotes[0];
  }, [fleetQuotes, selectedVehicleId]);

  useEffect(() => {
    if (fleetQuotes.length && !fleetQuotes.some((v) => v.id === selectedVehicleId)) {
      setSelectedVehicleId(fleetQuotes[0].id);
    }
  }, [fleetQuotes, selectedVehicleId]);

  const promoResult = useMemo(
    () => evaluatePromo(promoCode, selectedQuote?.id, selectedQuote?.fare || 0),
    [promoCode, selectedQuote?.id, selectedQuote?.fare]
  );

  const passDiscount = useMemo(() => {
    if (!passActive || rideCategory !== 'daily') return 0;
    if (selectedQuote?.id === 'moto' || selectedQuote?.id === 'auto') {
      return Math.round((selectedQuote?.fare || 0) * 0.1);
    }
    return 0;
  }, [passActive, rideCategory, selectedQuote?.id, selectedQuote?.fare]);

  const insuranceFee = preferences.rideInsurance ? 1 : 0;

  const finalFare = useMemo(() => {
    const base = selectedQuote?.fare || 0;
    return Math.max(20, base + insuranceFee - promoResult.discount - passDiscount);
  }, [selectedQuote?.fare, insuranceFee, promoResult.discount, passDiscount]);

  // Confirm & create ride — strictly PENDING until a real captain accepts (or user manually clicks Assign Demo Captain)
  const confirmSelectionAndProceed = useCallback(async () => {
    if (!pickup || !effectiveDestination) {
      toast('Select pickup and destination first', 'danger');
      return;
    }
    if (selectedPaymentId === 'paylater' && payLaterUsed + finalFare > PAYLATER_LIMIT) {
      toast(`PayLater limit exceeded (₹${PAYLATER_LIMIT - payLaterUsed} left).`, 'danger');
      return;
    }

    const payload = {
      pickup: pickup.name,
      pickupPlace: pickup,
      destination: effectiveDestination.name,
      destinationPlace: effectiveDestination,
      category: rideCategory,
      rentalPackageId: rideCategory === 'rental' ? rentalPackageId : null,
      outstationTripType: rideCategory === 'outstation' ? outstationTripType : null,
      outstationDays,
      vehicleType: selectedQuote.id,
      stops: rideCategory === 'daily' ? stops.filter(Boolean) : [],
      distanceKm: routeInfo.distanceKm,
      promoCode,
      insuranceFee,
      paymentMethod: selectedPaymentId,
      note: rideNote,
      forOther: rideForOther.enabled ? rideForOther : null,
      scheduledAt: scheduledAt || null,
    };

    if (backendConnected && getStoredRiderToken()) {
      try {
        const res = await riderApi.createRide(payload);
        const mapped = mapServerRideToUi(res.data);

        if (scheduledAt) {
          setTripHistory((prev) => [mapped, ...prev]);
          toast(`Ride scheduled for ${scheduledAt}`, 'transit');
          setScheduledAt(null);
          setBookingStage('search');
          if (rideCategory === 'daily') {
            setDestination(null);
            setStops([]);
          }
          return;
        }

        setActiveRide(mapped);
        setChatMessages([]);
        setBookingStage('matching');
        toast(`Ride #${mapped.id} created — waiting for captain`, 'transit');
        return;
      } catch (err) {
        toast(err.response?.data?.message || 'Could not create ride on server', 'danger');
        return;
      }
    }

    // Offline fallback — STILL strictly pending / manual (never auto-completes!)
    const localRide = {
      id: generateRideId(),
      status: scheduledAt ? 'scheduled' : 'pending',
      category: rideCategory,
      date: scheduledAt || 'Just now',
      pickup,
      destination: effectiveDestination,
      stops: rideCategory === 'daily' ? stops : [],
      routePath,
      pickupApproach: buildSmoothRoute(
        [[pickup.coords[0] + 0.011, pickup.coords[1] - 0.013], pickup.coords],
        14
      ),
      vehicleId: selectedQuote.id,
      vehicleName: selectedQuote.name,
      vehicle: null,
      captain: null,
      distanceKm: routeInfo.distanceKm,
      durationMin: selectedQuote.durationMin,
      etaToPickupMin: Math.max(1, selectedQuote.etaMin),
      baseFare: selectedQuote.breakdown.baseFare,
      distanceFare: selectedQuote.breakdown.distanceFare,
      timeFare: selectedQuote.breakdown.timeFare,
      stopFee: selectedQuote.breakdown.stopFee,
      driverAllowance: selectedQuote.breakdown.driverAllowance || 0,
      insuranceFee,
      discount: promoResult.discount + passDiscount,
      tip: 0,
      fare: finalFare,
      co2SavedKg: selectedQuote.co2SavedKg,
      paymentMethod: selectedPaymentId,
      note: rideNote,
      forOther: rideForOther.enabled ? rideForOther : null,
      otp: generateOtp(),
      progress: 0,
      rating: null,
    };

    if (scheduledAt) {
      setTripHistory((prev) => [localRide, ...prev]);
      toast(`Ride scheduled for ${scheduledAt}`, 'transit');
      setScheduledAt(null);
      setBookingStage('search');
      if (rideCategory === 'daily') {
        setDestination(null);
        setStops([]);
      }
      return;
    }

    setActiveRide(localRide);
    setChatMessages([]);
    setBookingStage('matching');
    toast('Request created — waiting for captain acceptance', 'neutral');
  }, [
    pickup,
    effectiveDestination,
    selectedPaymentId,
    payLaterUsed,
    finalFare,
    rideCategory,
    rentalPackageId,
    outstationTripType,
    outstationDays,
    selectedQuote,
    stops,
    routeInfo.distanceKm,
    promoCode,
    insuranceFee,
    rideNote,
    rideForOther,
    scheduledAt,
    backendConnected,
    routePath,
    promoResult.discount,
    passDiscount,
    toast,
  ]);

  // Manual Captain Assign (ONLY triggered when user clicks the button in MatchingPanel!)
  const simulateCaptainAccept = useCallback(() => {
    if (!activeRide) return;
    const cap = preferences.femalePreferred ? CAPTAIN_POOL[3] : CAPTAIN_POOL[0];
    const vehicle = cap.vehicles[activeRide.vehicleId] || cap.vehicles.go;
    setActiveRide((prev) =>
      prev
        ? {
            ...prev,
            status: 'arriving',
            captain: cap,
            vehicle,
            progress: 0.15,
            etaToPickupMin: 3,
          }
        : prev
    );
    setChatMessages([
      {
        id: 'sys-1',
        sender: 'captain',
        text: `Hi! I'm ${cap.name.split(' ')[0]}. On my way in a ${vehicle.color} ${vehicle.model} (${vehicle.plate}).`,
        time: new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }),
      },
    ]);
    setBookingStage('riding');
    toast(`${cap.name.split(' ')[0]} assigned — waiting at pickup`, 'transit');
  }, [activeRide, preferences.femalePreferred, toast]);

  // Manual Step Progression (never auto-advances!)
  const advanceRideStatus = useCallback(
    (target) => {
      setActiveRide((prev) => {
        if (!prev) return prev;
        if (target === 'arrived') {
          toast('Captain arrived at pickup point', 'transit');
          return { ...prev, status: 'arrived', progress: 1, etaToPickupMin: 0 };
        }
        if (target === 'ongoing') {
          toast('PIN verified · Trip started', 'transit');
          return { ...prev, status: 'ongoing', progress: 0.25, startedAt: Date.now() };
        }
        if (target === 'completed') {
          toast('Trip completed', 'transit');
          return { ...prev, status: 'completed', progress: 1 };
        }
        return prev;
      });
    },
    [toast]
  );

  const completeAndRateRide = useCallback(
    async ({ rating, tip = 0, tags = [] }) => {
      if (!activeRide) return;
      const totalCharged = activeRide.fare + tip;

      if (backendConnected && activeRide._id) {
        try {
          await riderApi.rateRide({
            rideId: activeRide._id,
            rating,
            tip,
            tags,
          });
        } catch {
          // Local completion still proceeds if ride was completed via demo captain button
        }
      }

      const finalRecord = {
        ...activeRide,
        status: 'completed',
        rating,
        tip,
        tags,
        fare: totalCharged,
      };
      setTripHistory((prev) => [finalRecord, ...prev.filter((t) => t.id !== finalRecord.id)]);

      if (activeRide.paymentMethod === 'wallet') {
        setWalletBalance((prev) => Math.max(0, prev - totalCharged));
        setTransactions((prev) => [
          {
            id: `tx-${Date.now()}`,
            type: 'debit',
            title: `Ride to ${activeRide.destination?.name}`,
            date: 'Just now',
            amount: totalCharged,
            method: 'RideFlow Wallet',
          },
          ...prev,
        ]);
      } else if (activeRide.paymentMethod === 'paylater') {
        setPayLaterUsed((prev) => Math.min(PAYLATER_LIMIT, prev + totalCharged));
        setTransactions((prev) => [
          {
            id: `tx-${Date.now()}`,
            type: 'debit',
            title: `Ride to ${activeRide.destination?.name}`,
            date: 'Just now',
            amount: totalCharged,
            method: 'RideFlow PayLater',
          },
          ...prev,
        ]);
      }

      setActiveRide(null);
      setChatMessages([]);
      setBookingStage('search');
      if (rideCategory === 'daily') {
        setDestination(null);
        setStops([]);
      }
      setPromoCode('');
      toast('Thanks for riding with RideFlow', 'transit');
    },
    [activeRide, backendConnected, rideCategory, toast]
  );

  const cancelActiveOrSearch = useCallback(
    async (reason = 'Cancelled by rider') => {
      if (activeRide) {
        if (backendConnected && activeRide._id) {
          try {
            await riderApi.cancelRide(activeRide._id, reason);
          } catch {
            // fallback to local clear
          }
        }
        setTripHistory((prev) => [
          { ...activeRide, status: 'cancelled', cancelReason: reason, fare: 0 },
          ...prev.filter((t) => t.id !== activeRide.id),
        ]);
      }
      setActiveRide(null);
      setChatMessages([]);
      setBookingStage('search');
      toast('Ride cancelled', 'neutral');
    },
    [activeRide, backendConnected, toast]
  );

  const sendChatMessage = useCallback(
    async (text) => {
      const clean = text.trim();
      if (!clean) return;
      const time = new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
      const msg = { id: `msg-${Date.now()}`, sender: 'rider', text: clean, time };
      setChatMessages((prev) => [...prev, msg]);

      if (backendConnected && activeRide?._id) {
        try {
          await riderApi.sendMessage(activeRide._id, clean);
        } catch {
          // ignore network hiccup
        }
        return;
      }

      setTimeout(() => {
        const replyText = clean.toLowerCase().includes('gate')
          ? 'Got it, coming straight to the gate!'
          : clean.toLowerCase().includes('wait')
          ? 'No problem, I will wait right here.'
          : clean.toLowerCase().includes('call')
          ? 'Sure, calling you in 10 seconds.'
          : 'Noted! See you shortly.';
        setChatMessages((prev) => [
          ...prev,
          {
            id: `msg-rep-${Date.now()}`,
            sender: 'captain',
            text: replyText,
            time: new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }),
          },
        ]);
      }, 900);
    },
    [backendConnected, activeRide?._id]
  );

  const topUpWallet = useCallback(
    async (amount) => {
      const num = Number(amount);
      if (!num || num <= 0) return;
      if (backendConnected && getStoredRiderToken()) {
        try {
          const res = await riderApi.topUpWallet(num);
          applyServerUser(res.data.user);
          toast(`₹${num} added to RideFlow Wallet`, 'transit');
          return;
        } catch (err) {
          toast(err.response?.data?.message || 'Top-up failed', 'danger');
          return;
        }
      }
      setWalletBalance((prev) => prev + num);
      setTransactions((prev) => [
        {
          id: `tx-${Date.now()}`,
          type: 'credit',
          title: 'Wallet top-up via UPI',
          date: 'Just now',
          amount: num,
          method: 'anurag@okaxis',
        },
        ...prev,
      ]);
      toast(`₹${num} added to RideFlow Wallet`, 'transit');
    },
    [backendConnected, applyServerUser, toast]
  );

  const settlePayLaterBill = useCallback(async () => {
    if (payLaterUsed <= 0) return;
    if (backendConnected && getStoredRiderToken()) {
      try {
        const res = await riderApi.settlePayLater();
        applyServerUser(res.data.user);
        toast('PayLater bill cleared', 'transit');
        return;
      } catch (err) {
        toast(err.response?.data?.message || 'Settlement failed', 'danger');
        return;
      }
    }
    const amt = payLaterUsed;
    setPayLaterUsed(0);
    setTransactions((prev) => [
      {
        id: `tx-${Date.now()}`,
        type: 'credit',
        title: 'PayLater bill settled via UPI',
        date: 'Just now',
        amount: amt,
        method: 'anurag@okaxis',
      },
      ...prev,
    ]);
    toast(`PayLater bill of ₹${amt} cleared`, 'transit');
  }, [payLaterUsed, backendConnected, applyServerUser, toast]);

  const togglePass = useCallback(
    async (next) => {
      const val = typeof next === 'boolean' ? next : !passActive;
      setPassActive(val);
      if (backendConnected && getStoredRiderToken()) {
        try {
          const res = await riderApi.togglePass(val);
          applyServerUser(res.data.user);
        } catch {
          // keep local
        }
      }
    },
    [passActive, backendConnected, applyServerUser]
  );

  const updatePreferences = useCallback(
    async (updater) => {
      setPreferences((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (backendConnected && getStoredRiderToken()) {
          riderApi.updatePreferences(next).catch(() => {});
        }
        return next;
      });
    },
    [backendConnected]
  );

  const swapEndpoints = useCallback(() => {
    if (!destination) return;
    const prevP = pickup;
    setPickup(destination);
    setDestination(prevP);
  }, [pickup, destination]);

  const rebookTrip = useCallback((trip) => {
    setRideCategory(trip.category || 'daily');
    setPickup(trip.pickup);
    if ((trip.category || 'daily') === 'daily') {
      setDestination(trip.destination);
      setStops(trip.stops || []);
    }
    setSelectedVehicleId(trip.vehicleId || 'go');
    setBookingStage('select');
  }, []);

  const savePlace = useCallback(
    (place) => {
      setSavedPlaces((prev) => {
        const exists = prev.find((p) => p.id === place.id);
        const next = exists ? prev.map((p) => (p.id === place.id ? place : p)) : [...prev, place];
        if (backendConnected && getStoredRiderToken()) {
          riderApi.updateSavedPlaces(next).catch(() => {});
        }
        return next;
      });
      toast(`${place.label} saved`, 'transit');
    },
    [backendConnected, toast]
  );

  const deleteSavedPlace = useCallback(
    (id) => {
      setSavedPlaces((prev) => {
        const next = prev.filter((p) => p.id !== id);
        if (backendConnected && getStoredRiderToken()) {
          riderApi.updateSavedPlaces(next).catch(() => {});
        }
        return next;
      });
      toast('Saved place removed', 'neutral');
    },
    [backendConnected, toast]
  );

  const addTrustedContact = useCallback(
    (contact) => {
      setTrustedContacts((prev) => {
        const next = [...prev, { ...contact, id: `tc-${Date.now()}` }];
        if (backendConnected && getStoredRiderToken()) {
          riderApi.updateTrustedContacts(next).catch(() => {});
        }
        return next;
      });
      toast('Trusted contact added', 'transit');
    },
    [backendConnected, toast]
  );

  const removeTrustedContact = useCallback(
    (id) => {
      setTrustedContacts((prev) => {
        const next = prev.filter((c) => c.id !== id);
        if (backendConnected && getStoredRiderToken()) {
          riderApi.updateTrustedContacts(next).catch(() => {});
        }
        return next;
      });
    },
    [backendConnected]
  );

  const value = {
    theme,
    toggleTheme,
    backendConnected,
    applyServerUser,
    rider,
    setRider,
    savedPlaces,
    savePlace,
    deleteSavedPlace,
    tripHistory,
    setTripHistory,
    walletBalance,
    payLaterUsed,
    payLaterLimit: PAYLATER_LIMIT,
    settlePayLaterBill,
    transactions,
    topUpWallet,
    paymentMethods,
    setPaymentMethods,
    trustedContacts,
    addTrustedContact,
    removeTrustedContact,
    passActive,
    setPassActive: togglePass,
    preferences,
    setPreferences: updatePreferences,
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
    effectiveDestination,
    stops,
    setStops,
    bookingStage,
    setBookingStage,
    selectedVehicleId,
    setSelectedVehicleId,
    promoCode,
    setPromoCode,
    promoResult,
    passDiscount,
    insuranceFee,
    finalFare,
    rideNote,
    setRideNote,
    rideForOther,
    setRideForOther,
    scheduledAt,
    setScheduledAt,
    selectedPaymentId,
    setSelectedPaymentId,
    pinMode,
    setPinMode,
    routeInfo,
    routePath,
    fleetQuotes,
    selectedQuote,
    activeRide,
    setActiveRide,
    chatMessages,
    sendChatMessage,
    confirmSelectionAndProceed,
    simulateCaptainAccept,
    advanceRideStatus,
    completeAndRateRide,
    cancelActiveOrSearch,
    swapEndpoints,
    rebookTrip,
    toasts,
    toast,
    dismissToast,
  };

  return (
    <RiderStoreContext.Provider value={value}>
      {children}
    </RiderStoreContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useRiderStore() {
  const ctx = useContext(RiderStoreContext);
  if (!ctx) throw new Error('useRiderStore must be used inside RiderStoreProvider');
  return ctx;
}
