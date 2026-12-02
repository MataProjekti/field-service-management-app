import { config } from './config.js';
import { createApp } from './app.js';
import { closeDb, initDb } from './db/index.js';
import { seedDatabase } from './seed.js';

async function main() {
  const db = await initDb();
  await db.waitReady;
  const seeded = await seedDatabase(false);
  if (seeded.seeded) console.log('[db] Demo podaci su inicijalizovani.');
  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log('');
    console.log('  PlanServis24/7');
    console.log(`  Aplikacija:  http://localhost:${config.port}`);
    console.log(`  API:         http://localhost:${config.port}/api/public/health`);
    console.log('  Admin:       admin@admin.com / admin');
    console.log('  Klijent:     covek@covek.com / covek');
    console.log('');
  });
  const shutdown = async () => {
    console.log('\n[server] Zaustavljanje...');
    server.close(async () => {
      await closeDb();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error('[server] Neuspešno pokretanje', error);
  process.exit(1);
});
