const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const taskController = require('../controllers/taskController');
const withdrawController = require('../controllers/withdrawController');
const uploadController = require('../controllers/uploadController');
const bulkTaskController = require('../controllers/bulkTaskController');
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

// Files admin
router.get('/files', uploadController.getAllFiles);

module.exports = router;
