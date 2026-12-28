import { createApp } from '../src/createApp.js';
import { loadConfig } from '../src/config.js';
import { connectPostgres, createPostgresRepo } from '../src/repo/postgres.js';

let appPromise;

async function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      const config = loadConfig({ ...process.env, SERVE_CLIENT: '0' });
      const pool = await connectPostgres(config.databaseUrl);
      const repo = createPostgresRepo(pool);
      return createApp({ repo, config });
    })().catch(err => {
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
}

export default async function handler(req, res) {
  const app = await getApp();
  return app(req, res);
}
