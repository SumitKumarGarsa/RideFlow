const GpsLocation = require('../../models/mongo/gpsLocation.model');
const CaptainLiveState = require('../../models/mongo/captainLiveState.model');
const RideMessage = require('../../models/mongo/rideMessage.model');
const AuditLog = require('../../models/mongo/auditLog.model');

async function recordGpsPing({ captainId, rideId = null, ltd, lng, heading = 0, accuracyM = null, updatedAt = new Date(), vehicle = null, status = null, firstname = null, rating = null }) {
    const capKey = String(captainId);
    const point = { type: 'Point', coordinates: [lng, ltd] };

    // 1. Append to rolling time-series GPS trail in MongoDB (7-day TTL)
    await GpsLocation.create({
        captainId: capKey,
        rideId: rideId ? String(rideId) : null,
        location: { ltd, lng },
        geoLocation: point,
        heading,
        accuracyM,
        recordedAt: updatedAt,
    });

    // 2. Upsert fast geospatial snapshot for nearby radius lookup
    const update = {
        location: { ltd, lng, heading, accuracyM, updatedAt },
        geoLocation: point,
    };
    if (vehicle) update.vehicle = vehicle;
    if (status) update.status = status;
    if (firstname !== null) update.firstname = firstname;
    if (rating !== null) update.rating = rating;

    await CaptainLiveState.findOneAndUpdate(
        { captainId: capKey },
        { $set: update },
        { upsert: true, new: true }
    );
}

async function syncCaptainSnapshot(captain) {
    if (!captain?._id) return;
    const capKey = String(captain._id);
    const update = {
        firstname: captain.fullname?.firstname || '',
        status: captain.status || 'inactive',
        rating: Number(captain.rating || 0),
        vehicle: captain.vehicle || {},
        socketId: captain.socketId ?? null,
    };
    if (captain.location?.ltd != null && captain.location?.lng != null) {
        update.location = captain.location;
        update.geoLocation = {
            type: 'Point',
            coordinates: [captain.location.lng, captain.location.ltd],
        };
    }
    await CaptainLiveState.findOneAndUpdate(
        { captainId: capKey },
        { $set: update },
        { upsert: true }
    );
}

async function getCaptainSnapshot(captainId) {
    if (!captainId) return null;
    return CaptainLiveState.findOne({ captainId: String(captainId) }).lean();
}

async function getCaptainsInRadius(ltd, lng, radiusKm = 12) {
    return CaptainLiveState.find({
        status: 'active',
        geoLocation: {
            $near: {
                $geometry: { type: 'Point', coordinates: [Number(lng), Number(ltd)] },
                $maxDistance: radiusKm * 1000,
            },
        },
    })
        .limit(30)
        .lean();
}

async function appendChatMessage({ rideId, sender, text }) {
    const msg = {
        id: `msg-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        sender,
        text: String(text).trim().slice(0, 400),
        time: new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }),
    };
    await RideMessage.create({ rideId: String(rideId), ...msg });
    return msg;
}

async function getChatMessages(rideId, limit = 200) {
    if (!rideId) return [];
    const rows = await RideMessage.find({ rideId: String(rideId) })
        .sort({ createdAt: 1 })
        .limit(limit)
        .lean();
    return rows.map((r) => ({ id: r.id, sender: r.sender, text: r.text, time: r.time }));
}

async function logAudit({ rideId = null, eventType, actorRole = 'system', actorId = null, payload = {} }) {
    try {
        await AuditLog.create({
            rideId: rideId ? String(rideId) : null,
            eventType,
            actorRole,
            actorId: actorId ? String(actorId) : null,
            payload,
        });
    } catch (err) {
        console.warn('[AuditLog] Write warning:', err.message);
    }
}

async function getAuditCount(rideId, eventType) {
    return AuditLog.countDocuments({ rideId: String(rideId), eventType });
}

async function getMongoCounts() {
    const [gpsLogs, liveCaptains, chatMessages, auditLogs] = await Promise.all([
        GpsLocation.countDocuments(),
        CaptainLiveState.countDocuments(),
        RideMessage.countDocuments(),
        AuditLog.countDocuments(),
    ]);
    return { gpsLogs, liveCaptains, chatMessages, auditLogs };
}

module.exports = {
    recordGpsPing,
    syncCaptainSnapshot,
    getCaptainSnapshot,
    getCaptainsInRadius,
    appendChatMessage,
    getChatMessages,
    logAudit,
    getAuditCount,
    getMongoCounts,
};
