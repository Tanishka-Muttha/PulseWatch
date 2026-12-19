const AppError = require('../utils/AppError');

// Returns Express middleware that validates req.body against a Joi schema.
// Rejects malformed payloads early before they reach controllers or database calls.
function validateBody(schema) {
  // Validates the incoming request body and replaces req.body with cleaned values.
  // Forwards a 400 AppError with field details when validation fails.
  return function validateRequest(req, res, next) {
    const { error, value } = schema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true
    });

    if (error) {
      const details = error.details.map((item) => item.message);
      return next(new AppError('Validation failed', 400, 'VALIDATION_ERROR', details));
    }

    req.body = value;
    return next();
  };
}

module.exports = { validateBody };
