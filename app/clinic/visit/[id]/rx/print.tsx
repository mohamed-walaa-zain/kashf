'use client';

import { useT } from '@/app/ui/lang';

export function PrintButton() {
  const { t } = useT();
  return <button type="button" className="button main no-print" onClick={() => print()}>{t('اطبع', 'Print')}</button>;
}
