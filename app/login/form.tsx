'use client';

import { useState } from 'react';
import { login } from '@/app/actions';
import { Alert, useAction } from '@/app/ui/act';
import { useT } from '@/app/ui/lang';

export function LoginForm() {
  const { t } = useT();
  const { pending, error, run } = useAction();
  const [needCode, setNeedCode] = useState(false);
  return (
    <form onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const text = (key: string) => String(f.get(key) ?? '');
      run(() => login({ email: text('email'), password: text('password'), code: text('code') }), (r) => { if (r.needCode) setNeedCode(true); });
    }}>
      <label>{t('الإيميل', 'Email')}<input name="email" type="email" autoComplete="username" required dir="ltr" /></label>
      <label>{t('كلمة السر', 'Password')}<input name="password" type="password" autoComplete="current-password" required dir="ltr" /></label>
      {needCode && (
        <label>{t('الكود من تطبيق المصادقة', 'Code from your authenticator app')}
          <input name="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={6} dir="ltr" className="code" autoFocus /></label>
      )}
      <Alert>{error}</Alert>
      <button className="button main" disabled={pending} aria-busy={pending}>{t('ادخل', 'Sign in')}</button>
    </form>
  );
}
