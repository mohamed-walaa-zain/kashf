import type { Tx } from './db.ts';
import { seal, unseal } from './crypto.ts';
import { Problem } from './problems.ts';
import { addDays } from './time.ts';

export type Medical = { allergies: string; conditions: string; medicines: string };
export type RxLine = { name: string; dose: string };
export type Visit = {
  complaint: string; findings: string; diagnosis: string; notes: string;
  bp: string; temp: string; weight: string; advice: string; rx: RxLine[];
};
export const EMPTY_MEDICAL: Medical = { allergies: '', conditions: '', medicines: '' };
export const EMPTY_VISIT: Visit = {
  complaint: '', findings: '', diagnosis: '', notes: '', bp: '', temp: '', weight: '', advice: '', rx: [],
};

export async function medicalOf(tx: Tx, patientId: string): Promise<Medical> {
  const [row] = await tx<{ record: Buffer }[]>`select record from medical where patient_id = ${patientId}`;
  return row ? unseal(row.record, patientId) : EMPTY_MEDICAL;
}

export async function saveMedical(tx: Tx, clinicId: string, patientId: string, medical: Medical): Promise<void> {
  const { count } = await tx`
    insert into medical (patient_id, clinic_id, record) select ${patientId}, ${clinicId}, ${seal(medical, patientId)}
    where exists (select from patients where id = ${patientId} and clinic_id = ${clinicId})
    on conflict (patient_id) do update set record = excluded.record`;
  if (!count) throw new Problem('changed');
}

export async function visitOf(tx: Tx, appointmentId: string): Promise<Visit | null> {
  const [row] = await tx<{ record: Buffer }[]>`select record from visits where appointment_id = ${appointmentId}`;
  return row ? unseal(row.record, appointmentId) : null;
}

export async function patientFile(tx: Tx, clinicId: string, patientId: string) {
  const [patient] = await tx<{ id: string; name: string; phone: string; birth_year: number | null }[]>`
    select id, name, phone, birth_year from patients where id = ${patientId} and clinic_id = ${clinicId}`;
  if (!patient) return null;
  const past = await tx<{ appointment_id: string; day: string; record: Buffer }[]>`
    select v.appointment_id, a.day, v.record from visits v join appointments a on a.id = v.appointment_id
    where v.patient_id = ${patientId} and v.signed order by a.day desc, a.slot desc`;
  return {
    patient,
    medical: await medicalOf(tx, patientId),
    visits: past.map((v) => ({ id: v.appointment_id, day: v.day, ...unseal<Visit>(v.record, v.appointment_id) })),
  };
}

export async function openVisit(tx: Tx, clinicId: string, appointmentId: string) {
  const [a] = await tx`
    select a.id, a.patient_id, a.day, a.slot, a.number, a.kind, a.status, a.reason, p.name, p.phone, p.birth_year, f.due_on,
           coalesce(v.signed, false) as signed
    from appointments a join patients p on p.id = a.patient_id left join followups f on f.patient_id = p.id
    left join visits v on v.appointment_id = a.id
    where a.id = ${appointmentId} and a.clinic_id = ${clinicId}`;
  if (!a) return null;
  return {
    id: a.id as string, patientId: a.patient_id as string, day: a.day as string, slot: a.slot as number, number: a.number as number,
    kind: a.kind as 'new' | 'followup', status: a.status as string, name: a.name as string, phone: a.phone as string,
    birthYear: a.birth_year as number | null, followup: a.due_on as string | null, signed: a.signed as boolean,
    reason: a.reason ? unseal<string>(a.reason, a.id) : '',
  };
}

const store = (tx: Tx, clinicId: string, a: { id: string; patientId: string }, visit: Visit, signed: boolean) => tx`
  insert into visits as v (appointment_id, clinic_id, patient_id, record, signed)
  values (${a.id}, ${clinicId}, ${a.patientId}, ${seal(visit, a.id)}, ${signed})
  on conflict (appointment_id) do update set record = excluded.record, signed = v.signed or excluded.signed, updated_at = now()`;

/** Keeps unfinished notes while the patient is in the room. A signed visit is never overwritten by a draft. */
export async function saveDraft(tx: Tx, clinicId: string, appointmentId: string, visit: Visit): Promise<void> {
  const a = await openVisit(tx, clinicId, appointmentId);
  if (a?.status !== 'in_room' || a.signed) throw new Problem('changed');
  await store(tx, clinicId, a, visit, false);
}

/** Signs the visit, remembers the medicines for next time, and sets or clears the follow-up date. */
export async function saveVisit(
  tx: Tx, clinicId: string, appointmentId: string, visit: Visit, followupDays: number, allergiesChecked: boolean,
): Promise<string> {
  const a = await openVisit(tx, clinicId, appointmentId);
  if (!a || !['in_room', 'done'].includes(a.status)) throw new Problem('changed');
  if (visit.rx.length && !allergiesChecked && (await medicalOf(tx, a.patientId)).allergies) throw new Problem('allergy');

  await store(tx, clinicId, a, visit, true);
  for (const { name, dose } of visit.rx) {
    await tx`insert into medicines as m values (${clinicId}, ${name}, ${dose})
             on conflict (clinic_id, name) do update set dose = excluded.dose, uses = m.uses + 1`;
  }
  if (followupDays > 0) {
    await tx`insert into followups values (${a.patientId}, ${clinicId}, ${addDays(a.day, followupDays)})
             on conflict (patient_id) do update set due_on = excluded.due_on`;
  } else {
    await tx`delete from followups where patient_id = ${a.patientId}`;
  }
  return a.patientId;
}

export const knownMedicines = (tx: Tx, clinicId: string) =>
  tx<RxLine[]>`select name, dose from medicines where clinic_id = ${clinicId} order by uses desc, name limit 200`;
