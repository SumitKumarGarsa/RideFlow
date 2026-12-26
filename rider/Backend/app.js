const dotenv = require('dotenv');
dotenv.config();
const express = require('express');
const cors = require('cors');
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

const app = express();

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
            return callback(new Error(`Origin ${origin} not allowed by CORS`));
        },
        credentials: true,
    })
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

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
            ...meta.postgres,
            counts: pgCounts,
        },
        mongodb: {
            ...meta.mongodb,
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
    res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Global error handler — maps both PostgreSQL and MongoDB errors cleanly
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    if (err.code === '23505' || err.code === 11000) {
        const detail = err.detail || Object.keys(err.keyPattern || {})[0] || 'field';
        return res.status(409).json({ message: `Duplicate value: ${detail}` });
    }
    if (err.code === '22P02' || err.name === 'CastError') {
        return res.status(400).json({ message: 'Invalid identifier format' });
    }
    if (err.code === '23503' || err.code === '23514') {
        return res.status(400).json({ message: err.detail || err.message || 'Constraint violation' });
    }
    const status = err.statusCode || (err.name === 'ValidationError' ? 400 : 500);
    if (status >= 500) {
        console.error('[API Error]', err);
    }
    return res.status(status).json({ message: err.message || 'Internal server error' });
});

module.exports = app;
