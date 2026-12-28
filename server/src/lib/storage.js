import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { invalid } from '../errors.js';

const ALLOWED_MIME = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['application/pdf', 'pdf']
]);

let cachedClient = null;
let cachedKey = '';

function getSupabase(config) {
  if (!config.supabaseUrl || !config.supabaseServiceKey) return null;
  const key = `${config.supabaseUrl}:${config.supabaseServiceKey}`;
  if (!cachedClient || cachedKey !== key) {
    cachedClient = createClient(config.supabaseUrl, config.supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    cachedKey = key;
  }
  return cachedClient;
}

/**
 * Uploads a validated receipt or avatar file to Supabase Storage.
 * In memory/test mode without Supabase credentials, falls back to a safe data URL for small images.
 */
export async function uploadFile({ file, bucket = 'receipts', ownerId, config }) {
  if (!file) throw invalid('No file provided.', 'file');
  const ext = ALLOWED_MIME.get(file.mimetype);
  if (!ext) {
    throw invalid('Only JPG, PNG, WebP images or PDF files are allowed.', 'file');
  }
  if (bucket === 'avatars' && file.mimetype === 'application/pdf') {
    throw invalid('Avatars must be JPG, PNG, or WebP images.', 'file');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw invalid('File must be 5 MB or smaller.', 'file');
  }

  const supabase = getSupabase(config);
  if (supabase) {
    const objectPath = `${ownerId}/${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    let { error } = await supabase.storage.from(bucket).upload(objectPath, file.buffer, {
      contentType: file.mimetype,
      upsert: false
    });
    if (error && /not found/i.test(error.message)) {
      await supabase.storage.createBucket(bucket, { public: true, fileSizeLimit: 5 * 1024 * 1024 });
      ({ error } = await supabase.storage.from(bucket).upload(objectPath, file.buffer, {
        contentType: file.mimetype,
        upsert: false
      }));
    }
    if (error) {
      throw new Error(`Storage upload failed: ${error.message}`);
    }
    const { data } = supabase.storage.from(bucket).getPublicUrl(objectPath);
    return { url: data.publicUrl, path: objectPath, storage: 'supabase' };
  }

  // Fallback for local memory/test mode without Supabase Storage
  if (file.size > 512 * 1024) {
    throw invalid('File is too large for local memory fallback (max 512 KB).', 'file');
  }
  return {
    url: `data:${file.mimetype};base64,${file.buffer.toString('base64')}`,
    path: `inline/${Date.now()}.${ext}`,
    storage: 'inline'
  };
}
