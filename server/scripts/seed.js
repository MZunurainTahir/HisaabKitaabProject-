/**
 * Seed script: creates the four demo accounts and the Hunza & Skardu trip in MongoDB.
 *   npm run seed                (needs MONGODB_URI in .env)
 *   SEED_PASSWORD=Secret123 npm run seed
 * Passwords are NOT stored in the repository: if SEED_PASSWORD is not set, a random one is printed once.
 */
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { loadConfig } from '../src/config.js';
import { createDemoTrip } from '../src/lib/demo.js';
import { connectMongo, createMongoRepo } from '../src/repo/mongo.js';
import mongoose from 'mongoose';

const config = loadConfig();
await connectMongo(config.mongoUri);
const repo = createMongoRepo();

if (process.argv.includes('--fresh')) {
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map(m => m.init()));
  console.log('Database cleared.');
}

const password = process.env.SEED_PASSWORD || crypto.randomBytes(5).toString('hex');
const hash = await bcrypt.hash(password, config.bcryptRounds);
const people = [['zun', 'Zun'], ['ali', 'Ali'], ['hira', 'Hira'], ['bilal', 'Bilal']];
const users = {};
for (const [username, displayName] of people) {
  users[username] = (await repo.findUserByUsername(username)) || (await repo.createUser({ username, displayName, passwordHash: hash }));
}
await createDemoTrip(repo, { leader: users.zun, guests: { Ali: users.ali, Hira: users.hira, Bilal: users.bilal } });

console.log('Seeded trip "Hunza & Skardu Expedition" with 7 expenses and 2 payments.');
console.log(`Accounts (password: ${password})`);
console.log('  zun   -> leader   (can do everything)');
console.log('  ali   -> member   (edits only own expenses)');
console.log('  hira  -> member');
console.log('  bilal -> viewer   (read-only)');
await repo.close();
