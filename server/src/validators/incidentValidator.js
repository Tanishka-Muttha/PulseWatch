const Joi = require('joi');

const objectIdRule = Joi.string().hex().length(24);

const createIncidentSchema = Joi.object({
  title: Joi.string().trim().min(3).max(150).required().messages({
    'string.empty': 'Title is required',
    'string.min': 'Title must be at least 3 characters',
    'any.required': 'Title is required'
  }),
  description: Joi.string().trim().max(1000).allow('').optional(),
  service: objectIdRule.required().messages({
    'string.hex': 'Service must be a valid ID',
    'string.length': 'Service must be a valid ID',
    'any.required': 'Service ID is required'
  }),
  severity: Joi.string().valid('low', 'medium', 'high', 'critical').required().messages({
    'any.only': 'Severity must be one of low, medium, high, critical',
    'any.required': 'Severity is required'
  }),
  assignedTo: objectIdRule.optional().messages({
    'string.hex': 'assignedTo must be a valid user ID',
    'string.length': 'assignedTo must be a valid user ID'
  })
});

const updateStatusSchema = Joi.object({
  status: Joi.string().valid('open', 'investigating', 'resolved').required().messages({
    'any.only': 'Status must be one of open, investigating, resolved',
    'any.required': 'Status is required'
  }),
  message: Joi.string().trim().max(500).optional()
});

const assignIncidentSchema = Joi.object({
  assignedTo: objectIdRule.required().messages({
    'string.hex': 'assignedTo must be a valid user ID',
    'string.length': 'assignedTo must be a valid user ID',
    'any.required': 'assignedTo is required'
  })
});

const addCommentSchema = Joi.object({
  message: Joi.string().trim().min(1).max(1000).required().messages({
    'string.empty': 'Comment message is required',
    'any.required': 'Comment message is required'
  })
});

const listIncidentsQuerySchema = Joi.object({
  status: Joi.string().valid('open', 'investigating', 'resolved').optional(),
  severity: Joi.string().valid('low', 'medium', 'high', 'critical').optional(),
  service: objectIdRule.optional().messages({
    'string.hex': 'service filter must be a valid ID',
    'string.length': 'service filter must be a valid ID'
  }),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(50).default(10)
});

module.exports = {
  createIncidentSchema,
  updateStatusSchema,
  assignIncidentSchema,
  addCommentSchema,
  listIncidentsQuerySchema
};
