const path = require('path');

async function main() {
    const apiBase = process.env.API_BASE_URL || 'http://localhost:4000';
    try {
        const res = await fetch(`${apiBase}/rides/captains-nearby`);
        if (res.ok) {
            const data = await res.json();
            console.log(`=== RideFlow Driver Fleet (Live API @ ${apiBase}) ===`);
            console.log(`Active Captains: ${data.captains.length}`);
            for (const c of data.captains) {
                console.log(
                    `  - ${c.fullname.firstname} ${c.fullname.lastname} | ${c.vehicle.vehicleType.toUpperCase()} (${c.vehicle.plate}) | ${c.rating}★ | ${c.trips} trips | [${c.location?.ltd?.toFixed(4)}, ${c.location?.lng?.toFixed(4)}]`
                );
            }
            return;
        }
    } catch {
        // Backend offline — fallback to offline DB read
    }

    const dbEngine = require(path.resolve(__dirname, '../../../rider/database/engine'));
    const { models } = require(path.resolve(__dirname, '../../../rider/database/indexes'));
    try {
        await dbEngine.startDatabase();
        const captains = await models.captainModel.find({}, { password: 0 }).lean();
        console.log(`=== RideFlow Driver Fleet (Direct DB) ===`);
        console.log(`Total Captains: ${captains.length}`);
        for (const c of captains) {
            console.log(`  - ${c.fullname.firstname} ${c.fullname.lastname} [${c.status}] | ${c.vehicle.vehicleType} (${c.vehicle.plate}) | ${c.trips} trips`);
        }
    } finally {
        await dbEngine.stopDatabase();
    }
}

main().catch((err) => {
    console.error('Driver stats error:', err);
    process.exit(1);
});
