const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/auth.middleware');
const mapController = require('../controllers/map.controller');
const { query } = require('express-validator');

router.get('/get-coordinates',
    query('address').isString().isLength({ min: 3, max: 200 }),
    authMiddleware.authUser,
    mapController.getCoordinates
);

router.get('/get-distance-time',
    query('origin').isString().isLength({ min: 3, max: 200 }),
    query('destination').isString().isLength({ min: 3, max: 200 }),
    authMiddleware.authUser,
    mapController.getDistanceTime
)

router.get('/get-suggestions',
    query('input').isString().isLength({ min: 3, max: 120 }),
    authMiddleware.authUser,
    mapController.getAutoCompleteSuggestions
);

router.get('/route',
    authMiddleware.authAny,
    query('fromLat').isFloat({ min: -90, max: 90 }).withMessage('Invalid fromLat'),
    query('fromLng').isFloat({ min: -180, max: 180 }).withMessage('Invalid fromLng'),
    query('toLat').isFloat({ min: -90, max: 90 }).withMessage('Invalid toLat'),
    query('toLng').isFloat({ min: -180, max: 180 }).withMessage('Invalid toLng'),
    mapController.getRoute
);

router.get('/reverse',
    authMiddleware.authAny,
    query('lat').isFloat({ min: -90, max: 90 }).withMessage('Invalid lat'),
    query('lng').isFloat({ min: -180, max: 180 }).withMessage('Invalid lng'),
    mapController.reverseGeocode
);

router.get('/config', mapController.getProviderConfig);

module.exports = router;