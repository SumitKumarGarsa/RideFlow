const { models } = require('./indexes');
const { SEED_RIDER, SEED_CAPTAINS, buildSeedRides } = require('./seeds/seedData');

/**
 * Idempotent seed helper — creates demo rider, 6 verified Delhi NCR captains
 * (one per vehicle category), and 4 sample trips ONLY if they don't already exist.
 * Safe to run on every backend startup without overwriting user changes!
 */
async function seedDatabase({ silent = false } = {}) {
    const { userModel, captainModel, rideModel } = models;

    let rider = await userModel.findOne({ email: SEED_RIDER.email });
    if (!rider) {
        rider = await userModel.findOne().sort({ createdAt: 1 });
    }
    if (!rider) {
        const hashedPassword = await userModel.hashPassword(SEED_RIDER.plainPassword);
        const { plainPassword: _ignored, ...rest } = SEED_RIDER;
        rider = await userModel.create({
            ...rest,
            password: hashedPassword,
        });
        if (!silent) console.log(`[DB Seed] Created demo rider: ${rider.email}`);
    }

    const captainByEmail = {};
    for (const c of SEED_CAPTAINS) {
        let existing = await captainModel.findOne({
            $or: [{ email: c.email }, { 'vehicle.plate': c.vehicle.plate }],
        });
        if (!existing) {
            const hashedPassword = await captainModel.hashPassword(c.plainPassword);
            existing = await captainModel.create({
                fullname: c.fullname,
                email: c.email,
                password: hashedPassword,
                status: c.status,
                rating: c.rating,
                trips: c.trips,
                vehicle: c.vehicle,
                location: { ltd: c.ltd, lng: c.lng },
                geoLocation: {
                    type: 'Point',
                    coordinates: [c.lng, c.ltd],
                },
            });
            if (!silent) console.log(`[DB Seed] Created captain: ${c.fullname.firstname} (${c.vehicle.vehicleType})`);
        }
        captainByEmail[c.email] = existing;
    }

    const seedRides = buildSeedRides(rider._id, captainByEmail);
    let insertedRides = 0;
    for (const r of seedRides) {
        const exists = await rideModel.findOne({ rideCode: r.rideCode });
        if (!exists) {
            await rideModel.create(r);
            insertedRides += 1;
        }
    }
    if (!silent && insertedRides > 0) {
        console.log(`[DB Seed] Inserted ${insertedRides} sample trip record(s)`);
    }

    return {
        riderId: rider._id,
        captainsCount: Object.keys(captainByEmail).length,
        insertedRides,
    };
}

module.exports = { seedDatabase };
