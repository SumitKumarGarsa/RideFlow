const { validationResult } = require('express-validator');
const userModel = require('../models/user.model');
const userService = require('../services/user.service');
const blacklistTokenModel = require('../models/blacklistToken.model');
const { extractToken } = require('../middlewares/auth.middleware');

const COOKIE_OPTS = {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 24 * 60 * 60 * 1000,
};

module.exports.registerUser = async (req, res, next) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
        }

        const { fullname, email, password, phone } = req.body;
        const normalizedEmail = email.toLowerCase().trim();
        const existing = await userModel.findOne({ email: normalizedEmail });
        if (existing) {
            return res.status(400).json({ message: 'User already exists' });
        }

        const hashedPassword = await userModel.hashPassword(password);
        const user = await userService.createUser({
            firstname: fullname.firstname,
            lastname: fullname.lastname || '',
            email: normalizedEmail,
            password: hashedPassword,
            phone,
        });

        const token = user.generateAuthToken();
        res.cookie('token', token, COOKIE_OPTS);
        return res.status(201).json({ token, user: user.toSafeJSON() });
    } catch (err) {
        return next(err);
    }
};

module.exports.loginUser = async (req, res, next) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
        }

        const { email, password } = req.body;
        const user = await userModel.findOne({ email: email.toLowerCase().trim() }).select('+password');
        if (!user) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }

        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }

        const token = user.generateAuthToken();
        res.cookie('token', token, COOKIE_OPTS);
        return res.status(200).json({ token, user: user.toSafeJSON() });
    } catch (err) {
        return next(err);
    }
};

module.exports.getUserProfile = async (req, res) => {
    return res.status(200).json({ user: req.user.toSafeJSON() });
};

module.exports.updateUserProfile = async (req, res, next) => {
    try {
        const { fullname, email, phone } = req.body;
        const user = await userModel.findById(req.user._id);
        if (!user) return res.status(404).json({ message: 'User not found' });

        if (fullname?.firstname !== undefined) {
            const first = String(fullname.firstname || '').trim();
            if (first.length < 2) {
                return res.status(400).json({ message: 'First name must be at least 2 characters long' });
            }
            user.fullname.firstname = first;
        }
        if (typeof fullname?.lastname === 'string') {
            user.fullname.lastname = fullname.lastname.trim();
        }
        if (email !== undefined) {
            const normalizedEmail = String(email || '').toLowerCase().trim();
            if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
                return res.status(400).json({ message: 'Please enter a valid email address' });
            }
            if (normalizedEmail !== user.email) {
                const exists = await userModel.findOne({ email: normalizedEmail, _id: { $ne: user._id } });
                if (exists) {
                    return res.status(409).json({ message: 'Email is already in use by another rider' });
                }
                user.email = normalizedEmail;
            }
        }
        if (phone !== undefined) {
            user.phone = String(phone || '').trim().slice(0, 20);
        }

        await user.save();
        return res.status(200).json({ user: user.toSafeJSON() });
    } catch (err) {
        return next(err);
    }
};

module.exports.topUpWallet = async (req, res, next) => {
    try {
        const amount = Number(req.body.amount);
        if (!Number.isFinite(amount) || amount < 10 || amount > 50000) {
            return res.status(400).json({ message: 'Amount must be between ₹10 and ₹50,000' });
        }
        const user = await userModel.findById(req.user._id);
        user.walletBalance += Math.round(amount);
        user.transactions.unshift({
            id: `tx-${Date.now()}`,
            type: 'credit',
            title: 'Wallet top-up via UPI',
            date: new Date().toLocaleString('en-IN', {
                day: 'numeric',
                month: 'short',
                hour: 'numeric',
                minute: '2-digit',
            }),
            amount: Math.round(amount),
            method: req.body.method || 'UPI',
        });
        await user.save();
        return res.status(200).json({ user: user.toSafeJSON() });
    } catch (err) {
        return next(err);
    }
};

module.exports.settlePayLater = async (req, res, next) => {
    try {
        const user = await userModel.findById(req.user._id);
        const amount = user.payLaterUsed;
        if (amount <= 0) {
            return res.status(200).json({ user: user.toSafeJSON() });
        }
        user.payLaterUsed = 0;
        user.transactions.unshift({
            id: `tx-${Date.now()}`,
            type: 'credit',
            title: 'PayLater bill settled via UPI',
            date: new Date().toLocaleString('en-IN', {
                day: 'numeric',
                month: 'short',
                hour: 'numeric',
                minute: '2-digit',
            }),
            amount,
            method: 'UPI',
        });
        await user.save();
        return res.status(200).json({ user: user.toSafeJSON() });
    } catch (err) {
        return next(err);
    }
};

module.exports.togglePass = async (req, res, next) => {
    try {
        const user = await userModel.findById(req.user._id);
        user.passActive = typeof req.body.active === 'boolean' ? req.body.active : !user.passActive;
        await user.save();
        return res.status(200).json({ user: user.toSafeJSON() });
    } catch (err) {
        return next(err);
    }
};

module.exports.updateSavedPlaces = async (req, res, next) => {
    try {
        if (!Array.isArray(req.body.savedPlaces)) {
            return res.status(400).json({ message: 'savedPlaces must be an array' });
        }
        const user = await userModel.findByIdAndUpdate(
            req.user._id,
            { savedPlaces: req.body.savedPlaces },
            { new: true }
        );
        return res.status(200).json({ user: user.toSafeJSON() });
    } catch (err) {
        return next(err);
    }
};

module.exports.updateTrustedContacts = async (req, res, next) => {
    try {
        if (!Array.isArray(req.body.trustedContacts)) {
            return res.status(400).json({ message: 'trustedContacts must be an array' });
        }
        const user = await userModel.findByIdAndUpdate(
            req.user._id,
            { trustedContacts: req.body.trustedContacts },
            { new: true }
        );
        return res.status(200).json({ user: user.toSafeJSON() });
    } catch (err) {
        return next(err);
    }
};

module.exports.updatePreferences = async (req, res, next) => {
    try {
        const user = await userModel.findById(req.user._id);
        const allowed = [
            'quietRide',
            'acOn',
            'femalePreferred',
            'petFriendly',
            'rideInsurance',
            'pinAlwaysOn',
            'audioSafety',
            'nightCheckIn',
        ];
        for (const key of allowed) {
            if (typeof req.body[key] === 'boolean') {
                user.preferences[key] = req.body[key];
            }
        }
        await user.save();
        return res.status(200).json({ user: user.toSafeJSON() });
    } catch (err) {
        return next(err);
    }
};

module.exports.logoutUser = async (req, res, next) => {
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
        return res.status(200).json({ message: 'Logged out' });
    } catch (err) {
        return next(err);
    }
};
