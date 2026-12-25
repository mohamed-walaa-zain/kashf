import { turn } from '@/lib/booking';
import { withClinic } from '@/lib/db';
import { openLink } from '@/lib/session';
import { clock } from '@/lib/time';

const escape = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const link = await openLink((await params).token);
  if (!link) return new Response('Not found', { status: 404 });
  const { clinic, appointmentId } = link;
  const b = await withClinic({ clinicId: clinic.id, role: 'patient', appointmentId }, (tx) => turn(tx, clinic, clock(clinic.tz), appointmentId));
  if (!b) return new Response('Not found', { status: 404 });
  const at = (min: number) => `${b.day.replaceAll('-', '')}T${String(Math.floor(min / 60)).padStart(2, '0')}${String(min % 60).padStart(2, '0')}00`;
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kashf//Clinic//AR', 'BEGIN:VEVENT', `UID:${b.id}@kashf`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART;TZID=${clinic.tz}:${at(b.slot)}`, `DURATION:PT${clinic.slot_min}M`,
    `SUMMARY:${escape(clinic.doctor_ar)}`, `LOCATION:${escape(clinic.address_ar)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT1H', `DESCRIPTION:${escape(clinic.doctor_ar)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ];
  return new Response(lines.join('\r\n'), {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="kashf.ics"' },
  });
}
