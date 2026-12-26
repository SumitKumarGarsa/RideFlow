const socketIo = require('socket.io');
const jwt = require('jsonwebtoken');
const userModel = require('./models/user.model');
const captainModel = require('./models/captain.model');
const rideModel = require('./models/ride.model');
const blacklistTokenModel = require('./models/blacklistToken.model');
const { canonicalVehicleType } = require('./utils/vehicleTypes');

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

function extractSocketToken(socket) {
    const authToken = socket.handshake.auth?.token;
    if (authToken && typeof authToken === 'string') {
        return authToken.replace(/^Bearer\s+/i, '').trim();
    }
    const header = socket.handshake.headers?.authorization;
    if (header && header.startsWith('Bearer ')) {
        return header.slice(7).trim();
    }
    const cookieHeader = socket.handshake.headers?.cookie || '';
    const match = cookieHeader.match(/(?:^|;\s*)token=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : null;
}

async function resolveCallPeer(rideId, socket) {
    if (!rideId || !socket.authUser) {
        return { error: 'Invalid call request' };
    }
    const ride = await rideModel
        .findById(rideId)
        .populate('user')
        .populate('captain');
    if (!ride) return { error: 'Ride not found' };
    if (!['accepted', 'arrived', 'ongoing'].includes(ride.status)) {
        return { error: 'Calling is only available during an active ride' };
    }

    const userId = String(ride.user?._id || '');
    const capId = String(ride.captain?._id || '');
    const callerId = socket.authUser.id;
    const callerRole = socket.authUser.role;

    if (callerRole === 'user' && callerId === userId) {
        const capRoom = `captain:${capId}`;
        const hasOnline = Boolean(ride.captain?.socketId || io?.sockets?.adapter?.rooms?.get(capRoom)?.size);
        if (!hasOnline) return { error: 'Captain is currently offline' };
        const fromName = `${ride.user.fullname?.firstname || ''} ${ride.user.fullname?.lastname || ''}`.trim() || 'Rider';
        return { targetRoom: capRoom, targetSocketId: ride.captain?.socketId, fromRole: 'rider', fromName };
    }
    if (callerRole === 'captain' && callerId === capId) {
        const userRoom = `user:${userId}`;
        const hasOnline = Boolean(ride.user?.socketId || io?.sockets?.adapter?.rooms?.get(userRoom)?.size);
        if (!hasOnline) return { error: 'Rider is currently offline' };
        const fromName = `${ride.captain.fullname?.firstname || ''} ${ride.captain.fullname?.lastname || ''}`.trim() || 'Captain';
        return { targetRoom: userRoom, targetSocketId: ride.user?.socketId, fromRole: 'captain', fromName };
    }
    return { error: 'Not authorized for this ride call' };
}

const gpsLogThrottle = new Map();
const lastHeadingByCaptain = new Map();

function isValidCoordPair(lat, lng) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
    if (lat === 0 && lng === 0) return false; // reject Null Island emulator/browser glitches
    return true;
}

async function broadcastCaptainLocation({
    captainId,
    rideDoc = null,
    ltd,
    lng,
    heading = null,
    accuracy = null,
    progress = null,
    speedKmh = 28,
}) {
    const latNum = Number(ltd);
    const lngNum = Number(lng);
    if (!captainId || !isValidCoordPair(latNum, lngNum)) {
        return null;
    }

    const capKey = String(captainId);
    const prevCaptain = await captainModel.findById(captainId).lean();
    const prevCoords =
        prevCaptain?.location?.ltd != null && prevCaptain?.location?.lng != null
            ? [prevCaptain.location.ltd, prevCaptain.location.lng]
            : null;
    const movedKm = prevCoords ? computeDistanceKm(prevCoords, [latNum, lngNum]) : 0;
    const cachedHeading =
        lastHeadingByCaptain.get(capKey) ??
        (Number.isFinite(prevCaptain?.location?.heading) ? prevCaptain.location.heading : 0);
    const resolvedHeading =
        heading != null && Number.isFinite(Number(heading)) && Number(heading) > 0
            ? Math.round(Number(heading))
            : movedKm > 0.002
            ? Math.round(computeBearing(prevCoords, [latNum, lngNum]))
            : cachedHeading;
    lastHeadingByCaptain.set(capKey, resolvedHeading);

    const accNum = accuracy != null && Number.isFinite(Number(accuracy)) ? Math.round(Number(accuracy)) : null;
    const nowMs = Date.now();

    await captainModel.findByIdAndUpdate(captainId, {
        location: {
            ltd: latNum,
            lng: lngNum,
            heading: resolvedHeading,
            accuracyM: accNum,
            updatedAt: new Date(nowMs),
        },
        geoLocation: {
            type: 'Point',
            coordinates: [lngNum, latNum], // GeoJSON expects [lng, ltd]
        },
    });

    // Always broadcast live fleet marker movement to connected riders (even before a ride is booked)
    if (io) {
        io.emit('captain-moved', {
            captainId: capKey,
            location: { ltd: latNum, lng: lngNum },
            heading: resolvedHeading,
            accuracyM: accNum,
            vehicleType: prevCaptain?.vehicle?.vehicleType || 'go',
            updatedAt: nowMs,
        });
    }

    const lastLog = gpsLogThrottle.get(capKey) || 0;
    if (nowMs - lastLog > 10000) {
        gpsLogThrottle.set(capKey, nowMs);
        console.log(`[GPS] captain:${capKey.slice(-5)} -> ${latNum.toFixed(5)},${lngNum.toFixed(5)} (moved ${Math.round(movedKm * 1000)}m${accNum != null ? `, ±${accNum}m` : ''})`);
    }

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

    const rawDistKm =
        targetCoords?.length === 2
            ? computeDistanceKm([latNum, lngNum], targetCoords)
            : null;
    const distKm = rawDistKm != null ? Number(rawDistKm.toFixed(2)) : null;
    const distanceM = rawDistKm != null ? Math.round(rawDistKm * 1000) : null;
    const etaMin = rawDistKm != null ? Math.max(0, Math.ceil((rawDistKm * 1.25 / speedKmh) * 60)) : null;

    const payload = {
        rideId: String(activeRide._id),
        captainId: String(captainId),
        location: { ltd: latNum, lng: lngNum },
        heading: resolvedHeading,
        distanceKm: distKm,
        distanceM,
        accuracyM: accNum,
        etaMin,
        progress: progress != null ? Number(progress.toFixed(3)) : null,
        updatedAt: nowMs,
    };

    if (io) {
        const riderId = String(activeRide.user._id || activeRide.user);
        io.to(`user:${riderId}`).emit('captain-location-update', payload);
    }

    return payload;
}

const LOCAL_LAN_ORIGIN_RE = /^https?:\/\/(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$/;

function initializeSocket(server) {
    if (io) return io;
    const allowedOrigins = [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:5174',
        'http://127.0.0.1:5174',
        'http://localhost:4173',
        'http://localhost:4174',
        process.env.FRONTEND_URL,
        process.env.DRIVER_FRONTEND_URL,
    ].filter(Boolean);

    io = socketIo(server, {
        cors: {
            origin: (origin, callback) => {
                if (!origin || allowedOrigins.includes(origin) || LOCAL_LAN_ORIGIN_RE.test(origin)) {
                    return callback(null, true);
                }
                return callback(new Error(`Origin ${origin} not allowed by Socket CORS`));
            },
            methods: ['GET', 'POST', 'PATCH'],
            credentials: true,
        },
    });

    // Strict JWT handshake verification — zero unauthenticated socket hijacking
    io.use(async (socket, next) => {
        try {
            const token = extractSocketToken(socket);
            if (!token) {
                return next(new Error('Unauthorized: missing socket token'));
            }
            const blacklisted = await blacklistTokenModel.findOne({ token });
            if (blacklisted) {
                return next(new Error('Unauthorized: token revoked'));
            }
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            const role = decoded.role === 'captain' ? 'captain' : 'user';
            if (role === 'captain') {
                const cap = await captainModel.findById(decoded._id).select('_id');
                if (!cap) return next(new Error('Unauthorized: captain not found'));
            } else {
                const usr = await userModel.findById(decoded._id).select('_id');
                if (!usr) return next(new Error('Unauthorized: user not found'));
            }
            socket.authUser = { id: String(decoded._id), role };
            return next();
        } catch {
            return next(new Error('Unauthorized: invalid socket token'));
        }
    });

    io.on('connection', async (socket) => {
        const { id: authId, role: authRole } = socket.authUser;
        console.log(`Client connected: ${socket.id} (${authRole}:${authId.slice(-5)})`);

        const syncPresence = async () => {
            if (authRole === 'user') {
                socket.join(`user:${authId}`);
                await userModel.findByIdAndUpdate(authId, { socketId: socket.id });
            } else {
                socket.join(`captain:${authId}`);
                // Never force an intentionally Offline captain back Online on page reload
                const cap = await captainModel.findByIdAndUpdate(
                    authId,
                    { socketId: socket.id },
                    { new: true }
                );
                for (const room of socket.rooms) {
                    if (room.startsWith('captains-type:')) socket.leave(room);
                }
                if (cap?.status === 'active') {
                    socket.join('captains-online');
                    const vType = canonicalVehicleType(cap.vehicle?.vehicleType);
                    if (vType) socket.join(`captains-type:${vType}`);
                    if (cap.location?.ltd != null && cap.location?.lng != null && io && isValidCoordPair(cap.location.ltd, cap.location.lng)) {
                        io.emit('captain-moved', {
                            captainId: String(authId),
                            location: { ltd: cap.location.ltd, lng: cap.location.lng },
                            heading: lastHeadingByCaptain.get(String(authId)) ?? cap.location.heading ?? 0,
                            accuracyM: cap.location.accuracyM ?? null,
                            vehicleType: cap.vehicle?.vehicleType || 'go',
                            updatedAt: Date.now(),
                        });
                    }
                } else {
                    socket.leave('captains-online');
                }
            }
        };

        syncPresence().catch((err) => console.error('Socket presence error:', err.message));

        // Kept for compatibility, but strictly scoped to verified socket.authUser (cannot spoof userId/role)
        socket.on('join', async () => {
            try {
                await syncPresence();
            } catch (err) {
                console.error('Socket join error:', err.message);
            }
        });

        socket.on('update-location-captain', async (data) => {
            try {
                if (authRole !== 'captain') {
                    return socket.emit('error', { message: 'Only captains can broadcast GPS location' });
                }
                const { location, heading, accuracy, progress } = data || {};
                const ltd = Number(location?.ltd);
                const lng = Number(location?.lng);

                if (!Number.isFinite(ltd) || !Number.isFinite(lng)) {
                    return socket.emit('error', { message: 'Invalid location data' });
                }

                await broadcastCaptainLocation({
                    captainId: authId,
                    ltd,
                    lng,
                    heading,
                    accuracy,
                    progress,
                });
            } catch (err) {
                console.error('Socket location update error:', err.message);
            }
        });

        // Real peer-to-peer WebRTC masked audio call signalling (strictly restricted to ride participants)
        socket.on('call:offer', async ({ rideId, sdp } = {}) => {
            try {
                const peer = await resolveCallPeer(rideId, socket);
                if (peer.error) return socket.emit('call:error', { rideId, message: peer.error });
                io.to(peer.targetRoom || peer.targetSocketId).emit('call:incoming', {
                    rideId,
                    sdp,
                    fromRole: peer.fromRole,
                    fromName: peer.fromName,
                });
            } catch (err) {
                socket.emit('call:error', { rideId, message: err.message });
            }
        });

        socket.on('call:answer', async ({ rideId, sdp } = {}) => {
            try {
                const peer = await resolveCallPeer(rideId, socket);
                if (peer.error) return socket.emit('call:error', { rideId, message: peer.error });
                io.to(peer.targetRoom || peer.targetSocketId).emit('call:answered', {
                    rideId,
                    sdp,
                    fromRole: peer.fromRole,
                });
            } catch (err) {
                socket.emit('call:error', { rideId, message: err.message });
            }
        });

        socket.on('call:ice-candidate', async ({ rideId, candidate } = {}) => {
            try {
                const peer = await resolveCallPeer(rideId, socket);
                if (peer.error || !candidate) return;
                io.to(peer.targetRoom || peer.targetSocketId).emit('call:ice-candidate', {
                    rideId,
                    candidate,
                    fromRole: peer.fromRole,
                });
            } catch {
                // ignore late ICE candidates
            }
        });

        socket.on('call:reject', async ({ rideId, reason = 'Declined' } = {}) => {
            try {
                const peer = await resolveCallPeer(rideId, socket);
                if (peer.error) return;
                io.to(peer.targetRoom || peer.targetSocketId).emit('call:rejected', {
                    rideId,
                    reason,
                    fromRole: peer.fromRole,
                });
            } catch {
                // ignore
            }
        });

        socket.on('call:hangup', async ({ rideId } = {}) => {
            try {
                const peer = await resolveCallPeer(rideId, socket);
                if (peer.error) return;
                io.to(peer.targetRoom || peer.targetSocketId).emit('call:ended', {
                    rideId,
                    fromRole: peer.fromRole,
                });
            } catch {
                // ignore
            }
        });

        socket.on('call:recording-state', async ({ rideId, recording } = {}) => {
            try {
                const peer = await resolveCallPeer(rideId, socket);
                if (peer.error) return;
                io.to(peer.targetRoom || peer.targetSocketId).emit('call:recording-state', {
                    rideId,
                    recording: Boolean(recording),
                    fromRole: peer.fromRole,
                    fromName: peer.fromName,
                });
            } catch {
                // ignore
            }
        });

        socket.on('disconnect', async () => {
            try {
                if (authRole === 'user') {
                    await userModel.findOneAndUpdate({ _id: authId, socketId: socket.id }, { socketId: null });
                } else {
                    const remaining = io?.sockets?.adapter?.rooms?.get(`captain:${authId}`)?.size || 0;
                    if (remaining === 0) {
                        const cap = await captainModel.findOneAndUpdate(
                            { _id: authId, socketId: socket.id },
                            { socketId: null },
                            { new: true }
                        );
                        if (cap && io) {
                            io.emit('captain-disconnected', { captainId: String(cap._id) });
                        }
                    }
                }
            } catch (err) {
                console.error('Socket disconnect cleanup error:', err.message);
            }
            console.log(`Client disconnected: ${socket.id}`);
        });
    });
    return io;
}

const sendMessageToSocketId = (socketId, messageObject) => {
    if (!io || !socketId || !messageObject?.event) return;
    io.to(socketId).emit(messageObject.event, messageObject.data);
};

const sendToUser = (userId, event, data) => {
    if (!io || !userId || !event) return;
    io.to(`user:${String(userId)}`).emit(event, data);
};

const sendToCaptain = (captainId, event, data) => {
    if (!io || !captainId || !event) return;
    io.to(`captain:${String(captainId)}`).emit(event, data);
};

const broadcastToCaptains = (event, data) => {
    if (!io || !event) return;
    io.to('captains-online').emit(event, data);
};

const broadcastToCaptainsOfType = (vehicleType, event, data) => {
    if (!io || !event) return;
    const vType = canonicalVehicleType(vehicleType);
    if (!vType) return;
    io.to(`captains-type:${vType}`).emit(event, data);
};

const syncCaptainVehicleRoom = (captainId, vehicleType) => {
    if (!io || !captainId) return;
    const vType = canonicalVehicleType(vehicleType);
    for (const [, s] of io.sockets.sockets) {
        if (s.authUser?.role === 'captain' && s.authUser.id === String(captainId)) {
            for (const room of s.rooms) {
                if (room.startsWith('captains-type:')) s.leave(room);
            }
            if (vType && s.rooms.has('captains-online')) s.join(`captains-type:${vType}`);
        }
    }
};

const syncCaptainStatusRooms = (captainId, status, vehicleType, location = null) => {
    if (!io || !captainId) return;
    const vType = canonicalVehicleType(vehicleType);
    for (const [, s] of io.sockets.sockets) {
        if (s.authUser?.role === 'captain' && s.authUser.id === String(captainId)) {
            for (const room of s.rooms) {
                if (room.startsWith('captains-type:')) s.leave(room);
            }
            if (status === 'active') {
                s.join('captains-online');
                if (vType) s.join(`captains-type:${vType}`);
            } else {
                s.leave('captains-online');
            }
        }
    }
    if (status === 'active' && location?.ltd != null && location?.lng != null && isValidCoordPair(location.ltd, location.lng)) {
        io.emit('captain-moved', {
            captainId: String(captainId),
            location: { ltd: location.ltd, lng: location.lng },
            heading: lastHeadingByCaptain.get(String(captainId)) ?? location.heading ?? 0,
            accuracyM: location.accuracyM ?? null,
            vehicleType: vehicleType || 'go',
            updatedAt: Date.now(),
        });
    } else if (status !== 'active') {
        io.emit('captain-disconnected', { captainId: String(captainId) });
    }
};

module.exports = {
    initializeSocket,
    sendMessageToSocketId,
    sendToUser,
    sendToCaptain,
    broadcastToCaptains,
    broadcastToCaptainsOfType,
    syncCaptainVehicleRoom,
    syncCaptainStatusRooms,
    broadcastCaptainLocation,
    isValidCoordPair,
    computeBearing,
    computeDistanceKm,
};
