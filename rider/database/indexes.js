const path = require('path');
const { BACKEND_DIR } = require('./config');

const userModel = require(path.join(BACKEND_DIR, 'models/user.model'));
const captainModel = require(path.join(BACKEND_DIR, 'models/captain.model'));
const rideModel = require(path.join(BACKEND_DIR, 'models/ride.model'));
const blacklistTokenModel = require(path.join(BACKEND_DIR, 'models/blacklistToken.model'));

async function ensureIndexes() {
    // Sync declared schema indexes (unique email/plate/rideCode, 2dsphere geoLocation, TTL blacklist)
    await Promise.all([
        userModel.createIndexes(),
        captainModel.createIndexes(),
        rideModel.createIndexes(),
        blacklistTokenModel.createIndexes(),
    ]);

    // Additional query-optimization compound index for rider history & active lookups
    await rideModel.collection.createIndex({ user: 1, createdAt: -1 });
    await rideModel.collection.createIndex({ user: 1, status: 1 });
    await rideModel.collection.createIndex({ captain: 1, status: 1 });

    console.log('[DB] Indexes verified');
}

module.exports = {
    ensureIndexes,
    models: {
        userModel,
        captainModel,
        rideModel,
        blacklistTokenModel,
    },
};
