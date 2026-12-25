import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cancelMine } from '@/app/actions';
import { Act } from '@/app/ui/act';
import { Live } from '@/app/ui/live';
import { Plate } from '@/app/ui/plate';
import { turn } from '@/lib/booking';
import { withClinic } from '@/lib/db';
import { getT } from '@/lib/i18n';
import { openLink } from '@/lib/session';
import { clock, num, showDay, showMin } from '@/lib/time';
import { Buzz, Rx, Share } from './parts';

export const metadata: Metadata = { title: 'دورك', robots: { index: false, follow: false } };

export default async function Turn({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { t, lang } = await getT();
  const link = await openLink(token);
  if (!link) notFound();
  const { clinic, appointmentId } = link;
  const now = clock(clinic.tz);
  const b = await withClinic({ clinicId: clinic.id, role: 'patient', appointmentId }, (tx) => turn(tx, clinic, now, appointmentId));
  if (!b) notFound();

  const today = b.day === now.day;
  const ahead = b.ahead.length;
  const waiting = b.status === 'booked' || b.status === 'arrived';
  const near = waiting && today && b.status === 'arrived' && b.ahead.length <= 1;
  const n = (x: number) => num(x, lang);
  const headline =
    b.status === 'in_room' ? t('اتفضل، دورك جه', 'It’s your turn. Please go in.')
    : b.status === 'done' ? t('سلامتك', 'Get well soon')
    : b.status === 'cancelled' ? t('الحجز اتلغى', 'This booking is cancelled')
    : b.status === 'no_show' ? t('ميعادك فات', 'You missed this visit')
    : !today ? showDay(b.day, lang)
    : ahead === 0 ? t('إنت اللي عليك الدور', 'You are next')
    : t(ahead === 1 ? 'قدامك واحد بس' : ahead === 2 ? 'قدامك اتنين' : `قدامك ${n(ahead)}`, `${ahead} ahead of you`);
  const line =
    b.status === 'in_room' ? t('الدكتور مستنيك جوه.', 'The doctor is ready for you.')
    : b.status === 'done' ? (b.hasVisit ? t('الروشتة جاهزة تحت.', 'Your prescription is below.') : t('الكشف خلص.', 'Your visit is over.'))
    : b.status === 'cancelled' ? t('تقدر تحجز ميعاد جديد في أي وقت.', 'You can book a new time whenever you like.')
    : b.status === 'no_show' ? t('لو وصلت متأخر، كلّم الاستقبال.', 'If you are running late, talk to reception.')
    : !today ? t(`ميعادك الساعة ${showMin(b.slot, lang)}. تعالى قبلها بعشر دقايق.`, `Your visit is at ${showMin(b.slot, lang)}. Come 10 minutes early.`)
    : t(`متوقع تدخل حوالي ${showMin(b.expected, lang)}.`, `You should go in at about ${showMin(b.expected, lang)}.`)
      + (b.status === 'booked' ? t(' بلّغ الاستقبال لما توصل.', ' Tell reception when you arrive.') : '');

  // The queue as you would count it in the waiting room. Five plates fit one row on a small phone.
  const lineup = today && waiting && ahead > 0 ? [...(ahead > 4 ? [...b.ahead.slice(0, 2), null, b.ahead[ahead - 1]] : b.ahead), b.number] : [];

  return (
    <div className="turn">
      {(waiting || b.status === 'in_room') && <Live every={today ? 8 : 60} />}
      <Buzz when={b.status === 'in_room' ? 'now' : near ? 'near' : ''} title={headline} />
      <Plate label={t('رقمك', 'Your number')} value={n(b.number)} lit={b.status === 'in_room'} />
      <div className="turn-text" aria-live="polite">
        <h1>{headline}</h1>
        <p>{line}</p>
        {today && waiting && b.delay > 0 && <p className="note">{t(`العيادة متأخرة حوالي ${n(b.delay)} دقيقة النهارده.`, `The clinic is running about ${b.delay} minutes late today.`)}</p>}
      </div>
      {lineup.length > 0 && (
        <ol className="lineup" aria-label={t('الطابور', 'The queue')}>
          {lineup.map((x) => x === null ? <li key="more" className="rest">{t(`${n(ahead - 3)} كمان`, `${ahead - 3} more`)}</li> : (
            <li key={x} className={x === b.nowServing ? 'inside' : x === b.number ? 'you' : undefined}>
              <b className="mini">{n(x)}</b>{x === b.nowServing ? t('جوه', 'Inside') : x === b.number ? t('إنت', 'You') : ''}
            </li>
          ))}
        </ol>
      )}

      {b.hasVisit && <Rx token={token} />}
      {b.status === 'done' && b.followup && (
        <section className="sheet-part">
          <h2>{t('ميعاد المتابعة', 'Your follow-up')}</h2>
          <p>{t(`الدكتور عايز يشوفك حوالي ${showDay(b.followup, lang)}.`, `The doctor wants to see you around ${showDay(b.followup, lang)}.`)}</p>
          <Link className="button main" href="/book?kind=followup">{t('احجز الاستشارة', 'Book the follow-up')}</Link>
        </section>
      )}

      <section className="sheet-part">
        <h2>{t('تفاصيل الحجز', 'Booking details')}</h2>
        <dl>
          <dt>{t('الاسم', 'Name')}</dt><dd>{b.name}</dd>
          <dt>{t('الميعاد', 'Time')}</dt><dd>{showDay(b.day, lang)}{t('، ', ', ')}{showMin(b.slot, lang)}</dd>
          <dt>{b.kind === 'new' ? t('كشف جديد', 'New visit') : t('استشارة', 'Follow-up')}</dt><dd>{t(`${n(b.fee)} جنيه`, `EGP ${n(b.fee)}`)}</dd>
          <dt>{t('العنوان', 'Address')}</dt><dd>{lang === 'ar' ? clinic.address_ar : clinic.address_en}</dd>
          <dt>{t('الكود', 'Code')}</dt><dd><bdi className="code">{b.code}</bdi></dd>
        </dl>
        <p className="hint">{t('بالكود ده ورقم موبايلك تفتح الحجز من أي جهاز.', 'This code and your mobile number open the booking on any device.')}</p>
        <div className="actions">
          {waiting && <a className="button" href={`/v/${token}/ics`}>{t('ضيفه للنتيجة', 'Add to calendar')}</a>}
          <Share />
          {b.status === 'booked' && (
            <Act run={cancelMine.bind(null, token)} className="button danger" ask={t('تلغي الحجز؟ الميعاد هيروح لحد تاني.', 'Cancel this booking? Someone else will get the time.')}>{t('الغي الحجز', 'Cancel booking')}</Act>
          )}
          {(b.status === 'cancelled' || b.status === 'no_show') && <Link className="button main" href="/book">{t('احجز ميعاد', 'Book a visit')}</Link>}
        </div>
      </section>
    </div>
  );
}
