export type Lang = 'ar' | 'en';
export type Now = { day: string; min: number };

/** Today's date and the minutes since midnight on the clinic's own clock. */
export function clock(tz: string, at = new Date()): Now {
  const part = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(at).map((p) => [p.type, p.value]),
  );
  return { day: `${part.year}-${part.month}-${part.day}`, min: Number(part.hour) * 60 + Number(part.minute) };
}

const utc = (day: string) => new Date(`${day}T00:00:00Z`);
export const addDays = (day: string, n: number) => new Date(utc(day).getTime() + n * 864e5).toISOString().slice(0, 10);
export const weekday = (day: string) => utc(day).getUTCDay();
export const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(utc(s).getTime()) && addDays(s, 0) === s;

const locale = (lang: Lang) => (lang === 'ar' ? 'ar-EG' : 'en-GB');
export const num = (n: number, lang: Lang) => n.toLocaleString(locale(lang));
export const showDay = (day: string, lang: Lang, how: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) =>
  new Intl.DateTimeFormat(locale(lang), { ...how, timeZone: 'UTC' }).format(utc(day));
export const showMin = (min: number, lang: Lang) =>
  new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
    .format(new Date((min % 1440) * 60_000));
export const showAt = (at: Date, tz: string, lang: Lang) =>
  new Intl.DateTimeFormat(locale(lang), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: tz }).format(at);
