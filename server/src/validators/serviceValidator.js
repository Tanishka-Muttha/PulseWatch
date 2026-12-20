const Joi = require('joi');

const objectIdRule = Joi.string().hex().length(24);

// Validates that a URL uses HTTP or HTTPS and contains no embedded credentials.
// Prevents malformed or secret-bearing URLs from being stored for monitoring.
function validateUrl(value, helpers) {
  if (typeof value !== 'string' || !value.trim()) {
    return helpers.message('Service URL is required');
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(value.trim());
  } catch (err) {
    return helpers.message('Please provide a valid URL');
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    return helpers.message('Service URL must use http or https protocol');
  }

  if (parsedUrl.username || parsedUrl.password) {
    return helpers.message('Service URL must not contain credentials');
  }

  return value;
}

const createServiceSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required().messages({
    'string.empty': 'Name is required',
    'string.min': 'Name must be at least 2 characters',
    'string.max': 'Name must be at most 100 characters',
    'any.required': 'Name is required'
  }),
  url: Joi.string().trim().required().custom(validateUrl, 'URL validation').messages({
    'string.empty': 'URL is required',
    'any.required': 'URL is required'
  }),
  severity: Joi.string().valid('low', 'medium', 'high', 'critical').required().messages({
    'any.only': 'Severity must be one of low, medium, high, critical',
    'any.required': 'Severity is required'
  }),
  owner: objectIdRule.required().messages({
    'string.hex': 'Owner must be a valid MongoDB ObjectId',
    'string.length': 'Owner must be a valid MongoDB ObjectId',
    'any.required': 'Owner is required'
  })
});

const updateServiceSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).optional(),
  url: Joi.string().trim().optional().custom(validateUrl, 'URL validation'),
  severity: Joi.string().valid('low', 'medium', 'high', 'critical').optional(),
  owner: objectIdRule.optional()
}).min(1).messages({
  'object.min': 'At least one valid field must be provided for update'
});

const serviceChecksQuerySchema = Joi.object({
  range: Joi.string().valid('1h', '6h', '24h', '7d').default('24h').messages({
    'any.only': 'Range must be one of 1h, 6h, 24h, 7d'
  })
});

module.exports = {
  createServiceSchema,
  updateServiceSchema,
  serviceChecksQuerySchema
};