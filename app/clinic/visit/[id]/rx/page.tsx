import { notFound } from 'next/navigation';
import { getT } from '@/lib/i18n';
import { openVisit, visitOf } from '@/lib/records';
import { asStaff, requireStaff, staffClinic } from '@/lib/session';
import { num, showDay } from '@/lib/time';
import { PrintButton } from './print';

export default async function RxPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff('doctor');
  const clinic = await staffClinic();
  const { id } = await params;
  const { t, lang } = await getT();
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const data = await asStaff(staff, async (tx) => ({ a: await openVisit(tx, clinic.id, id), visit: await visitOf(tx, id) }));
  if (!data.a?.signed || !data.visit) notFound();
  const { a, visit } = data as { a: NonNullable<typeof data.a>; visit: NonNullable<typeof data.visit> };
  const age = a.birthYear ? Number(a.day.slice(0, 4)) - a.birthYear : null;
  return (
    <div className="wide">
      <PrintButton />
      <article className="paper">
        <header><h1>{lang === 'ar' ? clinic.doctor_ar : clinic.doctor_en}</h1><p>{lang === 'ar' ? clinic.specialty_ar : clinic.specialty_en}</p></header>
        <dl><div><dt>{t('الاسم', 'Name')}</dt><dd>{a.name}</dd></div>{age !== null && <div><dt>{t('السن', 'Age')}</dt><dd>{num(age, lang)}</dd></div>}<div><dt>{t('التاريخ', 'Date')}</dt><dd>{showDay(a.day, lang, { day: 'numeric', month: 'long', year: 'numeric' })}</dd></div></dl>
        <ol className="rx">{visit.rx.map((m) => <li key={m.name}><strong dir="auto">{m.name}</strong><span dir="auto">{m.dose}</span></li>)}</ol>
        {visit.advice && <p dir="auto">{visit.advice}</p>}
        {a.followup && <p>{t('المتابعة:', 'Follow-up:')} {showDay(a.followup, lang)}</p>}
        <footer><p>{lang === 'ar' ? clinic.address_ar : clinic.address_en}</p><p><bdi>{clinic.phone}</bdi></p></footer>
      </article>
    </div>
  );
}
