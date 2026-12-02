import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { SCHEMA_SQL } from './schema.js';

type Row = Record<string, any>;

let db: PGlite | null = null;
let initPromise: Promise<PGlite> | null = null;

export async function initDb(dbPath?: string): Promise<PGlite> {
  if (db) return db;
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const target = dbPath ?? process.env.DB_PATH ?? './data/pgdata';
    if (target !== ':memory:') {
      fs.mkdirSync(path.dirname(path.resolve(target)), { recursive: true });
    }
    db = target === ':memory:' ? new PGlite() : new PGlite(target);
    await db.waitReady;
    await db.exec(SCHEMA_SQL);
    await db.exec(`
      ALTER TABLE companies ADD COLUMN IF NOT EXISTS website text;
      ALTER TABLE companies ADD COLUMN IF NOT EXISTS bank_name text;
      ALTER TABLE companies ADD COLUMN IF NOT EXISTS bank_account text;
    `);
    return db;
  })();
  return initPromise;
}

export function getDb(): PGlite {
  if (!db) throw new Error('Baza nije inicijalizovana. Pozovite initDb().');
  return db;
}

export async function query<T extends Row = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  const result = await getDb().query<T>(sql, params as any[]);
  return result.rows;
}

export async function queryOne<T extends Row = Row>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

export async function execute(sql: string, params: unknown[] = []): Promise<number> {
  const result = await getDb().query(sql, params as any[]);
  return result.affectedRows ?? 0;
}

export async function transaction<T>(fn: (tx: PGlite) => Promise<T>): Promise<T> {
  return getDb().transaction(async (tx) => fn(tx as unknown as PGlite));
}

export async function closeDb(): Promise<void> {
  if (db) {
    await db.close();
    db = null;
    initPromise = null;
  }
}
