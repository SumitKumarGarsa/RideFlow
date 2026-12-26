const { validationResult } = require('express-validator');
const rideService = require('../services/ride.service');
const ridesRepo = require('../db/repos/rides.repo');
const captainsRepo = require('../db/repos/captains.repo');
const mongoLogs = require('../db/repos/mongoLogs.repo');
const {
    sendToUser,
    sendToCaptain,
    broadcastToCaptainsOfType,
    broadcastCaptainLocation,
} = require('../socket');

function sanitizeRideForCaptain(rideObj) {
    if (!rideObj) return null;
    const obj = { ...rideObj };
    delete obj.otp;
    if (obj.user && typeof obj.user === 'object') {
        const u = { ...obj.user };
        delete u.email;
        delete u.socketId;
        obj.user = u;
    }
    if (obj.captain && typeof obj.captain === 'object') {
        const c = { ...obj.captain };
        delete c.socketId;
        obj.captain = c;
    }
    return obj;
}

module.exports.createRide = async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
    }
    try {
        const ride = await rideService.createRide({ ...req.body, user: req.user._id });
        res.status(201).json(ride);

        if (ride.status === 'pending') {
            try {
                // Single broadcast to online matching vehicle-type room (no duplicate toast!)
                broadcastToCaptainsOfType(ride.vehicleType, 'new-ride', sanitizeRideForCaptain(ride));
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
        const fare = await rideService.getFare(req.query.pickup, req.query.destination, {
            distanceKm: req.query.distanceKm,
            stopsCount: req.query.stopsCount,
        });
        return res.status(200).json(fare);
    } catch (err) {
        return next(err);
    }
};

module.exports.getActiveRide = async (req, res, next) => {
    try {
        const ride = await rideService.getActiveRideForUser(req.user._id);
        return res.status(200).json({ ride });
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
        const ride = await rideService.confirmRide({ rideId: req.body.rideId, captain: req.captain });
        sendToUser(ride.user?._id || ride.user, 'ride-confirmed', ride);

        if (ride.captain?.location?.ltd != null && ride.captain?.location?.lng != null) {
            broadcastCaptainLocation({
                captainId: req.captain._id,
                rideDoc: ride,
                ltd: ride.captain.location.ltd,
                lng: ride.captain.location.lng,
            }).catch(() => {});
        }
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
        const ride = await rideService.markArrived({ rideId: req.body.rideId, captain: req.captain });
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
        const ride = await rideService.startRide({
            rideId: req.body.rideId || req.query.rideId,
            otp: req.body.otp || req.query.otp,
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
        const ride = await rideService.endRide({ rideId: req.body.rideId, captain: req.captain });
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
        const captains = await captainsRepo.listActivePublic(20);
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
        const ride = await ridesRepo.findById(req.params.rideId);
        if (!ride || String(ride.user?._id || ride.user) !== String(req.user._id)) {
            return res.status(404).json({ message: 'Ride not found' });
        }
        await mongoLogs.logAudit({
            rideId: ride._id,
            eventType: 'sos.triggered',
            actorRole: 'user',
            actorId: req.user._id,
            payload: { note: String(req.body.note || 'Emergency SOS triggered by yatri').slice(0, 200) },
        });
        const count = await mongoLogs.getAuditCount(ride._id, 'sos.triggered');
        return res.status(201).json({ status: 'recorded', count });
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
        const ride = await ridesRepo.findById(req.params.rideId);
        if (!ride || String(ride.user?._id || ride.user) !== String(req.user._id)) {
            return res.status(404).json({ message: 'Ride not found' });
        }
        const ticket = {
            id: `SUP-${Date.now().toString().slice(-6)}`,
            message: String(req.body.message || 'Fare or lost-item inquiry').trim().slice(0, 400),
            status: 'open',
            createdAt: new Date(),
        };
        await mongoLogs.logAudit({
            rideId: ride._id,
            eventType: 'support.ticket',
            actorRole: 'user',
            actorId: req.user._id,
            payload: ticket,
        });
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
        const existing = await ridesRepo.findById(req.params.rideId);
        if (!existing) return res.status(404).json({ message: 'Ride not found' });
        if (String(existing.user?._id || existing.user) !== String(req.user._id)) {
            return res.status(403).json({ message: 'Forbidden: not your ride' });
        }
        const { ride, msg } = await rideService.addChatMessage({
            rideId: existing._id,
            sender: 'rider',
            text: req.body.text,
        });
        if (ride?.captain) {
            sendToCaptain(ride.captain._id || ride.captain, 'ride-message', { rideId: ride._id, msg });
        }
        return res.status(201).json({ msg });
    } catch (err) {
        return next(err);
    }
};
