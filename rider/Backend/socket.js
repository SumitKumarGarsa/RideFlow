const socketIo = require('socket.io');
const userModel = require('./models/user.model');
const captainModel = require('./models/captain.model');
const rideModel = require('./models/ride.model');

let io;

function toRad(deg) {
    return (deg * Math.PI) / 180;
}

function toDeg(rad) {
    return (rad * 180) / Math.PI;
}

function computeBearing(from, to) {
    if (!from || !to) return 0;
    const lat1 = toRad(from[0]);
    const lat2 = toRad(to[0]);
    const dLng = toRad(to[1] - from[1]);
    const y = Math.sin(dLng) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function computeDistanceKm(from, to) {
    if (!from || !to) return 0;
    const R = 6371;
    const dLat = toRad(to[0] - from[0]);
    const dLng = toRad(to[1] - from[1]);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(from[0])) * Math.cos(toRad(to[0])) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(a));
}

async function broadcastCaptainLocation({
    captainId,
    rideDoc = null,
    ltd,
    lng,
    heading = null,
    progress = null,
    speedKmh = 28,
}) {
    const latNum = Number(ltd);
    const lngNum = Number(lng);
    if (!captainId || !Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
        return null;
    }

    const prevCaptain = await captainModel.findById(captainId).lean();
    const prevCoords =
        prevCaptain?.location?.ltd != null && prevCaptain?.location?.lng != null
            ? [prevCaptain.location.ltd, prevCaptain.location.lng]
            : null;
    const resolvedHeading =
        heading != null
            ? heading
            : prevCoords && computeDistanceKm(prevCoords, [latNum, lngNum]) > 0.005
            ? Math.round(computeBearing(prevCoords, [latNum, lngNum]))
            : 0;

    await captainModel.findByIdAndUpdate(captainId, {
        location: { ltd: latNum, lng: lngNum },
        geoLocation: {
            type: 'Point',
            coordinates: [lngNum, latNum], // GeoJSON expects [lng, ltd]
        },
    });

    const activeRide =
        rideDoc ||
        (await rideModel
            .findOne({
                captain: captainId,
                status: { $in: ['accepted', 'arrived', 'ongoing'] },
            })
            .populate('user'));

    if (!activeRide?.user) return null;

    const targetCoords =
        activeRide.status === 'ongoing'
            ? activeRide.destinationPlace?.coords
            : activeRide.pickupPlace?.coords;

    const distKm =
        targetCoords?.length === 2
            ? Number(computeDistanceKm([latNum, lngNum], targetCoords).toFixed(2))
            : null;
    const etaMin = distKm != null ? Math.max(0, Math.ceil((distKm * 1.25 / speedKmh) * 60)) : null;

    const payload = {
        rideId: String(activeRide._id),
        captainId: String(captainId),
        location: { ltd: latNum, lng: lngNum },
        heading: resolvedHeading,
        distanceKm: distKm,
        etaMin,
        progress: progress != null ? Number(progress.toFixed(3)) : null,
        updatedAt: Date.now(),
    };

    if (io && activeRide.user.socketId) {
        io.to(activeRide.user.socketId).emit('captain-location-update', payload);
    }

    return payload;
}

function initializeSocket(server) {
    io = socketIo(server, {
        cors: {
            origin: [
                'http://localhost:5173',
                'http://127.0.0.1:5173',
                'http://localhost:5174',
                'http://127.0.0.1:5174',
                'http://localhost:4173',
                'http://localhost:4174',
                process.env.FRONTEND_URL,
                process.env.DRIVER_FRONTEND_URL,
            ].filter(Boolean),
            methods: ['GET', 'POST', 'PATCH'],
            credentials: true,
        },
    });

    io.on('connection', (socket) => {
        console.log(`Client connected: ${socket.id}`);

        socket.on('join', async (data) => {
            try {
                if (!data || !data.userId || !data.userType) return;
                const { userId, userType } = data;
                if (userType === 'user') {
                    await userModel.findByIdAndUpdate(userId, { socketId: socket.id });
                } else if (userType === 'captain') {
                    await captainModel.findByIdAndUpdate(userId, {
                        socketId: socket.id,
                        status: 'active',
                    });
                    socket.join('captains-online');
                }
            } catch (err) {
                console.error('Socket join error:', err.message);
            }
        });

        socket.on('update-location-captain', async (data) => {
            try {
                const { userId, location, heading, progress } = data || {};
                const ltd = Number(location?.ltd);
                const lng = Number(location?.lng);

                if (!userId || !Number.isFinite(ltd) || !Number.isFinite(lng)) {
                    return socket.emit('error', { message: 'Invalid location data' });
                }

                await broadcastCaptainLocation({
                    captainId: userId,
                    ltd,
                    lng,
                    heading,
                    progress,
                });
            } catch (err) {
                console.error('Socket location update error:', err.message);
            }
        });

        socket.on('disconnect', async () => {
            try {
                await userModel.findOneAndUpdate({ socketId: socket.id }, { socketId: null });
                const cap = await captainModel.findOneAndUpdate(
                    { socketId: socket.id },
                    { socketId: null },
                    { new: true }
                );
                if (cap && io) {
                    io.emit('captain-disconnected', { captainId: String(cap._id) });
                }
            } catch (err) {
                console.error('Socket disconnect cleanup error:', err.message);
            }
            console.log(`Client disconnected: ${socket.id}`);
        });
    });
}

const sendMessageToSocketId = (socketId, messageObject) => {
    if (!io || !socketId || !messageObject?.event) return;
    io.to(socketId).emit(messageObject.event, messageObject.data);
};

const broadcastToCaptains = (event, data) => {
    if (!io || !event) return;
    io.to('captains-online').emit(event, data);
};

module.exports = {
    initializeSocket,
    sendMessageToSocketId,
    broadcastToCaptains,
    broadcastCaptainLocation,
    computeBearing,
    computeDistanceKm,
};
