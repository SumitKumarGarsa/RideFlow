const path = require('path');

const BACKEND_DIR = path.resolve(__dirname, '../Backend');
const DATA_DIR = path.resolve(__dirname, './data');
const BACKUPS_DIR = path.resolve(__dirname, './backups');
const DEFAULT_DB_NAME = 'rideflow';

function loadBackendModule(moduleName) {
    return require(require.resolve(moduleName, { paths: [BACKEND_DIR] }));
}

function isRealMongoUri(uri) {
    if (!uri || typeof uri !== 'string') return false;
    const trimmed = uri.trim();
    if (!trimmed) return false;
    if (
        trimmed.includes('<username>') ||
        trimmed.includes('<password>') ||
        trimmed.includes('your_')
    ) {
        return false;
    }
    return trimmed.startsWith('mongodb://') || trimmed.startsWith('mongodb+srv://');
}

function resolveDbConfig(overrideModeOrUri) {
    const raw = overrideModeOrUri ?? process.env.DB_CONNECT ?? '';

    if (raw === 'memory') {
        return {
            mode: 'in-memory',
            uri: null,
            dbName: DEFAULT_DB_NAME,
            dataDir: null,
        };
    }

    if (isRealMongoUri(raw)) {
        return {
            mode: 'remote',
            uri: raw.trim(),
            dbName: process.env.DB_NAME || DEFAULT_DB_NAME,
            dataDir: null,
        };
    }

    return {
        mode: 'persistent-local',
        uri: null,
        dbName: process.env.DB_NAME || DEFAULT_DB_NAME,
        dataDir: DATA_DIR,
    };
}

module.exports = {
    BACKEND_DIR,
    DATA_DIR,
    BACKUPS_DIR,
    DEFAULT_DB_NAME,
    loadBackendModule,
    isRealMongoUri,
    resolveDbConfig,
};
