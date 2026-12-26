const crypto = require('crypto');
const usersRepo = require('../db/repos/users.repo');
const ridesRepo = require('../db/repos/rides.repo');
const mongoLogs = require('../db/repos/mongoLogs.repo');
const mapService = require('./maps.service');
const { isVehicleMatch } = require('../utils/vehicleTypes');

const VEHICLE_RATES = {
    moto: { base: 18, perKm: 6.5, perMin: 1.0, min: 25, speed: 28, co2: 0.03 },
    auto: { base: 28, perKm: 9.5, perMin: 1.4, min: 40, speed: 22, co2: 0.06 },
    ev: { base: 42, perKm: 11.5, perMin: 1.9, min: 65, speed: 25, co2: 0.0, rentalHourly: 299, outKm: 11.5 },
    go: { base: 45, perKm: 12.5, perMin: 2.0, min: 70, speed: 25, co2: 0.14, rentalHourly: 269, outKm: 12 },
    car: { base: 45, perKm: 12.5, perMin: 2.0, min: 70, speed: 25, co2: 0.14, rentalHourly: 269, outKm: 12 },
    premier: { base: 65, perKm: 16.0, perMin: 2.6, min: 110, speed: 26, co2: 0.16, rentalHourly: 369, outKm: 14.5 },
    xl: { base: 95, perKm: 21.0, perMin: 3.4, min: 160, speed: 24, co2: 0.22, rentalHourly: 499, outKm: 19.5 },
};

const RENTAL_MAP = {
    '1h-10': { hours: 1, km: 10, factor: 1 },
    '2h-20': { hours: 2, km: 20, factor: 0.94 },
    '4h-40': { hours: 4, km: 40, factor: 0.89 },
    '8h-80': { hours: 8, km: 80, factor: 0.84 },
};

const PROMOS = {
    RIDEFIRST: { type: 'percent', value: 30, max: 60, minFare: 50, vehicles: null },
    ECORIDE: { type: 'flat', value: 25, max: 25, minFare: 30, vehicles: ['moto', 'ev'] },
    SAVE40: { type: 'flat', value: 40, max: 40, minFare: 150, vehicles: null },
};

const otpLockoutMap = new Map(); // rideId -> { fails, lockedUntil }
const OTP_MAX_FAILS = 5;
const OTP_LOCK_MS = 5 * 60 * 1000;

function haversineKm(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== 2 || b.length !== 2) return 0;
    const [lat1, lng1] = a.map(Number);
    const [lat2, lng2] = b.map(Number);
    if (![lat1, lng1, lat2, lng2].every(Number.isFinite)) return 0;
    if ((lat1 === 0 && lng1 === 0) || (lat2 === 0 && lng2 === 0)) return 0;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const x =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(x));
}

function generateOtp(digits = 4) {
    const min = Math.pow(10, digits - 1);
    const max = Math.pow(10, digits);
    return crypto.randomInt(min, max).toString();
}

function generateRideCode() {
    return `RF-${crypto.randomInt(100000, 999999)}`;
}

function computePromoDiscount(promoCode, vehicleType, fare) {
    if (!promoCode) return 0;
    const promo = PROMOS[String(promoCode).toUpperCase().trim()];
    if (!promo) return 0;
    if (promo.vehicles && !promo.vehicles.includes(vehicleType)) return 0;
    if (fare < promo.minFare) return 0;
    if (promo.type === 'percent') {
        return Math.min(promo.max, Math.round((fare * promo.value) / 100));
    }
    return Math.min(Math.max(0, fare - 10), promo.value);
}

async function getFare(pickup, destination, options = {}) {
    if (!pickup || !destination) {
        throw new Error('Pickup and destination are required');
    }
    const distanceTime = await mapService.getDistanceTime(pickup, destination);
    const distKm = Number(options.distanceKm) > 0
        ? Number(options.distanceKm)
        : Math.max(0.8, distanceTime.distance.value / 1000);
    const stopFee = (Number(options.stopsCount) || 0) * 15;

    const fares = {};
    for (const [key, r] of Object.entries(VEHICLE_RATES)) {
        const durMin = Math.max(6, Math.round((distKm / r.speed) * 60 + (Number(options.stopsCount) || 0) * 4));
        const raw = r.base + Math.round(distKm * r.perKm) + Math.round(durMin * r.perMin) + stopFee;
        fares[key] = Math.max(r.min, Math.round(raw));
    }
    return fares;
}

function computeAuthoritativeFare({
    category = 'daily',
    vehicleType = 'go',
    distanceKm = 4.2,
    stopsCount = 0,
    rentalPackageId = '2h-20',
    outstationTripType = 'oneway',
    outstationDays = 1,
    promoCode = '',
    insuranceFee = 0,
    passActive = false,
}) {
    const rate = VEHICLE_RATES[vehicleType] || VEHICLE_RATES.go;
    const safeInsurance = insuranceFee ? 1 : 0;

    let baseFare = 0;
    let distanceFare = 0;
    let timeFare = 0;
    let stopFee = 0;
    let driverAllowance = 0;
    let durationMin = 15;
    let finalDistanceKm = Math.max(0.8, Number(distanceKm) || 4.2);

    if (category === 'rental') {
        const pkg = RENTAL_MAP[rentalPackageId] || RENTAL_MAP['2h-20'];
        const hourly = rate.rentalHourly || 269;
        baseFare = Math.round((hourly * pkg.hours * pkg.factor) / 5) * 5;
        finalDistanceKm = pkg.km;
        durationMin = pkg.hours * 60;
    } else if (category === 'outstation') {
        const days = Math.min(30, Math.max(1, Number(outstationDays) || 1));
        const outRate = rate.outKm || 12;
        const billedKm =
            outstationTripType === 'roundtrip'
                ? Math.max(250 * days, finalDistanceKm * 2)
                : Math.max(120, finalDistanceKm);
        distanceFare = Math.round(billedKm * outRate);
        driverAllowance = outstationTripType === 'roundtrip' ? 300 * days : 250;
        finalDistanceKm = outstationTripType === 'roundtrip' ? finalDistanceKm * 2 : finalDistanceKm;
        durationMin = Math.round((finalDistanceKm / 55) * 60);
    } else {
        durationMin = Math.max(6, Math.round((finalDistanceKm / rate.speed) * 60 + stopsCount * 4));
        baseFare = rate.base;
        distanceFare = Math.round(finalDistanceKm * rate.perKm);
        timeFare = Math.round(durationMin * rate.perMin);
        stopFee = stopsCount * 15;
    }

    const subtotal = Math.max(
        category === 'daily' ? rate.min : 100,
        baseFare + distanceFare + timeFare + stopFee + driverAllowance
    );
    const promoDiscount = computePromoDiscount(promoCode, vehicleType, subtotal);
    const passDiscount =
        passActive && category === 'daily' && (vehicleType === 'moto' || vehicleType === 'auto')
            ? Math.round(subtotal * 0.1)
            : 0;
    const discount = promoDiscount + passDiscount;
    const fare = Math.max(20, subtotal + safeInsurance - discount);
    const co2SavedKg = Number(Math.max(0, finalDistanceKm * (0.14 - rate.co2)).toFixed(2));

    return {
        baseFare,
        distanceFare,
        timeFare,
        stopFee,
        driverAllowance,
        insuranceFee: safeInsurance,
        discount,
        fare,
        distance: Math.round(finalDistanceKm * 1000),
        duration: durationMin * 60,
        co2SavedKg,
    };
}

async function createRide(payload) {
    const {
        user,
        pickup,
        pickupPlace = null,
        destination,
        destinationPlace = null,
        vehicleType = 'go',
        category = 'daily',
        rentalPackageId = null,
        outstationTripType = null,
        outstationDays = 1,
        stops = [],
        distanceKm = 4.2,
        promoCode = '',
        insuranceFee = 0,
        paymentMethod = 'upi',
        note = '',
        forOther = null,
        scheduledAt = null,
    } = payload;

    if (!user || !pickup || !destination || !vehicleType) {
        throw new Error('Pickup, destination, and vehicle type are required');
    }

    const userDoc = await usersRepo.findById(user, { includeTx: false });
    if (!userDoc) throw new Error('User not found');

    const straightLineKm = haversineKm(pickupPlace?.coords, destinationPlace?.coords);
    const safeDistanceKm =
        category === 'daily' || category === 'outstation'
            ? Math.max(Number(distanceKm) || 0, Number(straightLineKm.toFixed(2))) || 4.2
            : Number(distanceKm) || 4.2;

    const pricing = computeAuthoritativeFare({
        category,
        vehicleType,
        distanceKm: safeDistanceKm,
        stopsCount: Array.isArray(stops) ? stops.length : 0,
        rentalPackageId,
        outstationTripType,
        outstationDays,
        promoCode,
        insuranceFee,
        passActive: userDoc.passActive,
    });

    if (paymentMethod === 'paylater' && userDoc.payLaterUsed + pricing.fare > userDoc.payLaterLimit) {
        const err = new Error(`PayLater limit exceeded. Available: ₹${userDoc.payLaterLimit - userDoc.payLaterUsed}`);
        err.statusCode = 400;
        throw err;
    }
    if (paymentMethod === 'wallet' && userDoc.walletBalance < pricing.fare) {
        const err = new Error(`Insufficient wallet balance. Available: ₹${userDoc.walletBalance}, required: ₹${pricing.fare}`);
        err.statusCode = 400;
        throw err;
    }

    const ride = await ridesRepo.create({
        rideCode: generateRideCode(),
        user: userDoc._id,
        category,
        rentalPackageId,
        outstationTripType: category === 'outstation' ? outstationTripType || 'oneway' : null,
        outstationDays: Math.min(30, Math.max(1, Number(outstationDays) || 1)),
        vehicleType,
        pickup,
        pickupPlace: pickupPlace || { name: pickup, address: pickup, coords: [] },
        destination,
        destinationPlace: destinationPlace || { name: destination, address: destination, coords: [] },
        stops: Array.isArray(stops) ? stops : [],
        promoCode,
        paymentMethod,
        note,
        forOther: forOther?.name ? forOther : null,
        scheduledAt: scheduledAt || null,
        status: scheduledAt ? 'scheduled' : 'pending',
        otp: generateOtp(4),
        ...pricing,
    });

    await mongoLogs.logAudit({
        rideId: ride._id,
        eventType: 'ride.created',
        actorRole: 'user',
        actorId: userDoc._id,
        payload: { rideCode: ride.rideCode, vehicleType, fare: ride.fare, category },
    });
    return ride;
}

async function confirmRide({ rideId, captain }) {
    if (!rideId || !captain?._id) {
        throw new Error('Ride id and captain are required');
    }

    const pending = await ridesRepo.findById(rideId);
    if (!pending) {
        const err = new Error('Ride not found');
        err.statusCode = 404;
        throw err;
    }
    if (pending.status !== 'pending') {
        const err = new Error('Ride not available or already accepted');
        err.statusCode = 409;
        throw err;
    }
    if (!isVehicleMatch(captain.vehicle?.vehicleType, pending.vehicleType)) {
        const err = new Error(
            `This ride is for ${pending.vehicleType}, not your registered vehicle (${captain.vehicle?.vehicleType || 'unknown'})`
        );
        err.statusCode = 403;
        throw err;
    }

    const ride = await ridesRepo.confirmAtomic(rideId, captain._id);
    if (!ride) {
        const err = new Error('Ride not available or already accepted');
        err.statusCode = 409;
        throw err;
    }

    await mongoLogs.logAudit({
        rideId: ride._id,
        eventType: 'ride.accepted',
        actorRole: 'captain',
        actorId: captain._id,
    });
    return ride;
}

async function markArrived({ rideId, captain }) {
    const ride = await ridesRepo.markArrived(rideId, captain._id);
    if (!ride) {
        const err = new Error('Ride not found or cannot mark arrived');
        err.statusCode = 400;
        throw err;
    }
    await mongoLogs.logAudit({ rideId: ride._id, eventType: 'ride.arrived', actorRole: 'captain', actorId: captain._id });
    return ride;
}

async function startRide({ rideId, otp, captain }) {
    if (!rideId || !otp || !captain?._id) {
        throw new Error('Ride id, OTP, and captain are required');
    }
    const existing = await ridesRepo.findById(rideId, { includeOtp: true });
    if (!existing) {
        const err = new Error('Ride not found');
        err.statusCode = 404;
        throw err;
    }
    const capId = existing.captain?._id || existing.captain;
    if (!capId || String(capId) !== String(captain._id)) {
        const err = new Error('Not authorized to start this ride');
        err.statusCode = 403;
        throw err;
    }
    if (existing.status === 'pending') {
        const err = new Error('Cannot start ride before accepting');
        err.statusCode = 400;
        throw err;
    }
    if (!['accepted', 'arrived'].includes(existing.status)) {
        const err = new Error(`Cannot start ride in status: ${existing.status}`);
        err.statusCode = 400;
        throw err;
    }
    const lockKey = String(rideId);
    const lockState = otpLockoutMap.get(lockKey);
    if (lockState?.lockedUntil && Date.now() < lockState.lockedUntil) {
        const err = new Error('Too many wrong PIN attempts. Ride PIN verification locked for 5 minutes.');
        err.statusCode = 429;
        throw err;
    }
    // Timing-safe comparison prevents timing side-channel leaks on the 4-digit PIN
    const expectedBuf = Buffer.from(String(existing.otp));
    const providedBuf = Buffer.from(String(otp).trim());
    const otpMatches =
        expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);
    if (!otpMatches) {
        const fails = (lockState?.fails || 0) + 1;
        otpLockoutMap.set(lockKey, {
            fails,
            lockedUntil: fails >= OTP_MAX_FAILS ? Date.now() + OTP_LOCK_MS : 0,
        });
        const err = new Error(
            fails >= OTP_MAX_FAILS
                ? 'Too many wrong PIN attempts. Locked for 5 minutes.'
                : 'Invalid OTP'
        );
        err.statusCode = fails >= OTP_MAX_FAILS ? 429 : 400;
        throw err;
    }
    otpLockoutMap.delete(lockKey);

    const ride = await ridesRepo.startRideAtomic(rideId, captain._id);
    await mongoLogs.logAudit({ rideId: ride._id, eventType: 'ride.started', actorRole: 'captain', actorId: captain._id });
    return ride;
}

async function endRide({ rideId, captain }) {
    const ride = await ridesRepo.endRideAtomic(rideId, captain._id);
    if (!ride) {
        const existing = await ridesRepo.findById(rideId);
        if (!existing || String(existing.captain?._id || existing.captain) !== String(captain._id)) {
            const err = new Error('Ride not found');
            err.statusCode = 404;
            throw err;
        }
        const err = new Error('Ride is not ongoing');
        err.statusCode = 400;
        throw err;
    }
    await mongoLogs.logAudit({
        rideId: ride._id,
        eventType: 'ride.completed',
        actorRole: 'captain',
        actorId: captain._id,
        payload: { fare: ride.fare, paymentMethod: ride.paymentMethod },
    });
    return ride;
}

async function cancelRide({ rideId, userId, reason = 'Cancelled by yatri' }) {
    const ride = await ridesRepo.cancelByUser(rideId, userId, reason);
    if (!ride) {
        const err = new Error('No cancellable ride found');
        err.statusCode = 404;
        throw err;
    }
    await mongoLogs.logAudit({ rideId: ride._id, eventType: 'ride.cancelled', actorRole: 'user', actorId: userId, payload: { reason } });
    return ride;
}

async function captainCancelRide({ rideId, captain, reason = 'Cancelled by sarathi', review = '', reportedBehavior = false }) {
    const cleanReason = String(reason).trim().slice(0, 200) || 'Cancelled by sarathi';
    const cleanReview = String(review || '').trim().slice(0, 400);
    const ride = await ridesRepo.cancelByCaptain(rideId, captain._id, cleanReason, cleanReview, reportedBehavior);
    if (!ride) {
        const err = new Error('No active assigned ride found to cancel');
        err.statusCode = 404;
        throw err;
    }
    await mongoLogs.logAudit({
        rideId: ride._id,
        eventType: reportedBehavior ? 'behavior.flagged' : 'ride.cancelled',
        actorRole: 'captain',
        actorId: captain._id,
        payload: { reason: cleanReason, review: cleanReview, reportedBehavior: Boolean(reportedBehavior) },
    });
    return ride;
}

async function rateRiderByCaptain({ rideId, captain, rating, review = '', tags = [] }) {
    const safeRating = Math.min(5, Math.max(1, Number(rating) || 5));
    const safeReview = String(review || '').trim().slice(0, 400);
    const safeTags = Array.isArray(tags) ? tags.slice(0, 6) : [];
    const result = await ridesRepo.rateRiderByCaptain(rideId, captain._id, safeRating, safeReview, safeTags);
    if (!result) {
        const err = new Error('Assigned ride not found for review');
        err.statusCode = 404;
        throw err;
    }
    return result;
}

async function rateRide({ rideId, userId, rating, tip = 0, tags = [] }) {
    const safeTip = Math.min(5000, Math.max(0, Math.round(Number(tip) || 0)));
    const safeRating = Math.min(5, Math.max(1, Number(rating) || 5));
    const safeTags = Array.isArray(tags) ? tags.slice(0, 6) : [];
    const ride = await ridesRepo.rateByUser(rideId, userId, safeRating, safeTip, safeTags);
    if (!ride) {
        const err = new Error('Completed ride not found');
        err.statusCode = 404;
        throw err;
    }
    return ride;
}

async function addChatMessage({ rideId, sender, text }) {
    const msg = await mongoLogs.appendChatMessage({ rideId, sender, text });
    const ride = await ridesRepo.findById(rideId);
    return { ride, msg };
}

async function getActiveRideForUser(userId) {
    const ride = await ridesRepo.findActiveForUser(userId);
    if (ride) ride.chatMessages = await mongoLogs.getChatMessages(ride._id);
    return ride;
}

async function getHistoryForUser(userId) {
    return ridesRepo.findHistoryForUser(userId, 50);
}

module.exports = {
    getFare,
    computeAuthoritativeFare,
    createRide,
    confirmRide,
    markArrived,
    startRide,
    endRide,
    cancelRide,
    captainCancelRide,
    rateRide,
    rateRiderByCaptain,
    addChatMessage,
    getActiveRideForUser,
    getHistoryForUser,
};
