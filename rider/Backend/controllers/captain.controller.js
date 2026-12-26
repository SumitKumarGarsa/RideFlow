const { validationResult } = require('express-validator');
const captainsRepo = require('../db/repos/captains.repo');
const ridesRepo = require('../db/repos/rides.repo');
const tokensRepo = require('../db/repos/tokens.repo');
const mongoLogs = require('../db/repos/mongoLogs.repo');
const { extractToken } = require('../middlewares/auth.middleware');
const {
    sendToUser,
    syncCaptainVehicleRoom,
    syncCaptainStatusRooms,
    broadcastCaptainLocation,
    isValidCoordPair,
} = require('../socket');
const { expandVehicleTypes } = require('../utils/vehicleTypes');

const COOKIE_OPTS = {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 24 * 60 * 60 * 1000,
};

module.exports.registerCaptain = async (req, res, next) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
        }

        const { fullname, email, password, vehicle } = req.body;
        const normalizedEmail = email.toLowerCase().trim();
        const exists = await captainsRepo.findByEmail(normalizedEmail, { includePayouts: false });
        if (exists) {
            return res.status(400).json({ message: 'Captain already exists' });
        }

        const passwordHash = await captainsRepo.hashPassword(password);
        const captain = await captainsRepo.create({
            firstname: fullname.firstname,
            lastname: fullname.lastname || '',
            email: normalizedEmail,
            passwordHash,
            color: vehicle.color,
            plate: vehicle.plate,
            capacity: vehicle.capacity,
            vehicleType: vehicle.vehicleType,
            model: vehicle.model,
        });

        await mongoLogs.syncCaptainSnapshot(captain).catch(() => {});
        const token = captainsRepo.generateAuthToken(captain._id);
        res.cookie('token', token, COOKIE_OPTS);
        return res.status(201).json({ token, captain });
    } catch (err) {
        return next(err);
    }
};

module.exports.loginCaptain = async (req, res, next) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
        }

        const { email, password } = req.body;
        const captain = await captainsRepo.findByEmail(email, { includePassword: true });
        if (!captain) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }
        const ok = await captainsRepo.comparePassword(password, captain.password);
        if (!ok) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }

        delete captain.password;
        const token = captainsRepo.generateAuthToken(captain._id);
        res.cookie('token', token, COOKIE_OPTS);
        return res.status(200).json({ token, captain });
    } catch (err) {
        return next(err);
    }
};

module.exports.getCaptainProfile = async (req, res) => {
    return res.status(200).json({ captain: req.captain });
};

module.exports.updateCaptainProfile = async (req, res, next) => {
    try {
        const {
            fullname,
            email,
            phone,
            avatar,
            city,
            bio,
            languages,
            emergencyContact,
            payoutDetails,
            preferences,
            vehicle,
        } = req.body;

        if (fullname?.firstname !== undefined && String(fullname.firstname || '').trim().length < 2) {
            return res.status(400).json({ message: 'First name must be at least 2 characters long' });
        }
        if (email !== undefined && !/^\S+@\S+\.\S+$/.test(String(email || '').toLowerCase().trim())) {
            return res.status(400).json({ message: 'Please enter a valid email address' });
        }
        if (avatar !== undefined) {
            const img = String(avatar || '');
            if (img && !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(img)) {
                return res.status(400).json({ message: 'Avatar must be a valid JPEG, PNG, or WebP image' });
            }
            if (img.length > 350000) {
                return res.status(400).json({ message: 'Avatar image is too large (max ~250 KB)' });
            }
        }
        let cleanPayout;
        if (payoutDetails && typeof payoutDetails === 'object') {
            const upi = String(payoutDetails.upiId || '').trim().slice(0, 80);
            if (upi && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(upi)) {
                return res.status(400).json({ message: 'Please enter a valid UPI ID (e.g. name@upi)' });
            }
            const ifsc = String(payoutDetails.ifsc || '').toUpperCase().trim().slice(0, 11);
            if (ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
                return res.status(400).json({ message: 'Please enter a valid 11-character IFSC code' });
            }
            cleanPayout = {
                accountHolder: String(payoutDetails.accountHolder || '').trim().slice(0, 80),
                upiId: upi,
                bankName: String(payoutDetails.bankName || '').trim().slice(0, 80),
                accountLast4: String(payoutDetails.accountLast4 || '').replace(/\D/g, '').slice(-4),
                ifsc,
            };
        }
        if (vehicle) {
            const allowedTypes = ['moto', 'motorcycle', 'auto', 'ev', 'go', 'car', 'premier', 'xl'];
            if (vehicle.capacity != null) {
                const capNum = Number(vehicle.capacity);
                if (!Number.isInteger(capNum) || capNum < 1 || capNum > 12) {
                    return res.status(400).json({ message: 'Capacity must be a whole number between 1 and 12' });
                }
            }
            if (vehicle.vehicleType && !allowedTypes.includes(vehicle.vehicleType)) {
                return res.status(400).json({ message: 'Invalid vehicle type' });
            }
        }

        const result = await captainsRepo.updateProfile(req.captain._id, {
            fullname,
            email,
            phone,
            avatar,
            city,
            bio,
            languages,
            emergencyContact:
                emergencyContact && typeof emergencyContact === 'object'
                    ? {
                          name: String(emergencyContact.name || '').trim().slice(0, 80),
                          relation: String(emergencyContact.relation || 'Family').trim().slice(0, 40),
                          phone: String(emergencyContact.phone || '').trim().slice(0, 20),
                      }
                    : undefined,
            payoutDetails: cleanPayout,
            preferences,
            vehicle,
        });
        if (result.notFound) return res.status(404).json({ message: 'Captain not found' });
        if (result.conflictEmail) return res.status(409).json({ message: 'Email is already in use by another sarathi' });

        await mongoLogs.syncCaptainSnapshot(result.captain).catch(() => {});
        syncCaptainVehicleRoom(result.captain._id, result.captain.vehicle?.vehicleType);
        return res.status(200).json({ captain: result.captain });
    } catch (err) {
        return next(err);
    }
};

module.exports.updateCaptainStatus = async (req, res, next) => {
    try {
        const status = req.body.status === 'active' ? 'active' : 'inactive';
        const captain = await captainsRepo.updateStatus(req.captain._id, status);
        await mongoLogs.syncCaptainSnapshot(captain).catch(() => {});
        syncCaptainStatusRooms(captain._id, status, captain.vehicle?.vehicleType, captain.location);
        return res.status(200).json({ captain });
    } catch (err) {
        return next(err);
    }
};

module.exports.updateCaptainLocation = async (req, res, next) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
        }
        const { location, heading, accuracy, progress } = req.body || {};
        if (!location || !isValidCoordPair(Number(location.ltd), Number(location.lng))) {
            return res.status(400).json({ message: 'Invalid GPS coordinates' });
        }
        const payload = await broadcastCaptainLocation({
            captainId: req.captain._id,
            ltd: location.ltd,
            lng: location.lng,
            heading,
            accuracy,
            progress,
        });
        return res.status(200).json({ ok: true, payload });
    } catch (err) {
        return next(err);
    }
};

module.exports.getPendingRides = async (req, res, next) => {
    try {
        const matchingTypes = expandVehicleTypes(req.captain.vehicle?.vehicleType);
        const rides = await ridesRepo.findPendingByVehicleTypes(matchingTypes, 20);
        return res.status(200).json({ rides });
    } catch (err) {
        return next(err);
    }
};

module.exports.getActiveRideForCaptain = async (req, res, next) => {
    try {
        const ride = await ridesRepo.findActiveForCaptain(req.captain._id);
        if (!ride) return res.status(200).json({ ride: null });
        ride.chatMessages = await mongoLogs.getChatMessages(ride._id);
        return res.status(200).json({ ride });
    } catch (err) {
        return next(err);
    }
};

module.exports.getCaptainHistory = async (req, res, next) => {
    try {
        const rides = await ridesRepo.findHistoryForCaptain(req.captain._id, 50);
        return res.status(200).json({ rides });
    } catch (err) {
        return next(err);
    }
};

module.exports.getCaptainEarnings = async (req, res, next) => {
    try {
        const rides = await ridesRepo.findAllForCaptainEarnings(req.captain._id);
        const completed = rides.filter((r) => r.status === 'completed');
        const cancelled = rides.filter((r) => r.status === 'cancelled');

        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);
        const weekAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000);

        const netEarning = (r) => Math.max(0, Math.round((r.fare || 0) * 0.85) + (r.tip || 0));

        const todayEarnings = completed
            .filter((r) => new Date(r.createdAt) >= startOfToday)
            .reduce((acc, r) => acc + netEarning(r), 0);
        const weekEarnings = completed
            .filter((r) => new Date(r.createdAt) >= weekAgo)
            .reduce((acc, r) => acc + netEarning(r), 0);
        const totalEarnings = completed.reduce((acc, r) => acc + netEarning(r), 0);
        const totalTips = completed.reduce((acc, r) => acc + (r.tip || 0), 0);
        const totalKm = Number(
            (completed.reduce((acc, r) => acc + (r.distance || 0), 0) / 1000).toFixed(1)
        );
        const acceptanceRate = rides.length ? Math.round((completed.length / rides.length) * 100) : 0;
        const withdrawnTotal = req.captain.withdrawnTotal || 0;
        const availableBalance = Math.max(0, totalEarnings - withdrawnTotal);

        const days = [];
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setHours(0, 0, 0, 0);
            d.setDate(d.getDate() - i);
            const nextD = new Date(d);
            nextD.setDate(nextD.getDate() + 1);
            const label = d.toLocaleDateString('en-IN', { weekday: 'short' });
            const amount = completed
                .filter((r) => {
                    const dt = new Date(r.createdAt);
                    return dt >= d && dt < nextD;
                })
                .reduce((acc, r) => acc + netEarning(r), 0);
            days.push({ label, amount });
        }

        return res.status(200).json({
            summary: {
                todayEarnings,
                weekEarnings,
                totalEarnings,
                withdrawnTotal,
                availableBalance,
                totalTips,
                completedCount: completed.length,
                cancelledCount: cancelled.length,
                lifetimeTrips: req.captain.trips || completed.length,
                totalKm,
                rating: req.captain.rating || 0,
                acceptanceRate,
                platformFeePct: 15,
            },
            dailySeries: days,
            payouts: req.captain.payouts || [],
            recentPayouts: completed.slice(0, 8).map((r) => ({
                id: r.rideCode || r._id,
                destination: r.destinationPlace?.name || r.destination,
                date: r.createdAt,
                grossFare: r.fare,
                tip: r.tip || 0,
                netPayout: netEarning(r),
                paymentMethod: r.paymentMethod,
            })),
        });
    } catch (err) {
        return next(err);
    }
};

module.exports.sendCaptainMessage = async (req, res, next) => {
    try {
        const text = String(req.body.text || '').trim().slice(0, 400);
        if (!text) return res.status(400).json({ message: 'Message text required' });

        const existing = await ridesRepo.findById(req.params.rideId);
        if (!existing) return res.status(404).json({ message: 'Ride not found' });
        if (!existing.captain || String(existing.captain._id || existing.captain) !== String(req.captain._id)) {
            return res.status(403).json({ message: 'Forbidden: ride not assigned to this captain' });
        }

        // Chat stream stored in MongoDB
        const msg = await mongoLogs.appendChatMessage({
            rideId: existing._id,
            sender: 'captain',
            text,
        });
        if (existing.user) {
            sendToUser(existing.user._id || existing.user, 'ride-message', { rideId: existing._id, msg });
        }
        return res.status(201).json({ msg });
    } catch (err) {
        return next(err);
    }
};

module.exports.requestPayout = async (req, res, next) => {
    try {
        const result = await captainsRepo.requestPayout(req.captain._id);
        if (result.notFound) return res.status(404).json({ message: 'Captain not found' });
        if (result.empty) return res.status(400).json({ message: 'No withdrawable balance available' });

        await mongoLogs.logAudit({
            eventType: 'payout.processed',
            actorRole: 'captain',
            actorId: req.captain._id,
            payload: result.payout,
        });
        return res.status(201).json({ payout: result.payout, captain: result.captain });
    } catch (err) {
        return next(err);
    }
};

module.exports.updateDocuments = async (req, res, next) => {
    try {
        const { key, number } = req.body;
        const cleanNumber = String(number || '').trim();
        if (!key || cleanNumber.length < 4) {
            return res.status(400).json({ message: 'Enter a valid document number (min 4 chars)' });
        }
        const result = await captainsRepo.updateDocument(req.captain._id, key, cleanNumber);
        if (result.notFound) return res.status(404).json({ message: 'Captain not found' });
        if (result.docNotFound) return res.status(404).json({ message: 'Document type not found' });

        syncCaptainVehicleRoom(result.captain._id, result.captain.vehicle?.vehicleType);
        return res.status(200).json({ captain: result.captain });
    } catch (err) {
        return next(err);
    }
};

module.exports.changeCaptainPassword = async (req, res, next) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
        }
        const { currentPassword, newPassword } = req.body;
        const captain = await captainsRepo.findById(req.captain._id, { includePassword: true });
        if (!captain) return res.status(404).json({ message: 'Captain not found' });

        const ok = await captainsRepo.comparePassword(String(currentPassword || ''), captain.password);
        if (!ok) {
            return res.status(401).json({ message: 'Current password is incorrect' });
        }
        if (currentPassword === newPassword) {
            return res.status(400).json({ message: 'New password must be different from current password' });
        }
        const hash = await captainsRepo.hashPassword(String(newPassword));
        await captainsRepo.changePassword(req.captain._id, hash);
        return res.status(200).json({ message: 'Password updated successfully' });
    } catch (err) {
        return next(err);
    }
};

module.exports.logoutCaptain = async (req, res, next) => {
    try {
        const token = extractToken(req);
        if (token) await tokensRepo.blacklist(token);
        res.clearCookie('token', { httpOnly: true, sameSite: 'lax' });
        return res.status(200).json({ message: 'Logout successfully' });
    } catch (err) {
        return next(err);
    }
};
