const fs = require('fs');
const { loadBackendModule, resolveDbConfig } = require('./config');

const mongoose = loadBackendModule('mongoose');
const { MongoMemoryServer } = loadBackendModule('mongodb-memory-server');

let activeMongod = null;
let activeMeta = { mode: 'disconnected', dbName: null, dataDir: null, uri: null };

function cleanStaleLock(dataDir) {
    const lockPath = `${dataDir}\\mongod.lock`;
    try {
        if (fs.existsSync(lockPath)) {
            const stat = fs.statSync(lockPath);
            if (stat.size === 0) {
                fs.unlinkSync(lockPath);
            }
        }
    } catch {
        // Ignore if another live mongod genuinely holds the lock
    }
}

async function startDatabase(overrideModeOrUri) {
    const cfg = resolveDbConfig(overrideModeOrUri);

    if (mongoose.connection.readyState === 1) {
        return activeMeta;
    }

    let uri = cfg.uri;

    if (cfg.mode === 'persistent-local') {
        fs.mkdirSync(cfg.dataDir, { recursive: true });
        cleanStaleLock(cfg.dataDir);
        const preferredPort = Number(process.env.LOCAL_MONGO_PORT || 27018);

        console.log(`[DB] Starting persistent WiredTiger MongoDB at: ${cfg.dataDir}`);
        activeMongod = await MongoMemoryServer.create({
            instance: {
                dbName: cfg.dbName,
                dbPath: cfg.dataDir,
                storageEngine: 'wiredTiger',
                port: preferredPort,
                args: ['--quiet'],
            },
        });
        uri = activeMongod.getUri(cfg.dbName);
    } else if (cfg.mode === 'in-memory') {
        activeMongod = await MongoMemoryServer.create({
            instance: { dbName: cfg.dbName },
        });
        uri = activeMongod.getUri(cfg.dbName);
    }

    await mongoose.connect(uri, {
        dbName: cfg.dbName,
        autoIndex: true,
    });

    activeMeta = {
        mode: cfg.mode,
        dbName: mongoose.connection.name,
        dataDir: cfg.dataDir,
        uri: cfg.mode === 'remote' ? 'remote-uri-configured' : uri,
    };

    console.log(`[DB] Connected (${cfg.mode}) -> database "${activeMeta.dbName}"`);
    return activeMeta;
}

async function stopDatabase() {
    try {
        if (mongoose.connection.readyState === 1 && activeMeta.mode === 'persistent-local') {
            // Flush WiredTiger checkpoint cleanly to disk before shutting down
            await mongoose.connection.db.admin().command({ fsync: 1 });
        }
        if (mongoose.connection.readyState !== 0) {
            await mongoose.disconnect();
        }
    } catch (err) {
        console.warn('[DB] Graceful flush warning:', err.message);
    } finally {
        if (activeMongod) {
            await activeMongod.stop({
                doCleanup: activeMeta.mode === 'in-memory',
                force: activeMeta.mode === 'in-memory',
            });
            activeMongod = null;
        }
        activeMeta = { mode: 'disconnected', dbName: null, dataDir: null, uri: null };
    }
}

function getDbMeta() {
    return {
        ...activeMeta,
        connected: mongoose.connection.readyState === 1,
    };
}

module.exports = {
    mongoose,
    startDatabase,
    stopDatabase,
    getDbMeta,
};
