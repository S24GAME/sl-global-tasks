const express = require('express');
const router = express.Router();
const withdrawController = require('../controllers/withdrawController');
const { authenticate } = require('../middleware/auth');
const { withdrawLimiter } = require('../middleware/rateLimiter');

router.use(authenticate);

router.post('/', withdrawLimiter, withdrawController.requestWithdraw);
router.get('/my', withdrawController.getMyWithdrawals);

module.exports = router;
