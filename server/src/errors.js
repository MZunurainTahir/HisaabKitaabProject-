/** An error that carries an HTTP status and a stable machine-readable code. */
export class ApiError extends Error {
  constructor(status, message, code = 'error', extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra; // e.g. { field } or { details }
  }
}

export const badRequest = (m, code = 'bad_request', extra) => new ApiError(400, m, code, extra);
export const unauthorized = (m = 'Authentication required.') => new ApiError(401, m, 'unauthenticated');
export const forbidden = (m = 'You do not have permission to do that.') => new ApiError(403, m, 'forbidden');
export const notFound = (m = 'Not found.') => new ApiError(404, m, 'not_found');
export const conflict = (m, extra) => new ApiError(409, m, 'conflict', extra);
export const invalid = (m, field) => new ApiError(422, m, 'validation_error', field ? { field } : {});
export const tooManyRequests = (m = 'Too many attempts. Please try again later.') => new ApiError(429, m, 'rate_limited');
