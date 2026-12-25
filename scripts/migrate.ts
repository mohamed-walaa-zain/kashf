// Creates the app role and the tables. Needs OWNER_DATABASE_URL (table owner) and DATABASE_URL (app role).
import { readFileSync } from 'node:fs';
import postgres from 'postgres';

const owner = process.env.OWNER_DATABASE_URL;
const app = process.env.DATABASE_URL;
if (!owner || !app) throw new Error('Set OWNER_DATABASE_URL and DATABASE_URL');
const { username, password } = new URL(app);
if (username !== 'kashf_app') throw new Error('DATABASE_URL must use the kashf_app role');

const sql = postgres(owner, { max: 1, onnotice: () => {} });
try {
  const [{ exists }] = await sql`select exists (select from pg_roles where rolname = 'kashf_app')`;
  const verb = exists ? 'alter' : 'create';
  const secret = decodeURIComponent(password).replaceAll("'", "''");
  await sql.unsafe(`${verb} role kashf_app login password '${secret}'`);
  const [{ done }] = await sql`select to_regclass('public.clinics') is not null as done`;
  // shortcut: one schema file, no version table; add numbered migrations with the first real clinic's data
  if (done) console.log('Tables already exist, nothing to do.');
  else {
    await sql.begin((tx) => tx.unsafe(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8')));
    console.log('Tables created.');
  }
} finally {
  await sql.end();
}
