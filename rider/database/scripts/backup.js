const fs = require('fs');
const path = require('path');
const { BACKUPS_DIR } = require('../config');
const { startDatabase, stopDatabase } = require('../engine');
const { models } = require('../indexes');

(async () => {
    try {
        await startDatabase();
        fs.mkdirSync(BACKUPS_DIR, { recursive: true });

        const [users, captains, rides] = await Promise.all([
            models.userModel.find({}, { password: 0 }).lean(),
            models.captainModel.find({}, { password: 0 }).lean(),
            models.rideModel.find({}, { otp: 0 }).lean(),
        ]);

        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const outPath = path.join(BACKUPS_DIR, `snapshot-${stamp}.json`);
        fs.writeFileSync(
            outPath,
            JSON.stringify(
                {
                    exportedAt: new Date().toISOString(),
                    counts: { users: users.length, captains: captains.length, rides: rides.length },
                    users,
                    captains,
                    rides,
                },
                null,
                2
            )
        );
        console.log(`[DB Backup] Saved snapshot to ${outPath}`);
    } catch (err) {
        console.error('[DB Backup] Error:', err);
        process.exitCode = 1;
    } finally {
        await stopDatabase();
    }
})();
