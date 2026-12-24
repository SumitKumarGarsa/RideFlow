const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const userController = require('../controllers/user.controller');
const authMiddleware = require('../middlewares/auth.middleware');

router.post(
    '/register',
    [
        body('email').isEmail().withMessage('Invalid Email'),
        body('fullname.firstname').isLength({ min: 2 }).withMessage('First name must be at least 2 characters long'),
        body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters long'),
    ],
    userController.registerUser
);

router.post(
    '/login',
    [
        body('email').isEmail().withMessage('Invalid Email'),
        body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters long'),
    ],
    userController.loginUser
);

router.get('/profile', authMiddleware.authUser, userController.getUserProfile);
router.patch('/profile', authMiddleware.authUser, userController.updateUserProfile);
router.post('/wallet/topup', authMiddleware.authUser, userController.topUpWallet);
router.post('/paylater/settle', authMiddleware.authUser, userController.settlePayLater);
router.patch('/pass', authMiddleware.authUser, userController.togglePass);
router.put('/saved-places', authMiddleware.authUser, userController.updateSavedPlaces);
router.put('/trusted-contacts', authMiddleware.authUser, userController.updateTrustedContacts);
router.patch('/preferences', authMiddleware.authUser, userController.updatePreferences);
router.get('/logout', authMiddleware.authUser, userController.logoutUser);

module.exports = router;
