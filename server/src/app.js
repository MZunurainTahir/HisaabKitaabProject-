import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import helmet from 'helmet';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { buildApiRouter } from './routes/api.js';

const here = path.dirname(fileURLToPath(import.meta.url));

/** Builds the Express app. The repository (Mongo or in-memory) is injected, which keeps tests fast. */
export function createApp({ repo, config }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // behind Render/Heroku-style proxies so rate limiting sees the real IP

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'", ...config.clientOrigins],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: config.nodeEnv === 'production' ? [] : null
      }
    }
  }));
  app.use(cors({ origin: config.clientOrigins, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], allowedHeaders: ['Content-Type', 'Authorization'] }));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api', buildApiRouter({ repo, config }));
  app.use('/api', notFoundHandler);

  // Production: Express also serves the built React app, so one URL hosts everything.
  const dist = path.resolve(here, '../../client/dist');
  if (config.serveClient && fs.existsSync(path.join(dist, 'index.html'))) {
    app.use(express.static(dist));
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use(errorHandler());
  return app;
}
export default createApp();
