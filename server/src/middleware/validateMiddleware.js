const AppError = require('../utils/AppError');

// Returns Express middleware that validates req.body against a Joi schema.
// Rejects malformed payloads early before they reach controllers or database calls.
function validateBody(schema, options = {}) {
  const joiOptions = {
    abortEarly: false,
    stripUnknown: options.stripUnknown !== undefined ? options.stripUnknown : true,
    allowUnknown: options.allowUnknown !== undefined ? options.allowUnknown : false
  };

  // Validates the incoming request body and replaces req.body with cleaned values.
  // Forwards a 400 AppError with field details when validation fails.
  return function validateRequest(req, res, next) {
    const { error, value } = schema.validate(req.body, joiOptions);

    if (error) {
      const details = error.details.map((item) => item.message);
      return next(new AppError('Validation failed', 400, 'VALIDATION_ERROR', details));
    }

    req.body = value;
    return next();
  };
}

// Returns Express middleware that validates req.query against a Joi schema.
// Rejects invalid filters or pagination parameters before querying the database.
function validateQuery(schema) {
  // Validates query string parameters and converts numeric fields like page and limit.
  // Forwards a 400 AppError with details if any query parameter is invalid or unknown.
  return function validateQueryRequest(req, res, next) {
    const { error, value } = schema.validate(req.query, {
      abortEarly: false,
      allowUnknown: false,
      convert: true
    });

    if (error) {
      const details = error.details.map((item) => item.message);
      return next(new AppError('Invalid query parameters', 400, 'VALIDATION_ERROR', details));
    }

    req.query = value;
    return next();
  };
}

module.exports = { validateBody, validateQuery };
