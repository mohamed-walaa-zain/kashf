import type { Sql } from './db.ts';
import { fingerprint } from './crypto.ts';

/** Counts one try and says whether it is still allowed. Lives in the database: serverless memory is not shared. */
export async function allow(sql: Sql, what: string, who: string, max: number, seconds: number): Promise<boolean> {
  const key = `${what}:${fingerprint(who)}`;
  const [{ hits }] = await sql`
    insert into rate_limits as r values (${key}, 1, now() + make_interval(secs => ${seconds}))
    on conflict (key) do update set
      hits = case when r.resets_at < now() then 1 else r.hits + 1 end,
      resets_at = case when r.resets_at < now() then excluded.resets_at else r.resets_at end
    returning hits`;
  if (Math.random() < 0.01) await sql`delete from rate_limits where resets_at < now()`;
  return hits <= max;
}
