import { getT } from '@/lib/i18n';
import type { Visit } from '@/lib/records';

export async function PastVisit({ visit: v, title, open = false }: { visit: Visit & { id: string }; title: string; open?: boolean }) {
  const { t } = await getT();
  const facts = [
    [t('الشكوى', 'Complaint'), v.complaint], [t('الفحص', 'Findings'), v.findings],
    [t('الضغط', 'Blood pressure'), v.bp], [t('الحرارة', 'Temperature'), v.temp], [t('الوزن', 'Weight'), v.weight],
    [t('التشخيص', 'Diagnosis'), v.diagnosis], [t('نصايح', 'Advice'), v.advice], [t('ملاحظات', 'Notes'), v.notes],
  ].filter(([, value]) => value);
  return (
    <details className="group past" open={open}>
      <summary><h3>{title}</h3><span dir="auto">{v.diagnosis || v.complaint}</span></summary>
      <dl>{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd dir="auto">{value}</dd></div>)}</dl>
      {v.rx.length > 0 && <ol className="rx">{v.rx.map((m) => <li key={m.name}><strong dir="auto">{m.name}</strong><span dir="auto">{m.dose}</span></li>)}</ol>}
    </details>
  );
}
