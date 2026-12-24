const path = require('path');
const { startDatabase, stopDatabase, getDbMeta } = require(path.resolve(__dirname, '../../database/engine'));
const { ensureIndexes } = require(path.resolve(__dirname, '../../database/indexes'));
const { seedDatabase } = require(path.resolve(__dirname, '../../database/seedRunner'));

async function connectToDb(overrideModeOrUri, { skipSeed = false } = {}) {
    const meta = await startDatabase(overrideModeOrUri);
    await ensureIndexes();

    // Auto-seed idempotently only for persistent-local / remote dev boots (tests opt out with 'memory')
    if (!skipSeed && meta.mode !== 'in-memory') {
        await seedDatabase();
    }

    return meta;
}

async function disconnectFromDb() {
    await stopDatabase();
}

module.exports = connectToDb;
module.exports.disconnectFromDb = disconnectFromDb;
module.exports.getDbMeta = getDbMeta;
