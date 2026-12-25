import { DEMO } from '@/lib/session';
import { getT } from '@/lib/i18n';
import { DemoBar } from '../ui/demo-bar';
import { LangButton } from '../ui/lang';
import { Tabs } from '../ui/tabs';

export default async function PatientLayout({ children }: { children: React.ReactNode }) {
  const { t } = await getT();
  return (
    <div className="patient">
      {DEMO && <DemoBar role="patient" />}
      <header className="top">
        <Tabs label={t('القائمة', 'Menu')} items={[
          { href: '/', text: t('العيادة', 'Clinic'), icon: 'home' },
          { href: '/book', text: t('احجز', 'Book'), icon: 'book' },
          { href: '/turn', text: t('دوري', 'My turn'), icon: 'turn', also: '/v/' },
        ]} />
        <LangButton />
      </header>
      <main>{children}</main>
    </div>
  );
}
