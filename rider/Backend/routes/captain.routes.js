const express = require('express');
const router = express.Router();
const { body, param } = require('express-validator');
const captainController = require('../controllers/captain.controller');
const authMiddleware = require('../middlewares/auth.middleware');

router.post(
    '/register',
    [
        body('email').isEmail().withMessage('Invalid Email'),
        body('fullname.firstname').isLength({ min: 2 }).withMessage('First name must be at least 2 characters long'),
        body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters long'),
        body('vehicle.color').isLength({ min: 3 }).withMessage('Color must be at least 3 characters long'),
        body('vehicle.plate').isLength({ min: 3 }).withMessage('Plate must be at least 3 characters long'),
        body('vehicle.capacity').isInt({ min: 1 }).withMessage('Capacity must be at least 1'),
        body('vehicle.vehicleType')
            .isIn(['moto', 'motorcycle', 'auto', 'ev', 'go', 'car', 'premier', 'xl'])
            .withMessage('Invalid vehicle type'),
    ],
    captainController.registerCaptain
);

router.post(
    '/login',
    [
        body('email').isEmail().withMessage('Invalid Email'),
        body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters long'),
    ],
    captainController.loginCaptain
);

router.get('/profile', authMiddleware.authCaptain, captainController.getCaptainProfile);
router.patch('/profile', authMiddleware.authCaptain, captainController.updateCaptainProfile);
router.post(
    '/change-password',
    authMiddleware.authCaptain,
    body('currentPassword').isString().notEmpty().withMessage('Current password is required'),
    body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters long'),
    captainController.changeCaptainPassword
);
router.patch('/status', authMiddleware.authCaptain, captainController.updateCaptainStatus);
router.patch(
    '/location',
    authMiddleware.authCaptain,
    body('location.ltd').isFloat({ min: -90, max: 90 }).withMessage('Invalid latitude'),
    body('location.lng').isFloat({ min: -180, max: 180 }).withMessage('Invalid longitude'),
    captainController.updateCaptainLocation
);
router.get('/pending-rides', authMiddleware.authCaptain, captainController.getPendingRides);
router.get('/active-ride', authMiddleware.authCaptain, captainController.getActiveRideForCaptain);
router.get('/history', authMiddleware.authCaptain, captainController.getCaptainHistory);
router.get('/earnings', authMiddleware.authCaptain, captainController.getCaptainEarnings);
router.post('/payout', authMiddleware.authCaptain, captainController.requestPayout);
router.patch('/documents', authMiddleware.authCaptain, captainController.updateDocuments);
router.post(
    '/message/:rideId',
    authMiddleware.authCaptain,
    param('rideId').isMongoId().withMessage('Invalid ride id'),
    captainController.sendCaptainMessage
);
router.get('/logout', authMiddleware.authCaptain, captainController.logoutCaptain);

module.exports = router;
