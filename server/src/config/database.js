import { MongoClient } from 'mongodb';
import { env } from './env.js';
import { ensureIndexes } from './indexes.js';

let client = null;
let db = null;
let memoryServer = null;

export async function connectDatabase() {
  if (db) return db;
  let uri = env.MONGODB_URI;
  if (!uri) {
    if (env.USE_MEMORY_DB !== 'true') {
      throw new Error('MONGODB_URI is not set (or set USE_MEMORY_DB=true for a throwaway local database).');
    }
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri();
    console.log('[db] Using in-memory MongoDB (data is lost on exit).');
  }
  client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  await client.connect();
  db = client.db(env.DATABASE_NAME);
  await ensureIndexes(db);
  return db;
}

export function getDb() {
  if (!db) throw new Error('Database not connected. Call connectDatabase() first.');
  return db;
}

export const col = (name) => getDb().collection(name);

export async function healthCheck() {
  const res = await getDb().command({ ping: 1 });
  return res.ok === 1;
}

export async function closeDatabase() {
  if (client) await client.close();
  if (memoryServer) await memoryServer.stop();
  client = db = memoryServer = null;
}
