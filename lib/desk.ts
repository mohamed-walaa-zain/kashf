import type { Tx } from './db.ts';
import type { Kind, Status } from './booking.ts';
import { Problem } from './problems.ts';
import { nameKey, latinDigits } from './text.ts';
import { addDays } from './time.ts';

export type Method = 'cash' | 'instapay' | 'card';
export type DayRow = {
  id: string; patient_id: string; name: string; phone: string; birth_year: number | null; day: string; slot: number; number: number;
  kind: Kind; status: Status; urgent: boolean; code: string; fee: number; paid: number | null; paid_method: Method | null;
  arrived_at: Date | null; started_at: Date | null;
};

export const dayList = (tx: Tx, clinicId: string, day: string) => tx<DayRow[]>`
  select a.id, a.patient_id, p.name, p.phone, p.birth_year, a.day, a.slot, a.number, a.kind, a.status, a.urgent, a.code,
         a.fee, a.paid, a.paid_method, a.arrived_at, a.started_at
  from appointments a join patients p on p.id = a.patient_id
  where a.clinic_id = ${clinicId} and a.day = ${day} order by a.slot, a.created_at`;

export async function pay(tx: Tx, clinicId: string, id: string, amount: number, method: Method): Promise<string> {
  const [row] = await tx<{ patient_id: string }[]>`
    update appointments set paid = ${amount}, paid_method = ${method}, paid_at = now()
    where id = ${id} and clinic_id = ${clinicId} and paid is null and status in ('arrived', 'in_room', 'done') returning patient_id`;
  if (!row) throw new Problem('changed');
  return row.patient_id;
}

export async function undoPay(tx: Tx, clinicId: string, id: string, day: string): Promise<{ patientId: string; amount: number }> {
  const [row] = await tx<{ patient_id: string; paid: number }[]>`
    update appointments a set paid = null, paid_method = null, paid_at = null from appointments old
    where a.id = ${id} and old.id = a.id and a.clinic_id = ${clinicId} and a.day = ${day} and a.paid is not null
    returning a.patient_id, old.paid`;
  if (!row) throw new Problem('changed');
  return { patientId: row.patient_id, amount: row.paid };
}

export type MoneyDay = { day: string; visits: number; cash: number; instapay: number; card: number; unpaid: number };

export const money = (tx: Tx, clinicId: string, from: string, to: string) => tx<MoneyDay[]>`
  select day, count(*) filter (where status = 'done')::int as visits,
         coalesce(sum(paid) filter (where paid_method = 'cash'), 0)::int as cash,
         coalesce(sum(paid) filter (where paid_method = 'instapay'), 0)::int as instapay,
         coalesce(sum(paid) filter (where paid_method = 'card'), 0)::int as card,
         coalesce(sum(fee) filter (where paid is null and status = 'done'), 0)::int as unpaid
  from appointments where clinic_id = ${clinicId} and day between ${from} and ${to}
  group by day having count(*) filter (where status = 'done' or paid is not null) > 0 order by day desc`;

export type PatientRow = { id: string; name: string; phone: string; birth_year: number | null; last_day: string | null };

export function searchPatients(tx: Tx, clinicId: string, query: string) {
  const text = nameKey(latinDigits(query)).replace(/[\\%_]/g, '\\$&');
  return tx<PatientRow[]>`
    select p.id, p.name, p.phone, p.birth_year, max(a.day) filter (where a.status = 'done') as last_day
    from patients p left join appointments a on a.patient_id = p.id
    where p.clinic_id = ${clinicId} and (p.name_key like ${`%${text}%`} or p.phone like ${`${text}%`})
    group by p.id order by max(a.day) desc nulls last, p.name limit 40`;
}

/** Patients whose follow-up date is near or just passed and who have not booked it. */
export const dueFollowups = (tx: Tx, clinicId: string, today: string) => tx<{ id: string; name: string; phone: string; due_on: string }[]>`
  select p.id, p.name, p.phone, f.due_on from followups f join patients p on p.id = f.patient_id
  where f.clinic_id = ${clinicId} and f.due_on between ${addDays(today, -14)} and ${addDays(today, 3)}
    and not exists (select from appointments a where a.patient_id = p.id and a.day >= ${today}
                    and a.status in ('booked', 'arrived', 'in_room'))
  order by f.due_on limit 20`;

export const audit = (tx: Tx, clinicId: string, actor: string, action: string, patientId: string | null = null, detail = '') =>
  tx`insert into audit (clinic_id, actor, action, patient_id, detail) values (${clinicId}, ${actor}, ${action}, ${patientId}, ${detail})`;
