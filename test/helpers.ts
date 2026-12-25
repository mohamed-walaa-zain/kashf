import { sql, withClinic, type Role, type Tx } from '../lib/db.ts';
import type { Clinic } from '../lib/clinic.ts';
import type { BookingRequest } from '../lib/booking.ts';

export { sql };
export const DAY = '2030-01-07'; // a Monday
export const NOW = { day: DAY, min: 8 * 60 };

/** An empty clinic, open every day from 10:00 to 12:00 with 20-minute visits: six times a day. */
export async function newClinic(): Promise<Clinic> {
  const id = crypto.randomUUID();
  await withClinic({ clinicId: id, role: 'doctor' }, (tx) => tx`insert into clinics ${tx({
    id, doctor_ar: 'د', doctor_en: 'Dr', specialty_ar: 'ت', specialty_en: 'S', address_ar: 'ع', address_en: 'A', phone: '01000000000',
    slot_min: 20, fee_new: 300, fee_followup: 150, hours: tx.json(Array(7).fill([600, 720])), demo_expires_at: new Date('2999-01-01'),
  })}`);
  return as({ id } as Clinic, 'doctor', async (tx) => (await tx<Clinic[]>`select * from clinics where id = ${id}`)[0]);
}

export const as = <T>(clinic: Clinic, role: Role, work: (tx: Tx) => Promise<T>, appointmentId?: string) =>
  withClinic({ clinicId: clinic.id, role, appointmentId }, work);

let next = 0;
export const request = (over: Partial<BookingRequest> = {}): BookingRequest => ({
  day: DAY, slot: 600, kind: 'new', name: `Patient ${++next}`, phone: `0100${String(next).padStart(7, '0')}`, source: 'online', ...over,
});
