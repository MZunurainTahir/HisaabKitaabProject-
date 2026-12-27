/**
 * Runs the SAME API suite against a real MongoDB (started in memory by mongodb-memory-server)
 * so the Mongoose schemas, indexes, queries and validators are exercised.
 * The first run downloads a MongoDB binary (~100 MB). To use your own database instead:
 *   TEST_MONGODB_URI=mongodb://127.0.0.1:27017/hisaab_test npm test   (the database is wiped!)
 */
import mongoose from 'mongoose';
import { after, describe, it } from 'node:test';
import { connectMongo, createMongoRepo } from '../src/repo/mongo.js';
import { apiSuite } from './contract.js';

let server = null;
let uri = process.env.TEST_MONGODB_URI;
let reason = null;

if (!uri) {
  try {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    server = await MongoMemoryServer.create();
    uri = server.getUri('hisaab_test');
  } catch (err) {
    reason = `MongoDB binary unavailable (${String(err.message).split('\n')[0]})`;
  }
}

if (reason) {
  describe('API (mongo)', () => { it('SKIPPED: ' + reason, { skip: reason }, () => {}); });
} else {
  apiSuite('mongo', async () => {
    await connectMongo(uri);
    await mongoose.connection.dropDatabase();
    await Promise.all(Object.values(mongoose.models).map(m => m.init()));
    return createMongoRepo();
  });
  after(async () => { await mongoose.disconnect(); if (server) await server.stop(); });
}
