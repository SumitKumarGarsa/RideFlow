const userModel = require('../models/user.model');
const captainModel = require('../models/captain.model');
const jwt = require('jsonwebtoken');
const blacklistTokenModel = require('../models/blacklistToken.model');

function extractToken(req) {
    const header = req.headers?.authorization;
    const bearerToken = header && header.startsWith('Bearer ') ? header.split(' ')[1] : null;
    const cookieToken = req.cookies?.token;
    // Prefer explicit Bearer token so Rider (:5173) and Driver (:5174) never collide via shared-host cookies
    return bearerToken || cookieToken || null;
}

module.exports.authUser = async (req, res, next) => {
    const token = extractToken(req);
    if (!token) {
        return res.status(401).json({ message: 'Unauthorized: missing token' });
    }

    try {
        const isBlacklisted = await blacklistTokenModel.findOne({ token });
        if (isBlacklisted) {
            return res.status(401).json({ message: 'Unauthorized: token revoked' });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        if (decoded.role && decoded.role !== 'user') {
            return res.status(403).json({ message: 'Forbidden: rider token required' });
        }

        const user = await userModel.findById(decoded._id);
        if (!user) {
            return res.status(401).json({ message: 'Unauthorized: user not found' });
        }

        req.user = user;
        req.token = token;
        return next();
    } catch {
        return res.status(401).json({ message: 'Unauthorized: invalid token' });
    }
};

module.exports.authCaptain = async (req, res, next) => {
    const token = extractToken(req);
    if (!token) {
        return res.status(401).json({ message: 'Unauthorized: missing token' });
    }

    try {
        const isBlacklisted = await blacklistTokenModel.findOne({ token });
        if (isBlacklisted) {
            return res.status(401).json({ message: 'Unauthorized: token revoked' });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        if (decoded.role && decoded.role !== 'captain') {
            return res.status(403).json({ message: 'Forbidden: captain token required' });
        }

        const captain = await captainModel.findById(decoded._id);
        if (!captain) {
            return res.status(401).json({ message: 'Unauthorized: captain not found' });
        }

        req.captain = captain;
        req.token = token;
        return next();
    } catch {
        return res.status(401).json({ message: 'Unauthorized: invalid token' });
    }
};

module.exports.authAny = async (req, res, next) => {
    const token = extractToken(req);
    if (!token) {
        return res.status(401).json({ message: 'Unauthorized: missing token' });
    }
    try {
        const isBlacklisted = await blacklistTokenModel.findOne({ token });
        if (isBlacklisted) {
            return res.status(401).json({ message: 'Unauthorized: token revoked' });
        }
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        if (decoded.role === 'captain') {
            const captain = await captainModel.findById(decoded._id);
            if (!captain) return res.status(401).json({ message: 'Unauthorized: captain not found' });
            req.captain = captain;
        } else {
            const user = await userModel.findById(decoded._id);
            if (!user) return res.status(401).json({ message: 'Unauthorized: user not found' });
            req.user = user;
        }
        req.token = token;
        return next();
    } catch {
        return res.status(401).json({ message: 'Unauthorized: invalid token' });
    }
};

module.exports.extractToken = extractToken;
