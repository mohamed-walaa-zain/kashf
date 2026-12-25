import {
  createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, randomInt, scrypt, timingSafeEqual,
} from 'node:crypto';

// Medical records: AES-256-GCM -------------------------------------------------------------------

function masterKey(): Buffer {
  const key = Buffer.from(process.env.DATA_KEY ?? '', 'base64');
  if (key.length !== 32) throw new Error('DATA_KEY must be 32 bytes in base64');
  return key;
}
const derive = (use: string) => Buffer.from(hkdfSync('sha256', masterKey(), '', use, 32));

/** `owner` is bound to the ciphertext, so a record copied onto another patient does not decrypt. */
export function seal(value: unknown, owner: string): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', derive('records'), iv).setAAD(Buffer.from(owner));
  const body = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return Buffer.concat([Buffer.from([1]), iv, cipher.getAuthTag(), body]);
}

export function unseal<T>(sealed: Buffer, owner: string): T {
  if (sealed[0] !== 1) throw new Error('Unknown record version');
  const decipher = createDecipheriv('aes-256-gcm', derive('records'), sealed.subarray(1, 13))
    .setAAD(Buffer.from(owner))
    .setAuthTag(sealed.subarray(13, 29));
  return JSON.parse(Buffer.concat([decipher.update(sealed.subarray(29)), decipher.final()]).toString('utf8'));
}

// Tokens -------------------------------------------------------------------------------------------

export const newToken = () => randomBytes(24).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest();
/** For rate-limit keys: the table never holds a readable IP, phone or email. */
export const fingerprint = (value: string) => createHmac('sha256', derive('limits')).update(value).digest('base64url');

const CODE_LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // no 0/O, 1/I/L
export const newCode = () => Array.from({ length: 6 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');

// Passwords: scrypt with OWASP's settings ---------------------------------------------------------

const COST = { N: 2 ** 17, r: 8, p: 1, maxmem: 2 ** 28 };
const stretch = (password: string, salt: Buffer) =>
  new Promise<Buffer>((ok, no) =>
    scrypt(password.normalize('NFKC'), salt, 32, COST, (error, key) => (error ? no(error) : ok(key))));

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt.${salt.toString('base64url')}.${(await stretch(password, salt)).toString('base64url')}`;
}

/** Takes as long for an unknown account as for a wrong password, so timing does not reveal who has one. */
export async function checkPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const [, salt, hash] = stored?.split('.') ?? [];
  const key = await stretch(password, Buffer.from(salt ?? 'AAAAAAAAAAAAAAAAAAAAAA', 'base64url'));
  return hash !== undefined && timingSafeEqual(key, Buffer.from(hash, 'base64url'));
}

// Two-step codes: RFC 6238 ------------------------------------------------------------------------

export const newTotpSecret = () => randomBytes(20);

export function base32(bytes: Buffer): string {
  const bits = [...bytes].map((b) => b.toString(2).padStart(8, '0')).join('');
  return (bits.match(/.{1,5}/g) ?? [])
    .map((five) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[parseInt(five.padEnd(5, '0'), 2)])
    .join('');
}

export function totpCode(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', secret).update(counter).digest();
  return String((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** The step the code belongs to, or null. Steps up to `lastUsed` are refused, so a code works once. */
export function matchTotp(secret: Buffer, code: string, lastUsed: number, now = Date.now()): number | null {
  const current = Math.floor(now / 30_000);
  if (!/^\d{6}$/.test(code)) return null;
  return [current, current - 1, current + 1].find(
    (step) => step > lastUsed && timingSafeEqual(Buffer.from(totpCode(secret, step)), Buffer.from(code)),
  ) ?? null;
}
