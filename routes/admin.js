const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const taskController = require('../controllers/taskController');
const withdrawController = require('../controllers/withdrawController');
const uploadController = require('../controllers/uploadController');
const bulkTaskController = require('../controllers/bulkTaskController');
const scoreController = require('../controllers/scoreController');
const { authenticate, requireAdmin } = require('../middleware/auth');

router.use(authenticate, requireAdmin);

router.get('/dashboard', adminController.getDashboard);
router.get('/users', adminController.getUsers);
router.put('/users/:id', adminController.updateUser);
router.get('/analytics', adminController.getAnalytics);
router.get('/audit-logs', adminController.getAuditLogs);
router.post('/broadcast', adminController.broadcastNotification);
router.get('/fraud-check/:userId', adminController.runFraudCheck);

// Tasks admin
router.get('/tasks', taskController.listAllTasks);
router.post('/tasks', taskController.createTask);
router.post('/tasks/bulk-import', bulkTaskController.bulkImport);
router.post('/tasks/bulk-import-csv', bulkTaskController.bulkImportCsv);
router.post('/tasks/bulk-delete', bulkTaskController.bulkDelete);
router.put('/tasks/:id', taskController.updateTask);
router.get('/proofs/pending', taskController.getPendingProofs);
router.post('/proofs/:userTaskId/review', taskController.reviewProof);
router.post('/proofs/:userTaskId/ai-review', taskController.aiReviewProof);

// Withdrawals admin
router.get('/withdrawals', withdrawController.getAll);
router.get('/withdrawals/pending', withdrawController.getPending);
router.post('/withdrawals/:id/process', withdrawController.processWithdraw);

// Honor & Trust Score admin
router.get('/users/:id/scores', scoreController.adminGetScores);
router.post('/users/:id/scores/event', scoreController.adminEvent);
router.post('/users/:id/scores/adjust', scoreController.adminAdjust);
router.post('/users/:id/scores/reset', scoreController.adminReset);
router.post('/users/:id/scores/suspend', scoreController.adminSuspend);
router.post('/users/:id/scores/restore', scoreController.adminRestore);
router.get('/users/:id/scores/history', scoreController.adminHistory);
router.get('/users/:id/scores/violations', scoreController.adminViolations);
router.get('/users/:id/scores/audit', scoreController.adminAudit);
router.get('/scores/review-queue', scoreController.adminReviewQueue);
router.get('/scores/rules', scoreController.adminGetRules);
router.put('/scores/rules', scoreController.adminUpdateRules);

// Files admin
router.get('/files', uploadController.getAllFiles);

module.exports = router;
