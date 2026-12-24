const socketIo = require('socket.io');
const userModel = require('./models/user.model');
const captainModel = require('./models/captain.model');
const rideModel = require('./models/ride.model');

let io;

function initializeSocket(server) {
    io = socketIo(server, {
        cors: {
            origin: [
                'http://localhost:5173',
                'http://127.0.0.1:5173',
                'http://localhost:4173',
                process.env.FRONTEND_URL,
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
                }
            } catch (err) {
                console.error('Socket join error:', err.message);
            }
        });

        socket.on('update-location-captain', async (data) => {
            try {
                const { userId, location } = data || {};
                const ltd = Number(location?.ltd);
                const lng = Number(location?.lng);

                if (!userId || !Number.isFinite(ltd) || !Number.isFinite(lng)) {
                    return socket.emit('error', { message: 'Invalid location data' });
                }

                await captainModel.findByIdAndUpdate(userId, {
                    location: { ltd, lng },
                    geoLocation: {
                        type: 'Point',
                        coordinates: [lng, ltd], // GeoJSON expects [lng, ltd]
                    },
                });

                // Forward live captain coordinates to any rider currently assigned to this captain
                const activeRide = await rideModel
                    .findOne({
                        captain: userId,
                        status: { $in: ['accepted', 'arrived', 'ongoing'] },
                    })
                    .populate('user');

                if (activeRide?.user?.socketId) {
                    io.to(activeRide.user.socketId).emit('captain-location-update', {
                        rideId: activeRide._id,
                        location: { ltd, lng },
                    });
                }
            } catch (err) {
                console.error('Socket location update error:', err.message);
            }
        });

        socket.on('disconnect', async () => {
            try {
                await userModel.findOneAndUpdate({ socketId: socket.id }, { socketId: null });
                await captainModel.findOneAndUpdate(
                    { socketId: socket.id },
                    { socketId: null, status: 'inactive' }
                );
            } catch (err) {
                console.error('Socket disconnect cleanup error:', err.message);
            }
            console.log(`Client disconnected: ${socket.id}`);
        });
    });
}

const sendMessageToSocketId = (socketId, messageObject) => {
    if (!io) {
        return;
    }
    if (!socketId || !messageObject?.event) {
        return;
    }
    io.to(socketId).emit(messageObject.event, messageObject.data);
};

module.exports = { initializeSocket, sendMessageToSocketId };
