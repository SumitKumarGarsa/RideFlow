const mapService = require('../services/maps.service');
const { validationResult } = require('express-validator');


module.exports.getCoordinates = async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }


    const { address } = req.query;

    try {
        const coordinates = await mapService.getAddressCoordinate(address);
        res.status(200).json(coordinates);
    } catch (error) {
        res.status(404).json({ message: 'Coordinates not found' });
    }
}

module.exports.getDistanceTime = async (req, res, next) => {

    try {

        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { origin, destination } = req.query;

        const distanceTime = await mapService.getDistanceTime(origin, destination);

        res.status(200).json(distanceTime);

    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Internal server error' });
    }
}

module.exports.getAutoCompleteSuggestions = async (req, res, next) => {

    try {

        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { input } = req.query;

        const suggestions = await mapService.getAutoCompleteSuggestions(input);

        res.status(200).json(suggestions);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Internal server error' });
    }
}

module.exports.getRoute = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
    }
    try {
        const { fromLat, fromLng, toLat, toLng } = req.query;
        const route = await mapService.getDrivingRoute([fromLat, fromLng], [toLat, toLng]);
        return res.status(200).json(route);
    } catch (err) {
        return res.status(400).json({ message: err.message || 'Unable to compute route' });
    }
};

module.exports.reverseGeocode = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
    }
    try {
        const { lat, lng } = req.query;
        const place = await mapService.reverseGeocode(lat, lng);
        return res.status(200).json(place);
    } catch (err) {
        return res.status(400).json({ message: err.message || 'Unable to resolve address' });
    }
};

module.exports.getProviderConfig = async (req, res) => {
    const mapsApiConfigured = mapService.isGoogleMapsConfigured();
    const telephonyConfigured = mapService.isTelephonyConfigured();
    return res.status(200).json({
        mapsApiConfigured,
        mapsProvider: mapsApiConfigured ? 'google-maps' : 'osm-osrm',
        telephonyConfigured,
        callingMode: telephonyConfigured ? 'pstn' : 'webrtc',
        socketAuth: 'jwt',
    });
};