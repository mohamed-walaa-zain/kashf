import { notFound } from 'next/navigation';
import { getT } from '@/lib/i18n';
import { asStaff, requireStaff, staffClinic } from '@/lib/session';
import { showDay, showMin } from '@/lib/time';
import { DayLinks, dayChoice } from '../../days';
import { MoveForm } from './form';

export default async function Move({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ day?: string }> }) {
  const staff = await requireStaff();
  const { id } = await params;
  const { t, lang } = await getT();
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [b] = await asStaff(staff, (tx) => tx<{ name: string; day: string; slot: number }[]>`
    select p.name, a.day, a.slot from appointments a join patients p on p.id = a.patient_id
    where a.id = ${id} and a.status in ('booked', 'arrived', 'no_show')`);
  if (!b) notFound();
  const choice = await dayChoice(await staffClinic(), (await searchParams).day ?? b.day);
  return (
    <div className="sheet">
      <h1>{t('غيّر الميعاد', 'Change the time')}</h1>
      <p>{b.name}{t('، ', ', ')}{showDay(b.day, lang)}{t('، ', ', ')}{showMin(b.slot, lang)}</p>
      <DayLinks {...choice} base={`/clinic/move/${id}`} />
      <MoveForm key={choice.day} id={id} day={choice.day} slots={choice.slots} />
    </div>
  );
}
