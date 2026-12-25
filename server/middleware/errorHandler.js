const { env } = require('../config/env');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({
    error: status === 500 ? 'Something went wrong. Please try again.' : err.message,
    ...(env.NODE_ENV !== 'production' ? { detail: err.message, stack: err.stack } : {}),
  });
}

module.exports = { errorHandler };
