/**
 * Validation middleware factory. Parses req.body (or query) with a Zod
 * schema; on success replaces req.body with the parsed value; on failure
 * returns 400 with field-level details. Request bodies are never echoed
 * back in full, so sensitive fields cannot leak.
 *
 * Returned issue details are capped at MAX_ISSUES; details.totalIssues and
 * details.truncated tell the client if more were suppressed.
 */
const { sendError } = require('../utils/http');

const MAX_ISSUES = 10;

function summarize(issues) {
  return {
    totalIssues: issues.length,
    truncated: issues.length > MAX_ISSUES,
    issues: issues.slice(0, MAX_ISSUES).map((i) => ({
      field: i.path.join('.'),
      message: i.message,
    })),
  };
}

function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Request body is invalid.', summarize(result.error.issues));
    }
    req.body = result.data;
    next();
  };
}

function validateQuery(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.query ?? {});
    if (!result.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Query parameters are invalid.', summarize(result.error.issues));
    }
    req.query = result.data;
    next();
  };
}

module.exports = { validateBody, validateQuery };
