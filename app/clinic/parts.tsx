'use client';

import { useEffect, useRef } from 'react';
import { setDelay, takePayment } from '@/app/actions';
import { Alert, useAction } from '@/app/ui/act';
import { useT } from '@/app/ui/lang';
import { latinDigits } from '@/lib/text';

export function Pay({ id, name, fee }: { id: string; name: string; fee: number }) {
  const { t } = useT();
  const box = useRef<HTMLDialogElement>(null);
  const { pending, error, run } = useAction();
  return (
    <>
      <button type="button" className="button" onClick={() => box.current?.showModal()}>{t('حاسب', 'Take payment')}</button>
      <dialog ref={box} aria-label={t(`حساب ${name}`, `Payment from ${name}`)} onClick={(e) => { if (e.target === box.current) box.current?.close(); }}>
        <form onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const method = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') ?? 'cash';
          run(() => takePayment(id, Number(latinDigits(String(f.get('amount')))), method), () => box.current?.close());
        }}>
          <h2>{name}</h2>
          <label>{t('المبلغ بالجنيه', 'Amount in EGP')}<input name="amount" inputMode="numeric" defaultValue={fee} required dir="ltr" /></label>
          <Alert>{error}</Alert>
          <div className="actions">
            <button className="button main" value="cash" disabled={pending}>{t('كاش', 'Cash')}</button>
            <button className="button main" value="instapay" disabled={pending}>{t('إنستاباي', 'InstaPay')}</button>
            <button className="button main" value="card" disabled={pending}>{t('كارت', 'Card')}</button>
          </div>
          <button type="button" className="quiet" onClick={() => box.current?.close()}>{t('رجوع', 'Back')}</button>
        </form>
      </dialog>
    </>
  );
}

/** A menu that closes on Escape or a tap outside it. */
export function Menu({ label, children }: { label: string; children: React.ReactNode }) {
  const { t } = useT();
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) box.current?.removeAttribute('open');
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, []);
  return <details className="more" ref={box}><summary aria-label={label}>{t('خيارات', 'More')}</summary><div>{children}</div></details>;
}

/** Tells every waiting patient's phone that the doctor is late. */
export function Delay({ minutes }: { minutes: number }) {
  const { t } = useT();
  const { pending, error, run } = useAction();
  return (
    <label className="delay">{t('الدكتور متأخر؟ المرضى هيشوفوا الوقت الجديد.', 'Running late? Patients will see the new time.')}
      <select value={minutes} disabled={pending} onChange={(e) => run(() => setDelay(Number(e.target.value)))}>
        {[...new Set([0, 15, 30, 45, 60, 90, 120, minutes])].sort((a, b) => a - b).map((m) => (
          <option key={m} value={m}>{m === 0 ? t('في الميعاد', 'On time') : t(`متأخر ${m.toLocaleString('ar-EG')} دقيقة`, `${m} minutes late`)}</option>
        ))}
      </select>
      <Alert>{error}</Alert>
    </label>
  );
}
