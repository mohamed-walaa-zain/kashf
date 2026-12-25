import Link from 'next/link';
import { money, type MoneyDay } from '@/lib/desk';
import { getT } from '@/lib/i18n';
import { asStaff, requireStaff, staffClinic } from '@/lib/session';
import { addDays, clock, num, showDay } from '@/lib/time';

export default async function Money({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const staff = await requireStaff();
  const clinic = await staffClinic();
  const { t, lang } = await getT();
  const { day: today } = clock(clinic.tz);
  const asked = (await searchParams).month ?? '';
  const month = /^20\d\d-(0[1-9]|1[0-2])$/.test(asked) ? asked : today.slice(0, 7);
  const first = `${month}-01`;
  const last = addDays(`${addDays(first, 31).slice(0, 7)}-01`, -1);
  const doctor = staff.role === 'doctor';
  const { now, days } = await asStaff(staff, async (tx) => ({
    now: (await money(tx, clinic.id, today, today))[0],
    days: doctor ? await money(tx, clinic.id, first, last) : [], // reception closes the day, the doctor sees the month
  }));
  const n = (x: number) => num(x, lang);
  const sum = (d?: MoneyDay) => (d ? d.cash + d.instapay + d.card : 0);
  const total = (key: keyof Omit<MoneyDay, 'day'>) => days.reduce((all, d) => all + d[key], 0);
  const name = (d: string) => showDay(d, lang, { month: 'long', year: 'numeric' });
  return (
    <div className="wide">
      <h1>{t('الحساب', 'Money')}</h1>
      <section className="till">
        <h2>{t('النهارده', 'Today')}</h2>
        <p className="big">{t(`${n(sum(now))} جنيه`, `EGP ${n(sum(now))}`)}</p>
        <dl>
          <div><dt>{t('كاش في الدرج', 'Cash in the drawer')}</dt><dd>{n(now?.cash ?? 0)}</dd></div>
          <div><dt>{t('إنستاباي', 'InstaPay')}</dt><dd>{n(now?.instapay ?? 0)}</dd></div>
          <div><dt>{t('كارت', 'Card')}</dt><dd>{n(now?.card ?? 0)}</dd></div>
          <div><dt>{t('كشفوا ومدفعوش', 'Seen but not paid')}</dt><dd className={now?.unpaid ? 'owed' : undefined}>{n(now?.unpaid ?? 0)}</dd></div>
        </dl>
      </section>
      {doctor && (
        <section>
          <div className="day-head"><h2>{name(first)}</h2>
            <nav className="day-nav" aria-label={t('الشهور', 'Months')}>
              <Link className="button" href={`?month=${addDays(first, -1).slice(0, 7)}`} prefetch={false}>{t('الشهر اللي قبله', 'Previous month')}</Link>
              {month < today.slice(0, 7) && <Link className="button" href={`?month=${addDays(first, 31).slice(0, 7)}`} prefetch={false}>{t('الشهر اللي بعده', 'Next month')}</Link>}
            </nav></div>
          {days.length ? (
            <div className="scroll"><table className="ledger">
              <thead><tr><th scope="col">{t('اليوم', 'Day')}</th><th scope="col">{t('كشوفات', 'Visits')}</th><th scope="col">{t('كاش', 'Cash')}</th><th scope="col">{t('إنستاباي', 'InstaPay')}</th><th scope="col">{t('كارت', 'Card')}</th><th scope="col">{t('الإجمالي', 'Total')}</th></tr></thead>
              <tbody>{days.map((d) => <tr key={d.day}><th scope="row"><Link href={`/clinic?day=${d.day}`} prefetch={false}>{showDay(d.day, lang, { weekday: 'short', day: 'numeric', month: 'short' })}</Link></th><td>{n(d.visits)}</td><td>{n(d.cash)}</td><td>{n(d.instapay)}</td><td>{n(d.card)}</td><td>{n(sum(d))}</td></tr>)}</tbody>
              <tfoot><tr><th scope="row">{t('الشهر كله', 'Whole month')}</th><td>{n(total('visits'))}</td><td>{n(total('cash'))}</td><td>{n(total('instapay'))}</td><td>{n(total('card'))}</td><td>{n(total('cash') + total('instapay') + total('card'))}</td></tr></tfoot>
            </table></div>
          ) : <p className="empty">{t('مفيش كشوفات في الشهر ده.', 'No visits that month.')}</p>}
        </section>
      )}
    </div>
  );
}
