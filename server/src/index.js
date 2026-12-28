import bcrypt from 'bcryptjs';
import { createApp } from './createApp.js';
import { loadConfig } from './config.js';
import { createDemoGroup } from './lib/demo.js';
import { createMemoryRepo } from './repo/memory.js';
import { connectPostgres, createPostgresRepo } from './repo/postgres.js';

const config = loadConfig();
let repo;

if (config.store === 'memory') {
  repo = createMemoryRepo();
  const hash = await bcrypt.hash('Demo@1234', config.bcryptRounds);
  const mk = (email, firstName, lastName) => repo.createUser({
    email,
    firstName,
    lastName,
    displayName: `${firstName} ${lastName}`,
    dob: '1999-05-15',
    passwordHash: hash
  });
  const [zun, ali, hira, bilal] = await Promise.all([
    mk('zun@hisaabkitab.app', 'Zun', 'Tahir'),
    mk('ali@hisaabkitab.app', 'Ali', 'Raza'),
    mk('hira@hisaabkitab.app', 'Hira', 'Khan'),
    mk('bilal@hisaabkitab.app', 'Bilal', 'Ahmed')
  ]);
  await createDemoGroup(repo, { leader: zun, guests: { Ali: ali, Hira: hira, Bilal: bilal } });
  console.log('[demo] In-memory store active. Demo accounts: zun@hisaabkitab.app / ali@hisaabkitab.app / hira@hisaabkitab.app / bilal@hisaabkitab.app (Demo@1234)');
} else {
  const pool = await connectPostgres(config.databaseUrl);
  repo = createPostgresRepo(pool);
  console.log('[db] Connected to Supabase PostgreSQL');
}

createApp({ repo, config }).listen(config.port, () => {
  console.log(`[api] HisaabKitab 3.0 API listening on http://localhost:${config.port} (${config.nodeEnv}, store=${config.store})`);
});
