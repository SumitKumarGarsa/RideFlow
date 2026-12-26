const dotenv = require('dotenv');
dotenv.config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const cookieParser = require('cookie-parser');

const userRoutes = require('./routes/user.routes');
const captainRoutes = require('./routes/captain.routes');
const mapsRoutes = require('./routes/maps.routes');
const rideRoutes = require('./routes/ride.routes');
const { getDbMeta } = require('./db/db');
const usersRepo = require('./db/repos/users.repo');
const captainsRepo = require('./db/repos/captains.repo');
const ridesRepo = require('./db/repos/rides.repo');
const mongoLogs = require('./db/repos/mongoLogs.repo');
const { isGoogleMapsConfigured, isTelephonyConfigured } = require('./services/maps.service');

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
    throw new Error('Fatal security error: JWT_SECRET must be set and at least 16 characters long.');
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 'loopback');

// Strict HTTP security headers
app.use(
    helmet({
        crossOriginResourcePolicy: { policy: 'cross-origin' },
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'none'"],
                frameAncestors: ["'none'"],
            },
        },
        referrerPolicy: { policy: 'no-referrer' },
    })
);

const allowedOrigins = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:5174',
    'http://127.0.0.1:5174',
    'http://localhost:4173',
    'http://localhost:4174',
    process.env.FRONTEND_URL,
    process.env.DRIVER_FRONTEND_URL,
].filter(Boolean);

const LOCAL_LAN_ORIGIN_RE =
    /^https?:\/\/(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$/;

function isAllowedOrigin(origin) {
    if (!origin) return true;
    return allowedOrigins.includes(origin) || LOCAL_LAN_ORIGIN_RE.test(origin);
}

app.use(
    cors({
        origin: (origin, callback) => {
            if (isAllowedOrigin(origin)) return callback(null, true);
            const err = new Error('Origin not allowed by CORS');
            err.statusCode = 403;
            return callback(err);
        },
        credentials: true,
    })
);

// Rate limiting shields (brute-force, credential stuffing, OTP guessing, scraping DoS)
const standardLimitMsg = (msg) => ({ message: msg });
const globalLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: standardLimitMsg('Too many requests. Please slow down.'),
});
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: false,
    message: standardLimitMsg('Too many authentication attempts. Try again in 15 minutes.'),
});
const sensitiveLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: standardLimitMsg('Too many sensitive requests. Please wait a minute.'),
});

app.use(globalLimiter);
app.use(['/users/login', '/users/register', '/captains/login', '/captains/register', '/captains/change-password'], authLimiter);
app.use(['/rides/start-ride', '/users/wallet/topup', '/captains/payout'], sensitiveLimiter);

app.use(express.json({ limit: '512kb' }));
app.use(express.urlencoded({ extended: false, limit: '256kb' }));
app.use(cookieParser());

// Public health endpoint — zero internal disk paths, ports, or connection URIs leaked
app.get('/health', async (req, res) => {
    const meta = getDbMeta();
    let pgCounts = null;
    let mongoCounts = null;

    if (meta.postgres?.connected) {
        try {
            const [users, captains, rides] = await Promise.all([
                usersRepo.count(),
                captainsRepo.count(),
                ridesRepo.count(),
            ]);
            pgCounts = { users, captains, rides };
        } catch {
            pgCounts = null;
        }
    }
    if (meta.mongodb?.connected) {
        try {
            mongoCounts = await mongoLogs.getMongoCounts();
        } catch {
            mongoCounts = null;
        }
    }

    const mapsApiConfigured = isGoogleMapsConfigured();
    const telephonyConfigured = isTelephonyConfigured();
    res.status(200).json({
        status: meta.connected ? 'ok' : 'degraded',
        service: 'rideflow-core-backend',
        language: 'nodejs',
        architecture: 'hybrid-postgres-mongodb',
        database: {
            mode: meta.mode,
            dbName: meta.dbName,
            connected: meta.connected,
            counts: pgCounts,
        },
        postgres: {
            mode: meta.postgres?.mode,
            dbName: meta.postgres?.dbName,
            connected: Boolean(meta.postgres?.connected),
            counts: pgCounts,
        },
        mongodb: {
            mode: meta.mongodb?.mode,
            dbName: meta.mongodb?.dbName,
            connected: Boolean(meta.mongodb?.connected),
            counts: mongoCounts,
        },
        mapsApiConfigured,
        mapsProvider: mapsApiConfigured ? 'google-maps' : 'osm-osrm',
        telephonyConfigured,
        callingMode: telephonyConfigured ? 'pstn' : 'webrtc',
        socketAuth: 'jwt',
        timestamp: new Date().toISOString(),
    });
});

app.get('/', (req, res) => {
    res.json({
        message: 'RideFlow Unified Node.js API (Hybrid PostgreSQL + MongoDB) is running',
    });
});

app.use('/users', userRoutes);
app.use('/captains', captainRoutes);
app.use('/maps', mapsRoutes);
app.use('/rides', rideRoutes);

app.use((req, res) => {
    res.status(404).json({ message: 'Route not found' });
});

// Global error handler — never expose internal stack traces or DB internals on 500
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ message: 'Malformed JSON body' });
    }
    if (err.type === 'entity.too.large') {
        return res.status(413).json({ message: 'Request payload too large' });
    }
    if (err.code === '23505' || err.code === 11000) {
        return res.status(409).json({ message: 'A record with this unique value already exists' });
    }
    if (err.code === '22P02' || err.name === 'CastError') {
        return res.status(400).json({ message: 'Invalid identifier format' });
    }
    if (err.code === '23503' || err.code === '23514') {
        return res.status(400).json({ message: 'Invalid data constraint' });
    }
    const status = err.statusCode || (err.name === 'ValidationError' ? 400 : 500);
    if (status >= 500) {
        console.error('[API Error]', err.message);
        return res.status(500).json({ message: 'Internal server error' });
    }
    return res.status(status).json({ message: err.message || 'Request failed' });
});

module.exports = app;
