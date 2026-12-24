const { validationResult } = require('express-validator');
const rideService = require('../services/ride.service');
const mapService = require('../services/maps.service');
const { sendMessageToSocketId, broadcastToCaptains, broadcastCaptainLocation, computeBearing } = require('../socket');
const rideModel = require('../models/ride.model');
const captainModel = require('../models/captain.model');

const activeSimStreams = new Map();

function stopSimStream(rideId) {
    const key = String(rideId);
    const timer = activeSimStreams.get(key);
    if (timer) {
        clearInterval(timer);
        activeSimStreams.delete(key);
        return true;
    }
    return false;
}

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

                // Push instantly to all online captains in the dispatch room
                broadcastToCaptains('new-ride', captainPayload);

                // Also notify geo-matched captains individually if not already in room
                const coords = ride.pickupPlace?.coords?.length === 2
                    ? { ltd: ride.pickupPlace.coords[0], lng: ride.pickupPlace.coords[1] }
                    : await mapService.getAddressCoordinate(ride.pickup);
                const captainsInRadius = await mapService.getCaptainsInTheRadius(coords.ltd, coords.lng, 12);
                captainsInRadius.forEach((captain) => {
                    if (captain.socketId) {
                        sendMessageToSocketId(captain.socketId, {
                            event: 'new-ride',
                            data: captainPayload,
                        });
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

        sendMessageToSocketId(ride.user?.socketId, {
            event: 'ride-confirmed',
            data: ride,
        });

        // Remove this ride from every other online captain's pending queue immediately
        broadcastToCaptains('ride-taken', { rideId: String(ride._id), captainId: String(req.captain._id) });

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

        sendMessageToSocketId(ride.user?.socketId, {
            event: 'ride-arrived',
            data: ride,
        });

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

        sendMessageToSocketId(ride.user?.socketId, {
            event: 'ride-started',
            data: ride,
        });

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

        sendMessageToSocketId(ride.user?.socketId, {
            event: 'ride-ended',
            data: ride,
        });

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
        stopSimStream(ride._id);

        if (ride.captain?.socketId) {
            sendMessageToSocketId(ride.captain.socketId, {
                event: 'ride-cancelled',
                data: { rideId: ride._id, reason: ride.cancelReason },
            });
        }
        return res.status(200).json({ ride });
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
        const captains = await captainModel
            .find({ status: 'active' }, { password: 0 })
            .limit(20)
            .lean();
        return res.status(200).json({ captains });
    } catch (err) {
        return next(err);
    }
};

// Assign a REAL seeded MongoDB captain to the rider's pending ride (for full-stack testing before drivers/ app is connected)
module.exports.devAssignCaptain = async (req, res, next) => {
    try {
        const { rideId, femalePreferred } = req.body;
        const existing = await rideModel.findOne({ _id: rideId, user: req.user._id, status: 'pending' });
        if (!existing) {
            return res.status(404).json({ message: 'Pending ride not found' });
        }

        let captain = null;
        if (femalePreferred) {
            captain = await captainModel.findOne({ email: 'priya.captain@rideflow.in' });
        }
        if (!captain) {
            captain = await captainModel.findOne({ 'vehicle.vehicleType': existing.vehicleType });
        }
        if (!captain) {
            captain = await captainModel.findOne({});
        }
        if (!captain) {
            return res.status(404).json({ message: 'No captains seeded in database' });
        }

        const ride = await rideService.confirmRide({ rideId: existing._id, captain });
        return res.status(200).json({ ride });
    } catch (err) {
        return next(err);
    }
};

// Advance ride state through real MongoDB service methods (arrived -> ongoing w/ OTP -> completed w/ Wallet/PayLater charge)
module.exports.devAdvanceRide = async (req, res, next) => {
    try {
        const { rideId, target } = req.body;
        const existing = await rideModel
            .findOne({ _id: rideId, user: req.user._id })
            .populate('captain')
            .select('+otp');

        if (!existing) return res.status(404).json({ message: 'Ride not found' });
        if (!existing.captain) return res.status(400).json({ message: 'Assign a captain first' });

        let updated;
        if (target === 'arrived') {
            stopSimStream(existing._id);
            updated = await rideService.markArrived({ rideId: existing._id, captain: existing.captain });
        } else if (target === 'ongoing') {
            stopSimStream(existing._id);
            updated = await rideService.startRide({
                rideId: existing._id,
                otp: existing.otp,
                captain: existing.captain,
            });
        } else if (target === 'completed') {
            stopSimStream(existing._id);
            updated = await rideService.endRide({ rideId: existing._id, captain: existing.captain });
        } else {
            return res.status(400).json({ message: 'Invalid target status' });
        }

        // Re-include OTP for owning rider while not completed
        const full = await rideModel.findById(updated._id).populate('captain').select('+otp');
        const userDoc = await require('../models/user.model').findById(req.user._id);
        return res.status(200).json({
            ride: full,
            user: userDoc ? userDoc.toSafeJSON() : null,
        });
    } catch (err) {
        return next(err);
    }
};

// Streams real captain GPS coordinates over Socket.IO (captain-location-update) & persists in MongoDB
// Never skips OTP verification or auto-completes a ride!
module.exports.devSimulateMove = async (req, res, next) => {
    try {
        const { rideId, path } = req.body;
        const ride = await rideModel
            .findOne({ _id: rideId, user: req.user._id })
            .populate('user')
            .populate('captain');

        if (!ride || !ride.captain) {
            return res.status(404).json({ message: 'Assigned active ride not found' });
        }
        if (!['accepted', 'ongoing'].includes(ride.status)) {
            return res.status(400).json({ message: `Cannot simulate movement in status: ${ride.status}` });
        }

        const waypoints =
            Array.isArray(path) && path.length >= 2
                ? path.filter((p) => Array.isArray(p) && p.length === 2)
                : ride.status === 'accepted'
                ? [
                      [
                          ride.captain.location?.ltd || (ride.pickupPlace?.coords?.[0] || 28.6315) + 0.011,
                          ride.captain.location?.lng || (ride.pickupPlace?.coords?.[1] || 77.2167) - 0.013,
                      ],
                      ride.pickupPlace?.coords?.length === 2 ? ride.pickupPlace.coords : [28.6315, 77.2167],
                  ]
                : [
                      ride.pickupPlace?.coords?.length === 2 ? ride.pickupPlace.coords : [28.6315, 77.2167],
                      ride.destinationPlace?.coords?.length === 2 ? ride.destinationPlace.coords : [28.6129, 77.2295],
                  ];

        stopSimStream(ride._id);

        // Emit an immediate first point + smooth interval stream every 650ms
        let idx = 0;
        const totalSteps = waypoints.length;

        const emitStep = async () => {
            const currentRide = await rideModel
                .findById(ride._id)
                .populate('user')
                .populate('captain');

            if (!currentRide || !['accepted', 'ongoing'].includes(currentRide.status)) {
                stopSimStream(ride._id);
                return;
            }

            const pt = waypoints[Math.min(idx, totalSteps - 1)];
            const nextPt = waypoints[Math.min(idx + 1, totalSteps - 1)];
            const heading = Math.round(computeBearing(pt, nextPt));
            const progress = totalSteps > 1 ? idx / (totalSteps - 1) : 1;

            await broadcastCaptainLocation({
                captainId: currentRide.captain._id,
                rideDoc: currentRide,
                ltd: pt[0],
                lng: pt[1],
                heading,
                progress,
            });

            idx += 1;
            if (idx >= totalSteps) {
                stopSimStream(ride._id);
                if (currentRide.user?.socketId) {
                    sendMessageToSocketId(currentRide.user.socketId, {
                        event: 'captain-stream-finished',
                        data: { rideId: String(currentRide._id), status: currentRide.status },
                    });
                }
            }
        };

        await emitStep();
        if (idx < totalSteps) {
            const timer = setInterval(() => {
                emitStep().catch((err) => {
                    console.error('Sim GPS step error:', err.message);
                    stopSimStream(ride._id);
                });
            }, 650);
            activeSimStreams.set(String(ride._id), timer);
        }

        return res.status(200).json({ streaming: true, totalSteps });
    } catch (err) {
        return next(err);
    }
};

module.exports.devStopSimulateMove = async (req, res) => {
    const stopped = stopSimStream(req.body.rideId);
    return res.status(200).json({ stopped });
};

module.exports.triggerSos = async (req, res, next) => {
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
        const sender = req.user ? 'rider' : 'captain';
        const { ride, msg } = await rideService.addChatMessage({
            rideId: req.params.rideId,
            sender,
            text: req.body.text,
        });
        if (!ride) return res.status(404).json({ message: 'Ride not found' });

        if (sender === 'rider' && ride.captain?.socketId) {
            sendMessageToSocketId(ride.captain.socketId, {
                event: 'ride-message',
                data: { rideId: ride._id, msg },
            });
        } else if (sender === 'captain' && ride.user?.socketId) {
            sendMessageToSocketId(ride.user.socketId, {
                event: 'ride-message',
                data: { rideId: ride._id, msg },
            });
        }
        return res.status(201).json({ msg });
    } catch (err) {
        return next(err);
    }
};
