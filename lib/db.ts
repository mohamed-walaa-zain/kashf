import postgres from 'postgres';

export type Sql = postgres.Sql;
export type Tx = postgres.TransactionSql;
export type Role = 'doctor' | 'reception' | 'patient' | 'public' | 'system';

export const connect = (url: string) =>
  postgres(url, {
    max: 5,
    idle_timeout: 20,
    prepare: false, // Neon's pooler hands out a different connection per transaction
    onnotice: () => {},
    types: { day: { to: 1082, from: [1082], serialize: (d: string) => d, parse: (d: string) => d } },
  });

const store = globalThis as { kashfSql?: Sql };
export const sql = (store.kashfSql ??= connect(process.env.DATABASE_URL ?? ''));

/** Every clinic query runs in here: the database itself then hides other clinics and, by role, medical data. */
export function withClinic<T>(
  who: { clinicId: string; role: Role; appointmentId?: string },
  work: (tx: Tx) => Promise<T>,
  on: Sql = sql,
): Promise<T> {
  return on.begin(async (tx) => {
    await tx`select set_config('app.clinic', ${who.clinicId}, true),
                    set_config('app.role', ${who.role}, true),
                    set_config('app.appointment', ${who.appointmentId ?? ''}, true)`;
    return work(tx);
  }) as Promise<T>;
}
