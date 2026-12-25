import jwt from 'jsonwebtoken';
import { unauthorized } from '../errors.js';

export function signToken(user, config, { rememberMe = false } = {}) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      name: user.displayName
    },
    config.jwtSecret,
    {
      algorithm: 'HS256',
      expiresIn: rememberMe ? config.jwtRememberExpiresIn : config.jwtExpiresIn
    }
  );
}

/** Reads "Authorization: Bearer <token>", verifies it and sets req.user. */
export function requireAuth(config, repo = null) {
  return async (req, _res, next) => {
    const header = req.get('authorization') || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) return next(unauthorized());
    try {
      const claims = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
      if (repo) {
        const fresh = await repo.findUserById(claims.sub);
        if (!fresh) return next(unauthorized('Account no longer exists. Please sign in again.'));
        req.user = {
          id: fresh.id,
          email: fresh.email,
          username: fresh.username,
          firstName: fresh.firstName,
          lastName: fresh.lastName,
          displayName: fresh.displayName,
          dob: fresh.dob,
          avatarUrl: fresh.avatarUrl,
          defaultCurrency: fresh.defaultCurrency,
          theme: fresh.theme
        };
      } else {
        req.user = {
          id: claims.sub,
          email: claims.email,
          firstName: claims.firstName,
          lastName: claims.lastName,
          displayName: claims.name
        };
      }
      next();
    } catch {
      next(unauthorized('Your session has expired or the token is invalid. Please sign in again.'));
    }
  };
}
