import crypto from 'node:crypto';
import 'dotenv/config';

/**
 * All configuration comes from environment variables (see .env.example).
 * Secrets are never hard-coded and .env is git-ignored.
 */
export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const store = env.STORE === 'memory' ? 'memory' : 'mongo';

  let jwtSecret = env.JWT_SECRET;
  if (!jwtSecret) {
    if (nodeEnv === 'production') {
      throw new Error('JWT_SECRET must be set in production (use a random string of 32+ characters).');
    }
    jwtSecret = crypto.randomBytes(32).toString('hex');
    if (nodeEnv !== 'test') console.warn('[config] JWT_SECRET not set: using a random one (logins reset on restart).');
  } else if (jwtSecret.length < 32 && nodeEnv === 'production') {
    throw new Error('JWT_SECRET is too short: use at least 32 characters.');
  }

  if (store === 'mongo' && !env.MONGODB_URI && nodeEnv !== 'test') {
    throw new Error('MONGODB_URI is not set. Copy .env.example to .env, or run `npm run dev:memory` for a database-free demo.');
  }

  return {
    nodeEnv,
    store,
    port: Number(env.PORT) || 5000,
    mongoUri: env.MONGODB_URI,
    jwtSecret,
    jwtExpiresIn: env.JWT_EXPIRES_IN || '8h',
    bcryptRounds: Number(env.BCRYPT_ROUNDS) || 10,
    clientOrigins: (env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map(s => s.trim()).filter(Boolean),
    rateLimit: nodeEnv !== 'test',
    serveClient: env.SERVE_CLIENT !== '0'
  };
}
