'use client';

import { useRouter } from 'next/navigation';
import { findMine } from '@/app/actions';
import { Alert, useAction } from '@/app/ui/act';
import { useT } from '@/app/ui/lang';

export function FindForm() {
  const { t } = useT();
  const router = useRouter();
  const { pending, error, run } = useAction();
  return (
    <form onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      run(() => findMine({ phone: String(f.get('phone')), code: String(f.get('code')) }), ({ token }) => router.push(`/v/${token}`));
    }}>
      <label>{t('رقم الموبايل', 'Mobile number')}<input name="phone" type="tel" inputMode="tel" autoComplete="tel" required dir="ltr" placeholder="01xxxxxxxxx" /></label>
      <label>{t('الكود (٦ حروف وأرقام)', 'Code (6 letters and numbers)')}<input name="code" required minLength={6} maxLength={6} autoCapitalize="characters" autoComplete="off" spellCheck={false} dir="ltr" className="code" /></label>
      <Alert>{error}</Alert>
      <button className="button main" disabled={pending} aria-busy={pending}>{t('افتح الحجز', 'Open my booking')}</button>
    </form>
  );
}
