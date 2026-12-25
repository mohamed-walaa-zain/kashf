import { execFileSync } from 'node:child_process';
import postgres from 'postgres';
import config from '../vitest.config.ts';

export default async function setup() {
  const env = (config as { test: { env: Record<string, string> } }).test.env;
  const owner = postgres(env.OWNER_DATABASE_URL, { max: 1, onnotice: () => {} });
  await owner`drop schema public cascade`;
  await owner`create schema public`;
  await owner.end();
  execFileSync(process.execPath, ['scripts/migrate.ts'], { env: { ...process.env, ...env }, stdio: ['ignore', 'ignore', 'inherit'] });
}
