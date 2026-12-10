/**
 * Central Express error handler.
 * Parser errors are translated to precise client responses; unexpected errors
 * are logged server-side and never exposed to clients.
 */
function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({
      error: {
        code: 'BODY_TOO_LARGE',
        message: 'Request body exceeds the allowed size limit.',
      },
    });
  }

  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Request body must contain valid JSON.',
      },
    });
  }

  const method = req && req.method ? req.method : 'UNKNOWN';
  const requestPath = req && req.path ? req.path : 'unknown';
  console.error(
    `Unhandled error on ${method} ${requestPath}:`,
    err && err.stack ? err.stack : err
  );

  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
    },
  });
}

module.exports = errorHandler;
