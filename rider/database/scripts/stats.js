const { startDatabase, stopDatabase, getDbMeta } = require('../engine');
const { models } = require('../indexes');

(async () => {
    try {
        await startDatabase();
        const meta = getDbMeta();
        const [users, captains, rides, blacklisted] = await Promise.all([
            models.userModel.find({}, { password: 0 }).lean(),
            models.captainModel.find({}, { password: 0 }).lean(),
            models.rideModel.find({}, { otp: 0 }).sort({ createdAt: -1 }).lean(),
            models.blacklistTokenModel.countDocuments(),
        ]);

        console.log('=== RideFlow Database Stats ===');
        console.log(`Mode: ${meta.mode} | DB: ${meta.dbName}`);
        if (meta.dataDir) console.log(`Data Dir: ${meta.dataDir}`);
        console.log(`Users: ${users.length} | Captains: ${captains.length} | Rides: ${rides.length} | Blacklisted Tokens: ${blacklisted}`);

        if (users.length) {
            console.log('\nRiders:');
            users.forEach((u) => {
                console.log(`  - ${u.fullname.firstname} ${u.fullname.lastname} <${u.email}> | Wallet: ₹${u.walletBalance} | PayLater: ₹${u.payLaterUsed}/${u.payLaterLimit}`);
            });
        }
        if (rides.length) {
            console.log('\nRecent Rides:');
            rides.slice(0, 6).forEach((r) => {
                console.log(`  - ${r.rideCode || r._id} [${r.status}] ${r.category}/${r.vehicleType} | ${r.pickup} -> ${r.destination} | ₹${r.fare}`);
            });
        }
    } catch (err) {
        console.error('[DB Stats] Error:', err);
        process.exitCode = 1;
    } finally {
        await stopDatabase();
    }
})();
