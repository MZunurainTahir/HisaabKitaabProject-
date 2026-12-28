import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const here = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(here, '../..');

// Load server/.env first (if present), then root .env without overwriting explicitly set env vars.
dotenv.config({ path: path.join(rootDir, 'server/.env'), override: false });
dotenv.config({ path: path.join(rootDir, '.env'), override: false });

/**
 * All configuration comes from environment variables.
 * Secrets are never hard-coded and .env is git-ignored.
 */
export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const databaseUrl = env.DATABASE_URL || env.DIRECT_URL || '';
  const store = env.STORE === 'memory' ? 'memory' : (databaseUrl || nodeEnv !== 'test' ? 'postgres' : 'memory');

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

  if (store === 'postgres' && !databaseUrl && nodeEnv !== 'test') {
    throw new Error('DATABASE_URL is not set. Set DATABASE_URL in .env or run with STORE=memory.');
  }

  const rawOrigins = [env.CLIENT_ORIGIN, env.CLIENT_URL, 'http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173']
    .filter(Boolean)
    .join(',');
  const clientOrigins = [...new Set(rawOrigins.split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean))];

  const captchaSecretKey = env.CAPTCHA_SECRET_KEY || '';
  const captchaProvider = env.CAPTCHA_PROVIDER
    || (captchaSecretKey && env.VITE_CAPTCHA_SITE_KEY ? 'turnstile' : 'svg');
  const captchaSecret = captchaSecretKey || crypto.createHmac('sha256', jwtSecret).update('hk_captcha_v3').digest('hex');

  return {
    nodeEnv,
    store,
    port: Number(env.PORT) || 5000,
    databaseUrl,
    directUrl: env.DIRECT_URL || databaseUrl,
    supabaseUrl: env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '',
    supabaseServiceKey: env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY || '',
    supabasePublishableKey: env.SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '',
    jwtSecret,
    jwtExpiresIn: env.JWT_EXPIRES_IN || '8h',
    jwtRememberExpiresIn: env.JWT_REMEMBER_EXPIRES_IN || '15d',
    bcryptRounds: Number(env.BCRYPT_ROUNDS) || (nodeEnv === 'test' ? 4 : 12),
    clientOrigins,
    captchaProvider,
    captchaSecret,
    captchaSiteKey: env.VITE_CAPTCHA_SITE_KEY || '',
    rateLimit: nodeEnv !== 'test' && env.DISABLE_RATE_LIMIT !== '1',
    serveClient: env.SERVE_CLIENT !== '0',
    isOriginAllowed(origin) {
      if (!origin) return true;
      const normalized = origin.replace(/\/$/, '');
      if (clientOrigins.includes(normalized)) return true;
      try {
        const u = new URL(normalized);
        if (u.protocol === 'https:' && u.hostname.endsWith('.vercel.app')) return true;
        if ((u.hostname === 'localhost' || u.hostname === '127.0.0.1') && (u.protocol === 'http:' || u.protocol === 'https:')) return true;
      } catch {
        return false;
      }
      return false;
    }
  };
}
