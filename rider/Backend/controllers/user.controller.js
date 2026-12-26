const { validationResult } = require('express-validator');
const usersRepo = require('../db/repos/users.repo');
const tokensRepo = require('../db/repos/tokens.repo');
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
        const existing = await usersRepo.findByEmail(normalizedEmail, { includeTx: false });
        if (existing) {
            return res.status(400).json({ message: 'User already exists' });
        }

        const passwordHash = await usersRepo.hashPassword(password);
        const user = await usersRepo.create({
            firstname: fullname.firstname,
            lastname: fullname.lastname || '',
            email: normalizedEmail,
            passwordHash,
            phone,
        });

        const token = usersRepo.generateAuthToken(user._id);
        res.cookie('token', token, COOKIE_OPTS);
        return res.status(201).json({ token, user });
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
        const user = await usersRepo.findByEmail(email, { includePassword: true });
        if (!user) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }
        const ok = await usersRepo.comparePassword(password, user.password);
        if (!ok) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }

        delete user.password;
        const token = usersRepo.generateAuthToken(user._id);
        res.cookie('token', token, COOKIE_OPTS);
        return res.status(200).json({ token, user });
    } catch (err) {
        return next(err);
    }
};

module.exports.getUserProfile = async (req, res) => {
    return res.status(200).json({ user: req.user });
};

module.exports.updateUserProfile = async (req, res, next) => {
    try {
        const { fullname, email, phone } = req.body;
        if (fullname?.firstname !== undefined && String(fullname.firstname || '').trim().length < 2) {
            return res.status(400).json({ message: 'First name must be at least 2 characters long' });
        }
        if (email !== undefined && !/^\S+@\S+\.\S+$/.test(String(email || '').toLowerCase().trim())) {
            return res.status(400).json({ message: 'Please enter a valid email address' });
        }

        const result = await usersRepo.updateProfile(req.user._id, {
            firstname: fullname?.firstname,
            lastname: fullname?.lastname,
            email,
            phone,
        });
        if (result.notFound) return res.status(404).json({ message: 'User not found' });
        if (result.conflictEmail) return res.status(409).json({ message: 'Email is already in use by another yatri' });
        return res.status(200).json({ user: result.user });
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
        const safeMethod = String(req.body.method || 'UPI').trim().slice(0, 40) || 'UPI';
        const user = await usersRepo.topUpWallet(req.user._id, amount, safeMethod);
        return res.status(200).json({ user });
    } catch (err) {
        return next(err);
    }
};

module.exports.settlePayLater = async (req, res, next) => {
    try {
        const user = await usersRepo.settlePayLater(req.user._id);
        return res.status(200).json({ user });
    } catch (err) {
        return next(err);
    }
};

module.exports.togglePass = async (req, res, next) => {
    try {
        const user = await usersRepo.togglePass(req.user._id, req.body.active);
        return res.status(200).json({ user });
    } catch (err) {
        return next(err);
    }
};

module.exports.updateSavedPlaces = async (req, res, next) => {
    try {
        if (!Array.isArray(req.body.savedPlaces) || req.body.savedPlaces.length > 20) {
            return res.status(400).json({ message: 'savedPlaces must be an array (max 20)' });
        }
        const user = await usersRepo.updateSavedPlaces(req.user._id, req.body.savedPlaces);
        return res.status(200).json({ user });
    } catch (err) {
        return next(err);
    }
};

module.exports.updateTrustedContacts = async (req, res, next) => {
    try {
        if (!Array.isArray(req.body.trustedContacts) || req.body.trustedContacts.length > 10) {
            return res.status(400).json({ message: 'trustedContacts must be an array (max 10)' });
        }
        const user = await usersRepo.updateTrustedContacts(req.user._id, req.body.trustedContacts);
        return res.status(200).json({ user });
    } catch (err) {
        return next(err);
    }
};

module.exports.updatePreferences = async (req, res, next) => {
    try {
        const user = await usersRepo.updatePreferences(req.user._id, req.body || {});
        return res.status(200).json({ user });
    } catch (err) {
        return next(err);
    }
};

module.exports.logoutUser = async (req, res, next) => {
    try {
        const token = extractToken(req);
        if (token) await tokensRepo.blacklist(token);
        res.clearCookie('token', { httpOnly: true, sameSite: 'lax' });
        return res.status(200).json({ message: 'Logged out' });
    } catch (err) {
        return next(err);
    }
};
