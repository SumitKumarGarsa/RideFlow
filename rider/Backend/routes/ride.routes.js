const express = require('express');
const router = express.Router();
const { body, query, param } = require('express-validator');
const rideController = require('../controllers/ride.controller');
const authMiddleware = require('../middlewares/auth.middleware');

router.post(
    '/create',
    authMiddleware.authUser,
    body('pickup').isString().isLength({ min: 2 }).withMessage('Invalid pickup address'),
    body('destination').isString().isLength({ min: 2 }).withMessage('Invalid destination address'),
    body('vehicleType')
        .isString()
        .isIn(['moto', 'auto', 'ev', 'go', 'car', 'premier', 'xl'])
        .withMessage('Invalid vehicle type'),
    rideController.createRide
);

router.get(
    '/get-fare',
    authMiddleware.authUser,
    query('pickup').isString().isLength({ min: 2 }).withMessage('Invalid pickup address'),
    query('destination').isString().isLength({ min: 2 }).withMessage('Invalid destination address'),
    rideController.getFare
);

router.get('/active', authMiddleware.authUser, rideController.getActiveRide);
router.get('/history', authMiddleware.authUser, rideController.getHistory);
router.get('/captains-nearby', rideController.getNearbyCaptains);

router.post(
    '/cancel',
    authMiddleware.authUser,
    rideController.cancelRide
);

router.post(
    '/rate',
    authMiddleware.authUser,
    body('rideId').isMongoId().withMessage('Invalid ride id'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be 1–5'),
    rideController.rateRide
);

router.post(
    '/:rideId/message',
    authMiddleware.authUser,
    param('rideId').isMongoId().withMessage('Invalid ride id'),
    body('text').isString().isLength({ min: 1, max: 400 }).withMessage('Message text required'),
    rideController.sendMessage
);
router.post(
    '/:rideId/sos',
    authMiddleware.authUser,
    param('rideId').isMongoId().withMessage('Invalid ride id'),
    rideController.triggerSos
);
router.post(
    '/:rideId/support',
    authMiddleware.authUser,
    param('rideId').isMongoId().withMessage('Invalid ride id'),
    rideController.createSupportTicket
);

router.post(
    '/confirm',
    authMiddleware.authCaptain,
    body('rideId').isMongoId().withMessage('Invalid ride id'),
    rideController.confirmRide
);

router.post(
    '/arrived',
    authMiddleware.authCaptain,
    body('rideId').isMongoId().withMessage('Invalid ride id'),
    rideController.markArrived
);

router.post(
    '/start-ride',
    authMiddleware.authCaptain,
    body('rideId').isMongoId().withMessage('Invalid ride id'),
    body('otp').isString().isLength({ min: 4, max: 6 }).withMessage('Invalid OTP'),
    rideController.startRide
);

// Keep legacy GET /start-ride compatibility if needed
router.get(
    '/start-ride',
    authMiddleware.authCaptain,
    query('rideId').isMongoId().withMessage('Invalid ride id'),
    query('otp').isString().isLength({ min: 4, max: 6 }).withMessage('Invalid OTP'),
    rideController.startRide
);

router.post(
    '/end-ride',
    authMiddleware.authCaptain,
    body('rideId').isMongoId().withMessage('Invalid ride id'),
    rideController.endRide
);

router.post(
    '/captain-cancel',
    authMiddleware.authCaptain,
    body('rideId').isMongoId().withMessage('Invalid ride id'),
    body('reason').isString().isLength({ min: 2, max: 200 }).withMessage('Cancel reason required'),
    rideController.captainCancelRide
);

router.post(
    '/rate-rider',
    authMiddleware.authCaptain,
    body('rideId').isMongoId().withMessage('Invalid ride id'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be 1–5'),
    rideController.rateRider
);

module.exports = router;
