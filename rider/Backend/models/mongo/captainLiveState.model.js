const mongoose = require('mongoose');

const captainLiveStateSchema = new mongoose.Schema(
    {
        captainId: { type: String, required: true, unique: true, index: true },
        firstname: { type: String, default: '' },
        status: { type: String, enum: ['active', 'inactive'], default: 'inactive', index: true },
        vehicle: {
            model: { type: String, default: 'Standard Vehicle' },
            color: { type: String, default: '' },
            plate: { type: String, default: '' },
            capacity: { type: Number, default: 4 },
            vehicleType: { type: String, default: 'go' },
        },
        rating: { type: Number, default: 0 },
        location: {
            ltd: { type: Number, default: null },
            lng: { type: Number, default: null },
            heading: { type: Number, default: 0 },
            accuracyM: { type: Number, default: null },
            updatedAt: { type: Date, default: null },
        },
        geoLocation: {
            type: { type: String, enum: ['Point'] },
            coordinates: { type: [Number] }, // [lng, ltd]
        },
        socketId: { type: String, default: null },
    },
    { timestamps: true, versionKey: false }
);

captainLiveStateSchema.index({ geoLocation: '2dsphere' }, { sparse: true });
captainLiveStateSchema.index({ status: 1, 'vehicle.vehicleType': 1 });

module.exports =
    mongoose.models.captain_live_state ||
    mongoose.model('captain_live_state', captainLiveStateSchema, 'captain_live_state');
