const { validationResult } = require('express-validator');
const captainModel = require('../models/captain.model');
const rideModel = require('../models/ride.model');
const captainService = require('../services/captain.service');
const rideService = require('../services/ride.service');
const blacklistTokenModel = require('../models/blacklistToken.model');
const { extractToken } = require('../middlewares/auth.middleware');
const { sendToUser, syncCaptainVehicleRoom, syncCaptainStatusRooms, broadcastCaptainLocation, isValidCoordPair } = require('../socket');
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
        const exists = await captainModel.findOne({ email: normalizedEmail });
        if (exists) {
            return res.status(400).json({ message: 'Captain already exists' });
        }

        const hashedPassword = await captainModel.hashPassword(password);
        const captain = await captainService.createCaptain({
            firstname: fullname.firstname,
            lastname: fullname.lastname || '',
            email: normalizedEmail,
            password: hashedPassword,
            color: vehicle.color,
            plate: vehicle.plate,
            capacity: vehicle.capacity,
            vehicleType: vehicle.vehicleType,
            model: vehicle.model,
        });

        const token = captain.generateAuthToken();
        res.cookie('token', token, COOKIE_OPTS);
        return res.status(201).json({ token, captain: captain.toSafeJSON() });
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
        const captain = await captainModel
            .findOne({ email: email.toLowerCase().trim() })
            .select('+password');
        if (!captain) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }

        const isMatch = await captain.comparePassword(password);
        if (!isMatch) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }

        const token = captain.generateAuthToken();
        res.cookie('token', token, COOKIE_OPTS);
        return res.status(200).json({ token, captain: captain.toSafeJSON() });
    } catch (err) {
        return next(err);
    }
};

module.exports.getCaptainProfile = async (req, res) => {
    return res.status(200).json({ captain: req.captain.toSafeJSON() });
};

module.exports.updateCaptainProfile = async (req, res, next) => {
    try {
        const captain = await captainModel.findById(req.captain._id);
        if (!captain) return res.status(404).json({ message: 'Captain not found' });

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
        if (fullname?.firstname !== undefined) {
            const first = String(fullname.firstname || '').trim();
            if (first.length < 2) {
                return res.status(400).json({ message: 'First name must be at least 2 characters long' });
            }
            captain.fullname.firstname = first;
        }
        if (typeof fullname?.lastname === 'string') captain.fullname.lastname = fullname.lastname.trim();
        if (email !== undefined) {
            const normalizedEmail = String(email || '').toLowerCase().trim();
            if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
                return res.status(400).json({ message: 'Please enter a valid email address' });
            }
            if (normalizedEmail !== captain.email) {
                const exists = await captainModel.findOne({ email: normalizedEmail, _id: { $ne: captain._id } });
                if (exists) {
                    return res.status(409).json({ message: 'Email is already in use by another captain' });
                }
                captain.email = normalizedEmail;
            }
        }
        if (phone !== undefined) {
            captain.phone = String(phone || '').trim().slice(0, 20);
        }
        if (avatar !== undefined) {
            const img = String(avatar || '');
            if (img && !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(img)) {
                return res.status(400).json({ message: 'Avatar must be a valid JPEG, PNG, or WebP image' });
            }
            if (img.length > 350000) {
                return res.status(400).json({ message: 'Avatar image is too large (max ~250 KB)' });
            }
            captain.avatar = img;
        }
        if (city !== undefined) {
            captain.city = String(city || '').trim().slice(0, 80);
        }
        if (bio !== undefined) {
            captain.bio = String(bio || '').trim().slice(0, 220);
        }
        if (Array.isArray(languages)) {
            captain.languages = languages
                .map((l) => String(l || '').trim())
                .filter(Boolean)
                .slice(0, 8);
        }
        if (emergencyContact && typeof emergencyContact === 'object') {
            captain.emergencyContact = {
                name: String(emergencyContact.name || '').trim().slice(0, 80),
                relation: String(emergencyContact.relation || 'Family').trim().slice(0, 40),
                phone: String(emergencyContact.phone || '').trim().slice(0, 20),
            };
        }
        if (payoutDetails && typeof payoutDetails === 'object') {
            const upi = String(payoutDetails.upiId || '').trim().slice(0, 80);
            if (upi && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(upi)) {
                return res.status(400).json({ message: 'Please enter a valid UPI ID (e.g. name@upi)' });
            }
            const ifsc = String(payoutDetails.ifsc || '').toUpperCase().trim().slice(0, 11);
            if (ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
                return res.status(400).json({ message: 'Please enter a valid 11-character IFSC code' });
            }
            const accRaw = String(payoutDetails.accountLast4 || '').replace(/\D/g, '');
            captain.payoutDetails = {
                accountHolder: String(payoutDetails.accountHolder || '').trim().slice(0, 80),
                upiId: upi,
                bankName: String(payoutDetails.bankName || '').trim().slice(0, 80),
                accountLast4: accRaw.slice(-4),
                ifsc,
            };
        }
        if (preferences && typeof preferences === 'object') {
            const keys = ['acceptCash', 'acceptRentals', 'acceptOutstation', 'nightShift', 'longTripsOnly', 'voiceAlerts'];
            captain.preferences = captain.preferences || {};
            for (const k of keys) {
                if (typeof preferences[k] === 'boolean') {
                    captain.preferences[k] = preferences[k];
                }
            }
        }
        if (vehicle) {
            const allowedTypes = ['moto', 'motorcycle', 'auto', 'ev', 'go', 'car', 'premier', 'xl'];
            if (vehicle.model) captain.vehicle.model = String(vehicle.model).trim();
            if (vehicle.color) captain.vehicle.color = String(vehicle.color).trim();
            if (vehicle.plate) captain.vehicle.plate = String(vehicle.plate).toUpperCase().trim();
            if (vehicle.capacity != null) {
                const capNum = Number(vehicle.capacity);
                if (!Number.isInteger(capNum) || capNum < 1 || capNum > 12) {
                    return res.status(400).json({ message: 'Capacity must be a whole number between 1 and 12' });
                }
                captain.vehicle.capacity = capNum;
            }
            if (vehicle.vehicleType) {
                if (!allowedTypes.includes(vehicle.vehicleType)) {
                    return res.status(400).json({ message: 'Invalid vehicle type' });
                }
                captain.vehicle.vehicleType = vehicle.vehicleType;
            }
        }
        await captain.save();
        syncCaptainVehicleRoom(captain._id, captain.vehicle?.vehicleType);
        return res.status(200).json({ captain: captain.toSafeJSON() });
    } catch (err) {
        return next(err);
    }
};

module.exports.updateCaptainStatus = async (req, res, next) => {
    try {
        const status = req.body.status === 'active' ? 'active' : 'inactive';
        const captain = await captainModel.findByIdAndUpdate(
            req.captain._id,
            { status },
            { new: true }
        );
        syncCaptainStatusRooms(captain._id, status, captain.vehicle?.vehicleType, captain.location);
        return res.status(200).json({ captain: captain.toSafeJSON() });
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
        if (!isValidCoordPair(Number(location.ltd), Number(location.lng))) {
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
        const query = {
            status: 'pending',
            vehicleType: { $in: matchingTypes },
        };
        const rides = await rideModel
            .find(query)
            .sort({ createdAt: -1 })
            .limit(20)
            .populate('user');

        return res.status(200).json({
            rides: rides.map((r) => {
                const obj = r.toObject();
                delete obj.otp;
                return obj;
            }),
        });
    } catch (err) {
        return next(err);
    }
};

module.exports.getActiveRideForCaptain = async (req, res, next) => {
    try {
        const ride = await rideModel
            .findOne({
                captain: req.captain._id,
                status: { $in: ['accepted', 'arrived', 'ongoing'] },
            })
            .sort({ updatedAt: -1 })
            .populate('user');

        if (!ride) return res.status(200).json({ ride: null });
        const obj = ride.toObject();
        delete obj.otp;
        return res.status(200).json({ ride: obj });
    } catch (err) {
        return next(err);
    }
};

module.exports.getCaptainHistory = async (req, res, next) => {
    try {
        const rides = await rideModel
            .find({ captain: req.captain._id })
            .sort({ createdAt: -1 })
            .limit(50)
            .populate('user');

        return res.status(200).json({
            rides: rides.map((r) => {
                const obj = r.toObject();
                delete obj.otp;
                return obj;
            }),
        });
    } catch (err) {
        return next(err);
    }
};

module.exports.getCaptainEarnings = async (req, res, next) => {
    try {
        const rides = await rideModel
            .find({ captain: req.captain._id })
            .sort({ createdAt: -1 })
            .populate('user')
            .lean();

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
        const acceptanceRate = rides.length
            ? Math.round((completed.length / rides.length) * 100)
            : 0;
        const withdrawnTotal = req.captain.withdrawnTotal || 0;
        const availableBalance = Math.max(0, totalEarnings - withdrawnTotal);

        // Build 7-day bar chart series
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

        const existing = await rideModel.findById(req.params.rideId);
        if (!existing) return res.status(404).json({ message: 'Ride not found' });
        if (!existing.captain || String(existing.captain) !== String(req.captain._id)) {
            return res.status(403).json({ message: 'Forbidden: ride not assigned to this captain' });
        }

        const { ride, msg } = await rideService.addChatMessage({
            rideId: req.params.rideId,
            sender: 'captain',
            text,
        });

        if (ride?.user) {
            sendToUser(ride.user._id || ride.user, 'ride-message', {
                rideId: ride._id,
                msg,
            });
        }
        return res.status(201).json({ msg });
    } catch (err) {
        return next(err);
    }
};

module.exports.requestPayout = async (req, res, next) => {
    try {
        const captain = await captainModel.findById(req.captain._id);
        const completed = await rideModel.find({ captain: req.captain._id, status: 'completed' }).lean();
        const totalEarnings = completed.reduce(
            (acc, r) => acc + Math.max(0, Math.round((r.fare || 0) * 0.85) + (r.tip || 0)),
            0
        );
        const prevWithdrawn = captain.withdrawnTotal || 0;
        const available = Math.max(0, totalEarnings - prevWithdrawn);
        if (available <= 0) {
            return res.status(400).json({ message: 'No withdrawable balance available' });
        }
        const payout = {
            id: `PO-${Date.now().toString().slice(-6)}`,
            amount: available,
            status: 'processed',
            createdAt: new Date(),
        };
        const updated = await captainModel.findOneAndUpdate(
            { _id: req.captain._id, withdrawnTotal: prevWithdrawn },
            {
                $inc: { withdrawnTotal: available },
                $push: { payouts: { $each: [payout], $position: 0 } },
            },
            { new: true }
        );
        if (!updated) {
            return res.status(409).json({ message: 'Payout already in progress, please retry' });
        }
        return res.status(201).json({ payout, captain: updated.toSafeJSON() });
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
        const captain = await captainModel.findById(req.captain._id);
        const doc = captain.documents.find((d) => d.key === key);
        if (!doc) {
            return res.status(404).json({ message: 'Document type not found' });
        }
        doc.number = cleanNumber.toUpperCase();
        doc.status = 'verified';
        doc.updatedAt = new Date();
        await captain.save();
        syncCaptainVehicleRoom(captain._id, captain.vehicle?.vehicleType);
        return res.status(200).json({ captain: captain.toSafeJSON() });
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
        const captain = await captainModel.findById(req.captain._id).select('+password');
        if (!captain) return res.status(404).json({ message: 'Captain not found' });

        const ok = await captain.comparePassword(String(currentPassword || ''));
        if (!ok) {
            return res.status(401).json({ message: 'Current password is incorrect' });
        }
        if (currentPassword === newPassword) {
            return res.status(400).json({ message: 'New password must be different from current password' });
        }
        captain.password = await captainModel.hashPassword(String(newPassword));
        await captain.save();
        return res.status(200).json({ message: 'Password updated successfully' });
    } catch (err) {
        return next(err);
    }
};

module.exports.logoutCaptain = async (req, res, next) => {
    try {
        const token = extractToken(req);
        if (token) {
            await blacklistTokenModel.findOneAndUpdate(
                { token },
                { token },
                { upsert: true }
            );
        }
        res.clearCookie('token', { httpOnly: true, sameSite: 'lax' });
        return res.status(200).json({ message: 'Logout successfully' });
    } catch (err) {
        return next(err);
    }
};
