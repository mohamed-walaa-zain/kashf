import { endOtherSessions } from '@/app/actions';
import { Act } from '@/app/ui/act';
import { getT } from '@/lib/i18n';
import { sql } from '@/lib/db';
import { asStaff, DEMO, requireStaff, staffClinic } from '@/lib/session';
import { addDays, clock, num, showAt, showDay } from '@/lib/time';
import { DaysOff, Password, Reception, Schedule, TwoStep } from './parts';

export default async function Settings() {
  const staff = await requireStaff();
  const clinic = await staffClinic();
  const { t, lang } = await getT();
  const { day } = clock(clinic.tz);
  const doctor = staff.role === 'doctor';
  const { off, log } = await asStaff(staff, async (tx) => ({
    off: doctor ? await tx<{ day: string }[]>`select day from day_changes where clinic_id = ${clinic.id} and closed and day >= ${day} order by day` : [],
    log: doctor ? await tx<{ id: string; at: Date; actor: string; action: string; detail: string; name: string | null }[]>`
      select l.id, l.at, l.actor, l.action, l.detail, p.name from audit l left join patients p on p.id = l.patient_id
      where l.clinic_id = ${clinic.id} order by l.id desc limit 40` : [],
  }));
  const [me] = await sql<{ on: boolean; others: number }[]>`
    select totp_secret is not null as on, (select count(*)::int - 1 from sessions s where s.user_id = u.id) as others from users u where id = ${staff.userId}`;
  const team = doctor ? await sql<{ id: string; name: string; email: string | null }[]>`
    select id, name, email from users where clinic_id = ${clinic.id} and role = 'reception' order by name` : [];
  const said: Record<string, string> = {
    login: t('دخل', 'Signed in'), login_failed: t('محاولة دخول غلط', 'Failed sign-in'), file_opened: t('فتح ملف', 'Opened the file of'),
    visit_saved: t('حفظ كشف', 'Saved a visit for'), history_saved: t('عدّل التاريخ المرضي لـ', 'Changed the history of'), booked: t('حجز لـ', 'Booked'),
    moved: t('غيّر ميعاد', 'Moved'), cancelled: t('لغى حجز', 'Cancelled'), no_show: t('علّم إنه مجاش', 'Marked as missed'), paid: t('حاسب', 'Took payment from'),
    unpaid: t('لغى دفع', 'Undid payment from'), settings: t('عدّل المواعيد والأسعار', 'Changed hours or prices'), day_closed: t('قفل يوم', 'Closed'), day_opened: t('فتح يوم', 'Reopened'),
    password: t('غيّر كلمة السر', 'Changed their password'), two_step_on: t('شغّل التحقق بخطوتين', 'Turned on two-step sign-in'),
    reception_added: t('ضاف استقبال', 'Added reception'), reception_removed: t('شال استقبال', 'Removed reception'),
  };
  return (
    <div className="wide settings">
      <h1>{t('الإعدادات', 'Settings')}</h1>
      {doctor && <>
        <section><h2>{t('المواعيد والأسعار', 'Hours and prices')}</h2>
          <Schedule hours={clinic.hours} slotMin={clinic.slot_min} feeNew={clinic.fee_new} feeFollowup={clinic.fee_followup}
            names={Array.from({ length: 7 }, (_, d) => showDay(`2023-01-0${d + 1}`, lang, { weekday: 'long' }))} /></section>
        <section><h2>{t('أيام الإجازة', 'Days off')}</h2>
          <DaysOff from={day} to={addDays(day, 365)} days={off.map((d) => ({ day: d.day, label: showDay(d.day, lang) }))} /></section>
        <section><h2>{t('الاستقبال', 'Reception')}</h2>
          <p>{t('بيحجزوا ويحاسبوا ويرتبوا الدور. مبيشوفوش الملف الطبي.', 'They book, take payment and run the queue. They cannot see medical files.')}</p>
          <Reception team={team} demo={DEMO} /></section>
      </>}
      <section><h2>{t('أمان حسابك', 'Your account')}</h2>
        {DEMO ? <p className="hint">{t('كلمة السر والتحقق بخطوتين مقفولين في التجربة عشان مفيش حساب حقيقي.', 'Password and two-step sign-in are off in the demo, because there is no real account.')}</p> : <><TwoStep on={me.on} /><Password /></>}
        {me.others > 0 && <><p>{t(`حسابك مفتوح على ${num(me.others, lang)} جهاز تاني.`, `Your account is open on ${me.others} other devices.`)}</p>
          <Act className="button" run={endOtherSessions}>{t('اخرج من الأجهزة التانية', 'Sign out other devices')}</Act></>}
      </section>
      {doctor && <section><h2>{t('سجل النشاط', 'Activity log')}</h2>
        <p>{t('كل فتح ملف وتعديل ودفع. محدش يقدر يمسح منه.', 'Every opened file, change and payment. Nobody can delete from it.')}</p>
        {log.length ? <ul className="log">{log.map((l) => <li key={l.id}><time dateTime={l.at.toISOString()}>{showAt(l.at, clinic.tz, lang)}</time>
          <span><strong>{l.actor}</strong> {said[l.action] ?? l.action} {l.name ?? ''} {/^\d{4}-/.test(l.detail) ? showDay(l.detail, lang) : /^\d+$/.test(l.detail) ? t(`(${num(Number(l.detail), lang)} جنيه)`, `(EGP ${l.detail})`) : l.detail}</span></li>)}</ul>
          : <p className="empty">{t('لسه مفيش نشاط.', 'No activity yet.')}</p>}
      </section>}
    </div>
  );
}
