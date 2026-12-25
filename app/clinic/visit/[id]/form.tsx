'use client';

import { useEffect, useRef, useState } from 'react';
import { draftVisit, signVisit } from '@/app/actions';
import { Alert, useAction } from '@/app/ui/act';
import { useT } from '@/app/ui/lang';
import type { RxLine, Visit } from '@/lib/records';

const FOLLOWUPS = [0, 7, 14, 30, 90];

export function VisitForm({ id, start, known, allergies, followupDays, inRoom, signed }: {
  id: string; start: Visit; known: RxLine[]; allergies: string; followupDays: number; inRoom: boolean; signed: boolean;
}) {
  const { t } = useT();
  const { pending, error, run } = useAction();
  const [v, setV] = useState(start);
  const [days, setDays] = useState(followupDays);
  const [checked, setChecked] = useState(false);
  const [saved, setSaved] = useState<'clean' | 'dirty' | 'draft' | 'failed' | 'signed'>('clean');
  const signing = useRef(false);
  const set = (patch: Partial<Visit>) => { setV((old) => ({ ...old, ...patch })); setSaved('dirty'); };
  const setRx = (i: number, patch: Partial<RxLine>) => set({ rx: v.rx.map((m, j) => (j === i ? { ...m, ...patch } : m)) });

  // While the patient is inside, notes are kept every few seconds, so a flat battery loses nothing.
  useEffect(() => {
    if (saved !== 'dirty' || !inRoom || signed) return;
    const timer = setTimeout(async () => {
      if (signing.current) return;
      const ok = await draftVisit(id, v).then((r) => r.ok, () => false);
      setSaved((now) => (now === 'dirty' ? (ok ? 'draft' : 'failed') : now));
    }, 2000);
    return () => clearTimeout(timer);
  }, [v, saved, id, inRoom, signed]);
  useEffect(() => {
    if (saved !== 'dirty' && saved !== 'failed') return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [saved]);

  const text = (key: 'complaint' | 'findings' | 'diagnosis' | 'notes' | 'advice', label: string, rows: number, hint?: string) => (
    <label>{label}<textarea rows={rows} value={v[key]} onChange={(e) => set({ [key]: e.target.value })} dir="auto" maxLength={key === 'advice' ? 1500 : key === 'complaint' || key === 'diagnosis' ? 1000 : 3000} />{hint && <small>{hint}</small>}</label>
  );
  const small = (key: 'bp' | 'temp' | 'weight', label: string, placeholder: string) => (
    <label>{label}<input value={v[key]} onChange={(e) => set({ [key]: e.target.value })} maxLength={20} dir="ltr" placeholder={placeholder} /></label>
  );
  const needsCheck = allergies !== '' && v.rx.some((m) => m.name.trim());
  const sign = (then: 'stay' | 'next') => run(async () => {
    signing.current = true;
    const result = await signVisit(id, v, days, checked, then).finally(() => { signing.current = false; });
    return result;
  }, () => setSaved('signed'));

  return (
    <form onSubmit={(e) => { e.preventDefault(); sign((e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'next' ? 'next' : 'stay'); }}>
      {text('complaint', t('الشكوى', 'Complaint'), 2)}
      <div className="vitals">{small('bp', t('الضغط', 'Blood pressure'), '120/80')}{small('temp', t('الحرارة', 'Temperature'), '37')}{small('weight', t('الوزن', 'Weight, kg'), '70')}</div>
      {text('findings', t('الفحص', 'Findings'), 3)}
      {text('diagnosis', t('التشخيص', 'Diagnosis'), 2)}

      <fieldset className="rx-edit">
        <legend>{t('الروشتة', 'Prescription')}</legend>
        <datalist id="known">{known.map((m) => <option key={m.name} value={m.name} />)}</datalist>
        {v.rx.map((m, i) => (
          <div className="rx-line" key={i}>
            <input aria-label={t(`الدوا ${i + 1}`, `Medicine ${i + 1}`)} list="known" value={m.name} maxLength={120} dir="auto" placeholder={t('اسم الدوا والتركيز', 'Medicine and strength')}
              onChange={(e) => {
                const name = e.target.value;
                const usual = known.find((k) => k.name === name);
                setRx(i, usual && !m.dose ? { name, dose: usual.dose } : { name });
              }} />
            <input aria-label={t(`جرعة الدوا ${i + 1}`, `Dose of medicine ${i + 1}`)} value={m.dose} maxLength={200} dir="auto" placeholder={t('الجرعة والمدة', 'Dose and duration')} onChange={(e) => setRx(i, { dose: e.target.value })} />
            <button type="button" className="quiet" onClick={() => set({ rx: v.rx.filter((_, j) => j !== i) })}>{t('شيل', 'Remove')}</button>
          </div>
        ))}
        <button type="button" className="button" onClick={() => set({ rx: [...v.rx, { name: '', dose: '' }] })}>{t('ضيف دوا', 'Add a medicine')}</button>
        {needsCheck && <label className="check allergy-check"><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} required />
          <span>{t('راجعت الأدوية دي على حساسية المريض من', 'I checked these against the patient’s allergy to')} <bdi>{allergies}</bdi></span></label>}
      </fieldset>
      {text('advice', t('نصايح للمريض', 'Advice for the patient'), 2, t('بتظهر للمريض مع الروشتة.', 'The patient sees this with the prescription.'))}
      {text('notes', t('ملاحظات ليك', 'Private notes'), 2, t('محدش بيشوفها غيرك.', 'Only you can see these.'))}

      <fieldset className="choices">
        <legend>{t('المتابعة بعد', 'Follow-up in')}</legend>
        {[...new Set([...FOLLOWUPS, days])].sort((a, b) => a - b).map((d) => (
          <label key={d}><input type="radio" name="followup" checked={days === d} onChange={() => { setDays(d); setSaved('dirty'); }} />
            <span>{d === 0 ? t('مش محتاج', 'Not needed') : d === 7 ? t('أسبوع', '1 week') : d === 14 ? t('أسبوعين', '2 weeks') : d === 30 ? t('شهر', '1 month') : d === 90 ? t('٣ شهور', '3 months') : t(`${d.toLocaleString('ar-EG')} يوم`, `${d} days`)}</span></label>
        ))}
      </fieldset>

      <Alert>{error}</Alert>
      <div className="sign-bar">
        <p aria-live="polite">{saved === 'draft' ? t('المسودة محفوظة', 'Draft saved') : saved === 'signed' ? t('اتحفظ، والمريض يقدر يشوف الروشتة', 'Saved. The patient can see the prescription') : saved === 'failed' ? t('المسودة متحفظتش، راجع النت', 'Draft not saved, check your connection') : ''}</p>
        <button className={inRoom ? 'button' : 'button main'} value="stay" disabled={pending}>{t('احفظ', 'Save')}</button>
        {inRoom && <button className="button main" value="next" disabled={pending} aria-busy={pending}>{t('خلّص ونادي اللي بعده', 'Finish and call next')}</button>}
      </div>
    </form>
  );
}
