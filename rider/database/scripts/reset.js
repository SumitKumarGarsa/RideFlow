const { startDatabase, stopDatabase } = require('../engine');
const { ensureIndexes, models } = require('../indexes');
const { seedDatabase } = require('../seedRunner');

(async () => {
    try {
        await startDatabase();
        await Promise.all([
            models.userModel.deleteMany({}),
            models.captainModel.deleteMany({}),
            models.rideModel.deleteMany({}),
            models.blacklistTokenModel.deleteMany({}),
        ]);
        console.log('[DB Reset] Cleared all collections');
        await ensureIndexes();
        const result = await seedDatabase();
        console.log('[DB Reset] Re-seeded:', result);
    } catch (err) {
        console.error('[DB Reset] Error:', err);
        process.exitCode = 1;
    } finally {
        await stopDatabase();
    }
})();
