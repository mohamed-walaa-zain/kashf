import type { Metadata } from 'next';
import { openDays } from '@/lib/clinic';
import { withClinic } from '@/lib/db';
import { getT } from '@/lib/i18n';
import { getClinic } from '@/lib/session';
import { addDays, clock, num, showDay, showMin } from '@/lib/time';
import { BookForm } from './form';

export const metadata: Metadata = { title: 'احجز ميعاد' };

export default async function Book({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { t, lang } = await getT();
  const { kind } = await searchParams;
  const clinic = await getClinic();
  const now = clock(clinic.tz);
  const days = await withClinic({ clinicId: clinic.id, role: 'public' }, (tx) => openDays(tx, clinic, now));
  const price = (n: number) => t(`${num(n, lang)} جنيه`, `EGP ${num(n, lang)}`);
  return (
    <BookForm
      startKind={kind === 'followup' ? 'followup' : null}
      prices={{ new: price(clinic.fee_new), followup: price(clinic.fee_followup) }}
      days={days.map((d) => ({
        day: d.day,
        name: d.day === now.day ? t('النهارده', 'Today') : d.day === addDays(now.day, 1) ? t('بكرة', 'Tomorrow') : showDay(d.day, lang, { weekday: 'long' }),
        date: showDay(d.day, lang, { day: 'numeric', month: 'long' }),
        slots: d.slots.map((min) => ({ min, label: showMin(min, lang) })),
      }))}
    />
  );
}
