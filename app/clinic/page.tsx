import Link from 'next/link';
import { changeStatus, nextPatient, setUrgent, undoPayment } from '@/app/actions';
import { Act } from '@/app/ui/act';
import { Live } from '@/app/ui/live';
import type { Status } from '@/lib/booking';
import { dayPlan } from '@/lib/clinic';
import { dayList, type DayRow } from '@/lib/desk';
import { getT } from '@/lib/i18n';
import { asStaff, requireStaff, staffClinic } from '@/lib/session';
import { addDays, clock, isDay, num, showDay, showMin } from '@/lib/time';
import { Delay, Menu, Pay } from './parts';

export default async function Today({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const staff = await requireStaff();
  const clinic = await staffClinic();
  const { t, lang } = await getT();
  const now = clock(clinic.tz);
  const asked = (await searchParams).day;
  const day = asked && isDay(asked) ? asked : now.day;
  const today = day === now.day;
  const { rows, plan } = await asStaff(staff, async (tx) => ({ rows: await dayList(tx, clinic.id, day), plan: await dayPlan(tx, clinic, day) }));

  const n = (x: number) => num(x, lang);
  const of = (...s: Status[]) => rows.filter((r) => s.includes(r.status));
  const inside = of('in_room')[0];
  const waiting = of('arrived').sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.slot - b.slot);
  const doctor = staff.role === 'doctor';

  const Row = ({ r }: { r: DayRow }) => {
    const late = today && r.status === 'booked' && now.min > r.slot + 15;
    return (
      <li className={r.urgent ? 'row urgent' : 'row'}>
        <b className="mini">{n(r.number)}</b>
        <div className="row-who">
          <Link href={`/clinic/patients/${r.patient_id}`} prefetch={false}>{r.name}</Link>
          <span>{showMin(r.slot, lang)}{t('، ', ', ')}{r.kind === 'new' ? t('كشف', 'New visit') : t('استشارة', 'Follow-up')}
            {r.urgent && <em className="tag red">{t('مستعجل', 'Urgent')}</em>}
            {late && <em className="tag">{t('متأخر', 'Late')}</em>}
            {r.paid !== null && <em className="tag green">{t(`دفع ${n(r.paid)}`, `Paid ${n(r.paid)}`)}</em>}
          </span>
        </div>
        <div className="row-do">
          {today && r.status === 'booked' && <Act className="button" run={changeStatus.bind(null, r.id, 'arrived')}>{t('وصل', 'Arrived')}</Act>}
          {r.paid === null && ['arrived', 'in_room', 'done'].includes(r.status) && <Pay id={r.id} name={r.name} fee={r.fee} />}
          {doctor && r.status === 'done' && <Link className="button" href={`/clinic/visit/${r.id}`} prefetch={false}>{t('الكشف', 'Visit')}</Link>}
          {today && r.status === 'no_show' && <Act className="button" run={changeStatus.bind(null, r.id, 'arrived')}>{t('وصل متأخر', 'Came late')}</Act>}
          {!['done', 'cancelled', 'in_room'].includes(r.status) || (r.paid !== null && today) ? (
            <Menu label={t(`خيارات ${r.name}`, `Options for ${r.name}`)}>
                {(r.status === 'booked' || r.status === 'arrived') && <>
                  <a href={`/clinic/share/${r.id}`} target="_blank" rel="noreferrer">{t('ابعتله اللينك على واتساب', 'Send the link on WhatsApp')}</a>
                  <Link href={`/clinic/move/${r.id}`} prefetch={false}>{t('غيّر الميعاد', 'Change the time')}</Link>
                  <Act run={setUrgent.bind(null, r.id, !r.urgent)}>{r.urgent ? t('شيل مستعجل', 'Not urgent') : t('مستعجل، يدخل الأول', 'Urgent, goes first')}</Act>
                  {r.status === 'arrived' && <Act run={changeStatus.bind(null, r.id, 'booked')}>{t('لسه موصلش', 'Not here yet')}</Act>}
                  {today && <Act run={changeStatus.bind(null, r.id, 'no_show')}>{t('مجاش', 'Did not come')}</Act>}
                  <Act run={changeStatus.bind(null, r.id, 'cancelled')} ask={t(`تلغي حجز ${r.name}؟`, `Cancel ${r.name}’s booking?`)}>{t('الغي الحجز', 'Cancel booking')}</Act>
                </>}
                {r.status === 'no_show' && <Link href={`/clinic/move/${r.id}`} prefetch={false}>{t('ميعاد جديد', 'New time')}</Link>}
                {r.paid !== null && today && <Act run={undoPayment.bind(null, r.id)} ask={t('تلغي الدفع ده؟', 'Undo this payment?')}>{t('الغي الدفع', 'Undo payment')}</Act>}
            </Menu>
          ) : null}
        </div>
      </li>
    );
  };
  const Group = ({ title, list, open = true }: { title: string; list: DayRow[]; open?: boolean }) => list.length > 0 && (
    <details className="group" open={open}><summary><h2>{title}</h2><span>{n(list.length)}</span></summary><ul>{list.map((r) => <Row key={r.id} r={r} />)}</ul></details>
  );

  return (
    <div className="day">
      {today && <Live every={10} />}
      <div className="day-head">
        <div>
          <h1>{today ? t('النهارده', 'Today') : showDay(day, lang)}</h1>
          <p>{today && `${showDay(day, lang)}. `}{plan.range
            ? t(`العيادة من ${showMin(plan.range[0], lang)} لـ ${showMin(plan.range[1], lang)}`, `Open ${showMin(plan.range[0], lang)} to ${showMin(plan.range[1], lang)}`)
            : t('العيادة إجازة', 'The clinic is closed')}</p>
        </div>
        <nav className="day-nav" aria-label={t('الأيام', 'Days')}>
          <Link className="button" href={`/clinic?day=${addDays(day, -1)}`} prefetch={false}>{t('اللي قبله', 'Previous')}</Link>
          {!today && <Link className="button" href="/clinic" prefetch={false}>{t('النهارده', 'Today')}</Link>}
          <Link className="button" href={`/clinic?day=${addDays(day, 1)}`} prefetch={false}>{t('اللي بعده', 'Next')}</Link>
        </nav>
      </div>

      <div className="day-body">
        {today && (
          <section className="now" aria-label={t('دلوقتي', 'Now')}>
            <div className="enamel now-plate">
              <p>{t('جوه دلوقتي', 'In the room')}</p>
              {inside ? <><strong className="plate-value">{n(inside.number)}</strong><p className="now-name">{inside.name}</p></>
                : <p className="now-name">{t('الأوضة فاضية', 'The room is free')}</p>}
            </div>
            {inside && doctor && <Link className="button main" href={`/clinic/visit/${inside.id}`} prefetch={false}>{t('افتح الكشف', 'Open the visit')}</Link>}
            {(waiting.length > 0 || inside) && (
              <Act className={inside && doctor ? 'button' : 'button main'} run={nextPatient}
                ask={inside ? t(`تخلّص كشف ${inside.name}؟`, `Finish ${inside.name}’s visit?`) : undefined}>
                {!inside ? t(`نادي رقم ${n(waiting[0].number)}`, `Call number ${n(waiting[0].number)}`)
                  : waiting[0] ? t(`خلّص ونادي رقم ${n(waiting[0].number)}`, `Finish and call number ${n(waiting[0].number)}`)
                  : t('خلّص الكشف', 'Finish the visit')}
              </Act>
            )}
            {inside && inside.paid === null && <Pay id={inside.id} name={inside.name} fee={inside.fee} />}
            <Delay minutes={plan.delay} />
          </section>
        )}
        <div className="lists">
          {day >= now.day && plan.range && <Link className="button main" href={`/clinic/new?day=${day}`} prefetch={false}>{t('احجز لمريض', 'Book a patient')}</Link>}
          <Group title={t('مستنيين', 'Waiting')} list={waiting} />
          <Group title={today ? t('لسه جايين', 'On their way') : t('الحجوزات', 'Bookings')} list={of('booked')} />
          <Group title={t('خلصوا', 'Finished')} list={of('done').reverse()} open={!today} />
          <Group title={t('مجوش أو اتلغوا', 'Missed or cancelled')} list={of('no_show', 'cancelled')} open={false} />
          {rows.length === 0 && <p className="empty">{day < now.day
            ? t('مفيش كشوفات في اليوم ده.', 'There were no visits that day.')
            : t('مفيش حجوزات لسه. ابعت لينك الموقع للمرضى أو احجزلهم من هنا.', 'No bookings yet. Share the site with patients or book for them here.')}</p>}
        </div>
      </div>
    </div>
  );
}
