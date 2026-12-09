const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');

router.post('/telegram', authLimiter, authController.loginWithTelegram);
router.get('/me', authenticate, authController.me);
router.post('/refresh-role', authenticate, authController.refreshRole);

module.exports = router;
