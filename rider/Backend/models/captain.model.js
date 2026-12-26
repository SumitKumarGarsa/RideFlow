const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const captainSchema = new mongoose.Schema(
    {
        fullname: {
            firstname: {
                type: String,
                required: true,
                minlength: [2, 'Firstname must be at least 2 characters long'],
                trim: true,
            },
            lastname: {
                type: String,
                default: '',
                trim: true,
            },
        },
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
            match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email'],
        },
        phone: {
            type: String,
            default: '',
            trim: true,
        },
        avatar: {
            type: String,
            default: '',
        },
        city: {
            type: String,
            default: '',
            trim: true,
        },
        bio: {
            type: String,
            default: '',
            trim: true,
            maxlength: 220,
        },
        languages: {
            type: [String],
            default: ['Hindi', 'English'],
        },
        emergencyContact: {
            name: { type: String, default: '', trim: true },
            relation: { type: String, default: 'Family', trim: true },
            phone: { type: String, default: '', trim: true },
        },
        payoutDetails: {
            accountHolder: { type: String, default: '', trim: true },
            upiId: { type: String, default: '', trim: true },
            bankName: { type: String, default: '', trim: true },
            accountLast4: { type: String, default: '', trim: true },
            ifsc: { type: String, default: '', uppercase: true, trim: true },
        },
        preferences: {
            acceptCash: { type: Boolean, default: true },
            acceptRentals: { type: Boolean, default: true },
            acceptOutstation: { type: Boolean, default: true },
            nightShift: { type: Boolean, default: false },
            longTripsOnly: { type: Boolean, default: false },
            voiceAlerts: { type: Boolean, default: true },
        },
        password: {
            type: String,
            required: true,
            select: false,
        },
        socketId: {
            type: String,
            default: null,
        },
        status: {
            type: String,
            enum: ['active', 'inactive'],
            default: 'inactive',
        },
        rating: {
            type: Number,
            default: 4.91,
        },
        trips: {
            type: Number,
            default: 0,
        },
        withdrawnTotal: {
            type: Number,
            default: 0,
            min: 0,
        },
        payouts: {
            type: [
                new mongoose.Schema(
                    {
                        id: { type: String, required: true },
                        amount: { type: Number, required: true },
                        status: { type: String, enum: ['processed', 'pending'], default: 'processed' },
                        createdAt: { type: Date, default: Date.now },
                    },
                    { _id: false }
                ),
            ],
            default: [],
        },
        documents: {
            type: [
                new mongoose.Schema(
                    {
                        key: { type: String, required: true },
                        name: { type: String, required: true },
                        number: { type: String, default: '' },
                        status: { type: String, enum: ['pending', 'verified'], default: 'pending' },
                        updatedAt: { type: Date, default: Date.now },
                    },
                    { _id: false }
                ),
            ],
            default: () => [
                { key: 'dl', name: 'Driving License (Commercial)', number: '', status: 'pending' },
                { key: 'rc', name: 'Vehicle Registration (RC)', number: '', status: 'pending' },
                { key: 'insurance', name: 'Comprehensive Insurance', number: '', status: 'pending' },
                { key: 'puc', name: 'Pollution Under Control (PUC)', number: '', status: 'pending' },
                { key: 'bg', name: 'Background Verification', number: '', status: 'pending' },
            ],
        },
        vehicle: {
            model: {
                type: String,
                default: 'Standard Vehicle',
            },
            color: {
                type: String,
                required: true,
                minlength: [3, 'Color must be at least 3 characters long'],
            },
            plate: {
                type: String,
                required: true,
                unique: true,
                uppercase: true,
                trim: true,
                minlength: [3, 'Plate must be at least 3 characters long'],
            },
            capacity: {
                type: Number,
                required: true,
                min: [1, 'Capacity must be at least 1'],
            },
            vehicleType: {
                type: String,
                required: true,
                enum: ['moto', 'motorcycle', 'auto', 'ev', 'go', 'car', 'premier', 'xl'],
            },
        },
        location: {
            ltd: { type: Number },
            lng: { type: Number },
            heading: { type: Number, default: 0 },
            accuracyM: { type: Number, default: null },
            updatedAt: { type: Date, default: null },
        },
        geoLocation: {
            type: {
                type: String,
                enum: ['Point'],
                default: 'Point',
            },
            coordinates: {
                type: [Number], // [lng, ltd]
                default: [77.2167, 28.6315],
            },
        },
    },
    { timestamps: true }
);

captainSchema.index({ geoLocation: '2dsphere' });

captainSchema.methods.generateAuthToken = function () {
    return jwt.sign({ _id: this._id, role: 'captain' }, process.env.JWT_SECRET, {
        expiresIn: '24h',
    });
};

captainSchema.methods.comparePassword = async function (password) {
    return bcrypt.compare(password, this.password);
};

captainSchema.methods.toSafeJSON = function () {
    const obj = this.toObject();
    delete obj.password;
    return obj;
};

captainSchema.statics.hashPassword = async function (password) {
    return bcrypt.hash(password, 10);
};

module.exports = mongoose.model('captain', captainSchema);
