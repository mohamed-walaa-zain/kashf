'use client';

import { useEffect, useState } from 'react';
import { revealRx } from '@/app/actions';
import { Alert, useAction } from '@/app/ui/act';
import { useT } from '@/app/ui/lang';
import type { RxLine } from '@/lib/records';

/** Buzzes the phone and changes the tab title when the turn is close. */
export function Buzz({ when, title }: { when: '' | 'near' | 'now'; title: string }) {
  useEffect(() => {
    if (!when) return;
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(when === 'now' ? [300, 120, 300, 120, 500] : 200);
    const before = document.title;
    document.title = title;
    return () => { document.title = before; };
  }, [when, title]);
  return null;
}

export function Share() {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className="button" onClick={async () => {
      if (navigator.share) return navigator.share({ url: location.href }).catch(() => {});
      await navigator.clipboard.writeText(location.href);
      setCopied(true);
    }}>{copied ? t('اللينك اتنسخ', 'Link copied') : t('ابعت اللينك', 'Share link')}</button>
  );
}

export function Rx({ token }: { token: string }) {
  const { t } = useT();
  const { pending, error, run } = useAction();
  const [shown, setShown] = useState<{ rx: RxLine[]; advice: string } | null>(null);
  return (
    <section className="sheet-part rx-part">
      <h2>{t('الروشتة', 'Prescription')}</h2>
      {shown ? (
        <>
          {shown.rx.length > 0 && <ol className="rx">{shown.rx.map((m) => <li key={m.name}><strong dir="auto">{m.name}</strong><span dir="auto">{m.dose}</span></li>)}</ol>}
          {shown.advice && <p dir="auto">{shown.advice}</p>}
          {!shown.rx.length && !shown.advice && <p>{t('الدكتور مكتبش دوا في الكشف ده.', 'The doctor did not prescribe anything this time.')}</p>}
          <p className="hint">{t('متغيرش الجرعة من غير ما ترجع للدكتور.', 'Do not change a dose without asking the doctor.')}</p>
        </>
      ) : (
        <form onSubmit={(e) => {
          e.preventDefault();
          const phone = String(new FormData(e.currentTarget).get('phone'));
          run(() => revealRx(token, phone), ({ rx, advice }) => setShown({ rx, advice }));
        }}>
          <label>{t('اكتب الموبايل اللي حجزت بيه عشان نفتحها', 'Enter the mobile number you booked with to open it')}
            <input name="phone" type="tel" inputMode="tel" required dir="ltr" placeholder="01xxxxxxxxx" /></label>
          <Alert>{error}</Alert>
          <button className="button main" disabled={pending} aria-busy={pending}>{t('افتح الروشتة', 'Open prescription')}</button>
        </form>
      )}
    </section>
  );
}
