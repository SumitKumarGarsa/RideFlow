const mongoose = require('mongoose');

const placeSnapshotSchema = new mongoose.Schema(
    {
        id: String,
        name: { type: String, required: true },
        address: { type: String, default: '' },
        coords: { type: [Number], default: [] },
    },
    { _id: false }
);

const chatMessageSchema = new mongoose.Schema(
    {
        id: { type: String, required: true },
        sender: { type: String, enum: ['rider', 'captain'], required: true },
        text: { type: String, required: true },
        time: { type: String, required: true },
    },
    { _id: false }
);

const rideSchema = new mongoose.Schema(
    {
        rideCode: {
            type: String,
            unique: true,
            sparse: true,
        },
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'user',
            required: true,
        },
        captain: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'captain',
            default: null,
        },
        category: {
            type: String,
            enum: ['daily', 'rental', 'outstation'],
            default: 'daily',
        },
        rentalPackageId: { type: String, default: null },
        outstationTripType: { type: String, enum: ['oneway', 'roundtrip', null], default: null },
        outstationDays: { type: Number, default: 1 },
        vehicleType: {
            type: String,
            enum: ['moto', 'auto', 'ev', 'go', 'car', 'premier', 'xl'],
            default: 'go',
        },
        pickup: {
            type: String,
            required: true,
        },
        pickupPlace: { type: placeSnapshotSchema, default: null },
        destination: {
            type: String,
            required: true,
        },
        destinationPlace: { type: placeSnapshotSchema, default: null },
        stops: { type: [placeSnapshotSchema], default: [] },
        distance: { type: Number, default: 0 }, // meters
        duration: { type: Number, default: 0 }, // seconds
        baseFare: { type: Number, default: 0 },
        distanceFare: { type: Number, default: 0 },
        timeFare: { type: Number, default: 0 },
        stopFee: { type: Number, default: 0 },
        driverAllowance: { type: Number, default: 0 },
        insuranceFee: { type: Number, default: 0 },
        discount: { type: Number, default: 0 },
        tip: { type: Number, default: 0 },
        fare: {
            type: Number,
            required: true,
        },
        promoCode: { type: String, default: '' },
        paymentMethod: {
            type: String,
            enum: ['upi', 'wallet', 'paylater', 'card', 'cash'],
            default: 'upi',
        },
        co2SavedKg: { type: Number, default: 0 },
        note: { type: String, default: '' },
        forOther: {
            name: String,
            phone: String,
        },
        scheduledAt: { type: String, default: null },
        status: {
            type: String,
            enum: ['pending', 'scheduled', 'accepted', 'arrived', 'ongoing', 'completed', 'cancelled'],
            default: 'pending',
        },
        cancelReason: { type: String, default: null },
        cancelledBy: { type: String, enum: ['rider', 'captain', null], default: null },
        reportedBehavior: { type: Boolean, default: false },
        rating: { type: Number, min: 1, max: 5, default: null },
        tags: { type: [String], default: [] },
        riderRating: { type: Number, min: 1, max: 5, default: null },
        riderReview: { type: String, default: '' },
        riderTags: { type: [String], default: [] },
        chatMessages: { type: [chatMessageSchema], default: [] },
        sosAlerts: {
            type: [
                new mongoose.Schema(
                    {
                        triggeredAt: { type: Date, default: Date.now },
                        note: { type: String, default: 'Emergency SOS triggered by rider' },
                    },
                    { _id: false }
                ),
            ],
            default: [],
        },
        supportTickets: {
            type: [
                new mongoose.Schema(
                    {
                        id: { type: String, required: true },
                        message: { type: String, required: true },
                        status: { type: String, default: 'open' },
                        createdAt: { type: Date, default: Date.now },
                    },
                    { _id: false }
                ),
            ],
            default: [],
        },
        paymentID: String,
        orderId: String,
        signature: String,
        otp: {
            type: String,
            select: false,
            required: true,
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model('ride', rideSchema);
