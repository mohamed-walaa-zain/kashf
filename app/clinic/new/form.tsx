'use client';

import Link from 'next/link';
import { useState } from 'react';
import { renderSVG } from 'uqr';
import { deskBook } from '@/app/actions';
import { Alert, useAction } from '@/app/ui/act';
import { useT } from '@/app/ui/lang';
import { Slots, type SlotChoice } from '@/app/ui/slots';
import { latinDigits } from '@/lib/text';

export function DeskForm({ day, isToday, slots, known, fees, days }: {
  day: string; isToday: boolean; slots: SlotChoice[]; known?: { name: string; phone: string }; fees: { new: number; followup: number }; days: React.ReactNode;
}) {
  const { t } = useT();
  const { pending, error, run } = useAction();
  const [slot, setSlot] = useState<number | null>(slots[0]?.min ?? null);
  const [made, setMade] = useState<{ token: string; number: number; code: string } | null>(null);

  if (made) {
    return (
      <div className="made" role="status">
        <h2>{t(`اتحجز، رقم ${made.number.toLocaleString('ar-EG')}`, `Booked, number ${made.number}`)}</h2>
        <p>{t('خلّي المريض يصوّر الكود ده بموبايله ويتابع دوره من غير ما يسأل.', 'Let the patient scan this with their phone and follow their turn from there.')}</p>
        <img className="qr" alt={t('كود لينك المريض', 'QR code with the patient’s link')} src={`data:image/svg+xml,${encodeURIComponent(renderSVG(`${location.origin}/v/${made.token}`))}`} />
        <p>{t('أو بالكود', 'Or with the code')} <bdi className="code">{made.code}</bdi></p>
        <div className="actions">
          <Link className="button main" href={`/clinic?day=${day}`}>{t('رجوع للقائمة', 'Back to the list')}</Link>
          <button type="button" className="button" onClick={() => setMade(null)}>{t('احجز لحد تاني', 'Book another')}</button>
        </div>
      </div>
    );
  }
  return (
    <>{days}<form onSubmit={(e) => {
      e.preventDefault();
      if (slot === null) return;
      const f = new FormData(e.currentTarget);
      const text = (key: string) => String(f.get(key) ?? '');
      run(() => deskBook({
        day, slot, kind: text('kind') === 'followup' ? 'followup' : 'new', name: text('name'), phone: text('phone'),
        birthYear: Number(latinDigits(text('born')).trim()) || null, reason: '', urgent: f.has('urgent'), here: f.has('here'),
      }), (r) => { setMade(r); scrollTo(0, 0); });
    }}>
      <Slots slots={slots} value={slot} onPick={setSlot} />
      <fieldset className="choices">
        <legend>{t('النوع', 'Type')}</legend>
        <label><input type="radio" name="kind" value="new" defaultChecked /><span>{t(`كشف، ${fees.new.toLocaleString('ar-EG')} جنيه`, `New visit, EGP ${fees.new}`)}</span></label>
        <label><input type="radio" name="kind" value="followup" /><span>{t(`استشارة، ${fees.followup.toLocaleString('ar-EG')} جنيه`, `Follow-up, EGP ${fees.followup}`)}</span></label>
      </fieldset>
      <label>{t('اسم المريض', 'Patient’s name')}<input name="name" required minLength={2} maxLength={80} defaultValue={known?.name} autoComplete="off" /></label>
      <label>{t('الموبايل', 'Mobile number')}<input name="phone" type="tel" inputMode="tel" required dir="ltr" defaultValue={known?.phone} autoComplete="off" placeholder="01xxxxxxxxx" /></label>
      <label>{t('سنة الميلاد (اختياري)', 'Year of birth (optional)')}<input name="born" inputMode="numeric" maxLength={4} dir="ltr" autoComplete="off" /></label>
      {isToday && <label className="check"><input type="checkbox" name="here" defaultChecked />{t('المريض موجود في العيادة دلوقتي', 'The patient is at the clinic now')}</label>}
      <label className="check"><input type="checkbox" name="urgent" />{t('حالة مستعجلة، تدخل الأول', 'Urgent, goes first')}</label>
      <Alert>{error}</Alert>
      <button className="button main" disabled={pending || slot === null} aria-busy={pending}>{t('احجز', 'Book')}</button>
    </form></>
  );
}
