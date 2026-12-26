const express = require('express');
const router = express.Router();
const { body, param } = require('express-validator');
const rideController = require('../controllers/ride.controller');
const authMiddleware = require('../middlewares/auth.middleware');
const { query } = require('express-validator');

router.post(
    '/create',
    authMiddleware.authUser,
    body('pickup').isString().trim().isLength({ min: 2, max: 200 }).withMessage('Invalid pickup address'),
    body('destination').isString().trim().isLength({ min: 2, max: 200 }).withMessage('Invalid destination address'),
    body('vehicleType')
        .isString()
        .isIn(['moto', 'auto', 'ev', 'go', 'car', 'premier', 'xl'])
        .withMessage('Invalid vehicle type'),
    body('category')
        .optional()
        .isIn(['daily', 'rental', 'outstation'])
        .withMessage('Invalid ride category'),
    body('paymentMethod')
        .optional()
        .isIn(['upi', 'wallet', 'paylater', 'card', 'cash'])
        .withMessage('Invalid payment method'),
    body('stops')
        .optional()
        .isArray({ max: 3 })
        .withMessage('Maximum 3 intermediate stops allowed'),
    body('outstationDays')
        .optional()
        .isInt({ min: 1, max: 30 })
        .withMessage('Outstation days must be between 1 and 30'),
    body('note')
        .optional()
        .isString()
        .isLength({ max: 200 })
        .withMessage('Note too long'),
    body('promoCode')
        .optional()
        .isString()
        .isLength({ max: 40 })
        .withMessage('Invalid promo code'),
    rideController.createRide
);

router.get(
    '/get-fare',
    authMiddleware.authUser,
    query('pickup').isString().isLength({ min: 2, max: 200 }).withMessage('Invalid pickup address'),
    query('destination').isString().isLength({ min: 2, max: 200 }).withMessage('Invalid destination address'),
    rideController.getFare
);

router.get('/active', authMiddleware.authUser, rideController.getActiveRide);
router.get('/history', authMiddleware.authUser, rideController.getHistory);
router.get('/captains-nearby', rideController.getNearbyCaptains);

router.post(
    '/cancel',
    authMiddleware.authUser,
    body('rideId').optional().isUUID().withMessage('Invalid ride id'),
    body('reason').optional().isString().isLength({ max: 200 }).withMessage('Cancel reason too long'),
    rideController.cancelRide
);

router.post(
    '/rate',
    authMiddleware.authUser,
    body('rideId').isUUID().withMessage('Invalid ride id'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be 1–5'),
    body('tip').optional().isFloat({ min: 0, max: 5000 }).withMessage('Tip must be between ₹0 and ₹5000'),
    rideController.rateRide
);

router.post(
    '/:rideId/message',
    authMiddleware.authUser,
    param('rideId').isUUID().withMessage('Invalid ride id'),
    body('text').isString().trim().isLength({ min: 1, max: 400 }).withMessage('Message text required'),
    rideController.sendMessage
);
router.post(
    '/:rideId/sos',
    authMiddleware.authUser,
    param('rideId').isUUID().withMessage('Invalid ride id'),
    body('note').optional().isString().isLength({ max: 200 }),
    rideController.triggerSos
);
router.post(
    '/:rideId/support',
    authMiddleware.authUser,
    param('rideId').isUUID().withMessage('Invalid ride id'),
    body('message').optional().isString().isLength({ max: 400 }),
    rideController.createSupportTicket
);

router.post(
    '/confirm',
    authMiddleware.authCaptain,
    body('rideId').isUUID().withMessage('Invalid ride id'),
    rideController.confirmRide
);

router.post(
    '/arrived',
    authMiddleware.authCaptain,
    body('rideId').isUUID().withMessage('Invalid ride id'),
    rideController.markArrived
);

// POST only (no GET query-string OTP leakage in server/proxy logs)
router.post(
    '/start-ride',
    authMiddleware.authCaptain,
    body('rideId').isUUID().withMessage('Invalid ride id'),
    body('otp').isString().isLength({ min: 4, max: 6 }).withMessage('Invalid OTP'),
    rideController.startRide
);

router.post(
    '/end-ride',
    authMiddleware.authCaptain,
    body('rideId').isUUID().withMessage('Invalid ride id'),
    rideController.endRide
);

router.post(
    '/captain-cancel',
    authMiddleware.authCaptain,
    body('rideId').isUUID().withMessage('Invalid ride id'),
    body('reason').isString().trim().isLength({ min: 2, max: 200 }).withMessage('Cancel reason required'),
    body('review').optional().isString().isLength({ max: 400 }),
    rideController.captainCancelRide
);

router.post(
    '/rate-rider',
    authMiddleware.authCaptain,
    body('rideId').isUUID().withMessage('Invalid ride id'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be 1–5'),
    body('review').optional().isString().isLength({ max: 400 }),
    rideController.rateRider
);

module.exports = router;
