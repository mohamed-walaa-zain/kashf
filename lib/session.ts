import 'server-only';
import { cookies, headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import type { Clinic } from './clinic.ts';
import { hashToken, newToken } from './crypto.ts';
import { sql, withClinic } from './db.ts';
import { freshShowcase } from './demo.ts';
import type { Lang } from './time.ts';

export const DEMO = process.env.DEMO_MODE === '1';
export type Staff = { userId: string; clinicId: string; role: 'doctor' | 'reception'; name: string };

const live = process.env.NODE_ENV === 'production';
const named = (name: string) => (live ? `__Host-${name}` : name);

async function setCookie(name: string, value: string, maxAge: number, sameSite: 'strict' | 'lax' = 'lax') {
  (await cookies()).set(named(name), value, { httpOnly: true, secure: live, sameSite, path: '/', maxAge });
}
const readCookie = async (name: string) => (await cookies()).get(named(name))?.value;

export const getLang = async (): Promise<Lang> => ((await readCookie('lang')) === 'en' ? 'en' : 'ar');
export const setLangCookie = (lang: Lang) => setCookie('lang', lang, 31_536_000);

/** The visitor's address as Vercel reports it. The client cannot set x-real-ip there. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local';
}

// Clinic ---------------------------------------------------------------------------------------------

export const setDemoClinic = (id: string) => setCookie('demo', id, 86_400);

async function demoClinic(): Promise<Clinic | null> {
  const id = await readCookie('demo');
  if (!DEMO || !id || !/^[0-9a-f-]{36}$/.test(id)) return null;
  const [clinic] = await sql<Clinic[]>`select * from clinics where id = ${id} and demo_expires_at > now()`;
  return clinic ?? null;
}
/** True once the visitor has their own copy to change. */
export const hasOwnClinic = async () => !DEMO || (await demoClinic()) !== null;

/** The clinic whose public pages are showing. */
export const getClinic = cache(async (): Promise<Clinic> => {
  const own = await demoClinic();
  if (own) return own;
  const [clinic] = DEMO
    ? await sql<Clinic[]>`select * from clinics where id = ${await freshShowcase(sql)}`
    : await sql<Clinic[]>`select * from clinics where demo_expires_at is null limit 1`;
  if (!clinic) throw new Error('No clinic yet. Run: npm run clinic -- create');
  return clinic;
});

// Staff sessions: 12 hours at most, 90 minutes without use ------------------------------------------

export async function openSession(userId: string): Promise<void> {
  const token = newToken();
  const device = ((await headers()).get('user-agent') ?? '').slice(0, 200);
  await sql`delete from sessions where created_at < now() - interval '12 hours'`;
  await sql`insert into sessions (token_hash, user_id, device) values (${hashToken(token)}, ${userId}, ${device})`;
  await setCookie('staff', token, 43_200, 'strict');
}

export const sessionHash = async () => hashToken((await readCookie('staff')) ?? '');

export async function closeSession(): Promise<void> {
  await sql`delete from sessions where token_hash = ${await sessionHash()}`;
  (await cookies()).delete(named('staff'));
}

export const getStaff = cache(async (): Promise<Staff | null> => {
  if (!(await readCookie('staff'))) return null;
  const [staff] = await sql<Staff[]>`
    with seen as (
      update sessions set last_seen_at = now() where token_hash = ${await sessionHash()}
        and created_at > now() - interval '12 hours' and last_seen_at > now() - interval '90 minutes'
      returning user_id)
    select u.id as "userId", u.clinic_id as "clinicId", u.role, u.name from seen join users u on u.id = seen.user_id`;
  return staff ?? null;
});

export async function requireStaff(role?: 'doctor'): Promise<Staff> {
  const staff = await getStaff();
  if (!staff) redirect('/login');
  if (role && staff.role !== role) notFound();
  return staff;
}

export const staffClinic = cache(async (): Promise<Clinic> => {
  const { clinicId } = await requireStaff();
  const [clinic] = await sql<Clinic[]>`select * from clinics where id = ${clinicId}`;
  return clinic;
});

// Patient links --------------------------------------------------------------------------------------

export async function openLink(token: string): Promise<{ clinic: Clinic; appointmentId: string } | null> {
  if (!/^[\w-]{32}$/.test(token)) return null;
  const [link] = await sql<{ clinic_id: string; appointment_id: string }[]>`
    select clinic_id, appointment_id from links where token_hash = ${hashToken(token)} and expires_at > now()`;
  if (!link) return null;
  const [clinic] = await sql<Clinic[]>`select * from clinics where id = ${link.clinic_id}`;
  return { clinic, appointmentId: link.appointment_id };
}

/** Links to bookings made on this device, newest first. */
export const myLinks = async () => ((await readCookie('mine')) ?? '').split('.').filter((t) => /^[\w-]{32}$/.test(t));
export async function rememberLink(token: string): Promise<void> {
  await setCookie('mine', [token, ...(await myLinks()).filter((t) => t !== token)].slice(0, 5).join('.'), 7_776_000);
}

export const asStaff = <T>(staff: Staff, work: Parameters<typeof withClinic<T>>[1]) =>
  withClinic({ clinicId: staff.clinicId, role: staff.role }, work);
