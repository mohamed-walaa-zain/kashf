'use client';

import { useT } from './ui/lang';

export default function Failed({ reset }: { reset: () => void }) {
  const { t } = useT();
  return (
    <main className="patient"><div className="sheet">
      <h1>{t('الصفحة مفتحتش', 'The page did not open')}</h1>
      <p>{t('حجوزاتك وبياناتك زي ما هي. جرّب تاني، ولو فضلت كده كلّم العيادة.', 'Your bookings and data are unchanged. Try again, and call the clinic if it keeps happening.')}</p>
      <button type="button" className="button main" onClick={reset}>{t('جرّب تاني', 'Try again')}</button>
    </div></main>
  );
}
