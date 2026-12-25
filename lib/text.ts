/** Arabic keyboards type ٠١٢ (and some phones ۰۱۲); the app stores 012. */
export const latinDigits = (s: string) =>
  s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));

/** An Egyptian mobile number as 01xxxxxxxxx, or null. */
export function mobile(input: string): string | null {
  const digits = latinDigits(input).replace(/\D/g, '').replace(/^(00)?20(?=1)/, '0');
  return /^01[0125]\d{8}$/.test(digits) ? digits : null;
}

/** أحمد / احمد and فاطمة / فاطمه are the same person to a clinic. */
export const nameKey = (name: string) =>
  name.normalize('NFKC').toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ').trim();
