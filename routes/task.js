const express = require('express');
const router = express.Router();
const taskController = require('../controllers/taskController');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

router.get('/available', taskController.listAvailable);
router.get('/my', taskController.listUserTasks);
router.post('/:taskId/start', taskController.startTask);
router.post('/user-tasks/:userTaskId/proof', taskController.submitProof);

module.exports = router;
