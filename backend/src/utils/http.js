/**
 * Shared HTTP response helpers. Standard error shape:
 * { "error": { "code": "...", "message": "...", "details"?: ... } }
 */

function sendError(res, status, code, message, details) {
  const body = { error: { code, message } };
  if (details !== undefined) body.error.details = details;
  return res.status(status).json(body);
}

/** Honest 503 for any operation that requires unavailable persistence. */
function send503(res, capability) {
  return sendError(
    res,
    503,
    'SERVICE_UNAVAILABLE',
    `This operation requires ${capability}, which is not available in this backend. ` +
      'No data was stored and no operation was simulated.',
    { capability, storage: 'none' }
  );
}

module.exports = { sendError, send503 };
