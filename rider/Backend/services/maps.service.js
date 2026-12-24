const axios = require('axios');
const captainModel = require('../models/captain.model');

module.exports.getAddressCoordinate = async (address) => {
    const apiKey = process.env.GOOGLE_MAPS_API;

    if (!apiKey || apiKey.includes('your_')) {
        // Default around Connaught Place, New Delhi for local development
        return {
            ltd: 28.6315 + (Math.random() - 0.5) * 0.04,
            lng: 77.2167 + (Math.random() - 0.5) * 0.04,
        };
    }

    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${apiKey}`;
    const response = await axios.get(url);
    if (response.data.status === 'OK') {
        const location = response.data.results[0].geometry.location;
        return { ltd: location.lat, lng: location.lng };
    }
    throw new Error('Unable to fetch coordinates');
};

module.exports.getDistanceTime = async (origin, destination) => {
    if (!origin || !destination) {
        throw new Error('Origin and destination are required');
    }

    const apiKey = process.env.GOOGLE_MAPS_API;
    if (!apiKey || apiKey.includes('your_')) {
        return {
            distance: { text: '12 km', value: 12000 },
            duration: { text: '26 mins', value: 1560 },
        };
    }

    const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${encodeURIComponent(origin)}&destinations=${encodeURIComponent(destination)}&key=${apiKey}`;
    const response = await axios.get(url);
    if (response.data.status === 'OK') {
        const el = response.data.rows[0].elements[0];
        if (el.status === 'ZERO_RESULTS') {
            throw new Error('No routes found');
        }
        return el;
    }
    throw new Error('Unable to fetch distance and time');
};

module.exports.getAutoCompleteSuggestions = async (input) => {
    if (!input) {
        throw new Error('query is required');
    }

    const apiKey = process.env.GOOGLE_MAPS_API;
    if (!apiKey || apiKey.includes('your_')) {
        return [
            `${input}, Connaught Place, New Delhi`,
            `${input}, Hauz Khas, New Delhi`,
            `${input}, DLF CyberHub, Gurugram`,
        ];
    }

    const url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(input)}&key=${apiKey}`;
    const response = await axios.get(url);
    if (response.data.status === 'OK') {
        return response.data.predictions.map((p) => p.description).filter(Boolean);
    }
    throw new Error('Unable to fetch suggestions');
};

module.exports.getCaptainsInTheRadius = async (ltd, lng, radiusKm = 5) => {
    const latNum = Number(ltd);
    const lngNum = Number(lng);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
        return [];
    }

    // Proper GeoJSON [lng, ltd] order with 2dsphere index
    return captainModel.find({
        geoLocation: {
            $geoWithin: {
                $centerSphere: [[lngNum, latNum], radiusKm / 6371],
            },
        },
    });
};
