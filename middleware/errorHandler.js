const { errorResponse } = require('../utils/helpers');

function errorHandler(err, req, res, next) {
  console.error('[Error]', err.message, err.stack);

  if (err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return errorResponse(res, 'File too large', 400);
    }
    return errorResponse(res, err.message || 'Upload error', 400);
  }

  if (err.status || err.statusCode) {
    return errorResponse(res, err.message || 'Error', err.status || err.statusCode);
  }

  const status = process.env.NODE_ENV === 'production' ? 500 : 500;
  const message = process.env.NODE_ENV === 'production'
    ? 'Internal server error'
    : err.message || 'Internal server error';

  return errorResponse(res, message, status);
}

function notFound(req, res) {
  return errorResponse(res, `Route not found: ${req.method} ${req.originalUrl}`, 404);
}

module.exports = { errorHandler, notFound };
