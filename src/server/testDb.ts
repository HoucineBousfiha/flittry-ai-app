import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import * as schema from './schema';

/**
 * Tests only: an in-memory Postgres with the real migrations, used in place of `db.ts`.
 * Dev and prod share one Neon database, so tests never touch it.
 *
 *   vi.mock('./db', () => import('./testDb'));
 */
const db = drizzle(new PGlite(), { schema });
await migrate(db, { migrationsFolder: 'drizzle' });

export const getDb = () => db;
