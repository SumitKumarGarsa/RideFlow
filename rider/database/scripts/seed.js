const { startDatabase, stopDatabase } = require('../engine');
const { ensureIndexes } = require('../indexes');
const { seedDatabase } = require('../seedRunner');

(async () => {
    try {
        await startDatabase();
        await ensureIndexes();
        const result = await seedDatabase();
        console.log('[DB Seed] Complete:', result);
    } catch (err) {
        console.error('[DB Seed] Error:', err);
        process.exitCode = 1;
    } finally {
        await stopDatabase();
    }
})();
