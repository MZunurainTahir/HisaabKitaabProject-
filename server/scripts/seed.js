import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { loadConfig } from '../src/config.js';
import { createDemoGroup } from '../src/lib/demo.js';
import { connectPostgres, createPostgresRepo } from '../src/repo/postgres.js';

const config = loadConfig();
const pool = await connectPostgres(config.databaseUrl);
const repo = createPostgresRepo(pool);

const password = process.env.SEED_PASSWORD || `Demo@${crypto.randomBytes(4).toString('hex')}1`;
const hash = await bcrypt.hash(password, config.bcryptRounds);

const people = [
  ['zun@hisaabkitab.app', 'Zun', 'Tahir'],
  ['ali@hisaabkitab.app', 'Ali', 'Raza'],
  ['hira@hisaabkitab.app', 'Hira', 'Khan'],
  ['bilal@hisaabkitab.app', 'Bilal', 'Ahmed']
];

const users = {};
for (const [email, firstName, lastName] of people) {
  users[firstName] = (await repo.findUserByEmail(email))
    || (await repo.createUser({
      email,
      firstName,
      lastName,
      displayName: `${firstName} ${lastName}`,
      dob: '1999-05-15',
      passwordHash: hash
    }));
}

const existingGroups = await repo.listGroupsForUser(users.Zun.id);
if (existingGroups.length === 0) {
  await createDemoGroup(repo, {
    leader: users.Zun,
    guests: { Ali: users.Ali, Hira: users.Hira, Bilal: users.Bilal }
  });
  console.log('Seeded "Hunza & Skardu Expedition, Autumn 2026" in Supabase PostgreSQL.');
} else {
  console.log('Demo group already exists for Zun.');
}

console.log(`Seeded accounts (password: ${password}):`);
console.log('  zun@hisaabkitab.app   -> OWNER');
console.log('  ali@hisaabkitab.app   -> ADMIN');
console.log('  hira@hisaabkitab.app  -> MEMBER');
console.log('  bilal@hisaabkitab.app -> VIEWER');

await repo.close();
