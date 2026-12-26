const { startDatabase, stopDatabase, mongoose } = require('../engine');
const { startPostgres, stopPostgres, query } = require('../pgEngine');

(async () => {
    try {
        await Promise.all([startPostgres(), startDatabase()]);

        // 1. Wipe all PostgreSQL ACID tables cleanly
        await query(`
            TRUNCATE TABLE wallet_transactions, captain_payouts, rides, revoked_tokens, captains, users
            RESTART IDENTITY CASCADE
        `);
        console.log('[PG Reset] Cleared all tables (users, captains, rides, wallet_transactions, captain_payouts, revoked_tokens = 0)');

        // 2. Wipe all MongoDB stream & audit collections (and any old legacy collections)
        const db = mongoose.connection.db;
        const collections = await db.listCollections().toArray();
        for (const col of collections) {
            if (!col.name.startsWith('system.')) {
                await db.collection(col.name).deleteMany({});
            }
        }
        console.log(`[Mongo Reset] Cleared ${collections.length} collections`);
    } catch (err) {
        console.error('[DB Reset] Error:', err);
        process.exitCode = 1;
    } finally {
        await Promise.allSettled([stopPostgres(), stopDatabase()]);
    }
})();
