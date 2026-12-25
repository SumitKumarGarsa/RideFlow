const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { loadBackendModule } = require('../config');
const mongoose = loadBackendModule('mongoose');
const { MongoMemoryServer } = loadBackendModule('mongodb-memory-server');
const { ensureIndexes, models } = require('../indexes');
const { seedDatabase } = require('../seedRunner');

test('WiredTiger data persists across full mongod stop and restart', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rideflow-db-test-'));
    let mongod;

    try {
        // Boot #1: create DB, index, seed, mutate wallet balance, shut down cleanly
        mongod = await MongoMemoryServer.create({
            instance: { dbName: 'rideflow_persist_test', dbPath: tmpDir, storageEngine: 'wiredTiger' },
        });
        await mongoose.connect(mongod.getUri('rideflow_persist_test'), { dbName: 'rideflow_persist_test' });
        await ensureIndexes();
        const seeded1 = await seedDatabase({ silent: true });
        assert.equal(seeded1.captainsCount, 6);
        assert.equal(seeded1.insertedRides, 4);

        // Mutate rider wallet balance
        await models.userModel.findOneAndUpdate(
            { email: 'anurag@rideflow.in' },
            { $inc: { walletBalance: 250 } }
        );

        // Re-running seed must be idempotent (no duplicate rides!)
        const seededAgain = await seedDatabase({ silent: true });
        assert.equal(seededAgain.insertedRides, 0);

        // Flush WiredTiger checkpoint cleanly to disk before shutting down (matches engine.js)
        await mongoose.connection.db.admin().command({ fsync: 1 });
        await mongoose.disconnect();
        await mongod.stop({ doCleanup: false, force: false });

        // Boot #2: re-open the exact same directory on disk!
        mongod = await MongoMemoryServer.create({
            instance: { dbName: 'rideflow_persist_test', dbPath: tmpDir, storageEngine: 'wiredTiger' },
        });
        await mongoose.connect(mongod.getUri('rideflow_persist_test'), { dbName: 'rideflow_persist_test' });

        const rider = await models.userModel.findOne({ email: 'anurag@rideflow.in' });
        const captainsCount = await models.captainModel.countDocuments();
        const ridesCount = await models.rideModel.countDocuments();

        assert.ok(rider, 'rider must survive full database restart');
        assert.equal(rider.walletBalance, 735, 'wallet balance mutation (485 + 250) must persist on disk');
        assert.equal(captainsCount, 6);
        assert.equal(ridesCount, 4);
    } finally {
        if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
        if (mongod) await mongod.stop({ doCleanup: false });
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});
