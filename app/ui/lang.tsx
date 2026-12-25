'use client';

import { createContext, useContext } from 'react';
import { setLang } from '@/app/actions';
import type { Lang } from '@/lib/time';

const Current = createContext<Lang>('ar');
export const LangProvider = ({ lang, children }: { lang: Lang; children: React.ReactNode }) => <Current value={lang}>{children}</Current>;

/** t('عربي', 'English') picks the visitor's language. */
export function useT() {
  const lang = useContext(Current);
  return { lang, t: (ar: string, en: string) => (lang === 'ar' ? ar : en) };
}

export function LangButton() {
  const { lang } = useT();
  return (
    <button type="button" className="quiet" lang={lang === 'ar' ? 'en' : 'ar'} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>
      {lang === 'ar' ? 'English' : 'العربية'}
    </button>
  );
}
