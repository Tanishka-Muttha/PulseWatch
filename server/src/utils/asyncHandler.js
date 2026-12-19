// Wraps an async Express route handler and forwards rejected promises to next().
// Prevents repeating try/catch blocks in every controller function.
function asyncHandler(fn) {
  // Executes the wrapped handler and catches any async error for Express middleware.
  // Ensures unhandled promise rejections always reach the central error handler.
  return function wrappedHandler(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = asyncHandler;
