import Link from 'next/link';
import { board } from '@/lib/booking';
import { dayPlan, openDays } from '@/lib/clinic';
import { withClinic } from '@/lib/db';
import { getT } from '@/lib/i18n';
import { DEMO, getClinic } from '@/lib/session';
import { clock, num, showDay, showMin, weekday } from '@/lib/time';
import { Live } from '../ui/live';
import { Plate, Sign } from '../ui/plate';

export default async function Home() {
  const { t, lang } = await getT();
  const clinic = await getClinic();
  const now = clock(clinic.tz);
  const { plan, queue, next } = await withClinic({ clinicId: clinic.id, role: 'public' }, async (tx) => ({
    plan: await dayPlan(tx, clinic, now.day),
    queue: await board(tx, clinic.id, now.day),
    next: (await openDays(tx, clinic, now))[0],
  }));
  const open = plan.range !== null && now.min >= plan.range[0] && now.min < plan.range[1];
  const hours = (range: [number, number] | null) =>
    range ? t(`من ${showMin(range[0], lang)} لـ ${showMin(range[1], lang)}`, `${showMin(range[0], lang)} to ${showMin(range[1], lang)}`) : t('إجازة', 'Closed');
  const money = (amount: number) => t(`${num(amount, lang)} جنيه`, `EGP ${num(amount, lang)}`);

  return (
    <div className="home">
      <Live every={15} />
      <Sign name={lang === 'ar' ? clinic.doctor_ar : clinic.doctor_en} line={lang === 'ar' ? clinic.specialty_ar : clinic.specialty_en}>
        {open && queue.nowServing !== null
          ? <Plate hanging label={t('الدور دلوقتي', 'Now seeing number')} value={num(queue.nowServing, lang)} />
          : plan.range && now.min < plan.range[0]
            ? <Plate hanging label={t('بنفتح النهارده', 'Opens today at')} value={showMin(plan.range[0], lang)} />
            : <Plate hanging label={t('العيادة', 'The clinic is')} value={open ? t('مفتوحة', 'Open') : t('مقفولة', 'Closed')} />}
      </Sign>

      <section className="welcome">
        <h2>{t('احجز ميعادك وتابع دورك من موبايلك', 'Book your visit and follow your turn from your phone')}</h2>
        <p>
          {open && t(
            queue.waiting ? `${num(queue.waiting, lang)} مستنيين في العيادة دلوقتي. ` : 'مفيش حد مستني دلوقتي. ',
            queue.waiting ? `${num(queue.waiting, lang)} waiting at the clinic now. ` : 'Nobody is waiting right now. ')}
          {plan.delay > 0 && t(`الدكتور متأخر حوالي ${num(plan.delay, lang)} دقيقة. `, `The doctor is running about ${plan.delay} minutes late. `)}
          {next
            ? t(`أقرب ميعاد فاضي: ${next.day === now.day ? 'النهارده' : showDay(next.day, lang)} ${showMin(next.slots[0], lang)}.`,
                `Next free time: ${next.day === now.day ? 'today' : showDay(next.day, lang)}, ${showMin(next.slots[0], lang)}.`)
            : t('مفيش مواعيد فاضية قريب. كلّم العيادة.', 'No free times soon. Call the clinic.')}
        </p>
        <div className="actions">
          <Link className="button main" href="/book">{t('احجز ميعاد', 'Book a visit')}</Link>
          <Link className="button" href="/turn">{t('اعرف دورك', 'Check my turn')}</Link>
        </div>
      </section>

      <section className="facts">
        <div>
          <h2>{t('المواعيد', 'Opening hours')}</h2>
          <table className="hours"><tbody>
            {clinic.hours.map((_, i) => (weekday(now.day) + i) % 7).map((d, i) => (
              <tr key={d} className={i === 0 ? 'today' : undefined}>
                <th scope="row">{i === 0 ? t('النهارده', 'Today') : showDay(`2023-01-0${d + 1}`, lang, { weekday: 'long' })}</th>
                <td>{hours(i === 0 ? plan.range : clinic.hours[d])}</td>
              </tr>
            ))}
          </tbody></table>
        </div>
        <div>
          <h2>{t('السعر', 'Price')}</h2>
          <dl>
            <dt>{t('كشف جديد', 'New visit')}</dt><dd>{money(clinic.fee_new)}</dd>
            <dt>{t('استشارة', 'Follow-up')}</dt><dd>{money(clinic.fee_followup)}</dd>
          </dl>
          <p>{t('الدفع في العيادة: كاش أو إنستاباي أو كارت.', 'Pay at the clinic: cash, InstaPay or card.')}</p>
        </div>
        <div>
          <h2>{t('العنوان', 'Address')}</h2>
          <p>{lang === 'ar' ? clinic.address_ar : clinic.address_en}</p>
          {clinic.map_url && <p><a href={clinic.map_url} target="_blank" rel="noreferrer">{t('افتح الخريطة', 'Open the map')}</a></p>}
          {!DEMO && <p><a href={`tel:${clinic.phone}`}>{t('كلّم العيادة', 'Call the clinic')} <bdi>{clinic.phone}</bdi></a></p>}
          <p><Link href="/privacy">{t('بياناتك عندنا', 'Your data with us')}</Link></p>
        </div>
      </section>
    </div>
  );
}
