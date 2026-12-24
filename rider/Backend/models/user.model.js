const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const savedPlaceSchema = new mongoose.Schema(
    {
        id: { type: String, required: true },
        label: { type: String, required: true },
        icon: { type: String, default: 'bookmark' },
        name: { type: String, required: true },
        address: { type: String, default: '' },
        coords: { type: [Number], default: [] },
    },
    { _id: false }
);

const trustedContactSchema = new mongoose.Schema(
    {
        id: { type: String, required: true },
        name: { type: String, required: true },
        relation: { type: String, default: 'Family' },
        phone: { type: String, required: true },
        autoShareNight: { type: Boolean, default: true },
    },
    { _id: false }
);

const transactionSchema = new mongoose.Schema(
    {
        id: { type: String, required: true },
        type: { type: String, enum: ['credit', 'debit'], required: true },
        title: { type: String, required: true },
        date: { type: String, required: true },
        amount: { type: Number, required: true },
        method: { type: String, required: true },
    },
    { _id: false }
);

const userSchema = new mongoose.Schema(
    {
        fullname: {
            firstname: {
                type: String,
                required: true,
                minlength: [2, 'First name must be at least 2 characters long'],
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
            minlength: [5, 'Email must be at least 5 characters long'],
        },
        phone: {
            type: String,
            default: '+91 98110 42108',
            trim: true,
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
        rating: {
            type: Number,
            default: 4.92,
        },
        walletBalance: {
            type: Number,
            default: 485,
            min: 0,
        },
        payLaterUsed: {
            type: Number,
            default: 0,
            min: 0,
        },
        payLaterLimit: {
            type: Number,
            default: 2000,
        },
        passActive: {
            type: Boolean,
            default: false,
        },
        savedPlaces: {
            type: [savedPlaceSchema],
            default: () => [
                {
                    id: 'home',
                    label: 'Home',
                    icon: 'home',
                    name: 'Hauz Khas Village',
                    address: 'Block E, Near Deer Park, Hauz Khas, New Delhi',
                    coords: [28.5535, 77.1942],
                },
                {
                    id: 'work',
                    label: 'Work',
                    icon: 'briefcase',
                    name: 'DLF CyberHub',
                    address: 'Tower 9B, DLF Cyber City, Gurugram',
                    coords: [28.495, 77.0895],
                },
                {
                    id: 'gym',
                    label: 'Gym',
                    icon: 'dumbbell',
                    name: 'Connaught Place',
                    address: 'Outer Circle, M Block, New Delhi',
                    coords: [28.6315, 77.2167],
                },
            ],
        },
        trustedContacts: {
            type: [trustedContactSchema],
            default: () => [
                {
                    id: 'tc-1',
                    name: 'Rohan Mehta',
                    relation: 'Brother',
                    phone: '+91 98111 40219',
                    autoShareNight: true,
                },
            ],
        },
        preferences: {
            quietRide: { type: Boolean, default: false },
            acOn: { type: Boolean, default: true },
            femalePreferred: { type: Boolean, default: false },
            petFriendly: { type: Boolean, default: false },
            rideInsurance: { type: Boolean, default: true },
            pinAlwaysOn: { type: Boolean, default: true },
            audioSafety: { type: Boolean, default: true },
            nightCheckIn: { type: Boolean, default: true },
        },
        transactions: {
            type: [transactionSchema],
            default: () => [
                {
                    id: 'tx-welcome',
                    type: 'credit',
                    title: 'Welcome wallet credit',
                    date: 'Account created',
                    amount: 485,
                    method: 'RideFlow Promo',
                },
            ],
        },
    },
    { timestamps: true }
);

userSchema.methods.generateAuthToken = function () {
    return jwt.sign({ _id: this._id, role: 'user' }, process.env.JWT_SECRET, {
        expiresIn: '24h',
    });
};

userSchema.methods.comparePassword = async function (password) {
    return bcrypt.compare(password, this.password);
};

userSchema.methods.toSafeJSON = function () {
    const obj = this.toObject();
    delete obj.password;
    return obj;
};

userSchema.statics.hashPassword = async function (password) {
    return bcrypt.hash(password, 10);
};

module.exports = mongoose.model('user', userSchema);
