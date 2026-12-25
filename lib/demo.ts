import type { Sql, Tx } from './db.ts';
import { withClinic } from './db.ts';
import { newCode, seal } from './crypto.ts';
import { slotsIn, type Range } from './clinic.ts';
import { EMPTY_VISIT, type Visit } from './records.ts';
import { nameKey } from './text.ts';
import { addDays, clock, weekday, type Lang, type Now } from './time.ts';

// The public demo. Every visitor gets a private copy of an invented clinic, deleted after a day,
// so nobody sees what another visitor typed. SHOWCASE is the read-only copy behind the home page.

export const SHOWCASE = '00000000-0000-4000-8000-000000000001';
const TZ = 'Africa/Cairo';
const MAX_DEMOS = 1500;

const HOURS: (Range | null)[] = [[1020, 1320], [1020, 1320], [1020, 1320], [1020, 1320], [1020, 1260], null, [720, 1080]];

const CLINIC = {
  doctor_ar: 'د. سلمى الراوي', doctor_en: 'Dr. Salma El-Rawy',
  specialty_ar: 'طب الأسرة والأطفال', specialty_en: 'Family medicine and children',
  address_ar: '١٢ شارع النخيل، الدور الأول، المعادي', address_en: '12 El Nakhil St, first floor, Maadi',
  phone: '01000000000', map_url: null, tz: TZ, slot_min: 20, fee_new: 300, fee_followup: 150,
};

const PEOPLE: [ar: string, en: string, born: number][] = [
  ['منى عبد الحميد', 'Mona Abdel Hamid', 1968], ['يوسف كمال', 'Youssef Kamal', 1991], ['آية سمير', 'Aya Samir', 1997],
  ['حسن فوزي', 'Hassan Fawzy', 1955], ['ليلى مراد حلمي', 'Laila Mourad Helmy', 2019], ['كريم نبيل', 'Karim Nabil', 1984],
  ['سعاد إبراهيم', 'Soad Ibrahim', 1949], ['عمر شريف حسني', 'Omar Sherif Hosny', 2016], ['نورهان عادل', 'Nourhan Adel', 1994],
  ['محمود رشدي', 'Mahmoud Roshdy', 1972], ['دينا فؤاد', 'Dina Fouad', 1988], ['طارق سالم', 'Tarek Salem', 1979],
  ['هنا وليد', 'Hana Walid', 2021], ['سامح لطفي', 'Sameh Lotfy', 1963], ['رانيا حمدي', 'Rania Hamdy', 1986],
  ['عبد الله صبري', 'Abdallah Sabry', 1959], ['مريم أشرف', 'Mariam Ashraf', 2000], ['إيهاب جلال', 'Ihab Galal', 1976],
  ['فريدة ماهر', 'Farida Maher', 2014], ['وائل منصور', 'Wael Mansour', 1981], ['نجلاء عزت', 'Naglaa Ezzat', 1966],
  ['زياد حاتم', 'Ziad Hatem', 2009], ['شيماء رفعت', 'Shaimaa Refaat', 1990], ['بهاء الدين علي', 'Bahaa Eldin Ali', 1957],
];

type Case = Partial<Visit> & { after?: number };
const CASES: Record<Lang, Case[]> = {
  ar: [
    { complaint: 'متابعة ضغط الدم', diagnosis: 'ضغط دم مرتفع، مستقر على العلاج', bp: '130/80', weight: '78', advice: 'قياس الضغط مرة كل يوم وتقليل الملح.', rx: [{ name: 'Amlodipine 5 mg', dose: 'قرص مرة كل يوم' }], after: 30 },
    { complaint: 'رشح وكحة من يومين', findings: 'احتقان بسيط في الزور، الصدر سليم', diagnosis: 'نزلة برد', temp: '37.4', advice: 'راحة وسوائل دافية، والرجوع للعيادة لو السخونية زادت عن ٣ أيام.', rx: [{ name: 'Paracetamol 500 mg', dose: 'قرص عند اللزوم، بين كل قرصين ٦ ساعات' }] },
    { complaint: 'حرقان في المعدة بعد الأكل', diagnosis: 'ارتجاع مريء', bp: '120/75', advice: 'بلاش أكل قبل النوم بـ ٣ ساعات.', rx: [{ name: 'Omeprazole 20 mg', dose: 'كبسولة قبل الفطار بنص ساعة' }], after: 14 },
    { complaint: 'متابعة سكر', diagnosis: 'سكر من النوع الثاني، محتاج انتظام', bp: '125/80', weight: '84', advice: 'تحليل تراكمي قبل الزيارة الجاية.', rx: [{ name: 'Metformin 500 mg', dose: 'قرص بعد الفطار وقرص بعد العشا' }], after: 30 },
    { complaint: 'عطس وحكة في العين', diagnosis: 'حساسية موسمية', advice: 'البعد عن التراب قدر الإمكان.', rx: [{ name: 'Loratadine 10 mg', dose: 'قرص مرة كل يوم لمدة أسبوعين' }] },
    { complaint: 'كشف دوري', diagnosis: 'الفحص طبيعي', bp: '118/76', weight: '70', advice: 'كشف دوري كل سنة.', rx: [] },
  ],
  en: [
    { complaint: 'Blood pressure check', diagnosis: 'High blood pressure, stable on treatment', bp: '130/80', weight: '78', advice: 'Measure once a day and cut down on salt.', rx: [{ name: 'Amlodipine 5 mg', dose: '1 tablet once a day' }], after: 30 },
    { complaint: 'Runny nose and cough for two days', findings: 'Mild throat redness, chest clear', diagnosis: 'Common cold', temp: '37.4', advice: 'Rest and warm drinks. Come back if the fever lasts over 3 days.', rx: [{ name: 'Paracetamol 500 mg', dose: '1 tablet when needed, at least 6 hours apart' }] },
    { complaint: 'Heartburn after meals', diagnosis: 'Acid reflux', bp: '120/75', advice: 'No food in the 3 hours before bed.', rx: [{ name: 'Omeprazole 20 mg', dose: '1 capsule half an hour before breakfast' }], after: 14 },
    { complaint: 'Diabetes follow-up', diagnosis: 'Type 2 diabetes, needs regular doses', bp: '125/80', weight: '84', advice: 'HbA1c test before the next visit.', rx: [{ name: 'Metformin 500 mg', dose: '1 tablet after breakfast and 1 after dinner' }], after: 30 },
    { complaint: 'Sneezing and itchy eyes', diagnosis: 'Seasonal allergy', advice: 'Avoid dust where possible.', rx: [{ name: 'Loratadine 10 mg', dose: '1 tablet once a day for two weeks' }] },
    { complaint: 'Yearly check-up', diagnosis: 'Normal examination', bp: '118/76', weight: '70', advice: 'Check-up once a year.', rx: [] },
  ],
};
const CHILD: Record<Lang, Case> = {
  ar: { complaint: 'كشف دوري ومتابعة نمو', diagnosis: 'النمو طبيعي بالنسبة للسن', advice: 'كشف دوري كل ٦ شهور.' },
  en: { complaint: 'Check-up and growth', diagnosis: 'Growing normally for this age', advice: 'Check-up every 6 months.' },
};
const TODAY_REASON = { ar: 'صداع من امبارح وعايزة أقيس الضغط', en: 'Headache since yesterday, please check my blood pressure' };
const ALLERGY = {
  ar: { allergies: 'بنسلين', conditions: 'ضغط دم مرتفع من ٢٠١٩', medicines: 'Amlodipine 5 mg' },
  en: { allergies: 'Penicillin', conditions: 'High blood pressure since 2019', medicines: 'Amlodipine 5 mg' },
};

/** A clinic day that is already two hours in, whatever time the visitor arrives. */
export const liveRange = (min: number): Range => {
  const from = Math.max(0, Math.floor((min - 120) / 20) * 20);
  return [from, Math.min(1440, from + 420)];
};

async function seed(tx: Tx, clinicId: string, now: Now, lang: Lang) {
  const [from, to] = liveRange(now.min);
  await tx`insert into day_changes (clinic_id, day, from_min, to_min) values (${clinicId}, ${now.day}, ${from}, ${to})`;

  const patients = PEOPLE.map(([ar, en, birth_year], i) => {
    const name = lang === 'ar' ? ar : en;
    return { id: crypto.randomUUID(), clinic_id: clinicId, name, name_key: nameKey(name), birth_year, phone: `010000000${String(i + 10)}` };
  });
  await tx`insert into patients ${tx(patients)}`;

  const rows: Record<string, unknown>[] = [];
  const visits: Record<string, unknown>[] = [];
  const add = (who: number, day: string, slot: number, number: number, status: string, extra: object = {}) => {
    const id = crypto.randomUUID();
    const kind = (who + number) % 3 === 0 ? 'followup' : 'new';
    const fee = kind === 'new' ? CLINIC.fee_new : CLINIC.fee_followup;
    const done = status === 'done';
    const at = (min: number) => new Date(Date.now() + (min - now.min) * 60_000);
    rows.push({
      id, clinic_id: clinicId, patient_id: patients[who].id, day, slot, number, kind, status, code: newCode(),
      source: who % 4 === 0 ? 'desk' : 'online', fee, urgent: false, reason: null,
      paid: done ? fee : null, paid_method: done ? (['cash', 'cash', 'instapay', 'card'] as const)[number % 4] : null, paid_at: done ? new Date() : null,
      arrived_at: ['done', 'in_room', 'arrived'].includes(status) ? at(slot - 8) : null,
      started_at: ['done', 'in_room'].includes(status) ? at(slot) : null,
      finished_at: done ? at(slot + 15) : null,
      ...extra,
    });
    if (done) {
      const { after, ...visit } = PEOPLE[who][2] > 2008 ? CHILD[lang] : CASES[lang][who % CASES[lang].length];
      visits.push({ appointment_id: id, clinic_id: clinicId, patient_id: patients[who].id, signed: true, record: seal({ ...EMPTY_VISIT, ...visit }, id) });
      return after;
    }
    return undefined;
  };

  // Two weeks of finished days.
  for (let back = 14, who = 0; back > 0; back--) {
    const day = addDays(now.day, -back);
    const hours = HOURS[weekday(day)];
    if (!hours) continue;
    slotsIn(hours, 20).slice(0, 5 + (back % 3)).forEach((slot, i) => add(who++ % PEOPLE.length, day, slot, i + 1, 'done'));
  }
  // Today: patient 0 is in the room, two are waiting, the rest are on their way.
  const slots = slotsIn([from, to], 20);
  const current = slots.findLastIndex((s) => s <= now.min);
  slots.forEach((slot, i) => {
    const step = i - current;
    if (step < 0) add(12 + i, now.day, slot, i + 1, i === 1 ? 'no_show' : 'done');
    else if (step === 0) {
      const id = crypto.randomUUID();
      add(0, now.day, slot, i + 1, 'in_room', { id, kind: 'new', fee: CLINIC.fee_new, reason: seal(TODAY_REASON[lang], id) });
    } else if (step <= 2) add(step, now.day, slot, i + 1, 'arrived');
    else if (step <= 8 && step !== 5) add(step, now.day, slot, i + 1, 'booked');
  });
  // The next open days. The two patients who are due for a follow-up are left out, so the reminder list has someone.
  for (let ahead = 1, who = 9; ahead <= 5; ahead++) {
    const day = addDays(now.day, ahead);
    const hours = HOURS[weekday(day)];
    if (hours) slotsIn(hours, 20).forEach((slot, i) => { if (i % 4 === ahead % 4) add(who++ % 20, day, slot, i + 1, 'booked'); });
  }
  await tx`insert into appointments ${tx(rows)}`;
  await tx`insert into visits ${tx(visits)}`;

  await tx`insert into medical ${tx([{ patient_id: patients[0].id, clinic_id: clinicId, record: seal(ALLERGY[lang], patients[0].id) }])}`;
  await tx`insert into followups ${tx([20, 21].map((p, i) => ({ patient_id: patients[p].id, clinic_id: clinicId, due_on: addDays(now.day, i * 2 - 1) })))}`;
  await tx`insert into medicines ${tx(CASES[lang].flatMap((c, i) => (c.rx ?? []).map((m) => ({ clinic_id: clinicId, ...m, uses: 9 - i }))))}`;
}

/** The clinic shown before anyone presses anything. Rebuilt when it is three hours old or from another day. */
export async function freshShowcase(sql: Sql): Promise<string> {
  await withClinic({ clinicId: SHOWCASE, role: 'doctor' }, async (tx) => {
    await tx`insert into clinics ${tx({
      ...CLINIC, id: SHOWCASE, hours: tx.json(HOURS), demo_expires_at: new Date('2999-01-01'), demo_seeded_at: new Date(0),
    })} on conflict do nothing`;
    const stale = await tx`
      update clinics set demo_seeded_at = now() where id = ${SHOWCASE}
        and (demo_seeded_at < now() - interval '3 hours'
             or (demo_seeded_at at time zone tz)::date <> (now() at time zone tz)::date)
      returning id`;
    if (!stale.length) return;
    await tx`delete from patients where clinic_id = ${SHOWCASE}`;
    await tx`delete from day_changes where clinic_id = ${SHOWCASE}`;
    await tx`delete from medicines where clinic_id = ${SHOWCASE}`;
    await seed(tx, SHOWCASE, clock(TZ), 'ar');
  }, sql);
  return SHOWCASE;
}

/** A visitor's private clinic, or null when too many are open. */
export async function newSandbox(sql: Sql, lang: Lang): Promise<string | null> {
  await sql`delete from clinics where demo_expires_at < now()`;
  const [{ open }] = await sql<{ open: number }[]>`select count(*)::int as open from clinics where demo_expires_at is not null`;
  if (open >= MAX_DEMOS) return null;
  const id = crypto.randomUUID();
  await withClinic({ clinicId: id, role: 'doctor' }, async (tx) => {
    await tx`insert into clinics ${tx({
      ...CLINIC, id, hours: tx.json(HOURS), demo_expires_at: new Date(Date.now() + 864e5), demo_seeded_at: new Date(),
    })}`;
    await tx`insert into users ${tx([
      { clinic_id: id, role: 'doctor', name: lang === 'ar' ? CLINIC.doctor_ar : CLINIC.doctor_en },
      { clinic_id: id, role: 'reception', name: lang === 'ar' ? 'هدى (الاستقبال)' : 'Hoda (reception)' },
    ])}`;
    await seed(tx, id, clock(TZ), lang);
  }, sql);
  return id;
}
