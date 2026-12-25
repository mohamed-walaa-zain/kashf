import Link from 'next/link';
import { getT } from '@/lib/i18n';

export default async function NotFound() {
  const { t } = await getT();
  return (
    <main className="patient"><div className="sheet">
      <h1>{t('الصفحة دي مش موجودة', 'This page does not exist')}</h1>
      <p>{t('ممكن اللينك يكون ناقص أو انتهى. لو بتدوّر على حجزك، افتحه بالكود.', 'The link may be incomplete or expired. If you are looking for your booking, open it with your code.')}</p>
      <div className="actions"><Link className="button main" href="/turn">{t('هات حجزي', 'Find my booking')}</Link><Link className="button" href="/">{t('العيادة', 'The clinic')}</Link></div>
    </div></main>
  );
}
