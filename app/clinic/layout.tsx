import type { Metadata } from 'next';
import { logout } from '@/app/actions';
import { getT } from '@/lib/i18n';
import { DEMO, requireStaff } from '@/lib/session';
import { DemoBar } from '../ui/demo-bar';
import { Icon } from '../ui/icons';
import { LangButton } from '../ui/lang';
import { Tabs } from '../ui/tabs';

export const metadata: Metadata = { title: 'العيادة', robots: { index: false, follow: false } };

export default async function ClinicLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  const { t } = await getT();
  return (
    <div className="staff">
      {DEMO && <DemoBar role={staff.role} />}
      <header className="top">
        <Tabs label={t('القائمة', 'Menu')} items={[
          { href: '/clinic', text: t('اليوم', 'Today'), icon: 'today' },
          { href: '/clinic/patients', text: t('المرضى', 'Patients'), icon: 'people' },
          { href: '/clinic/money', text: t('الحساب', 'Money'), icon: 'money' },
          { href: '/clinic/settings', text: t('الإعدادات', 'Settings'), icon: 'settings' },
        ]} />
        <div className="who"><span>{staff.name}</span><LangButton />
          <form action={logout}><button className="quiet" title={t('خروج', 'Sign out')}><Icon name="exit" /><span className="sr">{t('خروج', 'Sign out')}</span></button></form>
        </div>
      </header>
      <main>{children}</main>
    </div>
  );
}
