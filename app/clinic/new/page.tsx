import { getT } from '@/lib/i18n';
import { asStaff, requireStaff, staffClinic } from '@/lib/session';
import { DayLinks, dayChoice } from '../days';
import { DeskForm } from './form';

export default async function NewBooking({ searchParams }: { searchParams: Promise<{ day?: string; patient?: string }> }) {
  const staff = await requireStaff();
  const clinic = await staffClinic();
  const { t } = await getT();
  const { day, patient } = await searchParams;
  const choice = await dayChoice(clinic, day);
  const known = patient && /^[0-9a-f-]{36}$/.test(patient)
    ? (await asStaff(staff, (tx) => tx<{ name: string; phone: string }[]>`select name, phone from patients where id = ${patient}`))[0]
    : undefined;
  return (
    <div className="sheet">
      <h1>{t('احجز لمريض', 'Book a patient')}</h1>
      <DeskForm key={choice.day} day={choice.day} isToday={choice.day === choice.today} slots={choice.slots} known={known} fees={{ new: clinic.fee_new, followup: clinic.fee_followup }}
        days={<DayLinks {...choice} base="/clinic/new" />} />
    </div>
  );
}
