const { startDatabase, stopDatabase, getDbMeta, mongoose } = require('../engine');
const { startPostgres, stopPostgres, getPgMeta, query } = require('../pgEngine');

(async () => {
    try {
        await Promise.all([startPostgres(), startDatabase()]);
        const pgMeta = getPgMeta();
        const mongoMeta = getDbMeta();

        const [pgCountsRes, usersRes, ridesRes] = await Promise.all([
            query(`
                SELECT
                    (SELECT COUNT(*)::int FROM users) AS users,
                    (SELECT COUNT(*)::int FROM captains) AS captains,
                    (SELECT COUNT(*)::int FROM rides) AS rides,
                    (SELECT COUNT(*)::int FROM wallet_transactions) AS wallet_tx,
                    (SELECT COUNT(*)::int FROM captain_payouts) AS payouts,
                    (SELECT COUNT(*)::int FROM revoked_tokens) AS revoked_tokens
            `),
            query('SELECT firstname, lastname, email, wallet_balance, pay_later_used, pay_later_limit FROM users ORDER BY created_at DESC LIMIT 10'),
            query('SELECT ride_code, id, status, category, vehicle_type, pickup, destination, fare FROM rides ORDER BY created_at DESC LIMIT 6'),
        ]);

        const db = mongoose.connection.db;
        const colNames = ['gps_locations', 'captain_live_state', 'ride_messages', 'audit_logs'];
        const mongoStats = {};
        for (const name of colNames) {
            try {
                mongoStats[name] = await db.collection(name).countDocuments();
            } catch {
                mongoStats[name] = 0;
            }
        }

        const c = pgCountsRes.rows[0];
        console.log('=== RideFlow Hybrid Database Stats ===');
        console.log(`PostgreSQL (${pgMeta.mode}): ${pgMeta.dbName} | users=${c.users} captains=${c.captains} rides=${c.rides} wallet_tx=${c.wallet_tx} payouts=${c.payouts} revoked_tokens=${c.revoked_tokens}`);
        console.log(`MongoDB (${mongoMeta.mode}): ${mongoMeta.dbName} | gps_locations=${mongoStats.gps_locations} live_captains=${mongoStats.captain_live_state} chat_messages=${mongoStats.ride_messages} audit_logs=${mongoStats.audit_logs}`);

        if (usersRes.rows.length) {
            console.log('\nYatris:');
            usersRes.rows.forEach((u) => {
                console.log(`  - ${u.firstname} ${u.lastname} <${u.email}> | Wallet: ₹${u.wallet_balance} | PayLater: ₹${u.pay_later_used}/${u.pay_later_limit}`);
            });
        }
        if (ridesRes.rows.length) {
            console.log('\nRecent Rides:');
            ridesRes.rows.forEach((r) => {
                console.log(`  - ${r.ride_code || r.id} [${r.status}] ${r.category}/${r.vehicle_type} | ${r.pickup} -> ${r.destination} | ₹${r.fare}`);
            });
        }
    } catch (err) {
        console.error('[DB Stats] Error:', err);
        process.exitCode = 1;
    } finally {
        await Promise.allSettled([stopPostgres(), stopDatabase()]);
    }
})();
