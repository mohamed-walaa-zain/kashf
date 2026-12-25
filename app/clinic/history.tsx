'use client';

import { useState } from 'react';
import { saveHistory } from '@/app/actions';
import { Alert, useAction } from '@/app/ui/act';
import { useT } from '@/app/ui/lang';
import type { Medical } from '@/lib/records';

export function HistoryForm({ patientId, medical }: { patientId: string; medical: Medical }) {
  const { t } = useT();
  const { pending, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  const empty = !medical.allergies && !medical.conditions && !medical.medicines;
  return (
    <details className="group" open={empty}>
      <summary><h2>{t('الحساسية والتاريخ المرضي', 'Allergies and history')}</h2><span dir="auto">{medical.conditions}</span></summary>
      <form onChange={() => setSaved(false)} onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const text = (key: string) => String(f.get(key) ?? '');
        run(() => saveHistory(patientId, { allergies: text('allergies'), conditions: text('conditions'), medicines: text('medicines') }), () => setSaved(true));
      }}>
        <label>{t('حساسية من أدوية أو أكل', 'Allergies to medicines or food')}<input name="allergies" maxLength={500} defaultValue={medical.allergies} dir="auto" /></label>
        <label>{t('أمراض مزمنة وعمليات', 'Long-term conditions and surgery')}<textarea name="conditions" rows={2} maxLength={1000} defaultValue={medical.conditions} dir="auto" /></label>
        <label>{t('أدوية بياخدها على طول', 'Regular medicines')}<textarea name="medicines" rows={2} maxLength={1000} defaultValue={medical.medicines} dir="auto" /></label>
        <Alert>{error}</Alert>
        <button className="button" disabled={pending} aria-busy={pending}>{saved ? t('اتحفظ', 'Saved') : t('احفظ التاريخ المرضي', 'Save history')}</button>
      </form>
    </details>
  );
}
