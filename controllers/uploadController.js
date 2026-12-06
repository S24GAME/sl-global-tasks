const multer = require('multer');
const { uploadFile, getSecureDownloadUrl } = require('../services/storage');
const File = require('../models/File');
const config = require('../config');
const { successResponse, errorResponse } = require('../utils/helpers');

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowed = [
    ...config.upload.allowedImageTypes,
    ...config.upload.allowedVideoTypes
  ];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`File type not allowed: ${file.mimetype}`), false);
  }
};

const upload = multer({
  storage,
  limits: { fileSize: config.upload.maxFileSize },
  fileFilter
});

const uploadSingle = upload.single('file');
const uploadMultiple = upload.array('files', 10);

async function handleUpload(req, res) {
  try {
    if (!req.file) return errorResponse(res, 'No file uploaded', 400);

    const category = req.body.category || 'general';
    const relatedId = req.body.relatedId || null;

    const fileRecord = await uploadFile(req.file, req.user.id, {
      category,
      relatedId,
      generateThumbnail: true
    });

    return successResponse(res, fileRecord, 'File uploaded', 201);
  } catch (err) {
    return errorResponse(res, err.message, 400);
  }
}

async function handleMultipleUpload(req, res) {
  try {
    if (!req.files || req.files.length === 0) {
      return errorResponse(res, 'No files uploaded', 400);
    }

    const category = req.body.category || 'general';
    const relatedId = req.body.relatedId || null;
    const results = [];

    for (const file of req.files) {
      const record = await uploadFile(file, req.user.id, {
        category,
        relatedId,
        generateThumbnail: true
      });
      results.push(record);
    }

    return successResponse(res, results, `${results.length} files uploaded`, 201);
  } catch (err) {
    return errorResponse(res, err.message, 400);
  }
}

async function getMyFiles(req, res) {
  try {
    const files = await File.getByUser(req.user.id);
    return successResponse(res, files.filter(f => f.status !== 'deleted'));
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function getAllFiles(req, res) {
  try {
    const files = await File.getAll(100);
    return successResponse(res, files.filter(f => f.status !== 'deleted'));
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function downloadFile(req, res) {
  try {
    const { id } = req.params;
    const isAdmin = req.user.role === 'admin';
    const result = await getSecureDownloadUrl(id, req.user.id, isAdmin);
    return successResponse(res, result);
  } catch (err) {
    return errorResponse(res, err.message, 403);
  }
}

async function deleteFile(req, res) {
  try {
    const { id } = req.params;
    const file = await File.findById(id);
    if (!file) return errorResponse(res, 'File not found', 404);

    const isAdmin = req.user.role === 'admin';
    if (!isAdmin && file.userId !== req.user.id) {
      return errorResponse(res, 'Access denied', 403);
    }

    await File.remove(id);
    return successResponse(res, null, 'File deleted');
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

module.exports = {
  uploadSingle,
  uploadMultiple,
  handleUpload,
  handleMultipleUpload,
  getMyFiles,
  getAllFiles,
  downloadFile,
  deleteFile
};
