import nextEnv from '@next/env';
import { neon } from '@neondatabase/serverless';
import { readFile } from 'node:fs/promises';
nextEnv.loadEnvConfig(process.cwd());
try {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not configured');
  const sql = neon(process.env.DATABASE_URL);
  if (process.argv.includes('--migrate')) {
    const source = await readFile(new URL('../db/migrations/001_storage.sql', import.meta.url), 'utf8');
    await sql.transaction(source.split(';').map(q => q.trim()).filter(Boolean).map(q => sql.query(q)));
    console.log('Database migration applied.');
  }
  const rows = await sql`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE 'alien_%' ORDER BY table_name`;
  console.log(JSON.stringify({ connected: true, tables: rows.map(row => row.table_name) }));
} catch (error) {
  // Driver errors can include connection details. Do not print secrets.
  console.error('Database operation failed:', error.code ?? 'connection/configuration error');
  process.exitCode = 1;
}
