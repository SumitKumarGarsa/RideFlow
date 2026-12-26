const mongoose = require('mongoose');

const gpsLocationSchema = new mongoose.Schema(
    {
        captainId: { type: String, required: true, index: true },
        rideId: { type: String, default: null, index: true },
        location: {
            ltd: { type: Number, required: true },
            lng: { type: Number, required: true },
        },
        geoLocation: {
            type: { type: String, enum: ['Point'], required: true },
            coordinates: { type: [Number], required: true }, // [lng, ltd]
        },
        heading: { type: Number, default: 0 },
        accuracyM: { type: Number, default: null },
        recordedAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 7 }, // 7-day rolling GPS trail TTL
    },
    { versionKey: false }
);

gpsLocationSchema.index({ geoLocation: '2dsphere' });
gpsLocationSchema.index({ captainId: 1, recordedAt: -1 });
gpsLocationSchema.index({ rideId: 1, recordedAt: 1 });

module.exports =
    mongoose.models.gps_location || mongoose.model('gps_location', gpsLocationSchema, 'gps_locations');
