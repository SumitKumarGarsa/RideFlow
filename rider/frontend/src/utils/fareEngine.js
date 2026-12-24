import { VEHICLE_FLEET, PROMO_CODES, RENTAL_PACKAGES } from '../data/mockData.js';

const toRad = (deg) => (deg * Math.PI) / 180;

export function haversineKm(a, b) {
  if (!a || !b) return 0;
  const R = 6371;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  // Road factor ~1.28x straight line for realistic urban distance
  return Math.max(0.8, 2 * R * Math.asin(Math.sqrt(h)) * 1.28);
}

export function computeRouteMetrics(pickup, destination, stops = []) {
  if (!pickup?.coords || !destination?.coords) {
    return { distanceKm: 0, waypoints: [] };
  }
  const points = [
    pickup.coords,
    ...stops.filter((s) => s?.coords).map((s) => s.coords),
    destination.coords,
  ];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    total += haversineKm(points[i], points[i + 1]);
  }
  return {
    distanceKm: Number(total.toFixed(1)),
    waypoints: points,
  };
}

/**
 * Generate a subtly curved street-like polyline between waypoints
 * so the route looks natural rather than a harsh ruler line.
 */
export function buildSmoothRoute(waypoints, segmentsPerLeg = 16) {
  if (!waypoints || waypoints.length < 2) return [];
  const result = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const start = waypoints[i];
    const end = waypoints[i + 1];
    const dx = end[0] - start[0];
    const dy = end[1] - start[1];
    const sign = (start[0] + end[1]) % 0.02 > 0.01 ? 1 : -1;
    const midLat = (start[0] + end[0]) / 2 + -dy * 0.14 * sign;
    const midLng = (start[1] + end[1]) / 2 + dx * 0.14 * sign;

    for (let s = 0; s <= segmentsPerLeg; s++) {
      if (i > 0 && s === 0) continue;
      const t = s / segmentsPerLeg;
      const inv = 1 - t;
      const lat = inv * inv * start[0] + 2 * inv * t * midLat + t * t * end[0];
      const lng = inv * inv * start[1] + 2 * inv * t * midLng + t * t * end[1];
      result.push([lat, lng]);
    }
  }
  return result;
}

export function interpolateAlongPath(path, progress) {
  if (!path || path.length === 0) return [28.6315, 77.2167];
  if (path.length === 1) return path[0];
  const clamped = Math.max(0, Math.min(1, progress));
  const scaled = clamped * (path.length - 1);
  const idx = Math.floor(scaled);
  const nextIdx = Math.min(path.length - 1, idx + 1);
  const frac = scaled - idx;
  return [
    path[idx][0] + (path[nextIdx][0] - path[idx][0]) * frac,
    path[idx][1] + (path[nextIdx][1] - path[idx][1]) * frac,
  ];
}

export function calculateFleetQuotes(distanceKm, stopsCount = 0) {
  const stopFee = stopsCount * 15;
  const now = new Date();
  return VEHICLE_FLEET.map((vehicle) => {
    const durationMin = Math.max(
      6,
      Math.round((distanceKm / vehicle.speedKmh) * 60 + stopsCount * 4)
    );
    const distanceFare = Math.round(distanceKm * vehicle.perKm);
    const timeFare = Math.round(durationMin * vehicle.perMin);
    const rawTotal = vehicle.baseFare + distanceFare + timeFare + stopFee;
    const fare = Math.max(vehicle.minFare, Math.round(rawTotal));
    const arrivalTime = new Date(
      now.getTime() + (vehicle.baseEtaMin + durationMin) * 60000
    );
    const dropClock = arrivalTime.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    const baselineCarCo2 = distanceKm * 0.14;
    const co2SavedKg = Number(
      Math.max(0, baselineCarCo2 - distanceKm * vehicle.co2PerKm).toFixed(2)
    );
    return {
      ...vehicle,
      category: 'daily',
      distanceKm,
      durationMin,
      etaMin: vehicle.baseEtaMin,
      dropClock,
      breakdown: {
        baseFare: vehicle.baseFare,
        distanceFare,
        timeFare,
        stopFee,
        driverAllowance: 0,
        surge: 0,
      },
      fare,
      co2SavedKg,
    };
  });
}

/**
 * Ola-style hourly rental package quotes (cabs only).
 */
export function calculateRentalQuotes(packageId) {
  const pkg = RENTAL_PACKAGES.find((p) => p.id === packageId) || RENTAL_PACKAGES[1];
  const discountFactor = pkg.hours >= 8 ? 0.84 : pkg.hours >= 4 ? 0.89 : pkg.hours >= 2 ? 0.94 : 1;
  return VEHICLE_FLEET.filter((v) => v.rentalHourly).map((vehicle) => {
    const fare = Math.round((vehicle.rentalHourly * pkg.hours * discountFactor) / 5) * 5;
    const baselineCarCo2 = pkg.km * 0.14;
    const co2SavedKg = Number(
      Math.max(0, baselineCarCo2 - pkg.km * vehicle.co2PerKm).toFixed(2)
    );
    return {
      ...vehicle,
      category: 'rental',
      packageLabel: `${pkg.label} · ${pkg.km} km`,
      distanceKm: pkg.km,
      durationMin: pkg.hours * 60,
      etaMin: vehicle.baseEtaMin,
      dropClock: `Extra ₹${vehicle.extraKmRate}/km · ₹${vehicle.extraMinRate}/min`,
      breakdown: {
        baseFare: fare,
        distanceFare: 0,
        timeFare: 0,
        stopFee: 0,
        driverAllowance: 0,
        surge: 0,
      },
      fare,
      co2SavedKg,
    };
  });
}

/**
 * Ola-style outstation quotes (one-way or round-trip with transparent driver allowance).
 */
export function calculateOutstationQuotes(outstationDest, tripType = 'oneway', days = 1) {
  if (!outstationDest) return [];
  const billedKm =
    tripType === 'roundtrip'
      ? Math.max(250 * days, outstationDest.distanceKm * 2)
      : Math.max(outstationDest.distanceKm, 120);
  const driverAllowance = tripType === 'roundtrip' ? 300 * days : 250;
  const durationMin =
    tripType === 'roundtrip' ? outstationDest.durationMin * 2 : outstationDest.durationMin;

  return VEHICLE_FLEET.filter((v) => v.outstationPerKm).map((vehicle) => {
    const distanceFare = Math.round(billedKm * vehicle.outstationPerKm);
    const fare = distanceFare + driverAllowance;
    const co2SavedKg =
      vehicle.id === 'ev' ? Number((outstationDest.distanceKm * 0.14).toFixed(1)) : 0;
    return {
      ...vehicle,
      category: 'outstation',
      tripType,
      distanceKm: tripType === 'roundtrip' ? outstationDest.distanceKm * 2 : outstationDest.distanceKm,
      billedKm,
      durationMin,
      etaMin: vehicle.baseEtaMin + 4,
      dropClock:
        tripType === 'roundtrip'
          ? `Round-trip · ${billedKm} km incl.`
          : `One-way · ${outstationDest.distanceKm} km`,
      breakdown: {
        baseFare: 0,
        distanceFare,
        timeFare: 0,
        stopFee: 0,
        driverAllowance,
        surge: 0,
      },
      fare,
      co2SavedKg,
    };
  });
}

export function evaluatePromo(code, vehicleId, fare) {
  if (!code) return { valid: false, discount: 0, promo: null, error: null };
  const promo = PROMO_CODES.find(
    (p) => p.code.toUpperCase() === code.trim().toUpperCase()
  );
  if (!promo) {
    return { valid: false, discount: 0, promo: null, error: 'Invalid promo code' };
  }
  if (promo.appliesTo && !promo.appliesTo.includes(vehicleId)) {
    return {
      valid: false,
      discount: 0,
      promo: null,
      error: `${promo.code} applies to ${promo.appliesTo.join(' & ').toUpperCase()} only`,
    };
  }
  if (fare < promo.minFare) {
    return {
      valid: false,
      discount: 0,
      promo: null,
      error: `Minimum fare ₹${promo.minFare} required`,
    };
  }
  const discount =
    promo.type === 'percent'
      ? Math.min(promo.maxDiscount, Math.round((fare * promo.value) / 100))
      : Math.min(fare - 10, promo.value);
  return { valid: true, discount: Math.max(0, discount), promo, error: null };
}

export function generateOtp() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function generateRideId() {
  return `RF-${Math.floor(88500 + Math.random() * 9999)}`;
}

export function formatINR(amount) {
  const num = Number(amount || 0);
  return `₹${num.toLocaleString('en-IN')}`;
}
