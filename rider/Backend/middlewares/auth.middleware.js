const jwt = require('jsonwebtoken');
const usersRepo = require('../db/repos/users.repo');
const captainsRepo = require('../db/repos/captains.repo');
const tokensRepo = require('../db/repos/tokens.repo');

function extractToken(req) {
    const header = req.headers?.authorization;
    const bearerToken = header && header.startsWith('Bearer ') ? header.split(' ')[1] : null;
    const cookieToken = req.cookies?.token;
    // Prefer explicit Bearer token so Yatri (:5173) and Sarathi (:5174) never collide via shared-host cookies
    return bearerToken || cookieToken || null;
}

module.exports.authUser = async (req, res, next) => {
    const token = extractToken(req);
    if (!token) {
        return res.status(401).json({ message: 'Unauthorized: missing token' });
    }

    try {
        if (await tokensRepo.isBlacklisted(token)) {
            return res.status(401).json({ message: 'Unauthorized: token revoked' });
        }
        const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
        if (decoded.role && decoded.role !== 'user') {
            return res.status(403).json({ message: 'Forbidden: yatri token required' });
        }
        const user = await usersRepo.findById(decoded._id);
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
        if (await tokensRepo.isBlacklisted(token)) {
            return res.status(401).json({ message: 'Unauthorized: token revoked' });
        }
        const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
        if (decoded.role && decoded.role !== 'captain') {
            return res.status(403).json({ message: 'Forbidden: sarathi token required' });
        }
        const captain = await captainsRepo.findById(decoded._id);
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
        if (await tokensRepo.isBlacklisted(token)) {
            return res.status(401).json({ message: 'Unauthorized: token revoked' });
        }
        const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
        if (decoded.role === 'captain') {
            const captain = await captainsRepo.findById(decoded._id);
            if (!captain) return res.status(401).json({ message: 'Unauthorized: captain not found' });
            req.captain = captain;
        } else {
            const user = await usersRepo.findById(decoded._id);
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
