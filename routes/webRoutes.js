const express = require('express');
const rateLimit = require('express-rate-limit');
const { body } = require('express-validator');
const { renderHome, renderDashboard } = require('../controllers/siteController');
const { getRegister, postRegister, getLogin, postLogin, logout } = require('../controllers/authController');
const { isAuthenticated } = require('../middleware/auth');
const passwordResetController = require('../controllers/passwordResetController');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Too many login attempts. Please try again later.'
});

const registerValidation = [
  body('fullName').trim().isLength({ min: 2 }).withMessage('Full name must be at least 2 characters long.'),
  body('email').isEmail().withMessage('Please enter a valid email address.'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters long.')
];

const loginValidation = [
  body('email').isEmail().withMessage('Please enter a valid email address.'),
  body('password').notEmpty().withMessage('Password is required.')
];
const resetLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 12, standardHeaders: true, legacyHeaders: false, message: 'Too many password reset requests. Please try again later.' });
const resetPostLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 8, standardHeaders: true, legacyHeaders: false, message: 'Too many verification attempts. Please try again later.' });

router.get('/', renderHome);
router.get('/register', getRegister);
router.post('/register', registerValidation, postRegister);
router.get('/login', getLogin);
router.post('/login', loginLimiter, loginValidation, postLogin);
router.get('/forgot-password', resetLimiter, passwordResetController.getForgotPassword);
router.post('/forgot-password', resetPostLimiter, passwordResetController.postForgotPassword);
router.get('/verify-otp', resetLimiter, passwordResetController.getVerifyOtp);
router.post('/verify-otp', resetPostLimiter, passwordResetController.postVerifyOtp);
router.get('/reset-password', resetLimiter, passwordResetController.getNewPassword);
router.post('/reset-password', resetPostLimiter, passwordResetController.postNewPassword);
router.post('/logout', logout);
router.get('/dashboard', isAuthenticated, renderDashboard);

module.exports = router;
