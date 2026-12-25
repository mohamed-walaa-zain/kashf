'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { renderSVG } from 'uqr';
import { z } from 'zod';
import { book, callNext, findByCode, makeLink, move, setStatus, turn } from '@/lib/booking';
import { base32, checkPassword, hashPassword, matchTotp, newTotpSecret, seal, unseal } from '@/lib/crypto';
import { sql, withClinic } from '@/lib/db';
import { newSandbox } from '@/lib/demo';
import { audit, pay, undoPay } from '@/lib/desk';
import { allow } from '@/lib/limits';
import { isDuplicate, Problem, PROBLEMS, type ProblemCode } from '@/lib/problems';
import { openVisit, saveDraft, saveMedical, saveVisit, visitOf, type RxLine } from '@/lib/records';
import {
  asStaff, clientIp, closeSession, DEMO, getClinic, getLang, hasOwnClinic, openLink, openSession, rememberLink, requireStaff,
  sessionHash, setDemoClinic, setLangCookie, staffClinic,
} from '@/lib/session';
import { latinDigits, mobile } from '@/lib/text';
import { clock, isDay } from '@/lib/time';

// Every function here is reachable by anyone who can send a request. Each one checks who is asking,
// parses its input, and only then touches the database.

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string; code: ProblemCode };

async function run<T extends object>(work: () => Promise<T | void>): Promise<Result<T>> {
  try {
    return { ok: true, ...((await work()) as T) };
  } catch (error) {
    const code = error instanceof Problem ? error.code : error instanceof z.ZodError ? 'input' : null;
    if (!code) throw error;
    return { ok: false, code, error: PROBLEMS[code][(await getLang()) === 'ar' ? 0 : 1] };
  }
}
async function limit(what: string, who: string, max: number, minutes: number) {
  if (!(await allow(sql, what, who, max, minutes * 60))) throw new Problem('slow_down');
}

const Id = z.uuid();
const Day = z.string().refine(isDay);
const Slot = z.int().min(0).max(1439);
const Text = (max: number) => z.string().trim().max(max);
const Money = z.int().min(0).max(100_000);
const Email = z.string().trim().toLowerCase().pipe(z.email().max(200));

// Anyone ---------------------------------------------------------------------------------------------

export async function setLang(lang: string) {
  await setLangCookie(lang === 'en' ? 'en' : 'ar');
  refresh();
}

async function ensureOwnClinic() {
  if (await hasOwnClinic()) return;
  await limit('demo', await clientIp(), 30, 15);
  const id = await newSandbox(sql, await getLang());
  if (!id) throw new Problem('busy_demo');
  await setDemoClinic(id);
}

export async function enterDemo(role: 'doctor' | 'reception', fresh = false): Promise<Result> {
  if (!DEMO) return { ok: false, code: 'demo', error: '' };
  const result = await run(async () => {
    if (fresh) {
      await limit('demo', await clientIp(), 30, 15);
      const id = await newSandbox(sql, await getLang());
      if (!id) throw new Problem('busy_demo');
      await setDemoClinic(id);
    } else await ensureOwnClinic();
    const { id } = await getClinic();
    const [user] = await sql<{ id: string }[]>`
      select id from users where clinic_id = ${id} and role = ${role === 'doctor' ? 'doctor' : 'reception'} and email is null`;
    await openSession(user.id);
  });
  if (result.ok) redirect('/clinic');
  return result;
}
const Booking = z.object({
  day: Day, slot: Slot, kind: z.enum(['new', 'followup']), name: Text(80), phone: Text(30),
  birthYear: z.int().min(1900).max(2100).nullable(), reason: Text(300),
});

export async function bookVisit(input: z.input<typeof Booking>): Promise<Result<{ token: string }>> {
  return run(async () => {
    const request = Booking.parse(input);
    await limit('book', await clientIp(), 8, 60);
    await ensureOwnClinic();
    const clinic = await getClinic();
    const { token } = await withClinic({ clinicId: clinic.id, role: 'public' }, (tx) =>
      book(tx, clinic, clock(clinic.tz), { ...request, source: 'online' }));
    await rememberLink(token);
    return { token };
  });
}

export async function findMine(input: { phone: string; code: string }): Promise<Result<{ token: string }>> {
  return run(async () => {
    const phone = mobile(String(input.phone));
    const code = latinDigits(String(input.code)).trim();
    if (!phone) throw new Problem('phone');
    await limit('find', await clientIp(), 10, 15);
    await limit('find', phone, 10, 15);
    const clinic = await getClinic();
    const token = await withClinic({ clinicId: clinic.id, role: 'public' }, async (tx) => {
      const found = await findByCode(tx, clinic.id, phone, code);
      if (!found) throw new Problem('not_found');
      return makeLink(tx, clinic.id, found.id, found.day);
    });
    await rememberLink(token);
    return { token };
  });
}

export async function cancelMine(token: string): Promise<Result> {
  return run(async () => {
    const link = await openLink(String(token));
    if (!link) throw new Problem('changed');
    await withClinic({ clinicId: link.clinic.id, role: 'public' }, (tx) =>
      setStatus(tx, link.clinic.id, link.appointmentId, 'cancelled'));
    refresh();
  });
}

/** A link can be forwarded, so the prescription also asks for the phone number used to book. */
export async function revealRx(token: string, phoneInput: string): Promise<Result<{ rx: RxLine[]; advice: string }>> {
  return run(async () => {
    const link = await openLink(String(token));
    const phone = mobile(String(phoneInput));
    if (!link) throw new Problem('changed');
    if (!phone) throw new Problem('phone');
    await limit('rx', link.appointmentId, 5, 15);
    await limit('rx', await clientIp(), 20, 15);
    const { clinic, appointmentId } = link;
    return withClinic({ clinicId: clinic.id, role: 'patient', appointmentId }, async (tx) => {
      const [owner] = await tx`
        select p.id from appointments a join patients p on p.id = a.patient_id where a.id = ${appointmentId} and p.phone = ${phone}`;
      if (!owner) throw new Problem('wrong_phone');
      const state = await turn(tx, clinic, clock(clinic.tz), appointmentId);
      const visit = state?.hasVisit ? await visitOf(tx, appointmentId) : null;
      if (!visit) throw new Problem('changed');
      return { rx: visit.rx, advice: visit.advice };
    });
  });
}

// Signing in -----------------------------------------------------------------------------------------

export async function login(input: { email: string; password: string; code: string }): Promise<Result<{ needCode?: true }>> {
  const result = await run(async () => {
    const { email, password, code } = z.object({ email: Email, password: z.string().max(200), code: Text(10) }).parse(input);
    const ip = await clientIp();
    await limit('login-ip', ip, 30, 15);
    await limit('login', `${email} ${ip}`, 8, 15);
    await limit('login-all', email, 60, 60); // many addresses against one account, without letting one address lock it
    const [user] = await sql<{ id: string; clinic_id: string; name: string; password_hash: string; totp_secret: Buffer | null; totp_last_step: string }[]>`
      select id, clinic_id, name, password_hash, totp_secret, totp_last_step from users where email = ${email}`;
    const log = (action: string) => withClinic({ clinicId: user.clinic_id, role: 'system' }, (tx) =>
      audit(tx, user.clinic_id, user.name, action));
    if (!(await checkPassword(password, user?.password_hash))) {
      if (user) await log('login_failed');
      throw new Problem('login');
    }
    if (user.totp_secret) {
      if (!code) return { needCode: true as const };
      const step = matchTotp(Buffer.from(unseal<string>(user.totp_secret, user.id), 'base64'), latinDigits(code), Number(user.totp_last_step));
      // The step is claimed in one statement, so two tabs cannot both use the same code.
      const claimed = step === null ? [] : await sql`
        update users set totp_last_step = ${step} where id = ${user.id} and totp_last_step < ${step} returning id`;
      if (!claimed.length) {
        await log('login_failed');
        throw new Problem('code');
      }
    }
    await openSession(user.id);
    await log('login');
    return {};
  });
  if (result.ok && !result.needCode) redirect('/clinic');
  return result;
}

export async function logout() {
  await closeSession();
  redirect('/login');
}

// Reception and doctor ---------------------------------------------------------------------------------

export async function changeStatus(id: string, to: string): Promise<Result> {
  const staff = await requireStaff();
  return run(async () => {
    const status = z.enum(['booked', 'arrived', 'cancelled', 'no_show']).parse(to);
    await asStaff(staff, async (tx) => {
      await setStatus(tx, staff.clinicId, Id.parse(id), status);
      if (status === 'cancelled' || status === 'no_show') await audit(tx, staff.clinicId, staff.name, status, await patientOf(tx, id));
    });
    refresh();
  });
}
const patientOf = async (tx: Parameters<typeof audit>[0], appointmentId: string) =>
  (await tx<{ patient_id: string }[]>`select patient_id from appointments where id = ${appointmentId}`)[0]?.patient_id ?? null;

export async function setUrgent(id: string, urgent: boolean): Promise<Result> {
  const staff = await requireStaff();
  return run(async () => {
    const { count } = await asStaff(staff, (tx) => tx`
      update appointments set urgent = ${urgent === true} where id = ${Id.parse(id)} and status in ('booked', 'arrived')`);
    if (!count) throw new Problem('changed');
    refresh();
  });
}

export async function nextPatient(): Promise<Result> {
  const staff = await requireStaff();
  const clinic = await staffClinic();
  return run(async () => {
    await asStaff(staff, (tx) => callNext(tx, staff.clinicId, clock(clinic.tz).day));
    refresh();
  });
}

export async function deskBook(input: z.input<typeof Booking> & { urgent: boolean; here: boolean }): Promise<Result<{ token: string; number: number; code: string }>> {
  const staff = await requireStaff();
  const clinic = await staffClinic();
  return run(async () => {
    const request = Booking.extend({ urgent: z.boolean(), here: z.boolean() }).parse(input);
    const now = clock(clinic.tz);
    return asStaff(staff, async (tx) => {
      const made = await book(tx, clinic, now, { ...request, source: 'desk' });
      if (request.here && request.day === now.day) await setStatus(tx, clinic.id, made.id, 'arrived');
      await audit(tx, clinic.id, staff.name, 'booked', made.patientId);
      return { token: made.token, number: made.number, code: made.code };
    });
  });
}

export async function moveBooking(id: string, day: string, slot: number): Promise<Result> {
  const staff = await requireStaff();
  const clinic = await staffClinic();
  return run(async () => {
    await asStaff(staff, async (tx) => {
      await move(tx, clinic, clock(clinic.tz), Id.parse(id), Day.parse(day), Slot.parse(slot));
      await audit(tx, clinic.id, staff.name, 'moved', await patientOf(tx, id), day);
    });
  });
}

export async function takePayment(id: string, amount: number, method: string): Promise<Result> {
  const staff = await requireStaff();
  return run(async () => {
    await asStaff(staff, async (tx) => {
      const patient = await pay(tx, staff.clinicId, Id.parse(id), Money.parse(amount), z.enum(['cash', 'instapay', 'card']).parse(method));
      await audit(tx, staff.clinicId, staff.name, 'paid', patient, String(amount));
    });
    refresh();
  });
}

export async function undoPayment(id: string): Promise<Result> {
  const staff = await requireStaff();
  const clinic = await staffClinic();
  return run(async () => {
    await asStaff(staff, async (tx) => {
      const { patientId, amount } = await undoPay(tx, staff.clinicId, Id.parse(id), clock(clinic.tz).day);
      await audit(tx, staff.clinicId, staff.name, 'unpaid', patientId, String(amount));
    });
    refresh();
  });
}

export async function setDelay(minutes: number): Promise<Result> {
  const staff = await requireStaff();
  const clinic = await staffClinic();
  return run(async () => {
    const delay = z.int().min(0).max(300).parse(minutes);
    await asStaff(staff, (tx) => tx`
      insert into day_changes (clinic_id, day, delay_min) values (${clinic.id}, ${clock(clinic.tz).day}, ${delay})
      on conflict (clinic_id, day) do update set delay_min = excluded.delay_min`);
    refresh();
  });
}

// Doctor only ----------------------------------------------------------------------------------------

const Visit = z.object({
  complaint: Text(1000), findings: Text(3000), diagnosis: Text(1000), notes: Text(3000),
  bp: Text(20), temp: Text(20), weight: Text(20), advice: Text(1500),
  rx: z.array(z.object({ name: Text(120), dose: Text(200) })).max(25).transform((rx) => rx.filter((m) => m.name)),
});

export async function draftVisit(id: string, visit: z.input<typeof Visit>): Promise<Result> {
  const staff = await requireStaff('doctor');
  return run(async () => {
    await asStaff(staff, (tx) => saveDraft(tx, staff.clinicId, Id.parse(id), Visit.parse(visit)));
  });
}

export async function signVisit(
  id: string, visit: z.input<typeof Visit>, followupDays: number, allergiesChecked: boolean, then: 'stay' | 'next',
): Promise<Result> {
  const staff = await requireStaff('doctor');
  const clinic = await staffClinic();
  const result = await run(async () => {
    await asStaff(staff, async (tx) => {
      const patient = await saveVisit(tx, staff.clinicId, Id.parse(id), Visit.parse(visit), z.int().min(0).max(365).parse(followupDays), allergiesChecked === true);
      await audit(tx, staff.clinicId, staff.name, 'visit_saved', patient);
      if (then === 'next' && (await openVisit(tx, staff.clinicId, id))?.status === 'in_room') await callNext(tx, staff.clinicId, clock(clinic.tz).day);
    });
  });
  if (result.ok && then === 'next') redirect('/clinic');
  refresh();
  return result;
}

export async function saveHistory(patientId: string, input: { allergies: string; conditions: string; medicines: string }): Promise<Result> {
  const staff = await requireStaff('doctor');
  return run(async () => {
    const medical = z.object({ allergies: Text(500), conditions: Text(1000), medicines: Text(1000) }).parse(input);
    await asStaff(staff, async (tx) => {
      await saveMedical(tx, staff.clinicId, Id.parse(patientId), medical);
      await audit(tx, staff.clinicId, staff.name, 'history_saved', patientId);
    });
    refresh();
  });
}

const Hours = z.tuple([Slot, z.int().min(1).max(1440)]).refine(([from, to]) => from < to);

export async function saveSchedule(input: { hours: ([number, number] | null)[]; slotMin: number; feeNew: number; feeFollowup: number }): Promise<Result> {
  const staff = await requireStaff('doctor');
  return run(async () => {
    const s = z.object({ hours: z.array(Hours.nullable()).length(7), slotMin: z.int().min(5).max(120), feeNew: Money, feeFollowup: Money }).parse(input);
    await asStaff(staff, async (tx) => {
      await tx`update clinics set hours = ${tx.json(s.hours)}, slot_min = ${s.slotMin}, fee_new = ${s.feeNew}, fee_followup = ${s.feeFollowup} where id = ${staff.clinicId}`;
      await audit(tx, staff.clinicId, staff.name, 'settings');
    });
    refresh();
  });
}

export async function closeDay(day: string, closed: boolean): Promise<Result> {
  const staff = await requireStaff('doctor');
  return run(async () => {
    await asStaff(staff, async (tx) => {
      await tx`insert into day_changes (clinic_id, day, closed) values (${staff.clinicId}, ${Day.parse(day)}, ${closed === true})
               on conflict (clinic_id, day) do update set closed = excluded.closed`;
      await audit(tx, staff.clinicId, staff.name, closed ? 'day_closed' : 'day_opened', null, day);
    });
    refresh();
  });
}

const noDemo = () => { if (DEMO) throw new Problem('demo'); };
const NewPassword = z.string().max(200).refine((p) => p.length >= 12);

export async function changePassword(current: string, next: string): Promise<Result> {
  const staff = await requireStaff();
  return run(async () => {
    noDemo();
    if (!NewPassword.safeParse(next).success) throw new Problem('weak');
    await limit('login', staff.userId, 10, 15);
    const [user] = await sql`select password_hash from users where id = ${staff.userId}`;
    if (!(await checkPassword(String(current), user.password_hash))) throw new Problem('login');
    await sql`update users set password_hash = ${await hashPassword(next)} where id = ${staff.userId}`;
    await sql`delete from sessions where user_id = ${staff.userId} and token_hash <> ${await sessionHash()}`;
    await asStaff(staff, (tx) => audit(tx, staff.clinicId, staff.name, 'password'));
  });
}

/** Nothing is stored until a code proves the app is set up: the sealed ticket travels with the form. */
export async function startTwoStep(): Promise<Result<{ ticket: string; secret: string; qr: string }>> {
  const staff = await requireStaff();
  return run(async () => {
    noDemo();
    const secret = newTotpSecret();
    const uri = `otpauth://totp/Kashf:${encodeURIComponent(staff.name)}?secret=${base32(secret)}&issuer=Kashf`;
    return { ticket: seal(secret.toString('base64'), staff.userId).toString('base64url'), secret: base32(secret), qr: renderSVG(uri) };
  });
}

export async function confirmTwoStep(ticket: string, code: string): Promise<Result> {
  const staff = await requireStaff();
  return run(async () => {
    noDemo();
    await limit('login', staff.userId, 10, 15);
    const sealed = Buffer.from(String(ticket), 'base64url');
    const step = matchTotp(Buffer.from(unseal<string>(sealed, staff.userId), 'base64'), latinDigits(String(code)), 0);
    if (step === null) throw new Problem('code');
    await sql`update users set totp_secret = ${sealed}, totp_last_step = ${step} where id = ${staff.userId}`;
    await asStaff(staff, (tx) => audit(tx, staff.clinicId, staff.name, 'two_step_on'));
    refresh();
  });
}

export async function addReception(input: { name: string; email: string; password: string }): Promise<Result> {
  const staff = await requireStaff('doctor');
  return run(async () => {
    noDemo();
    const { name, email } = z.object({ name: Text(80).min(2), email: Email }).parse(input);
    if (!NewPassword.safeParse(input.password).success) throw new Problem('weak');
    try {
      await sql`insert into users (clinic_id, role, name, email, password_hash)
                values (${staff.clinicId}, 'reception', ${name}, ${email}, ${await hashPassword(input.password)})`;
    } catch (error) {
      throw isDuplicate(error) ? new Problem('input') : error;
    }
    await asStaff(staff, (tx) => audit(tx, staff.clinicId, staff.name, 'reception_added', null, name));
    refresh();
  });
}

export async function removeReception(userId: string): Promise<Result> {
  const staff = await requireStaff('doctor');
  return run(async () => {
    noDemo();
    const [gone] = await sql`
      delete from users where id = ${Id.parse(userId)} and clinic_id = ${staff.clinicId} and role = 'reception' returning name`;
    if (gone) await asStaff(staff, (tx) => audit(tx, staff.clinicId, staff.name, 'reception_removed', null, gone.name));
    refresh();
  });
}

export async function endOtherSessions(): Promise<Result> {
  const staff = await requireStaff();
  return run(async () => {
    await sql`delete from sessions where user_id = ${staff.userId} and token_hash <> ${await sessionHash()}`;
    refresh();
  });
}
