import { createApp } from '../src/createApp.js';
import { loadConfig } from '../src/config.js';
import { connectMongo, createMongoRepo } from '../src/repo/mongo.js';

let appPromise;

async function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      const config = loadConfig();
      await connectMongo(config.mongoUri);
      const repo = createMongoRepo();
      return createApp({ repo, config });
    })();
  }
  return appPromise;
}

export default async function handler(req, res) {
  const app = await getApp();
  return app(req, res);
}