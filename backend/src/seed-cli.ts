import { initDb, closeDb } from './db/index.js';
import { seedDatabase } from './seed.js';

const force = process.argv.includes('--force');
const db = await initDb();
await db.waitReady;
const result = await seedDatabase(force);
console.log(result.seeded ? 'Demo baza je uspešno popunjena.' : 'Baza već sadrži podatke. Koristite --force za reset.');
await closeDb();
