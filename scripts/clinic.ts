// Sets up a real clinic. Uses the owner connection, so run it from your own computer, never from the app.
//   npm run clinic -- create           asks for the clinic's details and the doctor's sign-in
//   npm run clinic -- reset-2fa EMAIL  for a doctor who lost the phone with the authenticator app
import { createInterface } from 'node:readline/promises';
import postgres from 'postgres';
import { hashPassword } from '../lib/crypto.ts';

const [command, target] = process.argv.slice(2);
const url = process.env.OWNER_DATABASE_URL;
if (!url) throw new Error('Set OWNER_DATABASE_URL');
if (!process.env.DATA_KEY) throw new Error('Set the same DATA_KEY the app uses');
const sql = postgres(url, { max: 1 });

async function create() {
  const io = createInterface({ input: process.stdin, output: process.stdout });
  const lines = io[Symbol.asyncIterator](); // works for typed answers and for a piped file
  const ask = async (question: string, ok = (v: string) => v !== '') => {
    for (;;) {
      process.stdout.write(`${question}: `);
      const { value, done } = await lines.next();
      if (done) throw new Error('Stopped before the last question. Nothing was saved.');
      if (ok(value.trim())) return value.trim();
      console.log('Please check that answer.');
    }
  };
  const price = (v: string) => /^\d{1,5}$/.test(v);
  const clinic = {
    doctor_ar: await ask('Doctor, in Arabic (د. ...)'), doctor_en: await ask('Doctor, in English (Dr ...)'),
    specialty_ar: await ask('Specialty, in Arabic'), specialty_en: await ask('Specialty, in English'),
    address_ar: await ask('Address, in Arabic'), address_en: await ask('Address, in English'),
    phone: await ask('Clinic phone', (v) => /^\d{5,15}$/.test(v)),
    map_url: (await ask('Google Maps link (or -)', (v) => v === '-' || v.startsWith('https://'))).replace(/^-$/, '') || null,
    fee_new: await ask('Price of a new visit, EGP', price), fee_followup: await ask('Price of a follow-up, EGP', price),
  };
  const email = (await ask('Doctor’s email for signing in', (v) => /^\S+@\S+\.\S+$/.test(v))).toLowerCase();
  const password = await ask('A first password, 12 characters or more (shown as you type; change it after signing in)', (v) => v.length >= 12);
  io.close();
  const evenings = [[1020, 1320], [1020, 1320], [1020, 1320], [1020, 1320], [1020, 1320], null, [1020, 1320]];
  const id = await sql.begin(async (tx) => {
    const [row] = await tx`insert into clinics ${tx({ ...clinic, hours: tx.json(evenings) } as never)} returning id`;
    await tx`insert into users (clinic_id, role, name, email, password_hash)
      values (${row.id}, 'doctor', ${clinic.doctor_ar}, ${email}, ${await hashPassword(password)})`;
    return row.id;
  });
  console.log(`\nClinic ${id} is ready, open 5 to 10 pm except Friday.
Leave DEMO_MODE empty, sign in at /login, then set the hours, turn on two-step sign-in and add reception under Settings.`);
}

async function resetTwoStep() {
  const done = await sql`update users set totp_secret = null, totp_last_step = 0 where email = ${String(target).toLowerCase()} returning id`;
  if (!done.length) throw new Error('No account has that email.');
  await sql`delete from sessions where user_id = ${done[0].id}`;
  console.log('Two-step sign-in is off and every device is signed out. Turn it on again after signing in.');
}

try {
  if (command === 'create') await create();
  else if (command === 'reset-2fa' && target) await resetTwoStep();
  else { console.error('Usage: npm run clinic -- create | reset-2fa EMAIL'); process.exitCode = 1; }
} finally {
  await sql.end();
}
