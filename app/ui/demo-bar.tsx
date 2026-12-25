'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { enterDemo } from '@/app/actions';
import { Alert, useAction } from './act';
import { useT } from './lang';

export function DemoBar({ role }: { role: 'patient' | 'doctor' | 'reception' }) {
  const { t } = useT();
  const { pending, error, run } = useAction();
  const staffSide = usePathname().startsWith('/clinic');
  const views = [['patient', t('مريض', 'Patient')], ['reception', t('استقبال', 'Reception')], ['doctor', t('دكتور', 'Doctor')]] as const;
  const on = staffSide ? role : 'patient';
  return (
    <aside className="demo-bar" aria-label={t('تجربة', 'Demo')}>
      <p>{t('عيادة وهمية للتجربة. متكتبش بيانات حقيقية.', 'A made-up clinic. Do not enter real details.')}</p>
      <div className="segments" role="group" aria-label={t('جرّب كـ', 'Try it as')}>
        {views.map(([view, label]) => view === 'patient'
          ? <Link key={view} href="/" aria-current={on === view || undefined}>{label}</Link>
          : <button key={view} type="button" disabled={pending} aria-current={on === view || undefined} onClick={() => run(() => enterDemo(view))}>{label}</button>)}
      </div>
      <Alert>{error}</Alert>
    </aside>
  );
}
