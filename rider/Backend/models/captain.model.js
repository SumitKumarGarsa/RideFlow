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
