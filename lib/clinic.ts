import type { Tx } from './db.ts';
import { addDays, weekday, type Now } from './time.ts';

export type Range = [from: number, to: number];
export type Clinic = {
  id: string; doctor_ar: string; doctor_en: string; specialty_ar: string; specialty_en: string;
  address_ar: string; address_en: string; phone: string; map_url: string | null; tz: string;
  slot_min: number; fee_new: number; fee_followup: number; hours: (Range | null)[]; demo_expires_at: Date | null;
};
type Change = { day: string; closed: boolean; from_min: number | null; to_min: number | null; delay_min: number };
export type DayPlan = { range: Range | null; delay: number };

export const BOOKING_DAYS = 30;
/** Booked slots that no longer block the time. Mirrors the partial indexes in schema.sql. */
export const FREED = ['cancelled', 'no_show'];

const plan = (clinic: Clinic, day: string, change?: Change): DayPlan => ({
  range: change?.closed ? null
    : change?.from_min != null ? [change.from_min, change.to_min!]
    : clinic.hours[weekday(day)],
  delay: change?.delay_min ?? 0,
});

export async function dayPlan(tx: Tx, clinic: Clinic, day: string): Promise<DayPlan> {
  const [change] = await tx<Change[]>`select * from day_changes where clinic_id = ${clinic.id} and day = ${day}`;
  return plan(clinic, day, change);
}

export function slotsIn(range: Range | null, slotMin: number): number[] {
  if (!range) return [];
  return Array.from({ length: Math.floor((range[1] - range[0]) / slotMin) }, (_, i) => range[0] + i * slotMin);
}

export type OpenDay = { day: string; slots: number[] };

/** Days a patient can book, each with its free times. */
export async function openDays(tx: Tx, clinic: Clinic, now: Now, days = BOOKING_DAYS): Promise<OpenDay[]> {
  const last = addDays(now.day, days);
  const changes = await tx<Change[]>`
    select * from day_changes where clinic_id = ${clinic.id} and day between ${now.day} and ${last}`;
  const booked = await tx<{ day: string; slot: number }[]>`
    select day, slot from appointments
    where clinic_id = ${clinic.id} and day between ${now.day} and ${last} and status <> all(${FREED})`;
  const taken = new Set(booked.map((b) => `${b.day} ${b.slot}`));
  return Array.from({ length: days + 1 }, (_, i) => addDays(now.day, i))
    .map((day) => ({
      day,
      slots: slotsIn(plan(clinic, day, changes.find((c) => c.day === day)).range, clinic.slot_min)
        .filter((slot) => !taken.has(`${day} ${slot}`) && (day > now.day || slot > now.min)),
    }))
    .filter((d) => d.slots.length > 0);
}

/** Times reception can give out on one day: free ones, the current one, and three after closing. */
export async function deskSlots(tx: Tx, clinic: Clinic, now: Now, day: string): Promise<number[]> {
  const { range } = await dayPlan(tx, clinic, day);
  if (!range) return [];
  const booked = await tx<{ slot: number }[]>`
    select slot from appointments where clinic_id = ${clinic.id} and day = ${day} and status <> all(${FREED})`;
  const taken = new Set(booked.map((b) => b.slot));
  const regular = slotsIn(range, clinic.slot_min);
  const free = (slot: number) => !taken.has(slot) && slot < 1440 && (day > now.day || slot + clinic.slot_min > now.min);
  const extra: number[] = [];
  for (let slot = range[0] + regular.length * clinic.slot_min; extra.length < 3 && slot < 1440; slot += clinic.slot_min) {
    if (free(slot)) extra.push(slot);
  }
  return [...regular.filter(free), ...extra];
}
