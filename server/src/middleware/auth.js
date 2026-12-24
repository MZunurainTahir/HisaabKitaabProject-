import jwt from 'jsonwebtoken';
import { unauthorized } from '../errors.js';

export function signToken(user, config) {
  return jwt.sign({ sub: user.id, username: user.username, name: user.displayName }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: config.jwtExpiresIn
  });
}

/** Reads "Authorization: Bearer <token>", verifies it and puts the caller in req.user. */
export function requireAuth(config) {
  return (req, _res, next) => {
    const header = req.get('authorization') || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) return next(unauthorized());
    try {
      const claims = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
      req.user = { id: claims.sub, username: claims.username, displayName: claims.name };
      next();
    } catch {
      next(unauthorized('Your session has expired or the token is invalid. Please sign in again.'));
    }
  };
}
