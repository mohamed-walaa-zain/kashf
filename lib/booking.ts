import type { Tx } from './db.ts';
import { hashToken, newCode, newToken, seal } from './crypto.ts';
import { BOOKING_DAYS, dayPlan, deskSlots, FREED, slotsIn, type Clinic } from './clinic.ts';
import { isDuplicate, Problem } from './problems.ts';
import { mobile, nameKey } from './text.ts';
import { addDays, type Now } from './time.ts';

export type Status = 'booked' | 'arrived' | 'in_room' | 'done' | 'cancelled' | 'no_show';
export type Kind = 'new' | 'followup';

export type BookingRequest = {
  day: string; slot: number; kind: Kind; name: string; phone: string;
  birthYear?: number | null; reason?: string; urgent?: boolean; source: 'online' | 'desk';
};
export type Booked = { id: string; patientId: string; token: string; code: string; number: number };

/** One change to a day's list at a time, so numbers and limits are counted correctly. */
export const lockDay = (tx: Tx, clinicId: string, day: string) =>
  tx`select pg_advisory_xact_lock(hashtextextended(${`${clinicId} ${day}`}, 0))`;

/** The patient's number is their place in the day: the first time is 1. */
async function numberFor(tx: Tx, clinic: Clinic, day: string, slot: number, opensAt: number): Promise<number> {
  const place = Math.floor((slot - opensAt) / clinic.slot_min) + 1;
  const [{ used, top }] = await tx`
    select coalesce(bool_or(number = ${place}), false) as used, coalesce(max(number), 0) as top
    from appointments where clinic_id = ${clinic.id} and day = ${day} and status <> all(${FREED})`;
  return used ? top + 1 : place; // only after the clinic changed its hours for a day that had bookings
}

async function checkSlot(tx: Tx, clinic: Clinic, now: Now, day: string, slot: number, source: 'online' | 'desk'): Promise<number> {
  if (day < now.day || day > addDays(now.day, BOOKING_DAYS)) throw new Problem('past');
  const { range } = await dayPlan(tx, clinic, day);
  if (!range) throw new Problem('closed');
  if (source === 'desk') {
    if (!(await deskSlots(tx, clinic, now, day)).includes(slot)) throw new Problem('taken');
  } else {
    if (!slotsIn(range, clinic.slot_min).includes(slot)) throw new Problem('taken');
    if (day === now.day && slot <= now.min) throw new Problem('past');
  }
  return range[0];
}

export async function makeLink(tx: Tx, clinicId: string, appointmentId: string, day: string): Promise<string> {
  const token = newToken();
  await tx`insert into links values (${hashToken(token)}, ${clinicId}, ${appointmentId}, ${addDays(day, 90)}::date)`;
  return token;
}

export async function book(tx: Tx, clinic: Clinic, now: Now, r: BookingRequest): Promise<Booked> {
  const phone = mobile(r.phone);
  if (!phone) throw new Problem('phone');
  const name = r.name.replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 80) throw new Problem('name');

  await lockDay(tx, clinic.id, r.day);
  const opensAt = await checkSlot(tx, clinic, now, r.day, r.slot, r.source);

  const upcoming = await tx<{ day: string; name_key: string }[]>`
    select a.day, p.name_key from appointments a join patients p on p.id = a.patient_id
    where a.clinic_id = ${clinic.id} and p.phone = ${phone} and a.day >= ${now.day} and a.status in ('booked', 'arrived')`;
  // Only reception hears about a duplicate: telling a stranger would reveal who visits this doctor.
  if (r.source === 'desk' && upcoming.some((u) => u.day === r.day && u.name_key === nameKey(name))) throw new Problem('already');
  if (r.source === 'online' && upcoming.length >= 3) throw new Problem('too_many');

  const [patient] = await tx<{ id: string }[]>`
    insert into patients as p (clinic_id, name, name_key, phone, birth_year)
    values (${clinic.id}, ${name}, ${nameKey(name)}, ${phone}, ${r.birthYear ?? null})
    on conflict (clinic_id, phone, name_key) do update set birth_year = coalesce(p.birth_year, excluded.birth_year)
    returning id`;

  const id = crypto.randomUUID();
  const code = newCode();
  const number = await numberFor(tx, clinic, r.day, r.slot, opensAt);
  try {
    await tx`insert into appointments ${tx({
      id, clinic_id: clinic.id, patient_id: patient.id, day: r.day, slot: r.slot, number, kind: r.kind, code,
      urgent: r.urgent ?? false, source: r.source,
      reason: r.reason ? seal(r.reason, id) : null,
      fee: r.kind === 'new' ? clinic.fee_new : clinic.fee_followup,
    })}`;
  } catch (error) {
    throw isDuplicate(error) ? new Problem('taken') : error;
  }
  return { id, patientId: patient.id, code, number, token: await makeLink(tx, clinic.id, id, r.day) };
}

/** Reception moves a booking. The patient's link and code stay the same. */
export async function move(tx: Tx, clinic: Clinic, now: Now, id: string, day: string, slot: number): Promise<void> {
  await lockDay(tx, clinic.id, day);
  const opensAt = await checkSlot(tx, clinic, now, day, slot, 'desk');
  const number = await numberFor(tx, clinic, day, slot, opensAt);
  try {
    const moved = await tx`
      update appointments set day = ${day}, slot = ${slot}, number = ${number}, status = 'booked', arrived_at = null
      where id = ${id} and clinic_id = ${clinic.id} and status in ('booked', 'arrived', 'no_show') returning id`;
    if (!moved.length) throw new Problem('changed');
    await tx`update links set expires_at = ${addDays(day, 90)}::date where appointment_id = ${id}`;
  } catch (error) {
    throw isDuplicate(error) ? new Problem('taken') : error;
  }
}

const NEXT: Record<Status, Status[]> = {
  booked: ['arrived', 'cancelled', 'no_show'],
  arrived: ['booked', 'in_room', 'cancelled', 'no_show'],
  in_room: ['arrived', 'done'],
  no_show: ['arrived'],
  done: [],
  cancelled: [],
};

/** Moves one booking along. Refuses steps that skip the queue rules or that another device already took. */
export async function setStatus(tx: Tx, clinicId: string, id: string, to: Status): Promise<void> {
  const from = (Object.keys(NEXT) as Status[]).filter((s) => NEXT[s].includes(to));
  try {
    const changed = await tx`
      update appointments set status = ${to},
        arrived_at  = case when ${to} = 'arrived' then coalesce(arrived_at, now()) when ${to} = 'booked' then null else arrived_at end,
        started_at  = case when ${to} = 'in_room' then now() when ${to} = 'arrived' then null else started_at end,
        finished_at = case when ${to} = 'done' then now() else null end
      where id = ${id} and clinic_id = ${clinicId} and status in ${tx(from)} returning id`;
    if (!changed.length) throw new Problem('changed');
  } catch (error) {
    if (!isDuplicate(error)) throw error;
    throw new Problem(to === 'in_room' ? 'room_busy' : 'taken');
  }
}

/** Finishes the current visit, if any, and calls the next person who has arrived: urgent first, then by time. */
export async function callNext(tx: Tx, clinicId: string, day: string): Promise<{ id: string; patientId: string }> {
  await lockDay(tx, clinicId, day);
  const [next] = await tx<{ id: string; patient_id: string }[]>`
    select id, patient_id from appointments where clinic_id = ${clinicId} and day = ${day} and status = 'arrived'
    order by urgent desc, slot limit 1`;
  const current = await tx<{ id: string }[]>`
    select id from appointments where clinic_id = ${clinicId} and day = ${day} and status = 'in_room'`;
  if (current[0]) await setStatus(tx, clinicId, current[0].id, 'done');
  else if (!next) throw new Problem('nobody');
  if (!next) return { id: '', patientId: '' };
  await setStatus(tx, clinicId, next.id, 'in_room');
  return { id: next.id, patientId: next.patient_id };
}

/** What the waiting room may see: numbers only, no names. */
export async function board(tx: Tx, clinicId: string, day: string) {
  const [row] = await tx<{ now_serving: number | null; waiting: number; left: number }[]>`
    select (array_agg(number order by coalesce(started_at, finished_at) desc nulls last)
             filter (where status = 'in_room' or (status = 'done' and started_at is not null)))[1] as now_serving,
           count(*) filter (where status = 'arrived')::int as waiting,
           count(*) filter (where status in ('booked', 'arrived'))::int as left
    from appointments where clinic_id = ${clinicId} and day = ${day}`;
  return { nowServing: row.now_serving, waiting: row.waiting, left: row.left };
}

export type Turn = {
  id: string; name: string; day: string; slot: number; number: number; code: string; status: Status; kind: Kind; fee: number;
  nowServing: number | null; ahead: number[]; expected: number; delay: number; hasVisit: boolean; followup: string | null;
};

/** Everything a patient's own page shows about one booking. */
export async function turn(tx: Tx, clinic: Clinic, now: Now, id: string): Promise<Turn | null> {
  const [a] = await tx`
    select a.*, p.name, f.due_on, exists (select from visits v where v.appointment_id = a.id) as has_visit -- signed ones only, by policy
    from appointments a join patients p on p.id = a.patient_id left join followups f on f.patient_id = p.id
    where a.id = ${id} and a.clinic_id = ${clinic.id}`;
  if (!a) return null;
  const { nowServing } = await board(tx, clinic.id, a.day);
  const { delay } = await dayPlan(tx, clinic, a.day);
  // Someone who is over 15 minutes late and not here yet no longer holds the queue.
  const ahead = (await tx<{ number: number }[]>`
    select number from appointments
    where clinic_id = ${clinic.id} and day = ${a.day} and id <> ${a.id}
      and (status = 'in_room' or (status = 'arrived' or (status = 'booked' and slot > ${a.day === now.day ? now.min - 15 : -1}))
           and (not urgent, slot) < (not ${a.urgent}::boolean, ${a.slot}::int))
    order by status = 'in_room' desc, urgent desc, slot`).map((x) => x.number);
  const expected = a.day === now.day
    ? Math.max(a.slot + delay, now.min + ahead.length * clinic.slot_min)
    : a.slot;
  return {
    id: a.id, name: a.name, day: a.day, slot: a.slot, number: a.number, code: a.code, status: a.status, kind: a.kind, fee: a.fee,
    nowServing, ahead, expected, delay, hasVisit: a.has_visit && a.status === 'done', followup: a.due_on ?? null,
  };
}

/** A lost link, found again with the phone number and the short code. */
export async function findByCode(tx: Tx, clinicId: string, phone: string, code: string): Promise<{ id: string; day: string } | null> {
  const [found] = await tx<{ id: string; day: string }[]>`
    select a.id, a.day from appointments a join patients p on p.id = a.patient_id
    where a.clinic_id = ${clinicId} and a.code = ${code.toUpperCase()} and p.phone = ${phone}`;
  return found ?? null;
}
