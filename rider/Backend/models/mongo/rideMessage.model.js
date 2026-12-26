const mongoose = require('mongoose');

const rideMessageSchema = new mongoose.Schema(
    {
        rideId: { type: String, required: true, index: true },
        id: { type: String, required: true, unique: true },
        sender: { type: String, enum: ['rider', 'captain'], required: true },
        text: { type: String, required: true },
        time: { type: String, required: true },
        createdAt: { type: Date, default: Date.now },
    },
    { versionKey: false }
);

rideMessageSchema.index({ rideId: 1, createdAt: 1 });

module.exports =
    mongoose.models.ride_message || mongoose.model('ride_message', rideMessageSchema, 'ride_messages');
