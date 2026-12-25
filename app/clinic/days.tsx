import Link from 'next/link';
import { deskSlots, openDays, type Clinic } from '@/lib/clinic';
import { getT } from '@/lib/i18n';
import { asStaff, requireStaff } from '@/lib/session';
import { addDays, clock, isDay, showDay, showMin } from '@/lib/time';

/** The chosen day and the times reception may give out on it. */
export async function dayChoice(clinic: Clinic, asked?: string) {
  const staff = await requireStaff();
  const { lang } = await getT();
  const now = clock(clinic.tz);
  return asStaff(staff, async (tx) => {
    const open = (await openDays(tx, clinic, now)).map((d) => d.day);
    const days = [...new Set([now.day, ...open])];
    const day = asked && isDay(asked) && asked >= now.day ? asked : days[0];
    return { days, day, today: now.day, slots: (await deskSlots(tx, clinic, now, day)).map((min) => ({ min, label: showMin(min, lang) })) };
  });
}

export async function DayLinks({ days, day, today, base }: { days: string[]; day: string; today: string; base: string }) {
  const { t, lang } = await getT();
  return (
    <nav className="choices days" aria-label={t('اليوم', 'Day')}>
      {days.map((d) => (
        <Link key={d} href={`${base}?day=${d}`} prefetch={false} replace scroll={false} aria-current={d === day || undefined}>
          <span>{d === today ? t('النهارده', 'Today') : d === addDays(today, 1) ? t('بكرة', 'Tomorrow') : showDay(d, lang, { weekday: 'long' })}
            <small>{showDay(d, lang, { day: 'numeric', month: 'long' })}</small></span>
        </Link>
      ))}
    </nav>
  );
}
