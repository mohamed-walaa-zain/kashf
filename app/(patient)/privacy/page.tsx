import type { Metadata } from 'next';
import { getT } from '@/lib/i18n';

export const metadata: Metadata = { title: 'بياناتك' };

export default async function Privacy() {
  const { t } = await getT();
  const parts = [
    [t('بنحتفظ بإيه', 'What we keep'),
      t('الاسم ورقم الموبايل وسنة الميلاد لو كتبتها، ومواعيدك، واللي الدكتور بيكتبه في الكشف.', 'Your name, mobile number, year of birth if you gave it, your visits, and what the doctor writes during them.')],
    [t('مين بيشوف إيه', 'Who sees what'),
      t('الاستقبال بيشوف اسمك ورقمك وميعادك والحساب. ملفك الطبي والروشتة وسبب الزيارة للدكتور بس.', 'Reception sees your name, number, time and payment. Your medical file, prescription and reason for visiting are for the doctor only.')],
    [t('بنحميها إزاي', 'How it is protected'),
      t('الملف الطبي متشفّر في قاعدة البيانات. كل مرة حد يفتح ملف بتتسجل باسمه ووقتها.', 'The medical file is encrypted in the database. Each time someone opens a file, their name and the time are recorded.')],
    [t('لينك الحجز بتاعك', 'Your booking link'),
      t('أي حد معاه اللينك يقدر يشوف ميعادك ويلغيه، فمتبعتوش غير لحد تثق فيه. الروشتة بتطلب رقم موبايلك كمان.', 'Anyone with the link can see your time and cancel it, so only send it to people you trust. The prescription also asks for your mobile number.')],
    [t('الكوكيز', 'Cookies'),
      t('بنستخدمها عشان نفتكر اللغة وحجوزاتك على الجهاز ده. مفيش إعلانات ولا تتبع.', 'We use them to remember your language and your bookings on this device. There are no ads and no tracking.')],
    [t('عايز تعدّل أو تمسح بياناتك؟', 'Want to correct or delete your data?'),
      t('كلّم العيادة أو اطلبها من الاستقبال.', 'Call the clinic or ask at reception.')],
  ];
  return (
    <div className="sheet prose">
      <h1>{t('بياناتك عندنا', 'Your data with us')}</h1>
      {parts.map(([title, text]) => <section key={title}><h2>{title}</h2><p>{text}</p></section>)}
    </div>
  );
}
