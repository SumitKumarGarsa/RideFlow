const fs = require('fs');
const os = require('os');
const path = require('path');
const { loadBackendModule } = require('./config');
const { ensurePgSchema } = require('./pgSchema');

const PG_DATA_DIR = path.resolve(__dirname, './pgdata');
const DEFAULT_PG_DB = process.env.PG_DATABASE || 'rideflow';
const DEFAULT_PG_USER = process.env.PG_USER || 'rideflow';
const DEFAULT_PG_PASS = process.env.PG_PASSWORD || 'rideflow_local_dev';

let activePgServer = null;
let activePool = null;
let activeTempDir = null;
let activePgMeta = { mode: 'disconnected', dbName: null, dataDir: null, port: null };

function isRealPostgresUrl(url) {
    if (!url || typeof url !== 'string') return false;
    const trimmed = url.trim();
    if (!trimmed) return false;
    if (trimmed.includes('<password>') || trimmed.includes('your_')) return false;
    return trimmed.startsWith('postgres://') || trimmed.startsWith('postgresql://');
}

function resolvePgConfig(overrideModeOrUrl) {
    const raw = overrideModeOrUrl ?? process.env.DATABASE_URL ?? '';
    if (raw === 'memory' || raw === 'temp') {
        return { mode: 'ephemeral-local', url: null, dbName: DEFAULT_PG_DB, dataDir: null };
    }
    if (isRealPostgresUrl(raw)) {
        return { mode: 'remote', url: raw.trim(), dbName: DEFAULT_PG_DB, dataDir: null };
    }
    return { mode: 'persistent-local', url: null, dbName: DEFAULT_PG_DB, dataDir: PG_DATA_DIR };
}

async function startPostgres(overrideModeOrUrl) {
    if (activePool) {
        return activePgMeta;
    }

    const { Pool } = loadBackendModule('pg');
    const cfg = resolvePgConfig(overrideModeOrUrl);
    let connectionConfig;
    let port = null;

    if (cfg.mode === 'remote') {
        connectionConfig = { connectionString: cfg.url, max: 15 };
        activePgMeta = { mode: 'remote', dbName: cfg.dbName, dataDir: null, port: null };
    } else {
        const EmbeddedPostgresModule = loadBackendModule('embedded-postgres');
        const EmbeddedPostgres = EmbeddedPostgresModule.default || EmbeddedPostgresModule;

        const isTemp = cfg.mode === 'ephemeral-local';
        const dataDir = isTemp
            ? fs.mkdtempSync(path.join(os.tmpdir(), 'rideflow-pg-'))
            : cfg.dataDir;
        if (isTemp) activeTempDir = dataDir;
        else fs.mkdirSync(dataDir, { recursive: true });

        port = isTemp
            ? 5500 + Math.floor(Math.random() * 1400)
            : Number(process.env.LOCAL_PG_PORT || 5433);

        console.log(`[PG] Starting ${cfg.mode} PostgreSQL at ${dataDir} (port ${port})`);
        activePgServer = new EmbeddedPostgres({
            databaseDir: dataDir,
            user: DEFAULT_PG_USER,
            password: DEFAULT_PG_PASS,
            port,
            persistent: !isTemp,
            initdbFlags: ['--encoding=UTF8', '--locale=C'],
            onLog: () => {},
            onError: (msg) => {
                const s = String(msg || '');
                if (s.toLowerCase().includes('fatal')) console.error('[PG]', s.trim());
            },
        });

        const pgVersionFile = path.join(dataDir, 'PG_VERSION');
        const pgConfFile = path.join(dataDir, 'postgresql.conf');
        const initialized =
            fs.existsSync(pgVersionFile) &&
            fs.existsSync(pgConfFile) &&
            fs.statSync(pgConfFile).size > 0;
        if (!initialized) {
            if (fs.existsSync(dataDir)) {
                fs.rmSync(dataDir, { recursive: true, force: true });
                fs.mkdirSync(dataDir, { recursive: true });
            }
            await activePgServer.initialise();
        }
        await activePgServer.start();

        // Create database if it does not exist yet
        const adminClient = activePgServer.getPgClient('postgres');
        await adminClient.connect();
        try {
            if (!/^[a-zA-Z0-9_]{1,63}$/.test(cfg.dbName)) {
                throw new Error('Invalid PostgreSQL database identifier');
            }
            const exists = await adminClient.query('SELECT 1 FROM pg_database WHERE datname = $1', [cfg.dbName]);
            if (exists.rowCount === 0) {
                await adminClient.query(`CREATE DATABASE "${cfg.dbName}"`);
            }
        } finally {
            await adminClient.end();
        }

        connectionConfig = {
            host: '127.0.0.1',
            port,
            user: DEFAULT_PG_USER,
            password: DEFAULT_PG_PASS,
            database: cfg.dbName,
            max: 15,
        };
        activePgMeta = { mode: cfg.mode, dbName: cfg.dbName, dataDir: isTemp ? null : dataDir, port };
    }

    activePool = new Pool(connectionConfig);
    await activePool.query('SELECT 1');
    await ensurePgSchema(activePool);

    console.log(`[PG] Connected (${activePgMeta.mode}) -> database "${activePgMeta.dbName}"`);
    return activePgMeta;
}

function getPool() {
    if (!activePool) {
        throw new Error('PostgreSQL pool is not initialized. Call startPostgres() first.');
    }
    return activePool;
}

async function query(text, params = []) {
    return getPool().query(text, params);
}

async function withTransaction(fn) {
    const client = await getPool().connect();
    try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    } finally {
        client.release();
    }
}

async function stopPostgres() {
    try {
        if (activePool) {
            await activePool.end();
            activePool = null;
        }
    } catch (err) {
        console.warn('[PG] Pool close warning:', err.message);
    } finally {
        if (activePgServer) {
            try {
                await activePgServer.stop();
            } catch (err) {
                console.warn('[PG] Server stop warning:', err.message);
            }
            activePgServer = null;
        }
        if (activeTempDir) {
            try {
                fs.rmSync(activeTempDir, { recursive: true, force: true });
            } catch {
                // ignore temp cleanup lock
            }
            activeTempDir = null;
        }
        activePgMeta = { mode: 'disconnected', dbName: null, dataDir: null, port: null };
    }
}

function getPgMeta() {
    return {
        ...activePgMeta,
        connected: Boolean(activePool),
    };
}

module.exports = {
    PG_DATA_DIR,
    startPostgres,
    stopPostgres,
    getPool,
    query,
    withTransaction,
    getPgMeta,
    isRealPostgresUrl,
    resolvePgConfig,
};
