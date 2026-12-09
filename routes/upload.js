const express = require('express');
const router = express.Router();
const uploadController = require('../controllers/uploadController');
const { authenticate } = require('../middleware/auth');
const { uploadLimiter } = require('../middleware/rateLimiter');

router.use(authenticate);

router.post('/', uploadLimiter, (req, res, next) => {
  uploadController.uploadSingle(req, res, (err) => {
    if (err) return next(err);
    uploadController.handleUpload(req, res);
  });
});

router.post('/multiple', uploadLimiter, (req, res, next) => {
  uploadController.uploadMultiple(req, res, (err) => {
    if (err) return next(err);
    uploadController.handleMultipleUpload(req, res);
  });
});

router.get('/my', uploadController.getMyFiles);
router.get('/:id/download', uploadController.downloadFile);
router.delete('/:id', uploadController.deleteFile);

module.exports = router;
