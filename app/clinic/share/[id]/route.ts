import { NextResponse, type NextRequest } from 'next/server';
import { makeLink } from '@/lib/booking';
import { getT } from '@/lib/i18n';
import { asStaff, DEMO, getStaff, staffClinic } from '@/lib/session';
import { showDay, showMin } from '@/lib/time';

/** Opens WhatsApp with the patient's booking and a private link. The staff cookie is SameSite=Strict, so other sites cannot trigger this. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const staff = await getStaff();
  const { id } = await params;
  if (!staff || !/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  const { t, lang } = await getT();
  const clinic = await staffClinic();
  const sent = await asStaff(staff, async (tx) => {
    const [b] = await tx<{ name: string; phone: string; day: string; slot: number }[]>`
      select p.name, p.phone, a.day, a.slot from appointments a join patients p on p.id = a.patient_id
      where a.id = ${id} and a.status in ('booked', 'arrived')`;
    return b && { ...b, token: await makeLink(tx, clinic.id, id, b.day) };
  });
  if (!sent) return new Response('Not found', { status: 404 });
  const text = t(
    `أهلًا ${sent.name}، ميعادك عند ${clinic.doctor_ar} ${showDay(sent.day, lang)} الساعة ${showMin(sent.slot, lang)}. تابع دورك من هنا: `,
    `Hello ${sent.name}, your visit with ${clinic.doctor_en} is on ${showDay(sent.day, lang)} at ${showMin(sent.slot, lang)}. Follow your turn here: `,
  ) + `${request.nextUrl.origin}/v/${sent.token}`;
  // Demo numbers are invented and could belong to a real person, so the demo opens WhatsApp without one.
  return NextResponse.redirect(`https://wa.me/${DEMO ? '' : `2${sent.phone}`}?text=${encodeURIComponent(text)}`);
}
