const { validationResult } = require('express-validator');
const rideService = require('../services/ride.service');
const mapService = require('../services/maps.service');
const {
    sendToUser,
    sendToCaptain,
    broadcastToCaptainsOfType,
    broadcastCaptainLocation,
} = require('../socket');
const { isVehicleMatch } = require('../utils/vehicleTypes');
const rideModel = require('../models/ride.model');
const captainModel = require('../models/captain.model');

function sanitizeRideForCaptain(rideDoc) {
    const obj = rideDoc.toObject ? rideDoc.toObject() : { ...rideDoc };
    delete obj.otp;
    return obj;
}

module.exports.createRide = async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
    }

    try {
        const ride = await rideService.createRide({
            ...req.body,
            user: req.user._id,
        });

        // Return ride (including OTP) strictly to the owning rider
        res.status(201).json(ride);

        // Notify online captains via Socket.IO room AND nearby geo radius (never leak OTP!)
        if (ride.status === 'pending') {
            try {
                const rideWithUser = await rideModel.findById(ride._id).populate('user');
                const captainPayload = sanitizeRideForCaptain(rideWithUser);

                // Push strictly to online captains whose registered vehicle matches this ride type
                broadcastToCaptainsOfType(ride.vehicleType, 'new-ride', captainPayload);

                // Also notify geo-matched captains individually only if their vehicle type matches
                const coords = ride.pickupPlace?.coords?.length === 2
                    ? { ltd: ride.pickupPlace.coords[0], lng: ride.pickupPlace.coords[1] }
                    : await mapService.getAddressCoordinate(ride.pickup);
                const captainsInRadius = await mapService.getCaptainsInTheRadius(coords.ltd, coords.lng, 12);
                captainsInRadius.forEach((captain) => {
                    if (isVehicleMatch(captain.vehicle?.vehicleType, ride.vehicleType)) {
                        sendToCaptain(captain._id, 'new-ride', captainPayload);
                    }
                });
            } catch (notifyErr) {
                console.error('Post-create captain notify warning:', notifyErr.message);
            }
        }
    } catch (err) {
        return next(err);
    }
};

module.exports.getFare = async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
    }
    try {
        const { pickup, destination, distanceKm, stopsCount } = req.query;
        const fare = await rideService.getFare(pickup, destination, { distanceKm, stopsCount });
        return res.status(200).json(fare);
    } catch (err) {
        return next(err);
    }
};

module.exports.getActiveRide = async (req, res, next) => {
    try {
        const ride = await rideService.getActiveRideForUser(req.user._id);
        return res.status(200).json({ ride: ride || null });
    } catch (err) {
        return next(err);
    }
};

module.exports.getHistory = async (req, res, next) => {
    try {
        const rides = await rideService.getHistoryForUser(req.user._id);
        return res.status(200).json({ rides });
    } catch (err) {
        return next(err);
    }
};

module.exports.confirmRide = async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
    }
    try {
        const ride = await rideService.confirmRide({
            rideId: req.body.rideId,
            captain: req.captain,
        });

        sendToUser(ride.user?._id || ride.user, 'ride-confirmed', ride);

        // Immediately share captain's current coordinates so rider sees marker right on accept
        if (ride.captain?.location?.ltd != null && ride.captain?.location?.lng != null) {
            broadcastCaptainLocation({
                captainId: req.captain._id,
                rideDoc: ride,
                ltd: ride.captain.location.ltd,
                lng: ride.captain.location.lng,
            }).catch(() => {});
        }

        // Remove this ride from every matching captain's pending queue immediately
        broadcastToCaptainsOfType(ride.vehicleType, 'ride-taken', {
            rideId: String(ride._id),
            captainId: String(req.captain._id),
        });

        return res.status(200).json(sanitizeRideForCaptain(ride));
    } catch (err) {
        return next(err);
    }
};

module.exports.markArrived = async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
    }
    try {
        const ride = await rideService.markArrived({
            rideId: req.body.rideId,
            captain: req.captain,
        });

        sendToUser(ride.user?._id || ride.user, 'ride-arrived', ride);

        return res.status(200).json(ride);
    } catch (err) {
        return next(err);
    }
};

module.exports.startRide = async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
    }
    try {
        const rideId = req.body.rideId || req.query.rideId;
        const otp = req.body.otp || req.query.otp;
        const ride = await rideService.startRide({
            rideId,
            otp,
            captain: req.captain,
        });

        sendToUser(ride.user?._id || ride.user, 'ride-started', ride);

        return res.status(200).json(ride);
    } catch (err) {
        return next(err);
    }
};

module.exports.endRide = async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
    }
    try {
        const ride = await rideService.endRide({
            rideId: req.body.rideId,
            captain: req.captain,
        });

        sendToUser(ride.user?._id || ride.user, 'ride-ended', ride);

        return res.status(200).json(ride);
    } catch (err) {
        return next(err);
    }
};

module.exports.cancelRide = async (req, res, next) => {
    try {
        const ride = await rideService.cancelRide({
            rideId: req.body.rideId,
            userId: req.user._id,
            reason: req.body.reason,
        });

        if (ride.captain) {
            sendToCaptain(ride.captain._id || ride.captain, 'ride-cancelled', {
                rideId: ride._id,
                reason: ride.cancelReason,
                cancelledBy: 'rider',
            });
        }
        return res.status(200).json({ ride });
    } catch (err) {
        return next(err);
    }
};

module.exports.captainCancelRide = async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
    }
    try {
        const ride = await rideService.captainCancelRide({
            rideId: req.body.rideId,
            captain: req.captain,
            reason: req.body.reason,
            review: req.body.review,
            reportedBehavior: req.body.reportedBehavior,
        });

        if (ride.user) {
            sendToUser(ride.user._id || ride.user, 'ride-cancelled', {
                rideId: ride._id,
                reason: ride.cancelReason,
                cancelledBy: 'captain',
            });
        }
        return res.status(200).json({ ride });
    } catch (err) {
        return next(err);
    }
};

module.exports.rateRider = async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
    }
    try {
        const result = await rideService.rateRiderByCaptain({
            rideId: req.body.rideId,
            captain: req.captain,
            rating: req.body.rating,
            review: req.body.review,
            tags: req.body.tags,
        });
        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
};

module.exports.rateRide = async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
    }
    try {
        const ride = await rideService.rateRide({
            rideId: req.body.rideId,
            userId: req.user._id,
            rating: req.body.rating,
            tip: req.body.tip,
            tags: req.body.tags,
        });
        return res.status(200).json({ ride });
    } catch (err) {
        return next(err);
    }
};

module.exports.getNearbyCaptains = async (req, res, next) => {
    try {
        // Strictly project non-sensitive public fields (never leak email, documents, payouts, or socketId)
        const captains = await captainModel
            .find(
                { status: 'active' },
                {
                    _id: 1,
                    'fullname.firstname': 1,
                    vehicle: 1,
                    location: 1,
                    geoLocation: 1,
                    status: 1,
                    rating: 1,
                    updatedAt: 1,
                }
            )
            .limit(20)
            .lean();
        return res.status(200).json({ captains });
    } catch (err) {
        return next(err);
    }
};

module.exports.triggerSos = async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
    }
    try {
        const ride = await rideModel.findOneAndUpdate(
            { _id: req.params.rideId, user: req.user._id },
            {
                $push: {
                    sosAlerts: {
                        triggeredAt: new Date(),
                        note: String(req.body.note || 'Emergency SOS triggered by rider').slice(0, 200),
                    },
                },
            },
            { new: true }
        );
        if (!ride) return res.status(404).json({ message: 'Ride not found' });
        return res.status(201).json({ status: 'recorded', count: ride.sosAlerts.length });
    } catch (err) {
        return next(err);
    }
};

module.exports.createSupportTicket = async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
    }
    try {
        const message = String(req.body.message || 'Fare or lost-item inquiry').trim().slice(0, 400);
        const ticket = {
            id: `SUP-${Date.now().toString().slice(-6)}`,
            message,
            status: 'open',
            createdAt: new Date(),
        };
        const ride = await rideModel.findOneAndUpdate(
            { _id: req.params.rideId, user: req.user._id },
            { $push: { supportTickets: ticket } },
            { new: true }
        );
        if (!ride) return res.status(404).json({ message: 'Ride not found' });
        return res.status(201).json({ ticket });
    } catch (err) {
        return next(err);
    }
};

module.exports.sendMessage = async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
    }
    try {
        const existing = await rideModel.findById(req.params.rideId);
        if (!existing) return res.status(404).json({ message: 'Ride not found' });
        if (String(existing.user) !== String(req.user._id)) {
            return res.status(403).json({ message: 'Forbidden: not your ride' });
        }

        const { ride, msg } = await rideService.addChatMessage({
            rideId: req.params.rideId,
            sender: 'rider',
            text: req.body.text,
        });

        if (ride?.captain) {
            sendToCaptain(ride.captain._id || ride.captain, 'ride-message', {
                rideId: ride._id,
                msg,
            });
        }
        return res.status(201).json({ msg });
    } catch (err) {
        return next(err);
    }
};
