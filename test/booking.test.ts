import { afterAll, expect, test } from 'vitest';
import { board, book, callNext, findByCode, move, setStatus, turn, type Status } from '../lib/booking.ts';
import { deskSlots, openDays } from '../lib/clinic.ts';
import { dayList, dueFollowups, money, pay, searchPatients, undoPay } from '../lib/desk.ts';
import { addDays } from '../lib/time.ts';
import { as, DAY, newClinic, NOW, request, sql } from './helpers.ts';

afterAll(() => sql.end());
const problem = (code: string) => expect.objectContaining({ code });

test('twenty people press book on the same time: one gets it', async () => {
  const clinic = await newClinic();
  const tries = await Promise.allSettled(
    Array.from({ length: 20 }, () => as(clinic, 'public', (tx) => book(tx, clinic, NOW, request()))),
  );
  expect(tries.filter((t) => t.status === 'fulfilled')).toHaveLength(1);
  for (const t of tries) if (t.status === 'rejected') expect(t.reason).toEqual(problem('taken'));
});

test('a booked time leaves the list and comes back after a cancellation', async () => {
  const clinic = await newClinic();
  const free = async () => (await as(clinic, 'public', (tx) => openDays(tx, clinic, NOW, 0)))[0].slots;
  const { id, number } = await as(clinic, 'public', (tx) => book(tx, clinic, NOW, request({ slot: 640 })));
  expect(number).toBe(3);
  expect(await free()).toEqual([600, 620, 660, 680, 700]);
  await as(clinic, 'public', (tx) => setStatus(tx, clinic.id, id, 'cancelled'));
  expect(await free()).toContain(640);
});

test.each([
  ['a time that has passed', { slot: 600 }, { day: DAY, min: 610 }, 'past'],
  ['yesterday', { day: addDays(DAY, -1) }, NOW, 'past'],
  ['a day too far ahead', { day: addDays(DAY, 31) }, NOW, 'past'],
  ['a time between two visits', { slot: 605 }, NOW, 'taken'],
  ['a time after closing', { slot: 720 }, NOW, 'taken'],
  ['a landline', { phone: '0225551234' }, NOW, 'phone'],
  ['an empty name', { name: ' ' }, NOW, 'name'],
])('an online booking refuses %s', async (_, over, now, code) => {
  const clinic = await newClinic();
  await expect(as(clinic, 'public', (tx) => book(tx, clinic, now, request(over)))).rejects.toEqual(problem(code));
});

test('a closed day and changed hours are respected', async () => {
  const clinic = await newClinic();
  await as(clinic, 'doctor', async (tx) => {
    await tx`insert into day_changes (clinic_id, day, closed) values (${clinic.id}, ${DAY}, true)`;
    await tx`insert into day_changes (clinic_id, day, from_min, to_min) values (${clinic.id}, ${addDays(DAY, 1)}, 900, 940)`;
  });
  const days = await as(clinic, 'public', (tx) => openDays(tx, clinic, NOW, 1));
  expect(days).toEqual([{ day: addDays(DAY, 1), slots: [900, 920] }]);
  await expect(as(clinic, 'public', (tx) => book(tx, clinic, NOW, request()))).rejects.toEqual(problem('closed'));
});

test('one phone can hold three upcoming online bookings', async () => {
  const clinic = await newClinic();
  const phone = '01012345678';
  for (const slot of [600, 620, 640]) await as(clinic, 'public', (tx) => book(tx, clinic, NOW, request({ slot, phone })));
  await expect(as(clinic, 'public', (tx) => book(tx, clinic, NOW, request({ slot: 660, phone })))).rejects.toEqual(problem('too_many'));
});

test('one person written two ways is one patient, with one family phone for several', async () => {
  const clinic = await newClinic();
  const phone = '٠١٠١٢٣٤٥٦٧٨';
  const a = await as(clinic, 'public', (tx) => book(tx, clinic, NOW, request({ name: 'أحمد  فاطمة', phone })));
  const b = await as(clinic, 'public', (tx) => book(tx, clinic, NOW, request({ name: 'احمد فاطمه', phone: '+20 101 234 5678', slot: 620 })));
  const child = await as(clinic, 'public', (tx) => book(tx, clinic, NOW, request({ name: 'سارة', phone, slot: 640 })));
  expect(b.patientId).toBe(a.patientId);
  expect(child.patientId).not.toBe(a.patientId);
  expect(await as(clinic, 'reception', (tx) => searchPatients(tx, clinic.id, 'أحمد'))).toHaveLength(1);
  expect(await as(clinic, 'reception', (tx) => searchPatients(tx, clinic.id, '%'))).toHaveLength(0);
});

test('reception can add people after the last time, and hears about duplicates', async () => {
  const clinic = await newClinic();
  expect(await as(clinic, 'reception', (tx) => deskSlots(tx, clinic, NOW, DAY))).toEqual([600, 620, 640, 660, 680, 700, 720, 740, 760]);
  const r = request({ slot: 720, source: 'desk' });
  expect((await as(clinic, 'reception', (tx) => book(tx, clinic, NOW, r))).number).toBe(7);
  await expect(as(clinic, 'reception', (tx) => book(tx, clinic, NOW, { ...r, slot: 740 }))).rejects.toEqual(problem('already'));
});

test('the queue: urgent first, then by time, one person in the room', async () => {
  const clinic = await newClinic();
  const [a, b, c, late] = await Promise.all([600, 620, 640, 660].map((slot) =>
    as(clinic, 'reception', (tx) => book(tx, clinic, NOW, request({ slot, source: 'desk', urgent: slot === 640 })))));
  const go = (id: string, to: Status) => as(clinic, 'reception', (tx) => setStatus(tx, clinic.id, id, to));
  await expect(as(clinic, 'reception', (tx) => callNext(tx, clinic.id, DAY))).rejects.toEqual(problem('nobody'));
  for (const x of [b, a, c]) await go(x.id, 'arrived');

  const ahead = async (id: string) => (await as(clinic, 'public', (tx) => turn(tx, clinic, NOW, id)))!.ahead.length;
  expect([await ahead(c.id), await ahead(a.id), await ahead(b.id), await ahead(late.id)]).toEqual([0, 1, 2, 3]);

  const called: string[] = [];
  for (let i = 0; i < 3; i++) called.push((await as(clinic, 'reception', (tx) => callNext(tx, clinic.id, DAY))).id);
  expect(called).toEqual([c.id, a.id, b.id]);
  expect(await as(clinic, 'public', (tx) => board(tx, clinic.id, DAY))).toEqual({ nowServing: b.number, waiting: 0, left: 1 });

  await go(late.id, 'arrived');
  await expect(go(late.id, 'in_room')).rejects.toEqual(problem('room_busy'));
  await expect(go(c.id, 'arrived')).rejects.toEqual(problem('changed'));
});

test('two devices call the next patient at once: nobody is skipped', async () => {
  const clinic = await newClinic();
  for (const slot of [600, 620, 640]) {
    const { id } = await as(clinic, 'reception', (tx) => book(tx, clinic, NOW, request({ slot, source: 'desk' })));
    await as(clinic, 'reception', (tx) => setStatus(tx, clinic.id, id, 'arrived'));
  }
  await Promise.all([1, 2].map(() => as(clinic, 'reception', (tx) => callNext(tx, clinic.id, DAY))));
  const list = await as(clinic, 'reception', (tx) => dayList(tx, clinic.id, DAY));
  expect(list.map((r) => r.status)).toEqual(['done', 'in_room', 'arrived']);
});

test('expected time follows the delay, then the real queue', async () => {
  const clinic = await newClinic();
  const { id } = await as(clinic, 'public', (tx) => book(tx, clinic, NOW, request({ slot: 620 })));
  await as(clinic, 'doctor', (tx) => tx`insert into day_changes (clinic_id, day, delay_min) values (${clinic.id}, ${DAY}, 30)`);
  const at = async (min: number) => (await as(clinic, 'public', (tx) => turn(tx, clinic, { day: DAY, min }, id)))!.expected;
  expect(await at(500)).toBe(650);
  expect(await at(700)).toBe(700);
});

test('a moved booking keeps its link and code and gets the new number', async () => {
  const clinic = await newClinic();
  const { id, code } = await as(clinic, 'public', (tx) => book(tx, clinic, NOW, request({ phone: '01211111111' })));
  const other = await as(clinic, 'public', (tx) => book(tx, clinic, NOW, request({ slot: 700 })));
  await expect(as(clinic, 'reception', (tx) => move(tx, clinic, NOW, id, DAY, 700))).rejects.toEqual(problem('taken'));
  await as(clinic, 'reception', (tx) => move(tx, clinic, NOW, id, addDays(DAY, 1), 680));
  const t = await as(clinic, 'public', (tx) => turn(tx, clinic, NOW, id));
  expect(t).toMatchObject({ day: addDays(DAY, 1), slot: 680, number: 5, code });
  expect(await as(clinic, 'public', (tx) => findByCode(tx, clinic.id, '01211111111', code.toLowerCase()))).toEqual({ id, day: addDays(DAY, 1) });
  expect(await as(clinic, 'public', (tx) => findByCode(tx, clinic.id, '01211111111', other.code))).toBeNull();
});

test('a visit is paid once, and the day adds up', async () => {
  const clinic = await newClinic();
  const { id } = await as(clinic, 'reception', (tx) => book(tx, clinic, NOW, request({ source: 'desk' })));
  const take = (amount: number) => as(clinic, 'reception', (tx) => pay(tx, clinic.id, id, amount, 'cash'));
  await expect(take(300)).rejects.toEqual(problem('changed')); // not here yet
  await as(clinic, 'reception', (tx) => setStatus(tx, clinic.id, id, 'arrived'));
  const both = await Promise.allSettled([take(250), take(250)]);
  expect(both.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect(await as(clinic, 'reception', (tx) => money(tx, clinic.id, DAY, DAY))).toEqual([{ day: DAY, visits: 0, cash: 250, instapay: 0, card: 0, unpaid: 0 }]);
  expect((await as(clinic, 'reception', (tx) => undoPay(tx, clinic.id, id, DAY))).amount).toBe(250);
  expect(await as(clinic, 'reception', (tx) => money(tx, clinic.id, DAY, DAY))).toEqual([]);
  expect(await as(clinic, 'reception', (tx) => dueFollowups(tx, clinic.id, DAY))).toEqual([]);
});
