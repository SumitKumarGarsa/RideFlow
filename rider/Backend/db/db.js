const path = require('path');
const { startDatabase, stopDatabase, getDbMeta } = require(path.resolve(__dirname, '../../database/engine'));
const { startPostgres, stopPostgres, getPgMeta } = require(path.resolve(__dirname, '../../database/pgEngine'));

const GpsLocation = require('../models/mongo/gpsLocation.model');
const CaptainLiveState = require('../models/mongo/captainLiveState.model');
const RideMessage = require('../models/mongo/rideMessage.model');
const AuditLog = require('../models/mongo/auditLog.model');

async function ensureHybridMongoIndexes() {
    await Promise.all([
        GpsLocation.init(),
        CaptainLiveState.init(),
        RideMessage.init(),
        AuditLog.init(),
    ]);
    console.log('[Mongo] Real-time stream indexes verified (gps_locations, captain_live_state, ride_messages, audit_logs)');
}

// Hybrid startup (sequential for clean Windows initdb/mongod lock handling):
// PostgreSQL (System of Record) + MongoDB (GPS, chat, audit logs)
async function connectToDb(overrideModeOrUri) {
    const pgMode = overrideModeOrUri === 'memory' ? 'memory' : process.env.DATABASE_URL;
    const mongoMode = overrideModeOrUri === 'memory' ? 'memory' : process.env.DB_CONNECT;

    const pgMeta = await startPostgres(pgMode);
    const mongoMeta = await startDatabase(mongoMode);
    await ensureHybridMongoIndexes();

    return {
        architecture: 'hybrid-postgres-mongodb',
        mode: pgMeta.mode,
        dbName: pgMeta.dbName,
        connected: pgMeta.connected && mongoMeta.connected,
        postgres: pgMeta,
        mongodb: mongoMeta,
    };
}

async function disconnectFromDb() {
    await Promise.allSettled([stopPostgres(), stopDatabase()]);
}

function getHybridMeta() {
    const pg = getPgMeta();
    const mongo = getDbMeta();
    return {
        architecture: 'hybrid-postgres-mongodb',
        mode: pg.mode,
        dbName: pg.dbName,
        connected: pg.connected && mongo.connected,
        postgres: pg,
        mongodb: mongo,
    };
}

module.exports = connectToDb;
module.exports.disconnectFromDb = disconnectFromDb;
module.exports.getDbMeta = getHybridMeta;
module.exports.getPgMeta = getPgMeta;
module.exports.getMongoMeta = getDbMeta;
