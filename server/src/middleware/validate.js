import { ApiError } from '../errors.js';

/** Validates req[source] with a zod schema and replaces it with the parsed (trimmed/defaulted) value. */
export const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source] ?? {});
  if (!result.success) {
    const details = result.error.issues.map(i => ({ path: i.path.join('.'), message: i.message }));
    return next(new ApiError(422, `Invalid ${source}: ${details[0].path ? details[0].path + ' – ' : ''}${details[0].message}`, 'validation_error', { details }));
  }
  req[source] = result.data;
  next();
};
