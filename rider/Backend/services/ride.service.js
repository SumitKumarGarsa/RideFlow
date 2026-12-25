const crypto = require('crypto');
const rideModel = require('../models/ride.model');
const userModel = require('../models/user.model');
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

    const userDoc = await userModel.findById(user);
    if (!userDoc) {
        throw new Error('User not found');
    }

    const pricing = computeAuthoritativeFare({
        category,
        vehicleType,
        distanceKm,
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

    const ride = await rideModel.create({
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
        forOther: forOther?.name ? forOther : undefined,
        scheduledAt: scheduledAt || null,
        status: scheduledAt ? 'scheduled' : 'pending',
        otp: generateOtp(4),
        ...pricing,
    });

    return ride;
}

async function confirmRide({ rideId, captain }) {
    if (!rideId || !captain?._id) {
        throw new Error('Ride id and captain are required');
    }

    const pending = await rideModel.findById(rideId).select('status vehicleType');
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

    // Atomic transition: only a pending ride can be accepted
    const ride = await rideModel
        .findOneAndUpdate(
            { _id: rideId, status: 'pending' },
            { status: 'accepted', captain: captain._id },
            { new: true }
        )
        .populate('user')
        .populate('captain')
        .select('+otp');

    if (!ride) {
        const err = new Error('Ride not available or already accepted');
        err.statusCode = 409;
        throw err;
    }

    return ride;
}

async function markArrived({ rideId, captain }) {
    const ride = await rideModel
        .findOneAndUpdate(
            { _id: rideId, captain: captain._id, status: 'accepted' },
            { status: 'arrived' },
            { new: true }
        )
        .populate('user')
        .populate('captain');

    if (!ride) {
        const err = new Error('Ride not found or cannot mark arrived');
        err.statusCode = 400;
        throw err;
    }
    return ride;
}

async function startRide({ rideId, otp, captain }) {
    if (!rideId || !otp || !captain?._id) {
        throw new Error('Ride id, OTP, and captain are required');
    }

    const existing = await rideModel.findOne({ _id: rideId }).select('+otp');
    if (!existing) {
        const err = new Error('Ride not found');
        err.statusCode = 404;
        throw err;
    }
    if (!existing.captain || String(existing.captain) !== String(captain._id)) {
        const err = new Error('Not authorized to start this ride');
        err.statusCode = 403;
        throw err;
    }
    if (!['accepted', 'arrived'].includes(existing.status)) {
        const err = new Error(`Cannot start ride in status: ${existing.status}`);
        err.statusCode = 400;
        throw err;
    }
    if (existing.otp !== String(otp).trim()) {
        const err = new Error('Invalid OTP');
        err.statusCode = 400;
        throw err;
    }

    return rideModel
        .findOneAndUpdate(
            { _id: rideId, captain: captain._id },
            { status: 'ongoing' },
            { new: true }
        )
        .populate('user')
        .populate('captain');
}

async function chargeUserForRide(ride) {
    const userDoc = await userModel.findById(ride.user._id || ride.user);
    if (!userDoc) return;
    const total = Number(ride.fare || 0);
    const label = ride.destinationPlace?.name || ride.destination;
    const nowLabel = new Date().toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
    });

    if (ride.paymentMethod === 'wallet') {
        userDoc.walletBalance = Math.max(0, userDoc.walletBalance - total);
        userDoc.transactions.unshift({
            id: `tx-${Date.now()}`,
            type: 'debit',
            title: `Ride to ${label}`,
            date: nowLabel,
            amount: total,
            method: 'RideFlow Wallet',
        });
        await userDoc.save();
    } else if (ride.paymentMethod === 'paylater') {
        userDoc.payLaterUsed = Math.min(userDoc.payLaterLimit, userDoc.payLaterUsed + total);
        userDoc.transactions.unshift({
            id: `tx-${Date.now()}`,
            type: 'debit',
            title: `Ride to ${label}`,
            date: nowLabel,
            amount: total,
            method: 'RideFlow PayLater',
        });
        await userDoc.save();
    }
}

async function endRide({ rideId, captain }) {
    // Atomic transition prevents double-completion, double trip $inc, and double wallet/PayLater debit
    const ride = await rideModel
        .findOneAndUpdate(
            { _id: rideId, captain: captain._id, status: 'ongoing' },
            { status: 'completed' },
            { new: true }
        )
        .populate('user')
        .populate('captain');

    if (!ride) {
        const existing = await rideModel.findOne({ _id: rideId, captain: captain._id });
        if (!existing) {
            const err = new Error('Ride not found');
            err.statusCode = 404;
            throw err;
        }
        const err = new Error('Ride is not ongoing');
        err.statusCode = 400;
        throw err;
    }

    const captainModel = require('../models/captain.model');
    await captainModel.findByIdAndUpdate(captain._id, { $inc: { trips: 1 } });

    await chargeUserForRide(ride);
    return ride;
}

async function cancelRide({ rideId, userId, reason = 'Cancelled by rider' }) {
    const query = rideId
        ? { _id: rideId, user: userId, status: { $in: ['pending', 'accepted', 'arrived', 'scheduled'] } }
        : { user: userId, status: { $in: ['pending', 'accepted', 'arrived'] } };

    const ride = await rideModel
        .findOneAndUpdate(
            query,
            { status: 'cancelled', cancelReason: reason, cancelledBy: 'rider', fare: 0 },
            { new: true }
        )
        .populate('captain');

    if (!ride) {
        const err = new Error('No cancellable ride found');
        err.statusCode = 404;
        throw err;
    }
    return ride;
}

async function captainCancelRide({ rideId, captain, reason = 'Cancelled by captain', review = '', reportedBehavior = false }) {
    const ride = await rideModel
        .findOneAndUpdate(
            {
                _id: rideId,
                captain: captain._id,
                status: { $in: ['accepted', 'arrived', 'ongoing'] },
            },
            {
                status: 'cancelled',
                cancelledBy: 'captain',
                cancelReason: String(reason).trim().slice(0, 200) || 'Cancelled by captain',
                riderReview: String(review || '').trim().slice(0, 400),
                reportedBehavior: Boolean(reportedBehavior),
                fare: 0,
            },
            { new: true }
        )
        .populate('user')
        .populate('captain');

    if (!ride) {
        const err = new Error('No active assigned ride found to cancel');
        err.statusCode = 404;
        throw err;
    }
    return ride;
}

async function recomputeUserAverageRating(userId) {
    const agg = await rideModel.aggregate([
        { $match: { user: userId, riderRating: { $ne: null } } },
        { $group: { _id: '$user', avg: { $avg: '$riderRating' } } },
    ]);
    if (agg.length && Number.isFinite(agg[0].avg)) {
        const avg = Number(agg[0].avg.toFixed(2));
        await userModel.findByIdAndUpdate(userId, { rating: avg });
        return avg;
    }
    return null;
}

async function rateRiderByCaptain({ rideId, captain, rating, review = '', tags = [] }) {
    const ride = await rideModel.findOne({
        _id: rideId,
        captain: captain._id,
        status: { $in: ['completed', 'cancelled'] },
    });
    if (!ride) {
        const err = new Error('Assigned ride not found for review');
        err.statusCode = 404;
        throw err;
    }
    ride.riderRating = Math.min(5, Math.max(1, Number(rating) || 5));
    ride.riderReview = String(review || '').trim().slice(0, 400);
    ride.riderTags = Array.isArray(tags) ? tags.slice(0, 6) : [];
    await ride.save();

    const updatedRiderRating = await recomputeUserAverageRating(ride.user);
    const populated = await ride.populate('user');
    return { ride: populated, updatedRiderRating };
}

async function rateRide({ rideId, userId, rating, tip = 0, tags = [] }) {
    const safeTip = Math.max(0, Number(tip) || 0);
    const ride = await rideModel.findOne({ _id: rideId, user: userId, status: 'completed' });
    if (!ride) {
        const err = new Error('Completed ride not found');
        err.statusCode = 404;
        throw err;
    }
    ride.rating = Math.min(5, Math.max(1, Number(rating) || 5));
    ride.tags = Array.isArray(tags) ? tags.slice(0, 6) : [];
    if (safeTip > 0 && ride.tip === 0) {
        ride.tip = safeTip;
        ride.fare += safeTip;
    }
    await ride.save();
    return ride.populate('captain');
}

async function addChatMessage({ rideId, sender, text }) {
    const msg = {
        id: `msg-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        sender,
        text: String(text).trim().slice(0, 400),
        time: new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }),
    };
    const ride = await rideModel
        .findByIdAndUpdate(rideId, { $push: { chatMessages: msg } }, { new: true })
        .populate('user')
        .populate('captain');
    return { ride, msg };
}

async function getActiveRideForUser(userId) {
    return rideModel
        .findOne({
            user: userId,
            status: { $in: ['pending', 'accepted', 'arrived', 'ongoing'] },
        })
        .sort({ createdAt: -1 })
        .populate('captain')
        .select('+otp');
}

async function getHistoryForUser(userId) {
    return rideModel
        .find({ user: userId })
        .sort({ createdAt: -1 })
        .limit(50)
        .populate('captain');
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
