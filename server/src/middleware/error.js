import { ApiError } from '../errors.js';

export function notFoundHandler(req, _res, next) {
  next(new ApiError(404, `No route for ${req.method} ${req.originalUrl.split('?')[0]}`, 'not_found'));
}

/**
 * Centralized JSON error handler returning clean JSON:
 * { error, code, details, message }
 * Stack traces are never exposed to API callers.
 */
export function errorHandler(logger = console) {
  // eslint-disable-next-line no-unused-vars
  return (err, _req, res, _next) => {
    if (err instanceof ApiError) {
      const details = err.extra?.details ?? (err.extra?.field ? { field: err.extra.field } : undefined);
      return res.status(err.status).json({
        error: err.message,
        code: err.code,
        message: err.message,
        ...(details !== undefined ? { details } : {}),
        ...(err.extra?.field ? { field: err.extra.field } : {})
      });
    }
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Request body is not valid JSON.', code: 'bad_json', message: 'Request body is not valid JSON.' });
    }
    if (err.type === 'entity.too.large' || err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Payload or uploaded file exceeds maximum allowed size.', code: 'too_large', message: 'Payload or uploaded file exceeds maximum allowed size.' });
    }
    if (err.code === '23505') {
      return res.status(409).json({ error: 'A duplicate record already exists.', code: 'conflict', message: 'A duplicate record already exists.' });
    }
    if (err.code === '22P02') {
      return res.status(400).json({ error: 'Invalid identifier format.', code: 'bad_id', message: 'Invalid identifier format.' });
    }
    if (err.code === '23503' || err.code === '23514' || err.name === 'ValidationError') {
      return res.status(422).json({ error: 'The provided data did not pass database constraints.', code: 'validation_error', message: 'The provided data did not pass database constraints.' });
    }
    if (err.message === 'CORS origin denied') {
      return res.status(403).json({ error: 'Origin not allowed by CORS policy.', code: 'cors_forbidden', message: 'Origin not allowed by CORS policy.' });
    }
    logger.error('[error]', err);
    res.status(500).json({
      error: 'Something went wrong on the server.',
      code: 'server_error',
      message: 'Something went wrong on the server.'
    });
  };
}
