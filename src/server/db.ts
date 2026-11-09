import { neon } from '@neondatabase/serverless';
import { drizzle, type NeonHttpDatabase } from 'drizzle-orm/neon-http';

import { required } from './env';
import * as schema from './schema';

let db: NeonHttpDatabase<typeof schema> | undefined;

/** The database, connected on first use. The same Neon database serves dev and prod. */
export function getDb() {
  db ??= drizzle(neon(required('DATABASE_URL')), { schema });
  return db;
}
