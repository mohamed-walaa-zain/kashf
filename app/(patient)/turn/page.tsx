import type { Metadata } from 'next';
import Link from 'next/link';
import { turn } from '@/lib/booking';
import { withClinic } from '@/lib/db';
import { getT } from '@/lib/i18n';
import { myLinks, openLink } from '@/lib/session';
import { clock, num, showDay, showMin } from '@/lib/time';
import { FindForm } from './form';

export const metadata: Metadata = { title: 'دوري' };

export default async function MyTurn() {
  const { t, lang } = await getT();
  const mine = await Promise.all((await myLinks()).map(async (token) => {
    const link = await openLink(token);
    if (!link) return null;
    const { clinic, appointmentId } = link;
    const booking = await withClinic({ clinicId: clinic.id, role: 'patient', appointmentId }, (tx) => turn(tx, clinic, clock(clinic.tz), appointmentId));
    return booking && booking.status !== 'cancelled' ? { token, ...booking } : null;
  }));
  const bookings = mine.filter((b) => b !== null).sort((a, b) => a.day.localeCompare(b.day) || a.slot - b.slot);
  return (
    <div className="sheet">
      <h1>{t('دوري', 'My turn')}</h1>
      {bookings.length > 0 && (
        <ul className="mine">
          {bookings.map((b) => (
            <li key={b.token}><Link href={`/v/${b.token}`} prefetch={false}>
              <b className="mini">{num(b.number, lang)}</b>
              <span><strong>{b.name}</strong>{showDay(b.day, lang)}{t('، ', ', ')}{showMin(b.slot, lang)}</span>
            </Link></li>
          ))}
        </ul>
      )}
      <h2>{bookings.length ? t('حجز تاني؟', 'Another booking?') : t('هات حجزك بالكود', 'Find your booking')}</h2>
      <p>{t('اكتب الموبايل اللي حجزت بيه، والكود اللي ظهرلك بعد الحجز أو اللي خدته من الاستقبال.', 'Enter the mobile number you booked with and the code shown after booking or given to you at reception.')}</p>
      <FindForm />
    </div>
  );
}
