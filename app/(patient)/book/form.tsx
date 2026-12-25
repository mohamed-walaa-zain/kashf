'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { bookVisit } from '@/app/actions';
import { Alert, useAction } from '@/app/ui/act';
import { useT } from '@/app/ui/lang';
import { Slots, type SlotChoice } from '@/app/ui/slots';
import type { Kind } from '@/lib/booking';
import { latinDigits } from '@/lib/text';

type Day = { day: string; name: string; date: string; slots: SlotChoice[] };

/** One question on each screen. */
export function BookForm({ days, prices, startKind }: { days: Day[]; prices: Record<Kind, string>; startKind: Kind | null }) {
  const { t } = useT();
  const router = useRouter();
  const { pending, error, setError, run } = useAction();
  const [step, setStep] = useState(startKind ? 2 : 1);
  const [kind, setKind] = useState<Kind>(startKind ?? 'new');
  const [day, setDay] = useState(days[0]?.day);
  const [slot, setSlot] = useState<number | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const chosen = days.find((d) => d.day === day) ?? days[0];
  const time = chosen?.slots.find((s) => s.min === slot);

  const first = useRef(true);
  useEffect(() => { if (first.current) first.current = false; else { heading.current?.focus(); scrollTo(0, 0); } }, [step]);
  const go = (to: number) => { setError(''); setStep(to); };

  if (!chosen) return <div className="sheet"><h1>{t('مفيش مواعيد فاضية', 'No free times')}</h1><p>{t('كل المواعيد الجاية محجوزة. كلّم العيادة وهنشوفلك ميعاد.', 'Every upcoming time is booked. Call the clinic and we will find you one.')}</p></div>;

  return (
    <div className="sheet">
      <div className="steps">
        {step > 1 && <button type="button" className="quiet" onClick={() => go(step - 1)}>{t('رجوع', 'Back')}</button>}
        <progress max={3} value={step}>{t(`خطوة ${step} من 3`, `Step ${step} of 3`)}</progress>
      </div>
      <h1 ref={heading} tabIndex={-1}>
        {step === 1 ? t('محتاج إيه؟', 'What do you need?') : step === 2 ? t('تحب تيجي إمتى؟', 'When would you like to come?') : t('الحجز باسم مين؟', 'Who is it for?')}
      </h1>

      {step === 1 && (
        <div className="kinds">
          {([['new', t('كشف جديد', 'New visit'), t('أول مرة، أو مشكلة جديدة', 'First time, or a new problem')],
             ['followup', t('استشارة', 'Follow-up'), t('متابعة لكشف قبل كده', 'About an earlier visit')]] as const).map(([value, name, line]) => (
            <button key={value} type="button" onClick={() => { setKind(value); go(2); }}><strong>{name}</strong><span>{line}</span><b>{prices[value]}</b></button>
          ))}
        </div>
      )}

      {step === 2 && (
        <>
          <fieldset className="choices days">
            <legend>{t('اليوم', 'Day')}</legend>
            {days.map((d) => (
              <label key={d.day}><input type="radio" name="day" checked={d.day === chosen.day} onChange={() => { setDay(d.day); setSlot(null); }} />
                <span>{d.name}<small>{d.date}</small></span></label>
            ))}
          </fieldset>
          <Slots slots={chosen.slots} value={slot} onPick={(min) => { setSlot(min); go(3); }} />
        </>
      )}

      {step === 3 && time && (
        <form onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const text = (key: string) => String(f.get(key) ?? '');
          const born = Number(latinDigits(text('born')).trim());
          run(() => bookVisit({ day: chosen.day, slot: time.min, kind, name: text('name'), phone: text('phone'), birthYear: born || null, reason: text('reason') }),
            ({ token }) => router.push(`/v/${token}`));
        }}>
          <p className="summary">
            <span>{kind === 'new' ? t('كشف جديد', 'New visit') : t('استشارة', 'Follow-up')}{t('، ', ', ')}{prices[kind]}</span>
            <strong>{chosen.name} {chosen.date}{t('، ', ', ')}{time.label}</strong>
          </p>
          <label>{t('اسم المريض بالكامل', 'Patient’s full name')}<input name="name" autoComplete="name" required minLength={2} maxLength={80} /></label>
          <label>{t('رقم الموبايل', 'Mobile number')}<input name="phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={20} dir="ltr" placeholder="01xxxxxxxxx" /></label>
          <label>{t('سنة الميلاد (لو تحب)', 'Year of birth (optional)')}<input name="born" inputMode="numeric" maxLength={4} dir="ltr" placeholder="1990" /></label>
          <label>{t('المشكلة باختصار (لو تحب)', 'The problem, briefly (optional)')}
            <textarea name="reason" rows={2} maxLength={300} aria-describedby="who-reads" /></label>
          <p id="who-reads" className="hint">{t('الدكتور بس هو اللي بيقرا السطر ده.', 'Only the doctor reads this.')}</p>
          <Alert>{error}</Alert>
          <button className="button main" disabled={pending} aria-busy={pending}>{pending ? t('بنحجز…', 'Booking…') : t('أكّد الحجز', 'Confirm booking')}</button>
          <p className="hint">{t('لما تأكد، العيادة بتحتفظ ببياناتك دي عشان الكشف.', 'When you confirm, the clinic keeps these details for your visit.')} <Link href="/privacy">{t('بنعمل إيه في بياناتك', 'How we use your data')}</Link></p>
        </form>
      )}
    </div>
  );
}
