const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const scoreController = require('../controllers/scoreController');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

router.get('/dashboard', userController.getDashboard);
router.get('/profile', userController.getProfile);
router.get('/scores', scoreController.getMyScores);
router.put('/settings', userController.updateSettings);
router.get('/referral', userController.getReferral);
router.post('/referral', userController.applyReferral);

router.get('/faq', (req, res) => {
  res.json({
    success: true,
    data: [
      { q: 'How do I earn?', a: 'Accept tasks, complete the action, upload proof. AI or admin verifies, then reward is added to your USD wallet.' },
      { q: 'When can I withdraw?', a: 'When balance meets the minimum ($1) and trust score is adequate. Admin processes manual payouts.' },
      { q: 'Why was my proof rejected?', a: 'Blurry screenshots, wrong account, duplicates, or fraud signals. Follow task instructions carefully.' },
      { q: 'What is Trust Score?', a: 'A 0-100 score from your completions, rejections, and fraud flags. Higher trust unlocks smoother withdrawals.' },
      { q: 'How do referrals work?', a: 'Share your code/link. When friends join and stay active, you can earn referral bonuses.' }
    ]
  });
});

module.exports = router;
