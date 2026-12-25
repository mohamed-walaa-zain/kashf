import { afterAll, expect, test } from 'vitest';
import { book, callNext, setStatus } from '../lib/booking.ts';
import { base32, checkPassword, hashPassword, hashToken, matchTotp, seal, totpCode, unseal } from '../lib/crypto.ts';
import { freshShowcase, newSandbox } from '../lib/demo.ts';
import { audit, dayList } from '../lib/desk.ts';
import { allow } from '../lib/limits.ts';
import { EMPTY_VISIT, medicalOf, openVisit, patientFile, saveDraft, saveMedical, saveVisit, visitOf } from '../lib/records.ts';
import { as, DAY, newClinic, NOW, request, sql } from './helpers.ts';

afterAll(() => sql.end());
const RX = { ...EMPTY_VISIT, diagnosis: 'secret diagnosis', rx: [{ name: 'Paracetamol 500 mg', dose: 'x' }] };

async function visited(slot = 600) {
  const clinic = await newClinic();
  const b = await as(clinic, 'reception', (tx) => book(tx, clinic, NOW, request({ slot, source: 'desk', reason: 'secret reason' })));
  await as(clinic, 'reception', (tx) => setStatus(tx, clinic.id, b.id, 'arrived'));
  await as(clinic, 'reception', (tx) => callNext(tx, clinic.id, DAY));
  await as(clinic, 'doctor', (tx) => saveMedical(tx, clinic.id, b.patientId, { allergies: 'penicillin', conditions: '', medicines: '' }));
  await as(clinic, 'doctor', (tx) => saveVisit(tx, clinic.id, b.id, RX, 14, true));
  return { clinic, ...b };
}

test('the database hides medical data from reception', async () => {
  const { clinic, id, patientId } = await visited();
  expect(await as(clinic, 'doctor', (tx) => visitOf(tx, id))).toEqual(RX);
  expect(await as(clinic, 'reception', (tx) => tx`select * from visits`)).toHaveLength(0);
  expect(await as(clinic, 'reception', (tx) => tx`select * from medical`)).toHaveLength(0);
  expect((await as(clinic, 'reception', (tx) => dayList(tx, clinic.id, DAY)))[0]).not.toHaveProperty('reason');
  await expect(as(clinic, 'reception', (tx) => saveMedical(tx, clinic.id, patientId, { allergies: '', conditions: '', medicines: '' }))).rejects.toThrow(/row-level security/);
});

test('one clinic cannot see or change another, even with the right ids', async () => {
  const { clinic, id, patientId } = await visited();
  const other = await newClinic();
  await as(other, 'doctor', async (tx) => {
    expect(await tx`select * from patients`).toHaveLength(0);
    expect(await tx`select * from appointments`).toHaveLength(0);
    expect(await openVisit(tx, clinic.id, id)).toBeNull();
    expect(await patientFile(tx, clinic.id, patientId)).toBeNull();
    expect(await tx`update patients set name = 'x' where id = ${patientId} returning id`).toHaveLength(0);
    expect(await tx`update clinics set fee_new = 1 where id = ${clinic.id} returning id`).toHaveLength(0);
  });
  // A query that never said which clinic it is for gets nothing.
  expect(await sql`select * from patients`).toHaveLength(0);
});

test('a patient link opens its own visit only', async () => {
  const { clinic, id } = await visited();
  const b = await as(clinic, 'reception', (tx) => book(tx, clinic, NOW, request({ slot: 620, source: 'desk' })));
  await as(clinic, 'reception', (tx) => setStatus(tx, clinic.id, b.id, 'arrived'));
  await as(clinic, 'reception', (tx) => callNext(tx, clinic.id, DAY));
  await as(clinic, 'doctor', (tx) => saveVisit(tx, clinic.id, b.id, RX, 0, true));
  expect(await as(clinic, 'patient', (tx) => visitOf(tx, id), id)).toEqual(RX);
  expect(await as(clinic, 'patient', (tx) => tx`select * from visits`, id)).toHaveLength(1);
  expect(await as(clinic, 'patient', (tx) => tx`select * from visits`)).toHaveLength(0);
  expect(await as(clinic, 'patient', (tx) => tx`select * from medical`, id)).toHaveLength(0);
});

test('a draft stays with the doctor until the visit is signed', async () => {
  const clinic = await newClinic();
  const { id } = await as(clinic, 'reception', (tx) => book(tx, clinic, NOW, request({ source: 'desk' })));
  const draft = () => as(clinic, 'doctor', (tx) => saveDraft(tx, clinic.id, id, RX));
  await expect(draft()).rejects.toMatchObject({ code: 'changed' }); // not in the room yet
  await as(clinic, 'reception', (tx) => setStatus(tx, clinic.id, id, 'arrived'));
  await as(clinic, 'reception', (tx) => callNext(tx, clinic.id, DAY));
  await draft();
  expect(await as(clinic, 'patient', (tx) => visitOf(tx, id), id)).toBeNull();
  await as(clinic, 'doctor', (tx) => saveVisit(tx, clinic.id, id, RX, 0, true));
  expect(await as(clinic, 'patient', (tx) => visitOf(tx, id), id)).toEqual(RX);
  await expect(draft()).rejects.toMatchObject({ code: 'changed' });
});

test('medical data and links are unreadable in the raw tables', async () => {
  const { clinic, id, token } = await visited();
  const raw = await as(clinic, 'doctor', async (tx) =>
    Buffer.concat([...(await tx`select record from visits`), ...(await tx`select record from medical`), ...(await tx`select reason as record from appointments`)].map((r) => r.record)));
  for (const word of ['secret', 'penicillin', 'Paracetamol']) expect(raw.includes(word)).toBe(false);
  const [link] = await sql`select token_hash from links where appointment_id = ${id}`;
  expect(link.token_hash).toEqual(hashToken(token));
});

test('an encrypted record is refused when changed or moved to another patient', () => {
  const sealed = seal({ a: 1 }, 'patient-1');
  expect(unseal(sealed, 'patient-1')).toEqual({ a: 1 });
  expect(() => unseal(sealed, 'patient-2')).toThrow();
  sealed[sealed.length - 1] ^= 1;
  expect(() => unseal(sealed, 'patient-1')).toThrow();
});

test('the activity log cannot be edited or deleted by the app', async () => {
  const clinic = await newClinic();
  await as(clinic, 'doctor', (tx) => audit(tx, clinic.id, 'Dr', 'login'));
  await expect(as(clinic, 'doctor', (tx) => tx`delete from audit`)).rejects.toThrow(/permission denied/);
  await expect(as(clinic, 'doctor', (tx) => tx`update audit set actor = 'x'`)).rejects.toThrow(/permission denied/);
});

test('a prescription needs the allergy check when the patient has one', async () => {
  const { clinic, id, patientId } = await visited();
  await expect(as(clinic, 'doctor', (tx) => saveVisit(tx, clinic.id, id, RX, 0, false))).rejects.toMatchObject({ code: 'allergy' });
  await as(clinic, 'doctor', (tx) => saveVisit(tx, clinic.id, id, { ...RX, rx: [] }, 0, false));
  expect((await as(clinic, 'doctor', (tx) => medicalOf(tx, patientId))).allergies).toBe('penicillin');
});

test('passwords', async () => {
  const stored = await hashPassword('correct horse battery');
  expect(stored).not.toContain('correct');
  expect(await checkPassword('correct horse battery', stored)).toBe(true);
  expect(await checkPassword('correct horse batterz', stored)).toBe(false);
  expect(await checkPassword('anything', null)).toBe(false);
});

test('two-step codes match RFC 6238 and work once', () => {
  const secret = Buffer.from('12345678901234567890');
  expect(base32(secret)).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  expect(totpCode(secret, Math.floor(1111111109 / 30))).toBe('081804');
  const now = 1111111109_000;
  const step = matchTotp(secret, '081804', 0, now)!;
  expect(step).toBe(Math.floor(1111111109 / 30));
  expect(matchTotp(secret, '081804', step, now)).toBeNull();
  expect(matchTotp(secret, '081804', 0, now + 90_000)).toBeNull();
});

test('rate limits hold under parallel tries', async () => {
  const who = crypto.randomUUID();
  const tries = await Promise.all(Array.from({ length: 12 }, () => allow(sql, 'login', who, 5, 60)));
  expect(tries.filter(Boolean)).toHaveLength(5);
  const [{ found }] = await sql`select exists (select from rate_limits where key like ${`%${who}%`}) as found`;
  expect(found).toBe(false);
});

test('each demo visitor gets their own clinic, and expired ones disappear', async () => {
  const [a, b] = [(await newSandbox(sql, 'ar'))!, (await newSandbox(sql, 'en'))!];
  const names = (id: string) => as({ id } as never, 'doctor', (tx) => tx<{ name: string }[]>`select name from patients order by phone`);
  expect((await names(a))[0].name).toBe('منى عبد الحميد');
  expect((await names(b))[0].name).toBe('Mona Abdel Hamid');
  const inRoom = await as({ id: a } as never, 'doctor', (tx) => tx`select * from appointments where status = 'in_room'`);
  expect(inRoom).toHaveLength(1);

  await as({ id: a } as never, 'doctor', (tx) => tx`update clinics set demo_expires_at = now() - interval '1 minute' where id = ${a}`);
  await newSandbox(sql, 'ar');
  expect(await names(a)).toHaveLength(0);
  expect(await names(b)).toHaveLength(24);
  expect(await freshShowcase(sql)).toBe(await freshShowcase(sql));
});

test('a record can only belong to a patient of the same clinic', async () => {
  const [mine, theirs] = [await newClinic(), await newClinic()];
  const { patientId } = await as(theirs, 'public', (tx) => book(tx, theirs, NOW, request()));
  const medical = { allergies: 'x', conditions: '', medicines: '' };
  await expect(as(mine, 'doctor', (tx) => saveMedical(tx, mine.id, patientId, medical))).rejects.toThrow('changed');
  // Even a query that forgets to check is stopped by the table itself.
  await expect(as(mine, 'doctor', (tx) => tx`insert into medical (patient_id, clinic_id, record) values (${patientId}, ${mine.id}, ${Buffer.from('x')})`))
    .rejects.toThrow(/foreign key/);
});
