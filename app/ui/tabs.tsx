'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from './icons';

export function Tabs({ label, items }: { label: string; items: { href: string; text: string; icon: IconName; also?: string }[] }) {
  const path = usePathname();
  const here = items.filter(({ href, also }) => path === href || (href !== '/' && path.startsWith(`${href}/`)) || (also && path.startsWith(also)))
    .sort((a, b) => b.href.length - a.href.length)[0];
  return (
    <nav className="tabs" aria-label={label}>
      {items.map(({ href, text, icon }) => (
        <Link key={href} href={href} aria-current={href === here?.href ? 'page' : undefined}><Icon name={icon} />{text}</Link>
      ))}
    </nav>
  );
}
