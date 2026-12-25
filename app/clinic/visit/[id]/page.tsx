import Link from 'next/link';
import { notFound } from 'next/navigation';
import { audit } from '@/lib/desk';
import { getT } from '@/lib/i18n';
import { EMPTY_VISIT, knownMedicines, openVisit, patientFile, visitOf } from '@/lib/records';
import { asStaff, requireStaff, staffClinic } from '@/lib/session';
import { clock, num, showDay, showMin } from '@/lib/time';
import { HistoryForm } from '../../history';
import { PastVisit } from '../../past-visit';
import { VisitForm } from './form';

export default async function VisitPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff('doctor');
  const clinic = await staffClinic();
  const { id } = await params;
  const { t, lang } = await getT();
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const data = await asStaff(staff, async (tx) => {
    const a = await openVisit(tx, clinic.id, id);
    if (!a || !['in_room', 'done'].includes(a.status)) return null;
    await audit(tx, clinic.id, staff.name, 'file_opened', a.patientId);
    return { a, file: (await patientFile(tx, clinic.id, a.patientId))!, visit: await visitOf(tx, id), known: await knownMedicines(tx, clinic.id) };
  });
  if (!data) notFound();
  const { a, file, visit, known } = data;
  const age = a.birthYear ? Number(clock(clinic.tz).day.slice(0, 4)) - a.birthYear : null;
  const past = file.visits.filter((v) => v.id !== id);
  const followupDays = a.followup && a.signed ? Math.round((Date.parse(a.followup) - Date.parse(a.day)) / 864e5) : 0;
  return (
    <div className="visit">
      <div className="day-head">
        <div className="visit-who"><b className="mini">{num(a.number, lang)}</b>
          <div><h1>{a.name}</h1><p>{age !== null && t(`${num(age, lang)} سنة، `, `Age ${age}, `)}{a.kind === 'new' ? t('كشف جديد', 'new visit') : t('استشارة', 'follow-up')}{t('، ', ', ')}{showDay(a.day, lang)} {showMin(a.slot, lang)}</p></div></div>
        {a.signed && <Link className="button" href={`/clinic/visit/${id}/rx`} prefetch={false}>{t('اطبع الروشتة', 'Print prescription')}</Link>}
      </div>
      {file.medical.allergies && <p className="allergy"><strong>{t('حساسية من:', 'Allergic to:')}</strong> <span dir="auto">{file.medical.allergies}</span></p>}
      <div className="visit-body">
        <VisitForm id={id} start={visit ?? { ...EMPTY_VISIT, complaint: a.reason }} known={known} allergies={file.medical.allergies}
          followupDays={Math.max(0, followupDays)} inRoom={a.status === 'in_room'} signed={a.signed} />
        <aside>
          <HistoryForm patientId={a.patientId} medical={file.medical} />
          <h2>{t('كشوفات قبل كده', 'Earlier visits')}</h2>
          {past.length ? past.map((v, i) => <PastVisit key={v.id} visit={v} open={i === 0} title={showDay(v.day, lang, { day: 'numeric', month: 'long', year: 'numeric' })} />)
            : <p className="empty">{t('دي أول زيارة للمريض.', 'This is the patient’s first visit.')}</p>}
        </aside>
      </div>
    </div>
  );
}
