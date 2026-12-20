const AppError = require('../utils/AppError');

// Handles requests to routes that do not exist by forwarding a 404 AppError.
// Ensures unknown endpoints return the same JSON error format as the rest of the API.
function notFoundHandler(req, res, next) {
  const message = `Route not found: ${req.method} ${req.originalUrl}`;
  next(new AppError(message, 404, 'NOT_FOUND'));
}

// Converts thrown errors into a consistent JSON error response for the client.
// Centralizes status codes, Mongoose error mapping, and stack hiding in production.
function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  let code = err.code || 'INTERNAL_ERROR';
  let message = err.message || 'Something went wrong';
  let details = err.details || null;

  if ([
  'MongoNetworkError',
  'MongoNetworkTimeoutError',
  'MongoServerSelectionError',
  'MongooseServerSelectionError',
  'MongoNotConnectedError',
  'MongoTopologyClosedError',
  'MongoWaitQueueTimeoutError',
  'MongoPoolClearedError',
  'PoolClearedError'
].includes(err.name) || err.code === 'ECONNRESET') {
  statusCode = 503;
  code = 'DATABASE_UNAVAILABLE';
  message = 'Database temporarily unavailable. Please retry.';
  details = null;
} else if (err.code === 11000) {
    statusCode = 409;
    code = 'DUPLICATE_KEY';
    const duplicateField = Object.keys(err.keyValue || {})[0] || 'field';
    message = `A record with that ${duplicateField} already exists`;
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Database validation failed';
    details = Object.values(err.errors).map((item) => item.message);
  } else if (err.name === 'CastError') {
    statusCode = 400;
    code = 'INVALID_ID';
    message = `Invalid ${err.path}: ${err.value}`;
  } else if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    code = 'INVALID_TOKEN';
    message = 'Invalid authentication token';
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    code = 'TOKEN_EXPIRED';
    message = 'Authentication token has expired';
  }

  const responseBody = {
    success: false,
    error: {
      message,
      code
    }
  };

  if (details) {
    responseBody.error.details = details;
  }

  if (process.env.NODE_ENV === 'development' && statusCode === 500) {
    responseBody.error.stack = err.stack;
  }

  res.status(statusCode).json(responseBody);
}

module.exports = { notFoundHandler, errorHandler };
