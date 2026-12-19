class AppError extends Error {
  // Creates a structured operational error with an HTTP status code and error code.
  // Allows controllers and services to throw predictable errors for the central handler.
  constructor(message, statusCode, code, details) {
    super(message);
    this.statusCode = statusCode || 500;
    this.code = code || 'INTERNAL_ERROR';
    this.details = details || null;
    this.isOperational = true;
  }
}

module.exports = AppError;
