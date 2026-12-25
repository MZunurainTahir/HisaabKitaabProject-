import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import helmet from 'helmet';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { buildApiRouter } from './routes/api.js';

const here = path.dirname(fileURLToPath(import.meta.url));

/** Builds the Express app. Repository is injected (PostgreSQL or in-memory). */
export function createApp({ repo, config }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const corsOptions = {
    origin(origin, cb) {
      if (config.isOriginAllowed(origin)) return cb(null, true);
      return cb(new Error('CORS origin denied'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    optionsSuccessStatus: 204
  };

  app.use(cors(corsOptions));
  app.options('*', cors(corsOptions));

  app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://challenges.cloudflare.com', 'https://js.hcaptcha.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://*.supabase.co'],
        frameSrc: ["'self'", 'https://challenges.cloudflare.com', 'https://newassets.hcaptcha.com'],
        connectSrc: ["'self'", ...config.clientOrigins, 'https://*.supabase.co', 'https://*.vercel.app'],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: config.nodeEnv === 'production' ? [] : null
      }
    }
  }));

  app.use(express.json({ limit: '250kb' }));

  app.use('/api', buildApiRouter({ repo, config }));
  app.use('/api', notFoundHandler);

  // Serve built client when running as unified local server
  const dist = path.resolve(here, '../../client/dist');
  if (config.serveClient && fs.existsSync(path.join(dist, 'index.html'))) {
    app.use(express.static(dist));
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  } else {
    app.get('/', (_req, res) => res.json({ service: 'HisaabKitab API', status: 'ok', docs: '/api/docs' }));
  }

  app.use(errorHandler());
  return app;
}
