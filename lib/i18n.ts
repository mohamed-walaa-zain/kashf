import { getLang } from './session.ts';

/** The server's version of useT(). */
export async function getT() {
  const lang = await getLang();
  return { lang, t: (ar: string, en: string) => (lang === 'ar' ? ar : en) };
}
