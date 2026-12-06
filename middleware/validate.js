const { validationResult } = require('express-validator');
const { errorResponse } = require('../utils/helpers');

function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return errorResponse(res, 'Validation failed', 400, errors.array().map(e => ({
      field: e.path || e.param,
      message: e.msg
    })));
  }
  next();
}

module.exports = { validate };
