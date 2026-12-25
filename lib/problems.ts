/** Everything that can go wrong in a way the person can act on. [Arabic, English] */
export const PROBLEMS = {
  taken: ['الميعاد ده اتحجز حالًا. اختار ميعاد تاني.', 'That time was just taken. Pick another one.'],
  closed: ['العيادة مقفولة في اليوم ده. اختار يوم تاني.', 'The clinic is closed that day. Pick another day.'],
  past: ['الميعاد ده فات. اختار ميعاد جاي.', 'That time has passed. Pick a later one.'],
  already: ['المريض ده محجوز في اليوم ده فعلًا. دوّر عليه في القائمة.', 'This patient is already booked that day. Look for them in the list.'],
  too_many: ['مش هينفع نحجز بالرقم ده دلوقتي. كلّم العيادة.', 'This number cannot take another booking right now. Call the clinic.'],
  phone: ['رقم الموبايل لازم يكون ١١ رقم ويبدأ بـ 010 أو 011 أو 012 أو 015.', 'The mobile number needs 11 digits and starts with 010, 011, 012 or 015.'],
  name: ['اكتب الاسم بالكامل، حرفين على الأقل.', 'Enter the full name, at least 2 letters.'],
  input: ['فيه بيانات ناقصة أو غلط. راجعها وجرّب تاني.', 'Something is missing or wrong. Check it and try again.'],
  wrong_phone: ['ده مش الرقم اللي حجزت بيه. راجعه وجرّب تاني.', 'That is not the number you booked with. Check it and try again.'],
  not_found: ['مفيش حجز بالرقم والكود دول. راجعهم وجرّب تاني.', 'No booking matches that number and code. Check them and try again.'],
  slow_down: ['محاولات كتير. استنى ربع ساعة وجرّب تاني.', 'Too many tries. Wait 15 minutes and try again.'],
  login: ['الإيميل أو كلمة السر غلط.', 'The email or password is wrong.'],
  code: ['الكود غلط أو انتهى. اكتب الكود اللي ظاهر دلوقتي في التطبيق.', 'The code is wrong or has expired. Enter the one showing in your app now.'],
  weak: ['كلمة السر لازم تكون ١٢ حرف على الأقل.', 'The password needs at least 12 characters.'],
  room_busy: ['فيه مريض جوه. خلّص الكشف الحالي الأول.', 'A patient is already in the room. Finish that visit first.'],
  nobody: ['مفيش حد مستني دلوقتي.', 'Nobody is waiting right now.'],
  changed: ['الحجز ده اتغيّر من جهاز تاني. الصفحة اتحدّثت.', 'This booking was changed on another device. The page is up to date now.'],
  allergy: ['راجع الحساسية وعلّم إنك راجعتها قبل ما تكتب الروشتة.', 'Check the allergies and tick the box before you prescribe.'],
  demo: ['ده مقفول في النسخة التجريبية.', 'This is switched off in the demo.'],
  busy_demo: ['التجربة عليها ضغط دلوقتي. جرّب بعد شوية.', 'The demo is busy right now. Try again shortly.'],
} as const;

export type ProblemCode = keyof typeof PROBLEMS;

export class Problem extends Error {
  code: ProblemCode;
  constructor(code: ProblemCode) {
    super(PROBLEMS[code][1]);
    this.code = code;
  }
}

export const isDuplicate = (error: unknown) => (error as { code?: string })?.code === '23505';
