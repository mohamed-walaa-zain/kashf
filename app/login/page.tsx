import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getT } from '@/lib/i18n';
import { DEMO, getStaff } from '@/lib/session';
import { DemoBar } from '../ui/demo-bar';
import { LangButton } from '../ui/lang';
import { LoginForm } from './form';

export const metadata: Metadata = { title: 'دخول العيادة' };

export default async function Login() {
  if (await getStaff()) redirect('/clinic');
  const { t } = await getT();
  return (
    <div className="patient">
      {DEMO && <DemoBar role="patient" />}
      <main className="sheet">
        <div className="steps"><LangButton /></div>
        <h1>{t('دخول العيادة', 'Clinic sign-in')}</h1>
        <p>{DEMO
          ? t('في النسخة التجريبية ادخل على طول من الزراير فوق: استقبال أو دكتور.', 'In the demo, go straight in with the buttons above: reception or doctor.')
          : t('للدكتور والاستقبال بس. لو إنت مريض، افتح «دوري».', 'For the doctor and reception only. Patients can open “My turn”.')}</p>
        <LoginForm />
      </main>
    </div>
  );
}
