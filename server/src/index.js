import { createApp } from './createApp.js';
import { loadConfig } from './config.js';
import { createDemoTrip } from './lib/demo.js';
import { createMemoryRepo } from './repo/memory.js';
import { connectMongo, createMongoRepo } from './repo/mongo.js';
import bcrypt from 'bcryptjs';

const config = loadConfig();
let repo;

if (config.store === 'memory') {
  repo = createMemoryRepo();
  // Demo mode: pre-load the four demo users so every role can be tried without a database.
  const hash = await bcrypt.hash('demo12345', config.bcryptRounds);
  const mk = (username, displayName) => repo.createUser({ username, displayName, passwordHash: hash });
  const [zun, ali, hira, bilal] = [await mk('zun', 'Zun'), await mk('ali', 'Ali'), await mk('hira', 'Hira'), await mk('bilal', 'Bilal')];
  await createDemoTrip(repo, { leader: zun, guests: { Ali: ali, Hira: hira, Bilal: bilal } });
  console.log('[demo] In-memory store. Accounts zun / ali / hira / bilal, password demo12345 (leader, member, member, viewer). Data resets on restart.');
} else {
  await connectMongo(config.mongoUri);
  repo = createMongoRepo();
  console.log('[db] Connected to MongoDB');
}

createApp({ repo, config }).listen(config.port, () => {
  console.log(`[api] HisaabKitab API listening on http://localhost:${config.port} (${config.nodeEnv}, store=${config.store})`);
});
