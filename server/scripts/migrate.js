import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';
import { createClient } from '@supabase/supabase-js';

const here = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(here, '../..');

dotenv.config({ path: path.join(rootDir, 'server/.env'), override: false });
dotenv.config({ path: path.join(rootDir, '.env'), override: false });

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!connectionString) {
  console.error('Missing DIRECT_URL or DATABASE_URL in environment.');
  process.exit(1);
}

const migrationsDir = path.join(rootDir, 'supabase/migrations');
const files = (await fs.readdir(migrationsDir)).filter(f => f.endsWith('.sql')).sort();

const pool = new pg.Pool({
  connectionString,
  ssl: { rejectUnauthorized: false }
});

try {
  for (const file of files) {
    const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
    console.log(`[migrate] Applying ${file}...`);
    await pool.query(sql);
    console.log(`[migrate] Applied ${file} successfully.`);
  }
} finally {
  await pool.end();
}

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
if (supabaseUrl && supabaseKey) {
  const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } });
  for (const bucket of ['receipts', 'avatars']) {
    const { data: existing } = await supabase.storage.getBucket(bucket);
    if (!existing) {
      const { error } = await supabase.storage.createBucket(bucket, { public: true, fileSizeLimit: 5 * 1024 * 1024 });
      if (error && !/already exists/i.test(error.message)) {
        console.warn(`[storage] Could not create bucket ${bucket}:`, error.message);
      } else {
        console.log(`[storage] Created public bucket "${bucket}"`);
      }
    } else {
      console.log(`[storage] Bucket "${bucket}" already exists`);
    }
  }
}
