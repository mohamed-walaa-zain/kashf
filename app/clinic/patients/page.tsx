import Link from 'next/link';
import { dueFollowups, searchPatients } from '@/lib/desk';
import { getT } from '@/lib/i18n';
import { asStaff, DEMO, requireStaff, staffClinic } from '@/lib/session';
import { clock, num, showDay } from '@/lib/time';

export default async function Patients({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const staff = await requireStaff();
  const clinic = await staffClinic();
  const { t, lang } = await getT();
  const q = String((await searchParams).q ?? '').slice(0, 80);
  const now = clock(clinic.tz);
  const { found, due } = await asStaff(staff, async (tx) => ({
    found: await searchPatients(tx, clinic.id, q),
    due: q ? [] : await dueFollowups(tx, clinic.id, now.day),
  }));
  const day = (d: string) => showDay(d, lang, { day: 'numeric', month: 'long' });
  return (
    <div className="wide">
      <h1>{t('المرضى', 'Patients')}</h1>
      <form className="search" role="search">
        <input type="search" name="q" defaultValue={q} aria-label={t('دوّر بالاسم أو الموبايل', 'Search by name or mobile')} placeholder={t('الاسم أو الموبايل', 'Name or mobile')} />
        <button className="button main">{t('دوّر', 'Search')}</button>
      </form>

      {due.length > 0 && (
        <section>
          <h2>{t('معاد متابعتهم قرّب ومحجزوش', 'Follow-up due, not booked')}</h2>
          <ul className="list">
            {due.map((p) => (
              <li key={p.id}><Link href={`/clinic/patients/${p.id}`} prefetch={false}><strong>{p.name}</strong><span>{t('المتابعة', 'Follow-up')} {day(p.due_on)}</span></Link>
                <a className="button" target="_blank" rel="noreferrer" href={`https://wa.me/${DEMO ? '' : `2${p.phone}`}?text=${encodeURIComponent(t(
                  `أهلًا ${p.name}، ميعاد متابعتك عند ${clinic.doctor_ar} حوالي ${day(p.due_on)}. احجز من موقع العيادة.`,
                  `Hello ${p.name}, your follow-up with ${clinic.doctor_en} is due around ${day(p.due_on)}. Please book on the clinic’s site.`))}`}>{t('فكّره', 'Remind')}</a>
                <Link className="button" href={`/clinic/new?patient=${p.id}`} prefetch={false}>{t('احجزله', 'Book')}</Link></li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2>{q ? t(`نتيجة البحث عن «${q}»`, `Results for “${q}”`) : t('آخر المرضى', 'Recent patients')}</h2>
        {found.length ? (
          <ul className="list">
            {found.map((p) => (
              <li key={p.id}><Link href={`/clinic/patients/${p.id}`} prefetch={false}><strong>{p.name}</strong>
                <span><bdi>{p.phone}</bdi>{p.birth_year && t(`، ${num(Number(now.day.slice(0, 4)) - p.birth_year, lang)} سنة`, `, age ${Number(now.day.slice(0, 4)) - p.birth_year}`)}</span>
                <span>{p.last_day ? t(`آخر كشف ${day(p.last_day)}`, `Last visit ${day(p.last_day)}`) : t('لسه مكشفش', 'No visits yet')}</span></Link></li>
            ))}
          </ul>
        ) : <p className="empty">{t('مفيش مريض بالاسم أو الرقم ده.', 'No patient has that name or number.')}</p>}
      </section>
    </div>
  );
}
