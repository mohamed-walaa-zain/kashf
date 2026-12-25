'use client';

import { useId } from 'react';
import { useT } from './lang';

export type SlotChoice = { min: number; label: string };

/** Times as large buttons, split so an evening clinic is quick to scan. Real radio inputs, so keyboards and screen readers work. */
export function Slots({ slots, value, onPick }: { slots: SlotChoice[]; value: number | null; onPick: (min: number) => void }) {
  const { t } = useT();
  const name = useId();
  if (!slots.length) return <p className="empty">{t('مفيش مواعيد فاضية في اليوم ده. اختار يوم تاني.', 'No free times that day. Pick another day.')}</p>;
  return (
    <fieldset className="choices slots">
      <legend>{t('الساعة', 'Time')}</legend>
      {slots.map(({ min, label }) => (
        <label key={min}><input type="radio" name={name} checked={value === min} onChange={() => onPick(min)} /><span>{label}</span></label>
      ))}
    </fieldset>
  );
}
