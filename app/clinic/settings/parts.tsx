'use client';

import { useState } from 'react';
import { addReception, changePassword, closeDay, confirmTwoStep, removeReception, saveSchedule, startTwoStep } from '@/app/actions';
import { Act, Alert, useAction } from '@/app/ui/act';
import { useT } from '@/app/ui/lang';
import { latinDigits } from '@/lib/text';

const toTime = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const toMin = (time: string) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };
const whole = (f: FormData, key: string) => Number(latinDigits(String(f.get(key))).trim());

function useSaved() {
  const { t } = useT();
  const [saved, setSaved] = useState(false);
  return { mark: () => setSaved(true), clear: () => setSaved(false), note: saved ? <p role="status" className="ok">{t('اتحفظ', 'Saved')}</p> : null };
}

export function Schedule({ hours, slotMin, feeNew, feeFollowup, names }: {
  hours: ([number, number] | null)[]; slotMin: number; feeNew: number; feeFollowup: number; names: string[];
}) {
  const { t } = useT();
  const { pending, error, run } = useAction();
  const { mark, clear, note } = useSaved();
  const [open, setOpen] = useState(hours.map(Boolean));
  return (
    <form onChange={clear} onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      run(() => saveSchedule({
        // Midnight as a closing time means the end of the day.
        hours: open.map((on, d) => (on ? [toMin(String(f.get(`from${d}`))), toMin(String(f.get(`to${d}`))) || 1440] : null)),
        slotMin: whole(f, 'slot'), feeNew: whole(f, 'new'), feeFollowup: whole(f, 'followup'),
      }), mark);
    }}>
      {names.map((name, d) => (
        <div className="day-hours" key={d}>
          <label className="check"><input type="checkbox" checked={open[d]} onChange={() => setOpen(open.map((o, i) => (i === d ? !o : o)))} />{name}</label>
          {open[d] ? <>
            <input type="time" name={`from${d}`} required defaultValue={toTime(hours[d]?.[0] ?? 1020)} aria-label={t(`${name} من`, `${name} from`)} />
            <input type="time" name={`to${d}`} required defaultValue={toTime((hours[d]?.[1] ?? 1320) % 1440)} aria-label={t(`${name} لـ`, `${name} to`)} />
          </> : <span>{t('إجازة', 'Closed')}</span>}
        </div>
      ))}
      <div className="vitals">
        <label>{t('مدة الكشف بالدقايق', 'Minutes per visit')}<input name="slot" inputMode="numeric" defaultValue={slotMin} required dir="ltr" /></label>
        <label>{t('سعر الكشف', 'New visit, EGP')}<input name="new" inputMode="numeric" defaultValue={feeNew} required dir="ltr" /></label>
        <label>{t('سعر الاستشارة', 'Follow-up, EGP')}<input name="followup" inputMode="numeric" defaultValue={feeFollowup} required dir="ltr" /></label>
      </div>
      <p className="hint">{t('التغيير بيمشي على الحجوزات الجديدة. اللي حجزوا قبل كده ميعادهم وسعرهم زي ما هم.', 'Changes apply to new bookings. People who already booked keep their time and price.')}</p>
      <Alert>{error}</Alert>{note}
      <button className="button main" disabled={pending} aria-busy={pending}>{t('احفظ المواعيد والأسعار', 'Save hours and prices')}</button>
    </form>
  );
}

export function DaysOff({ days, from, to }: { days: { day: string; label: string }[]; from: string; to: string }) {
  const { t } = useT();
  const { pending, error, run } = useAction();
  return (
    <>
      {days.length > 0 && <ul className="list">{days.map(({ day, label }) => <li key={day}><span>{label}</span><Act className="button" run={closeDay.bind(null, day, false)}>{t('افتح اليوم', 'Reopen')}</Act></li>)}</ul>}
      <form className="search" onSubmit={(e) => { e.preventDefault(); const day = String(new FormData(e.currentTarget).get('day')); run(() => closeDay(day, true)); }}>
        <input type="date" name="day" required min={from} max={to} aria-label={t('يوم الإجازة', 'Day off')} />
        <button className="button" disabled={pending}>{t('اقفل اليوم', 'Close this day')}</button>
      </form>
      <Alert>{error}</Alert>
      <p className="hint">{t('اللي حاجزين في اليوم ده مش بيتلغوا لوحدهم. روح لليوم ده من صفحة «اليوم» وغيّر مواعيدهم.', 'Existing bookings that day are not cancelled for you. Open the day under “Today” and move them.')}</p>
    </>
  );
}

export function Reception({ team, demo }: { team: { id: string; name: string; email: string | null }[]; demo: boolean }) {
  const { t } = useT();
  const { pending, error, run } = useAction();
  return (
    <>
      <ul className="list">{team.map((u) => <li key={u.id}><span><strong>{u.name}</strong> {u.email && <bdi>{u.email}</bdi>}</span>
        {!demo && <Act className="button danger" run={removeReception.bind(null, u.id)} ask={t(`تشيل حساب ${u.name}؟ هيخرج فورًا.`, `Remove ${u.name}? They are signed out right away.`)}>{t('شيل الحساب', 'Remove')}</Act>}</li>)}</ul>
      {!demo && <details className="group"><summary><h3>{t('ضيف حساب استقبال', 'Add a reception account')}</h3></summary>
        <form onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          run(() => addReception({ name: String(f.get('name')), email: String(f.get('email')), password: String(f.get('password')) }), () => form.reset());
        }}>
          <label>{t('الاسم', 'Name')}<input name="name" required minLength={2} autoComplete="off" /></label>
          <label>{t('الإيميل', 'Email')}<input name="email" type="email" required dir="ltr" autoComplete="off" /></label>
          <label>{t('كلمة سر أولية (١٢ حرف أو أكتر)', 'First password (12 characters or more)')}<input name="password" type="password" minLength={12} required dir="ltr" autoComplete="new-password" /></label>
          <Alert>{error}</Alert>
          <button className="button main" disabled={pending}>{t('ضيف الحساب', 'Add account')}</button>
        </form></details>}
    </>
  );
}

export function Password() {
  const { t } = useT();
  const { pending, error, run } = useAction();
  const { mark, clear, note } = useSaved();
  return (
    <details className="group"><summary><h3>{t('غيّر كلمة السر', 'Change password')}</h3></summary>
      <form onChange={clear} onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; const f = new FormData(form); run(() => changePassword(String(f.get('current')), String(f.get('next'))), () => { form.reset(); mark(); }); }}>
        <label>{t('كلمة السر الحالية', 'Current password')}<input name="current" type="password" required dir="ltr" autoComplete="current-password" /></label>
        <label>{t('كلمة السر الجديدة (١٢ حرف أو أكتر)', 'New password (12 characters or more)')}<input name="next" type="password" minLength={12} required dir="ltr" autoComplete="new-password" /></label>
        <Alert>{error}</Alert>{note}
        <button className="button main" disabled={pending}>{t('غيّر كلمة السر', 'Change password')}</button>
      </form></details>
  );
}

export function TwoStep({ on }: { on: boolean }) {
  const { t } = useT();
  const { pending, error, run } = useAction();
  const [setup, setSetup] = useState<{ ticket: string; secret: string; qr: string } | null>(null);
  if (on) return <p className="ok">{t('التحقق بخطوتين شغال. الدخول محتاج كلمة السر وكود من موبايلك.', 'Two-step sign-in is on. Signing in needs your password and a code from your phone.')}</p>;
  if (!setup) return <>
    <p>{t('التحقق بخطوتين مقفول. شغّله عشان كلمة السر لوحدها متكفيش لفتح ملفات المرضى.', 'Two-step sign-in is off. Turn it on so a password alone cannot open patient files.')}</p>
    <Alert>{error}</Alert>
    <button type="button" className="button main" disabled={pending} onClick={() => run(startTwoStep, ({ ticket, secret, qr }) => setSetup({ ticket, secret, qr }))}>{t('شغّل التحقق بخطوتين', 'Turn on two-step sign-in')}</button>
  </>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); const code = String(new FormData(e.currentTarget).get('code')); run(() => confirmTwoStep(setup.ticket, code), () => setSetup(null)); }}>
      <p>{t('صوّر الكود ده بتطبيق المصادقة (Google Authenticator أو غيره)، وبعدين اكتب الكود اللي هيظهر.', 'Scan this with an authenticator app such as Google Authenticator, then type the code it shows.')}</p>
      <img className="qr" alt={t('كود التحقق بخطوتين', 'QR code for two-step sign-in')} src={`data:image/svg+xml,${encodeURIComponent(setup.qr)}`} />
      <p>{t('أو اكتبه بإيدك:', 'Or type it in:')} <bdi className="code">{setup.secret}</bdi></p>
      <label>{t('الكود', 'Code')}<input name="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={6} dir="ltr" className="code" /></label>
      <Alert>{error}</Alert>
      <button className="button main" disabled={pending}>{t('أكّد', 'Confirm')}</button>
    </form>
  );
}
