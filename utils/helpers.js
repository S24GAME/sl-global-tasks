const crypto = require('crypto');

function generateId(prefix = '') {
  return `${prefix}${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
}

function sanitizeString(str, maxLength = 500) {
  if (typeof str !== 'string') return '';
  return str.trim().slice(0, maxLength).replace(/[<>]/g, '');
}

function formatCurrency(amount, currency = 'USD') {
  const num = parseFloat(amount) || 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2
  }).format(num);
}

function calculateTrustScore(user) {
  const completed = user.completedTasks || 0;
  const rejected = user.rejectedProofs || 0;
  const verified = user.verifiedProofs || 0;
  const fraud = user.fraudFlags || 0;
  const total = completed + rejected || 1;
  const successRate = completed / total;
  let score = 40
    + Math.min(30, completed * 2)
    + Math.min(15, verified)
    + Math.round(successRate * 20)
    - Math.min(40, rejected * 4)
    - Math.min(30, fraud * 15);
  return Math.max(0, Math.min(100, Math.round(score)));
}

function paginate(array, page = 1, limit = 20) {
  const p = Math.max(1, parseInt(page, 10) || 1);
  const l = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
  const start = (p - 1) * l;
  return {
    data: array.slice(start, start + l),
    pagination: {
      page: p,
      limit: l,
      total: array.length,
      totalPages: Math.ceil(array.length / l) || 1
    }
  };
}

function successResponse(res, data = null, message = 'Success', status = 200) {
  return res.status(status).json({
    success: true,
    message,
    data
  });
}

function errorResponse(res, message = 'Error', status = 400, errors = null) {
  return res.status(status).json({
    success: false,
    message,
    errors
  });
}

module.exports = {
  generateId,
  sanitizeString,
  formatCurrency,
  calculateTrustScore,
  paginate,
  successResponse,
  errorResponse
};
