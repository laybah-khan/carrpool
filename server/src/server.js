import { env } from './config/env.js';
import { connectDatabase, closeDatabase } from './config/database.js';
import { createApp } from './app.js';

const db = await connectDatabase();
if (env.SEED_ON_START === 'true') {
  const { seed } = await import('../scripts/seed-data.js');
  await seed(db);
}

const server = createApp().listen(env.PORT, () => {
  console.log(`[carrpool] API listening on http://localhost:${env.PORT}/api (${env.NODE_ENV})`);
});

let closing = false;
async function shutdown(signal) {
  if (closing) return;
  closing = true;
  console.log(`\n[carrpool] ${signal} received, shutting down...`);
  server.close(async () => {
    await closeDatabase();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
