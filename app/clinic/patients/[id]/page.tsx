import Link from 'next/link';
import { notFound } from 'next/navigation';
import { audit } from '@/lib/desk';
import { getT } from '@/lib/i18n';
import { patientFile } from '@/lib/records';
import { asStaff, requireStaff, staffClinic } from '@/lib/session';
import { clock, num, showDay, showMin } from '@/lib/time';
import { HistoryForm } from '../../history';
import { PastVisit } from '../../past-visit';

export default async function Patient({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  const clinic = await staffClinic();
  const { id } = await params;
  const { t, lang } = await getT();
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const doctor = staff.role === 'doctor';
  const now = clock(clinic.tz);
  const data = await asStaff(staff, async (tx) => {
    const [patient] = await tx<{ id: string; name: string; phone: string; birth_year: number | null }[]>`
      select id, name, phone, birth_year from patients where id = ${id}`;
    if (!patient) return null;
    const bookings = await tx<{ id: string; day: string; slot: number; status: string }[]>`
      select id, day, slot, status from appointments where patient_id = ${id} and status <> 'cancelled' order by day desc, slot desc limit 50`;
    const file = doctor ? await patientFile(tx, clinic.id, id) : null;
    if (file) await audit(tx, clinic.id, staff.name, 'file_opened', id);
    return { patient, bookings, file };
  });
  if (!data) notFound();
  const { patient, bookings, file } = data;
  const status: Record<string, string> = {
    booked: t('محجوز', 'Booked'), arrived: t('مستني', 'Waiting'), in_room: t('جوه', 'In the room'), done: t('كشف', 'Seen'), no_show: t('مجاش', 'Missed'),
  };
  return (
    <div className="wide file">
      <div className="day-head">
        <div><h1>{patient.name}</h1>
          <p><bdi>{patient.phone}</bdi>{patient.birth_year && t(`، ${num(Number(now.day.slice(0, 4)) - patient.birth_year, lang)} سنة`, `, age ${Number(now.day.slice(0, 4)) - patient.birth_year}`)}</p></div>
        <Link className="button main" href={`/clinic/new?patient=${patient.id}`} prefetch={false}>{t('احجزله ميعاد', 'Book a visit')}</Link>
      </div>
      {file && <>
        {file.medical.allergies && <p className="allergy"><strong>{t('حساسية من:', 'Allergic to:')}</strong> <span dir="auto">{file.medical.allergies}</span></p>}
        <HistoryForm patientId={patient.id} medical={file.medical} />
        <section><h2>{t('الكشوفات', 'Visits')}</h2>
          {file.visits.length ? file.visits.map((v) => <PastVisit key={v.id} visit={v} title={showDay(v.day, lang, { day: 'numeric', month: 'long', year: 'numeric' })} />)
            : <p className="empty">{t('لسه مفيش كشوفات. أول كشف هيظهر هنا.', 'No visits yet. The first one will appear here.')}</p>}
        </section>
      </>}
      <section><h2>{t('المواعيد', 'Bookings')}</h2>
        <table className="hours"><tbody>{bookings.map((b) => (
          <tr key={b.id}><th scope="row">{showDay(b.day, lang)}{t('، ', ', ')}{showMin(b.slot, lang)}</th><td>{status[b.status]}</td></tr>))}</tbody></table>
      </section>
      {!doctor && <p className="hint">{t('الملف الطبي بيظهر للدكتور بس.', 'Only the doctor can see the medical file.')}</p>}
    </div>
  );
}
