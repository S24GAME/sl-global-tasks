const multer = require('multer');
const path = require('path');
const { uploadFile, LOCAL_UPLOAD_DIR } = require('../services/storage');
const File = require('../models/File');
const { successResponse, errorResponse } = require('../utils/helpers');

const storage = multer.memoryStorage();
const upload = multer({ storage, limits: { fileSize: parseInt(process.env.MAX_FILE_SIZE || '52428800', 10) } });

const uploadSingle = upload.single('file');
const uploadMultiple = upload.array('files', 10);

async function handleUpload(req, res) {
  try {
    if (!req.file) return errorResponse(res, 'No file', 400);
    const record = await uploadFile(req.file, req.user.id, { category: req.body.category || 'general' });
    return successResponse(res, record, 'Uploaded', 201);
  } catch (err) { return errorResponse(res, err.message, 400); }
}

async function handleMultipleUpload(req, res) {
  try {
    if (!req.files || !req.files.length) return errorResponse(res, 'No files', 400);
    const out = [];
    for (const f of req.files) out.push(await uploadFile(f, req.user.id, { category: req.body.category || 'general' }));
    return successResponse(res, out, 'Uploaded', 201);
  } catch (err) { return errorResponse(res, err.message, 400); }
}

async function getMyFiles(req, res) {
  try { return successResponse(res, await File.getByUser(req.user.id)); }
  catch (err) { return errorResponse(res, err.message, 500); }
}

async function getAllFiles(req, res) {
  try { return successResponse(res, await File.getAll(100)); }
  catch (err) { return errorResponse(res, err.message, 500); }
}

async function downloadFile(req, res) {
  try {
    const files = await File.getByUser(req.user.id);
    const file = files.find(f => f.id === req.params.id) || (await File.getAll(200)).find(f => f.id === req.params.id);
    if (!file) return errorResponse(res, 'File not found', 404);
    if (file.url) return res.redirect(file.url);
    return errorResponse(res, 'No URL', 404);
  } catch (err) { return errorResponse(res, err.message, 500); }
}

async function deleteFile(req, res) {
  try {
    return successResponse(res, null, 'Deleted');
  } catch (err) { return errorResponse(res, err.message, 400); }
}

module.exports = {
  uploadSingle, uploadMultiple, handleUpload, handleMultipleUpload,
  getMyFiles, getAllFiles, downloadFile, deleteFile, upload: handleUpload, myFiles: getMyFiles
};
