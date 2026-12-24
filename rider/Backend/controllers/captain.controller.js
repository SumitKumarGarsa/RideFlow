const { validationResult } = require('express-validator');
const captainModel = require('../models/captain.model');
const captainService = require('../services/captain.service');
const blacklistTokenModel = require('../models/blacklistToken.model');
const { extractToken } = require('../middlewares/auth.middleware');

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
