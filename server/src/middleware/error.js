import { ApiError } from '../errors.js';

export function notFoundHandler(req, _res, next) {
  next(new ApiError(404, `No route for ${req.method} ${req.originalUrl.split('?')[0]}`, 'not_found'));
}

/** One JSON error shape for everything: { error: { code, message, field?, details? } } */
export function errorHandler(logger = console) {
  // eslint-disable-next-line no-unused-vars
  return (err, _req, res, _next) => {
    if (err instanceof ApiError) {
      return res.status(err.status).json({ error: { code: err.code, message: err.message, ...err.extra } });
    }
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { code: 'bad_json', message: 'Request body is not valid JSON.' } });
    }
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ error: { code: 'too_large', message: 'Request body is too large.' } });
    }
    if (err.name === 'ValidationError' || err.name === 'CastError') {
      return res.status(422).json({ error: { code: 'validation_error', message: 'The data did not pass database validation.' } });
    }
    logger.error('[error]', err); // details stay in the server log
    res.status(500).json({ error: { code: 'server_error', message: 'Something went wrong on the server.' } });
  };
}
